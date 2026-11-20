import {
  BadRequestException,
  Controller,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { createReadStream, promises as fs } from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import type { Response } from 'express';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { MAX_UPLOAD_BYTES, PdfCompressService, Quality, QUALITY_PRESETS } from './pdf-compress.service';

interface UploadedPdf {
  path: string;
  originalname: string;
  size: number;
  mimetype: string;
}

/** "Contract.pdf" -> "Contract_compressed_100dpi.pdf" (safe for a header). */
function outputName(original: string, quality: Quality): string {
  const base = path.basename(original || 'document.pdf').replace(/\.pdf$/i, '');
  const safe = base.replace(/[^\w.\- ()]+/g, '_').slice(0, 150) || 'document';
  return `${safe}_compressed_${QUALITY_PRESETS[quality].dpi}dpi.pdf`;
}

/**
 * Tools › PDF Compressor.
 * Protected by the global JWT guard, so only signed-in CST OS users
 * (Google accounts on the allowed domains) can use it.
 */
@ApiTags('Tools')
@ApiBearerAuth()
@Controller('tools/pdf')
export class PdfToolsController {
  constructor(private readonly service: PdfCompressService) {}

  @Post('compress')
  @ApiOperation({ summary: 'Compress a PDF; returns the compressed file. Nothing is stored.' })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      dest: path.join(os.tmpdir(), 'cst-pdf-uploads'),
      limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
      fileFilter: (_req, file, cb) => {
        const ok = /\.pdf$/i.test(file.originalname) || file.mimetype === 'application/pdf';
        cb(ok ? null : new BadRequestException('Only PDF files are accepted.'), ok);
      },
    }),
  )
  async compress(
    @UploadedFile() file: UploadedPdf | undefined,
    @Query('quality') qualityParam: string | undefined,
    @CurrentUser() user: { id: string; email?: string },
    @Res() res: Response,
  ) {
    if (!file) throw new BadRequestException('Please choose a PDF file to upload.');
    const quality: Quality = (qualityParam && qualityParam in QUALITY_PRESETS ? qualityParam : 'small') as Quality;

    try {
      this.service.acquire(user.id);
    } catch (e) {
      await fs.rm(file.path, { force: true }).catch(() => undefined);
      throw e;
    }

    const started = Date.now();
    try {
      const result = await this.service.compress(file.path, quality);
      this.service.logJob(user, file.originalname, quality, result, Date.now() - started);

      const name = outputName(file.originalname, quality);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Length', String(result.compressedBytes));
      res.setHeader('Content-Disposition', `attachment; filename="${name}"; filename*=UTF-8''${encodeURIComponent(name)}`);
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Original-Size', String(result.originalBytes));
      res.setHeader('X-Compressed-Size', String(result.compressedBytes));
      res.setHeader('X-Page-Count', String(result.pages ?? ''));
      res.setHeader('X-Resized-To-A4', String(result.resizedToA4));
      res.setHeader('X-Kept-Original', String(result.keptOriginal));
      res.setHeader('X-Output-Filename', encodeURIComponent(name));

      const stream = createReadStream(result.outputPath);
      const done = () => void this.service.cleanup(result.workDir);
      stream.on('close', done);
      stream.on('error', done);
      res.on('close', () => stream.destroy());
      stream.pipe(res);
    } finally {
      this.service.release(user.id);
      await fs.rm(file.path, { force: true }).catch(() => undefined);
    }
  }
}
