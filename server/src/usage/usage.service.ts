import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UsageKind } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreditsService } from '../billing/credits.service';
import { PricingService } from '../billing/pricing.service';
import { AiUsageEntry, sumUsage, toCredits } from '../billing/pricing';
import { estimateCost, estimateTokens, Prices, pricesFromEnv } from './cost';
import { SettingsService } from './settings.service';

export function startOfUtcDay(now: Date): Date {
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
}

@Injectable()
export class UsageService {
  private readonly logger = new Logger(UsageService.name);
  private readonly prices: Prices;

  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly pricing: PricingService,
    private readonly credits: CreditsService,
    config: ConfigService,
  ) {
    this.prices = pricesFromEnv((k) => config.get<string>(k));
  }

  /**
   * Throws 402 when credits are on and the account is empty, and 429 when the learner or the whole
   * service is over today's limits. If the usage tables themselves can't be read, the tutor stays
   * available rather than locking every child out.
   */
  async checkAllowed(
    who: { userId: string | null; studentId: string | null },
    kind: UsageKind,
    now = new Date(),
  ) {
    const { studentId } = who;
    try {
      const userId = who.userId ?? (await this.ownerOf(studentId));
      if (userId) await this.credits.requireCredits(userId);
      const limits = await this.settings.limits();
      const since = startOfUtcDay(now);

      if (
        studentId &&
        limits.dailyQuestionLimit > 0 &&
        (kind === 'ASK' || kind === 'ASK_IMAGE')
      ) {
        const asked = await this.prisma.usageLog.count({
          where: {
            studentId,
            ok: true,
            kind: { in: ['ASK', 'ASK_IMAGE'] },
            createdAt: { gte: since },
          },
        });
        if (asked >= limits.dailyQuestionLimit) {
          throw new HttpException(
            "You've asked a lot of questions today. Great work! Come back tomorrow for more.",
            HttpStatus.TOO_MANY_REQUESTS,
          );
        }
      }

      if (studentId && limits.dailyMarkingLimit > 0 && kind === 'GRADE') {
        const marked = await this.prisma.usageLog.count({
          where: {
            studentId,
            ok: true,
            kind: 'GRADE',
            createdAt: { gte: since },
          },
        });
        if (marked >= limits.dailyMarkingLimit) {
          throw new HttpException(
            'Marking limit reached for today.',
            HttpStatus.TOO_MANY_REQUESTS,
          );
        }
      }

      if (limits.dailyCostCapUsd > 0) {
        const spent = await this.prisma.usageLog.aggregate({
          where: { createdAt: { gte: since } },
          _sum: { costUsd: true },
        });
        if ((spent._sum.costUsd ?? 0) >= limits.dailyCostCapUsd) {
          throw new HttpException(
            'The tutor is taking a short rest. Please try again tomorrow.',
            HttpStatus.TOO_MANY_REQUESTS,
          );
        }
      }
    } catch (e) {
      if (e instanceof HttpException) throw e;
      this.logger.warn(`Could not check usage limits: ${String(e)}`);
    }
  }

  /**
   * Record an AI call, price it from the model table and, when credits are on, charge the account.
   * Never throws: losing a log line must not fail a child's question.
   */
  async log(entry: {
    userId?: string | null;
    studentId: string | null;
    kind: UsageKind;
    subject?: string;
    inputChars: number;
    outputChars: number;
    /** what the AI service reported using; absent means estimate from sizes */
    usage?: AiUsageEntry[];
    ok: boolean;
    durationMs: number;
  }): Promise<{ credits: number; balance: number | null }> {
    try {
      const { usage, userId: given, ...rest } = entry;
      const userId = given ?? (await this.ownerOf(entry.studentId));
      const billing = await this.settings.billing();

      let model: string | null = null;
      let tokens = { input: 0, output: 0, cached: 0, estimated: false };
      let costUsd = 0;
      let breakdown: object[] | undefined;
      if (entry.ok) {
        if (usage?.length) {
          const lines = await this.pricing.price(usage);
          tokens = sumUsage(usage);
          costUsd = lines.reduce((t, l) => t + l.usd, 0);
          // The costliest call names the request; the rest are in the breakdown.
          model = [...lines].sort((a, b) => b.usd - a.usd)[0].model;
          breakdown = lines;
        } else {
          const t = estimateTokens(
            entry.kind,
            entry.inputChars,
            entry.outputChars,
          );
          tokens = {
            input: t.input,
            output: t.output,
            cached: 0,
            estimated: true,
          };
          costUsd = estimateCost(
            entry.kind,
            entry.inputChars,
            entry.outputChars,
            this.prices,
          );
        }
      }
      const credits = toCredits(costUsd, billing.creditsPerUsd);

      const charge = billing.creditsEnforced === 1 && !!userId && credits > 0;
      const balance = await this.prisma.$transaction(async (tx) => {
        const row = await tx.usageLog.create({
          data: {
            ...rest,
            userId,
            model,
            inputTokens: tokens.input,
            outputTokens: tokens.output,
            cachedTokens: tokens.cached,
            estimated: tokens.estimated,
            breakdown: breakdown,
            costUsd,
            credits,
          },
        });
        if (!charge) return null;
        return this.credits.apply(
          userId,
          -credits,
          'USAGE',
          { usageLogId: row.id },
          tx,
        );
      });
      return { credits, balance };
    } catch (e) {
      this.logger.warn(`Could not record usage: ${String(e)}`);
      return { credits: 0, balance: null };
    }
  }

  /** The account a learner belongs to. */
  private async ownerOf(studentId: string | null): Promise<string | null> {
    if (!studentId) return null;
    const s = await this.prisma.student.findUnique({
      where: { id: studentId },
      select: { userId: true },
    });
    return s?.userId ?? null;
  }
}
