import {
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UsageKind } from '@prisma/client';
import {
  RecordedProgress,
  ProgressService,
} from '../progress/progress.service';
import { AiUsageEntry, parseAiUsage } from '../billing/pricing';
import { UsageService } from '../usage/usage.service';
import { ConversationsService } from './conversations.service';
import { AskDto } from './dto/ask.dto';
import { AskImageDto } from './dto/ask-image.dto';

export interface AskResponse {
  answer: string;
  citations: Array<{
    indicator_code: string;
    strand: string;
    substrand: string;
    images: string[];
  }>;
}

/** What a request cost the account, and what is left. `balance` only moves when credits are on. */
export interface CreditsInfo {
  used: number;
  balance: number | null;
}

/** An answer, plus what it earned the learner when the app said who was asking. */
export type TrackedAskResponse = AskResponse & {
  progress?: RecordedProgress;
  credits?: CreditsInfo;
  /** The saved conversation this exchange belongs to (when the app said who was asking). */
  conversationId?: string;
};

export interface TopicsResponse {
  grade: string;
  subject: string;
  strands: Array<{
    name: string;
    topics: Array<{ name: string; lessons: number }>;
  }>;
}

@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);
  private readonly baseUrl: string;

  constructor(
    config: ConfigService,
    private readonly progress: ProgressService,
    private readonly usage: UsageService,
    private readonly conversations: ConversationsService,
  ) {
    this.baseUrl = config.get('AI_SERVICE_URL', 'http://localhost:8000');
  }

  /**
   * Run one AI call with the bookkeeping around it: the learner must be the caller's own, credits
   * and the daily limits must allow it, and the call is logged, priced and charged either way.
   * `run` returns the AI service's usage report alongside its result.
   */
  private async tracked<T>(
    userId: string,
    studentId: string | undefined,
    kind: UsageKind,
    subject: string | undefined,
    inputChars: number,
    outputChars: (result: T) => number,
    run: () => Promise<{ result: T; usage: AiUsageEntry[] }>,
  ): Promise<{
    result: T;
    studentId: string | null;
    credits: CreditsInfo;
  }> {
    const owned = studentId
      ? await this.progress.requireOwned(userId, studentId)
      : null;
    await this.usage.checkAllowed({ userId, studentId: owned }, kind);
    const started = Date.now();
    const entry = { userId, studentId: owned, kind, subject, inputChars };
    try {
      const { result, usage } = await run();
      const spent = await this.usage.log({
        ...entry,
        outputChars: outputChars(result),
        usage,
        ok: true,
        durationMs: Date.now() - started,
      });
      return {
        result,
        studentId: owned,
        credits: { used: spent.credits, balance: spent.balance },
      };
    } catch (e) {
      await this.usage.log({
        ...entry,
        outputChars: 0,
        ok: false,
        durationMs: Date.now() - started,
      });
      throw e;
    }
  }

  async ask(userId: string, dto: AskDto): Promise<TrackedAskResponse> {
    const history =
      dto.history ??
      (dto.studentId && dto.conversationId
        ? await this.savedContext(userId, dto.studentId, dto.conversationId)
        : []);
    const inputChars =
      dto.question.length + history.reduce((n, t) => n + t.content.length, 0);
    const { result, studentId, credits } = await this.tracked(
      userId,
      dto.studentId,
      'ASK',
      dto.subject,
      inputChars,
      (r) => r.answer.length,
      () => this.askAi(dto, history),
    );
    if (!studentId) return { ...result, credits };
    const conversationId = await this.save(studentId, {
      conversationId: dto.conversationId,
      subject: dto.subject ?? 'General',
      grade: dto.grade,
      topic: dto.topic,
      question: dto.question,
      result,
    });
    return {
      ...result,
      credits,
      conversationId,
      progress: await this.progress.record(studentId, {
        kind: dto.via === 'voice' ? 'VOICE' : 'QUESTION',
        subject: dto.subject ?? 'General',
        topic: dto.topic,
      }),
    };
  }

  /** Earlier turns of a saved conversation, when the app did not send its own. */
  private async savedContext(
    userId: string,
    studentId: string,
    conversationId: string,
  ) {
    const owned = await this.progress.requireOwned(userId, studentId);
    return this.conversations.context(owned, conversationId);
  }

  /** Keep the exchange. A failure here must never lose the learner the answer they waited for. */
  private async save(
    studentId: string,
    input: {
      conversationId?: string;
      subject: string;
      grade?: string;
      topic?: string;
      question: string;
      hasImage?: boolean;
      result: AskResponse;
    },
  ): Promise<string | undefined> {
    try {
      return await this.conversations.saveExchange(studentId, {
        ...input,
        answer: input.result.answer,
        citations: input.result.citations,
      });
    } catch (e) {
      this.logger.warn(`Could not save the conversation: ${String(e)}`);
      return undefined;
    }
  }

  private async askAi(
    dto: AskDto,
    history: Array<{ role: string; content: string }>,
  ) {
    const res = await fetch(`${this.baseUrl}/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        question: dto.question,
        grade: dto.grade,
        subject: dto.subject,
        top_k: dto.topK ?? 3,
        history,
      }),
    });
    return this.handle(res);
  }

  async askImage(
    userId: string,
    dto: AskImageDto,
    file: Express.Multer.File,
  ): Promise<TrackedAskResponse> {
    let history = dto.history;
    if (!history && dto.studentId && dto.conversationId) {
      const turns = await this.savedContext(
        userId,
        dto.studentId,
        dto.conversationId,
      );
      if (turns.length) history = JSON.stringify(turns);
    }
    const { result, studentId, credits } = await this.tracked(
      userId,
      dto.studentId,
      'ASK_IMAGE',
      dto.subject,
      (history ?? '').length + 300,
      (r) => r.answer.length,
      () => this.askImageAi(dto, file, history),
    );
    if (!studentId) return { ...result, credits };
    const conversationId = await this.save(studentId, {
      conversationId: dto.conversationId,
      subject: dto.subject ?? 'General',
      grade: dto.grade,
      topic: dto.topic,
      question: '',
      hasImage: true,
      result,
    });
    return {
      ...result,
      credits,
      conversationId,
      progress: await this.progress.record(studentId, {
        kind: 'PHOTO',
        subject: dto.subject ?? 'General',
        topic: dto.topic,
      }),
    };
  }

  private async askImageAi(
    dto: AskImageDto,
    file: Express.Multer.File,
    history?: string,
  ) {
    const form = new FormData();
    form.append(
      'image',
      new Blob([new Uint8Array(file.buffer)], { type: file.mimetype }),
      file.originalname,
    );
    if (dto.grade) form.append('grade', dto.grade);
    if (dto.subject) form.append('subject', dto.subject);
    form.append('top_k', String(dto.topK ?? 3));
    if (history) form.append('history', history);

    const res = await fetch(`${this.baseUrl}/ask-image`, {
      method: 'POST',
      body: form,
    });
    return this.handle(res);
  }

  async transcribe(
    userId: string,
    studentId: string | undefined,
    file: Express.Multer.File,
  ): Promise<{ text: string }> {
    const { result } = await this.tracked(
      userId,
      studentId,
      'TRANSCRIBE',
      undefined,
      0,
      () => 0,
      () => this.transcribeAi(file),
    );
    return result;
  }

  private async transcribeAi(file: Express.Multer.File) {
    const form = new FormData();
    form.append(
      'audio',
      new Blob([new Uint8Array(file.buffer)], { type: file.mimetype }),
      file.originalname,
    );
    const res = await fetch(`${this.baseUrl}/transcribe-audio`, {
      method: 'POST',
      body: form,
    });
    if (!res.ok) await this.fail(res);
    const body = (await res.json()) as { text: string; usage?: unknown };
    return {
      result: { text: body.text },
      usage: parseAiUsage(body.usage),
    };
  }

  async speak(
    userId: string,
    studentId: string | undefined,
    text: string,
  ): Promise<{ audio: Buffer; mimeType: string }> {
    const { result } = await this.tracked(
      userId,
      studentId,
      'SPEAK',
      undefined,
      text.length,
      () => 0,
      () => this.speakAi(text),
    );
    return result;
  }

  private async speakAi(text: string) {
    const res = await fetch(`${this.baseUrl}/speak`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });
    if (!res.ok) await this.fail(res);
    let usage: AiUsageEntry[] = [];
    try {
      usage = parseAiUsage(JSON.parse(res.headers.get('x-usage') ?? '[]'));
    } catch {
      // no usage header: the call is estimated from the text length
    }
    return {
      result: {
        audio: Buffer.from(await res.arrayBuffer()),
        mimeType: res.headers.get('content-type') ?? 'audio/wav',
      },
      usage,
    };
  }

  /** Strands and topics for a grade and subject, or null if the curriculum has none. */
  async topics(grade: string, subject: string): Promise<TopicsResponse | null> {
    const params = new URLSearchParams({ grade, subject });
    const res = await fetch(`${this.baseUrl}/topics?${params.toString()}`);
    if (res.status === 404) return null;
    if (!res.ok) {
      throw new InternalServerErrorException(
        `AI service error (${res.status}): ${await res.text()}`,
      );
    }
    return res.json() as Promise<TopicsResponse>;
  }

  /** An AI answer without its usage report, which goes to billing rather than to the app. */
  private async handle(res: Response) {
    if (!res.ok) await this.fail(res);
    const { usage, ...answer } = (await res.json()) as AskResponse & {
      usage?: unknown;
    };
    return { result: answer, usage: parseAiUsage(usage) };
  }

  private async fail(res: Response): Promise<never> {
    throw new InternalServerErrorException(
      `AI service error (${res.status}): ${await res.text()}`,
    );
  }
}
