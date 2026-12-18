import { Module } from '@nestjs/common';
import { QuizModule } from '../quiz/quiz.module';
import { TelegramBotService } from './telegram-bot.service';

@Module({ imports: [QuizModule], providers: [TelegramBotService] })
export class TelegramModule {}
