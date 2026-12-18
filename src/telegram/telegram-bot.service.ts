import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Bot, InlineKeyboard } from 'grammy';
import { randomUUID } from 'node:crypto';
import { DocumentTextService } from '../quiz/document-text.service';
import { QuizGeneratorService } from '../quiz/quiz-generator.service';
import { GeneratedQuiz } from '../quiz/quiz.types';
import { UsageService } from '../quiz/usage.service';

interface QuizSession {
  quiz: GeneratedQuiz;
  index: number;
  score: number;
  identity: string;
  ownerId?: number;
}

@Injectable()
export class TelegramBotService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TelegramBotService.name);
  private readonly bot?: Bot;
  private readonly token?: string;
  private readonly maxUploadBytes: number;
  private readonly adminIds: Set<number>;
  private readonly quizzes = new Map<string, QuizSession>();

  constructor(
    config: ConfigService,
    private readonly documents: DocumentTextService,
    private readonly generator: QuizGeneratorService,
    private readonly usage: UsageService,
  ) {
    this.token = config.get<string>('BOT_TOKEN')?.trim();
    this.maxUploadBytes = Math.max(1, Number(config.get('MAX_UPLOAD_MB') ?? 15)) * 1024 * 1024;
    this.adminIds = new Set(
      (config.get<string>('ADMIN_IDS') ?? '')
        .split(',')
        .map((id) => Number(id.trim()))
        .filter((id) => Number.isSafeInteger(id) && id > 0),
    );
    if (this.token) this.bot = new Bot(this.token);
  }

  onModuleInit(): void {
    if (!this.bot || !this.token) {
      this.logger.warn('BOT_TOKEN is empty; Telegram polling is disabled. Set it in .env to start the bot.');
      return;
    }

    this.bot.command('start', async (ctx) => {
      if (ctx.from) this.usage.trackUser(ctx.from);
      const identity = this.identity(ctx.from?.id, ctx.chat.id);
      await ctx.reply(
        `Salom! PDF, DOC, DOCX, TXT, MD, CSV yoki HTML fayl yuboring — undan test tuzaman.\n\nBepul urinishlar qoldi: ${this.usage.remaining(identity)}. Hozircha har foydalanuvchiga bitta bepul quiz beriladi.`,
      );
    });

    this.bot.command('myid', async (ctx) => {
      if (ctx.chat.type !== 'private' || !ctx.from) return;
      await ctx.reply(`Telegram ID: ${ctx.from.id}\nAdmin bo‘lish uchun shu raqamni serverdagi .env faylining ADMIN_IDS qiymatiga qo‘shing.`);
    });

    this.bot.command('admin', async (ctx) => {
      if (ctx.chat.type !== 'private' || !this.isAdmin(ctx.from?.id)) return;
      await ctx.reply('Admin buyruqlari:\n/users — botdan foydalangan foydalanuvchilar ro‘yxati');
    });

    this.bot.command('users', async (ctx) => {
      // Never send personal user data to group/channel chats.
      if (ctx.chat.type !== 'private' || !this.isAdmin(ctx.from?.id)) return;
      const users = this.usage.listUsers();
      if (users.length === 0) {
        await ctx.reply('Hozircha ro‘yxatga olingan foydalanuvchi yo‘q. Foydalanuvchilar /start yuborgandan so‘ng ro‘yxatda ko‘rinadi.');
        return;
      }

      const lines = users.map((user, index) => {
        const name = [user.firstName, user.lastName].filter(Boolean).join(' ').replace(/\s+/g, ' ');
        const username = user.username ? ` (@${user.username})` : '';
        return `${index + 1}. ${name}${username}\nID: ${user.id} | Quiz: ${user.quizCount} | Faol: ${user.lastSeenAt.toLocaleString('uz-UZ')}`;
      });
      let chunk = `Foydalanuvchilar: ${users.length}\n\n`;
      for (const line of lines) {
        if (chunk.length + line.length + 2 > 3500) {
          await ctx.reply(chunk);
          chunk = '';
        }
        chunk += `${line}\n\n`;
      }
      if (chunk) await ctx.reply(chunk);
    });

    this.bot.on('message:document', async (ctx) => this.handleDocument(ctx));
    this.bot.on('channel_post:document', async (ctx) => this.handleDocument(ctx));
    this.bot.on('callback_query:data', async (ctx) => this.handleAnswer(ctx));
    this.bot.catch((error) => this.logger.error('Telegram update failed', error));
    void this.bot.start({ onStart: () => this.logger.log('Telegram bot polling started') }).catch((error: unknown) => {
      this.logger.error('Could not start Telegram bot. Check BOT_TOKEN and network configuration.', error);
    });
  }

  async onModuleDestroy(): Promise<void> {
    await this.bot?.stop();
  }

  private async handleDocument(ctx: any): Promise<void> {
    const document = ctx.msg.document;
    if (ctx.from) this.usage.trackUser(ctx.from);
    const identity = this.identity(ctx.from?.id, ctx.chat.id);
    if (!this.usage.canCreate(identity)) {
      await ctx.reply('Siz bepul quiz limitingizdan foydalandingiz. Davom etish uchun Premium obunani faollashtiring. (To‘lov ulanishi hali sozlanmagan.)');
      return;
    }
    if (document.file_size && document.file_size > this.maxUploadBytes) {
      await ctx.reply(`Fayl hajmi ${Math.round(this.maxUploadBytes / 1024 / 1024)} MB limitdan katta.`);
      return;
    }

    await ctx.reply('Faylni o‘qib, test tayyorlayapman. Biroz kuting...');
    try {
      const file = await ctx.api.getFile(document.file_id);
      if (!file.file_path) throw new Error('Telegram file path is missing');
      const response = await fetch(`https://api.telegram.org/file/bot${this.token}/${file.file_path}`);
      if (!response.ok) throw new Error(`Telegram download returned ${response.status}`);
      const bytes = Buffer.from(await response.arrayBuffer());
      if (bytes.length > this.maxUploadBytes) throw new Error(`Fayl hajmi ${Math.round(this.maxUploadBytes / 1024 / 1024)} MB limitdan katta.`);

      const text = await this.documents.extract(document.file_name ?? 'upload', bytes);
      const quiz = await this.generator.createQuiz(text);
      this.usage.recordCreated(identity);
      const id = randomUUID().slice(0, 8);
      this.quizzes.set(id, { quiz, index: 0, score: 0, identity, ownerId: ctx.from?.id });
      await ctx.reply(this.questionText(quiz, 0), {
        reply_markup: this.keyboard(id, 0, quiz),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Noma’lum xatolik';
      await ctx.reply(`Faylni qayta ishlay olmadim: ${message}`);
    }
  }

  private async handleAnswer(ctx: any): Promise<void> {
    const [prefix, id, questionIndexRaw, choiceIndexRaw] = ctx.callbackQuery.data.split('|');
    const session = this.quizzes.get(id);
    const questionIndex = Number(questionIndexRaw);
    const choiceIndex = Number(choiceIndexRaw);
    if (prefix !== 'quiz' || !session || session.index !== questionIndex) {
      await ctx.answerCallbackQuery({ text: 'Bu test yakunlangan yoki eskirgan.' });
      return;
    }
    if (session.ownerId && ctx.from.id !== session.ownerId) {
      await ctx.answerCallbackQuery({ text: 'Bu testni faqat uni boshlagan foydalanuvchi yecha oladi.' });
      return;
    }

    const question = session.quiz.questions[session.index];
    if (!question || choiceIndex < 0 || choiceIndex >= question.choices.length) {
      await ctx.answerCallbackQuery({ text: 'Javob topilmadi.' });
      return;
    }
    const correct = choiceIndex === question.answerIndex;
    if (correct) session.score += 1;
    await ctx.answerCallbackQuery({ text: correct ? 'To‘g‘ri!' : 'Noto‘g‘ri' });
    session.index += 1;

    if (session.index >= session.quiz.questions.length) {
      this.quizzes.delete(id);
      await ctx.editMessageText(
        `✅ Test yakunlandi!\nNatija: ${session.score}/${session.quiz.questions.length}\n\nYana test yaratish uchun yangi hujjat yuboring. Bepul urinish tugagach Premium kerak bo‘ladi.`,
      );
      return;
    }

    await ctx.editMessageText(this.questionText(session.quiz, session.index), {
      reply_markup: this.keyboard(id, session.index, session.quiz),
    });
  }

  private keyboard(id: string, index: number, quiz: GeneratedQuiz): InlineKeyboard {
    const keyboard = new InlineKeyboard();
    for (const [choiceIndex, choice] of quiz.questions[index].choices.entries()) {
      keyboard.text(choice.slice(0, 60), `quiz|${id}|${index}|${choiceIndex}`).row();
    }
    return keyboard;
  }

  private questionText(quiz: GeneratedQuiz, index: number): string {
    const question = quiz.questions[index];
    return `${quiz.title}\n\nSavol ${index + 1}/${quiz.questions.length}\n${question.question}`;
  }

  private identity(userId: number | undefined, chatId: number): string {
    return userId === undefined ? `chat:${chatId}` : `user:${userId}`;
  }

  private isAdmin(userId: number | undefined): boolean {
    return userId !== undefined && this.adminIds.has(userId);
  }
}
