import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { AiUsageEntry, parseAiUsage } from '../billing/pricing';
import { PrismaService } from '../prisma/prisma.service';
import { ProgressService } from '../progress/progress.service';
import { UsageService } from '../usage/usage.service';
import {
  CHALLENGE_QUESTIONS,
  CHALLENGE_RESUME_MS,
  ChallengeQuestion,
  challengeXp,
  parseChallenge,
  scoreChallenge,
} from './challenge-rules';

const AI_TIMEOUT_MS = 60_000;

@Injectable()
export class ChallengeService {
  private readonly logger = new Logger(ChallengeService.name);
  private readonly baseUrl: string;

  constructor(
    config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly progress: ProgressService,
    private readonly usage: UsageService,
  ) {
    this.baseUrl = config.get('AI_SERVICE_URL', 'http://localhost:8000');
  }

  /** Starts in progress, so a double tap or a reload while the questions are being written shares
   *  one request instead of paying for a second set. */
  private readonly starting = new Map<
    string,
    Promise<ReturnType<ChallengeService['view']>>
  >();

  /** Start a challenge (or pick up the one left half-done): ten questions on the learner's class. */
  start(
    userId: string,
    dto: { studentId: string; subject: string; topic?: string },
  ) {
    const key = `${userId}|${dto.studentId}|${dto.subject}|${dto.topic?.trim() ?? ''}`;
    const running = this.starting.get(key);
    if (running) return running;
    const started = this.begin(userId, dto).finally(() =>
      this.starting.delete(key),
    );
    this.starting.set(key, started);
    return started;
  }

  private async begin(
    userId: string,
    dto: { studentId: string; subject: string; topic?: string },
  ) {
    await this.progress.requireOwned(userId, dto.studentId);
    const student = await this.prisma.student.findUniqueOrThrow({
      where: { id: dto.studentId },
      select: { id: true, grade: true },
    });
    if (!student.grade) {
      throw new BadRequestException('Choose a class for this learner first.');
    }
    const topic = dto.topic?.trim() || null;

    const open = await this.prisma.challengeAttempt.findFirst({
      where: {
        studentId: student.id,
        subject: dto.subject,
        topic,
        finishedAt: null,
        startedAt: { gte: new Date(Date.now() - CHALLENGE_RESUME_MS) },
      },
      orderBy: { startedAt: 'desc' },
    });
    if (open) return this.view(open);

    await this.usage.checkAllowed(
      { userId, studentId: student.id },
      'CHALLENGE',
    );
    const questions = await this.generate(
      userId,
      student.id,
      student.grade,
      dto.subject,
      topic,
    );
    const created = await this.prisma.challengeAttempt.create({
      data: {
        studentId: student.id,
        subject: dto.subject,
        topic,
        questions: questions as unknown as Prisma.InputJsonValue,
      },
    });
    return this.view(created);
  }

  async get(userId: string, id: string) {
    return this.view(await this.own(userId, id));
  }

  /** Answer the current question. The right option is revealed only now. */
  async answer(userId: string, id: string, pick: number) {
    const attempt = await this.own(userId, id);
    if (attempt.finishedAt) {
      throw new ConflictException('This challenge is already finished.');
    }
    const questions = attempt.questions as unknown as ChallengeQuestion[];
    const picks = attempt.picks as unknown as number[];
    const index = picks.length;
    const question = questions[index];
    if (!question) throw new ConflictException('No question is waiting.');

    // Another request may have answered it already: only the first answer to a question counts.
    const next = [...picks, pick];
    const claimed = await this.prisma.challengeAttempt.updateMany({
      where: { id, finishedAt: null, picks: { equals: picks } },
      data: { picks: next },
    });
    if (claimed.count === 0) {
      throw new ConflictException('That question was already answered.');
    }

    const correct = pick === question.correct;
    const finished = next.length >= questions.length;
    return {
      index,
      correct,
      correctIndex: question.correct,
      explanation: question.explanation,
      finished,
      result: finished
        ? await this.finish(
            attempt.studentId,
            id,
            attempt.subject,
            attempt.topic,
            questions,
            next,
          )
        : null,
    };
  }

  // ---- internals ------------------------------------------------------------------------

  private async finish(
    studentId: string,
    id: string,
    subject: string,
    topic: string | null,
    questions: ChallengeQuestion[],
    picks: number[],
  ) {
    const score = scoreChallenge(questions, picks);
    const progress = await this.progress.record(studentId, {
      kind: 'QUIZ',
      subject,
      topic: topic ?? 'Tutoria Challenge',
      baseXp: challengeXp(score),
      perfect: score === questions.length,
    });
    await this.prisma.challengeAttempt.update({
      where: { id },
      data: { finishedAt: new Date(), score, xp: progress.xpGained },
    });
    return { score, total: questions.length, xp: progress.xpGained, progress };
  }

  private async own(userId: string, id: string) {
    const attempt = await this.prisma.challengeAttempt.findFirst({
      where: { id, student: { userId } },
    });
    if (!attempt) throw new NotFoundException('Challenge not found');
    return attempt;
  }

  /** What the app may see: the questions and options, plus the key for the ones already answered. */
  private view(a: {
    id: string;
    subject: string;
    topic: string | null;
    questions: unknown;
    picks: unknown;
    finishedAt: Date | null;
    score: number | null;
    xp: number;
  }) {
    const questions = a.questions as ChallengeQuestion[];
    const picks = a.picks as number[];
    return {
      id: a.id,
      subject: a.subject,
      topic: a.topic,
      total: questions.length,
      questions: questions.map((q) => ({
        question: q.question,
        options: q.options,
      })),
      review: picks.map((pick, i) => ({
        pick,
        correct: pick === questions[i].correct,
        correctIndex: questions[i].correct,
        explanation: questions[i].explanation,
      })),
      finished: !!a.finishedAt,
      score: a.score,
      xp: a.xp,
    };
  }

  /** Ask the AI service for the questions, with the usual logging and billing. */
  private async generate(
    userId: string,
    studentId: string,
    grade: string,
    subject: string,
    topic: string | null,
  ): Promise<ChallengeQuestion[]> {
    const started = Date.now();
    const entry = {
      userId,
      studentId,
      kind: 'CHALLENGE' as const,
      subject,
      inputChars: subject.length + (topic?.length ?? 0),
    };
    let usage: AiUsageEntry[] = [];
    try {
      const res = await fetch(`${this.baseUrl}/challenge`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          grade,
          subject,
          topic,
          count: CHALLENGE_QUESTIONS,
        }),
        signal: AbortSignal.timeout(AI_TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`AI service answered ${res.status}`);
      const data = (await res.json()) as {
        questions?: unknown;
        usage?: unknown;
      };
      usage = parseAiUsage(data.usage);
      const questions = parseChallenge(data.questions);
      if (!questions) throw new Error('The questions were not usable');
      await this.usage.log({
        ...entry,
        outputChars: JSON.stringify(questions).length,
        usage,
        ok: true,
        durationMs: Date.now() - started,
      });
      return questions;
    } catch (e) {
      this.logger.warn(`Could not write a challenge: ${String(e)}`);
      await this.usage.log({
        ...entry,
        outputChars: 0,
        ok: false,
        durationMs: Date.now() - started,
      });
      throw new BadGatewayException(
        'Could not make the challenge just now. Please try again.',
      );
    }
  }
}
