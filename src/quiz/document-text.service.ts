import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as mammoth from 'mammoth';
import pdfParse from 'pdf-parse';
import WordExtractor from 'word-extractor';

@Injectable()
export class DocumentTextService {
  private readonly maxBytes: number;

  constructor(config: ConfigService) {
    this.maxBytes = Math.max(1, Number(config.get('MAX_UPLOAD_MB') ?? 15)) * 1024 * 1024;
  }

  async extract(filename: string, buffer: Buffer): Promise<string> {
    if (!buffer.length || buffer.length > this.maxBytes) {
      throw new BadRequestException(`Fayl bo‘sh yoki hajmi ${Math.round(this.maxBytes / 1024 / 1024)} MB limitdan katta.`);
    }

    const extension = filename.split('.').pop()?.toLowerCase();
    let text: string;
    try {
      switch (extension) {
        case 'pdf':
          text = (await pdfParse(buffer)).text;
          break;
        case 'docx':
          text = (await mammoth.extractRawText({ buffer })).value;
          break;
        case 'doc':
          text = await this.extractLegacyDoc(buffer);
          break;
        case 'txt':
        case 'md':
        case 'csv':
          text = buffer.toString('utf8');
          break;
        case 'html':
        case 'htm':
          text = buffer.toString('utf8').replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ');
          break;
        default:
          throw new BadRequestException('Bu format qo‘llanmaydi. PDF, DOC, DOCX, TXT, MD, CSV yoki HTML yuboring.');
      }
    } catch (error) {
      if (error instanceof BadRequestException) throw error;
      throw new BadRequestException('Fayldan matnni o‘qib bo‘lmadi. Fayl buzilmaganini tekshiring.');
    }
console.log(this.extract);

    const normalized = text.replace(/\u0000/g, '').replace(/\s+/g, ' ').trim();
    if (normalized.length < 80) {
      throw new BadRequestException('Faylda test tuzish uchun yetarli matn topilmadi.');
    }
    return normalized.slice(0, 40_000);
  }

  private async extractLegacyDoc(buffer: Buffer): Promise<string> {
    const directory = await mkdtemp(join(tmpdir(), 'quiz-doc-'));
    const path = join(directory, 'upload.doc');
    try {
      await writeFile(path, buffer);
      const extractor = new WordExtractor();
      const document = await extractor.extract(path);
      return document.getBody();
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  }
}
