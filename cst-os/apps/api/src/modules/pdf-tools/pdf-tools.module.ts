import { Module } from '@nestjs/common';
import { PdfToolsController } from './pdf-tools.controller';
import { PdfCompressService } from './pdf-compress.service';

@Module({
  controllers: [PdfToolsController],
  providers: [PdfCompressService],
})
export class PdfToolsModule {}
