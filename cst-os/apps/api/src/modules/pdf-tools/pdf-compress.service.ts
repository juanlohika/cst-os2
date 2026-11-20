import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { execFile } from 'node:child_process';
import { promises as fs } from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { randomUUID } from 'node:crypto';
import { promisify } from 'node:util';

const run = promisify(execFile);

/**
 * PDF Compressor (CST OS Tools).
 *
 * Deterministic, no AI: shrinks scanned PDFs with Ghostscript.
 * Nothing is kept on the server — the input and output live in a per-job temp
 * folder that is removed as soon as the response is built.
 */

export type Quality = 'small' | 'standard' | 'high';

export const QUALITY_PRESETS: Record<Quality, { dpi: number; jpegQ: number; label: string }> = {
  small:    { dpi: 100, jpegQ: 60, label: 'Small (100 dpi)' },     // team default
  standard: { dpi: 150, jpegQ: 70, label: 'Standard (150 dpi)' },
  high:     { dpi: 300, jpegQ: 80, label: 'High (300 dpi)' },
};

/** A4 in PostScript points. */
const A4 = { w: 595, h: 842 };
/** Pages whose long side exceeds A4 by more than this factor are treated as oversized phone scans. */
const OVERSIZE_FACTOR = 1.3;

export const MAX_UPLOAD_BYTES = 200 * 1024 * 1024;
const DAILY_LIMIT_PER_USER = 20;
const MAX_CONCURRENT_JOBS = 2;
const GS_TIMEOUT_MS = 5 * 60 * 1000;

export interface CompressResult {
  outputPath: string;
  workDir: string;
  originalBytes: number;
  compressedBytes: number;
  pages: number | null;
  resizedToA4: boolean;
  keptOriginal: boolean; // true when compression would not make the file smaller
}

export interface PageInfo {
  pages: number | null;
  firstPage: { w: number; h: number } | null;
  encrypted: boolean;
}

/** Parse the output of `gs -dPDFINFO`. Exported for tests. */
export function parsePdfInfo(out: string): PageInfo {
  const pagesMatch = out.match(/File has (\d+) pages?/i);
  const boxMatch = out.match(/Page 1 MediaBox:\s*\[\s*([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s*\](?:\s*Rotate\s*=\s*(-?\d+))?/i);
  let firstPage: PageInfo['firstPage'] = null;
  if (boxMatch) {
    let w = Math.abs(parseFloat(boxMatch[3]) - parseFloat(boxMatch[1]));
    let h = Math.abs(parseFloat(boxMatch[4]) - parseFloat(boxMatch[2]));
    const rotate = boxMatch[5] ? Math.abs(parseInt(boxMatch[5], 10)) % 180 : 0;
    if (rotate === 90) [w, h] = [h, w];
    firstPage = { w, h };
  }
  return {
    pages: pagesMatch ? parseInt(pagesMatch[1], 10) : null,
    firstPage,
    encrypted: /password|encrypt/i.test(out) && !pagesMatch,
  };
}

/** Decide whether to fit pages onto A4 (and which orientation). Exported for tests. */
export function targetPage(firstPage: PageInfo['firstPage']): { w: number; h: number } | null {
  if (!firstPage) return null;
  const longSide = Math.max(firstPage.w, firstPage.h);
  if (longSide <= A4.h * OVERSIZE_FACTOR) return null; // normal size: keep as is
  return firstPage.w > firstPage.h ? { w: A4.h, h: A4.w } : { ...A4 };
}

/** Ghostscript arguments for a compression run. Exported for tests. */
export function buildGsArgs(input: string, output: string, quality: Quality, fit: { w: number; h: number } | null): string[] {
  const { dpi, jpegQ } = QUALITY_PRESETS[quality];
  const args = [
    '-q', '-dSAFER', '-dBATCH', '-dNOPAUSE',
    '-sDEVICE=pdfwrite', '-dCompatibilityLevel=1.5',
    '-dDetectDuplicateImages=true',
    '-dDownsampleColorImages=true', '-dColorImageDownsampleType=/Bicubic',
    `-dColorImageResolution=${dpi}`, '-dColorImageDownsampleThreshold=1.0',
    '-dDownsampleGrayImages=true', '-dGrayImageDownsampleType=/Bicubic',
    `-dGrayImageResolution=${dpi}`, '-dGrayImageDownsampleThreshold=1.0',
    '-dAutoFilterColorImages=false', '-dColorImageFilter=/DCTEncode',
    '-dAutoFilterGrayImages=false', '-dGrayImageFilter=/DCTEncode',
    `-dJPEGQ=${jpegQ}`,
  ];
  if (fit) {
    args.push(`-dDEVICEWIDTHPOINTS=${fit.w}`, `-dDEVICEHEIGHTPOINTS=${fit.h}`, '-dFIXEDMEDIA', '-dPDFFitPage');
  }
  args.push(`-sOutputFile=${output}`, input);
  return args;
}

@Injectable()
export class PdfCompressService {
  private readonly logger = new Logger('PdfCompressor');
  private readonly gsBin = process.env.GHOSTSCRIPT_PATH ?? 'gs';
  private running = 0;
  private readonly busyUsers = new Set<string>();
  private readonly usage = new Map<string, { day: string; count: number }>();

  /** Per-user guard: one job at a time and a daily cap (per server instance). */
  acquire(userId: string) {
    const today = new Date().toISOString().slice(0, 10);
    const u = this.usage.get(userId);
    if (u && u.day === today && u.count >= DAILY_LIMIT_PER_USER) {
      throw new BadRequestException(`Daily limit reached (${DAILY_LIMIT_PER_USER} files). Please try again tomorrow.`);
    }
    if (this.busyUsers.has(userId)) {
      throw new BadRequestException('You already have a file being compressed. Please wait for it to finish.');
    }
    if (this.running >= MAX_CONCURRENT_JOBS) {
      throw new ServiceUnavailableException('The compressor is busy. Please try again in a minute.');
    }
    this.busyUsers.add(userId);
    this.running++;
    this.usage.set(userId, { day: today, count: (u && u.day === today ? u.count : 0) + 1 });
  }

  release(userId: string) {
    this.busyUsers.delete(userId);
    this.running = Math.max(0, this.running - 1);
  }

  async compress(uploadedPath: string, quality: Quality): Promise<CompressResult> {
    const workDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cst-pdf-'));
    const input = path.join(workDir, 'input.pdf');
    const output = path.join(workDir, `${randomUUID()}.pdf`);
    try {
      await fs.rename(uploadedPath, input).catch(async () => {
        await fs.copyFile(uploadedPath, input);
        await fs.rm(uploadedPath, { force: true });
      });

      // Must really be a PDF, not just named .pdf
      const fh = await fs.open(input, 'r');
      const head = Buffer.alloc(5);
      await fh.read(head, 0, 5, 0);
      await fh.close();
      if (head.toString('latin1') !== '%PDF-') {
        throw new BadRequestException('This file is not a valid PDF.');
      }

      const originalBytes = (await fs.stat(input)).size;
      const info = await this.pdfInfo(input);
      if (info.encrypted) {
        throw new UnprocessableEntityException('This PDF is password-protected. Remove the password first, then try again.');
      }
      const fit = targetPage(info.firstPage);

      try {
        await run(this.gsBin, buildGsArgs(input, output, quality, fit), { timeout: GS_TIMEOUT_MS, maxBuffer: 10 * 1024 * 1024 });
      } catch (err: any) {
        if (err?.code === 'ENOENT') {
          this.logger.error(`Ghostscript not found at "${this.gsBin}". Install it or set GHOSTSCRIPT_PATH.`);
          throw new ServiceUnavailableException('The PDF compressor is not available on this server.');
        }
        this.logger.warn(`Ghostscript failed: ${String(err?.stderr || err?.message).slice(0, 500)}`);
        throw new UnprocessableEntityException('This PDF could not be compressed. It may be damaged or password-protected.');
      }

      const compressedBytes = (await fs.stat(output)).size;
      const keptOriginal = compressedBytes >= originalBytes;
      return {
        outputPath: keptOriginal ? input : output,
        workDir,
        originalBytes,
        compressedBytes: keptOriginal ? originalBytes : compressedBytes,
        pages: info.pages,
        resizedToA4: !!fit && !keptOriginal,
        keptOriginal,
      };
    } catch (e) {
      await this.cleanup(workDir);
      throw e;
    }
  }

  async cleanup(workDir: string) {
    await fs.rm(workDir, { recursive: true, force: true }).catch(() => undefined);
  }

  logJob(user: { id: string; email?: string }, fileName: string, quality: Quality, r: CompressResult, ms: number) {
    // Metadata only — never the file contents.
    this.logger.log(JSON.stringify({
      event: 'pdf_compress', userId: user.id, email: user.email, fileName, quality,
      pages: r.pages, originalBytes: r.originalBytes, compressedBytes: r.compressedBytes,
      resizedToA4: r.resizedToA4, keptOriginal: r.keptOriginal, durationMs: ms,
    }));
  }

  private async pdfInfo(input: string): Promise<PageInfo> {
    try {
      const { stdout, stderr } = await run(
        this.gsBin,
        // -dBATCH matters: without it gs drops into its interactive prompt and waits on stdin.
        ['-q', '-dNODISPLAY', '-dSAFER', '-dBATCH', '-dNOPAUSE', '-dPDFINFO', '-dLastPage=1', input],
        { timeout: 60_000, maxBuffer: 10 * 1024 * 1024 },
      );
      return parsePdfInfo(`${stdout}\n${stderr}`);
    } catch (err: any) {
      if (err?.code === 'ENOENT') {
        this.logger.error(`Ghostscript not found at "${this.gsBin}". Install it or set GHOSTSCRIPT_PATH.`);
        throw new ServiceUnavailableException('The PDF compressor is not available on this server.');
      }
      const out = `${err?.stdout ?? ''}\n${err?.stderr ?? ''}`;
      const parsed = parsePdfInfo(out);
      if (/password/i.test(out)) return { ...parsed, encrypted: true };
      return parsed; // unknown size: compress without resizing
    }
  }
}
