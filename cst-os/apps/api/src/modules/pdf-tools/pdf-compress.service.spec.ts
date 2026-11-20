import { buildGsArgs, parsePdfInfo, targetPage } from './pdf-compress.service';

describe('PDF compressor helpers', () => {
  const iphoneScan = `        File has 18 pages\n\nProducer: iOS Version 26.6.1 Quartz PDFContext\n\nPage 1 MediaBox: [0 0 1977.535034 3247.632080]    Rotate = 0 \n`;

  it('reads page count and first page size', () => {
    const info = parsePdfInfo(iphoneScan);
    expect(info.pages).toBe(18);
    expect(info.firstPage).toEqual({ w: 1977.535034, h: 3247.63208 });
    expect(info.encrypted).toBe(false);
  });

  it('swaps width/height for rotated pages', () => {
    const info = parsePdfInfo('File has 1 page\nPage 1 MediaBox: [0 0 595 842] Rotate = 90');
    expect(info.firstPage).toEqual({ w: 842, h: 595 });
  });

  it('fits oversized portrait scans to A4 portrait', () => {
    expect(targetPage({ w: 1977, h: 3247 })).toEqual({ w: 595, h: 842 });
  });

  it('fits oversized landscape scans to A4 landscape', () => {
    expect(targetPage({ w: 3247, h: 1977 })).toEqual({ w: 842, h: 595 });
  });

  it('keeps normal page sizes (A4, Letter, Legal)', () => {
    expect(targetPage({ w: 595, h: 842 })).toBeNull();
    expect(targetPage({ w: 612, h: 792 })).toBeNull();
    expect(targetPage({ w: 612, h: 1008 })).toBeNull();
    expect(targetPage(null)).toBeNull();
  });

  it('builds safe Ghostscript arguments', () => {
    const args = buildGsArgs('/in.pdf', '/out.pdf', 'small', { w: 595, h: 842 });
    expect(args).toContain('-dSAFER');
    expect(args).toContain('-dColorImageResolution=100');
    expect(args).toContain('-dPDFFitPage');
    expect(args[args.length - 1]).toBe('/in.pdf');
    expect(buildGsArgs('/in.pdf', '/out.pdf', 'standard', null)).not.toContain('-dPDFFitPage');
  });
});
