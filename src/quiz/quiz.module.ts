import { Module } from '@nestjs/common';
import { DocumentTextService } from './document-text.service';
import { QuizGeneratorService } from './quiz-generator.service';
import { UsageService } from './usage.service';

@Module({
  providers: [DocumentTextService, QuizGeneratorService, UsageService],
  exports: [DocumentTextService, QuizGeneratorService, UsageService],
})
export class QuizModule {}
