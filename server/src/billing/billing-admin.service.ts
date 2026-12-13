import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AiModelKind, PaymentStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { BillingSettings, SettingsService } from '../usage/settings.service';
import { CreditsService } from './credits.service';
import { PricingService } from './pricing.service';
import { TheTellerService } from './theteller.service';

const DAY_MS = 24 * 60 * 60 * 1000;

export interface ModelInput {
  provider?: string;
  model?: string;
  label?: string;
  kind?: AiModelKind;
  inputPerM?: number;
  outputPerM?: number;
  cachedPerM?: number;
  active?: boolean;
}

export interface PackInput {
  name?: string;
  usd?: number;
  bonusPercent?: number;
  active?: boolean;
  sortOrder?: number;
}

@Injectable()
export class BillingAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly credits: CreditsService,
    private readonly pricing: PricingService,
    private readonly teller: TheTellerService,
  ) {}

  /** Everything the Billing page shows. */
  async overview() {
    const since = new Date(Date.now() - 30 * DAY_MS);
    const [settings, models, packs, paid, open, credited, usage] =
      await Promise.all([
        this.settings.billing(),
        this.prisma.aiModel.findMany({
          orderBy: [{ kind: 'asc' }, { model: 'asc' }],
        }),
        this.prisma.creditPack.findMany({
          orderBy: [{ sortOrder: 'asc' }, { usd: 'asc' }],
        }),
        this.prisma.payment.aggregate({
          where: { status: 'PAID', paidAt: { gte: since } },
          _count: true,
          _sum: { usd: true, amountMinor: true },
        }),
        this.prisma.payment.count({ where: { status: 'PENDING' } }),
        this.prisma.creditLedger.aggregate({
          where: { createdAt: { gte: since }, type: { in: ['PURCHASE'] } },
          _sum: { credits: true },
        }),
        this.prisma.usageLog.aggregate({
          where: { createdAt: { gte: since }, ok: true },
          _sum: {
            costUsd: true,
            credits: true,
            inputTokens: true,
            outputTokens: true,
            cachedTokens: true,
          },
        }),
      ]);
    return {
      settings,
      payments: {
        mode: this.teller.mode,
        configured: this.teller.configured,
        returnUrl: this.teller.returnUrl,
        paidCount30: paid._count,
        paidUsd30: paid._sum.usd ?? 0,
        paidGhs30: (paid._sum.amountMinor ?? 0) / 100,
        creditsSold30: credited._sum.credits?.toNumber() ?? 0,
        open,
      },
      usage30: {
        costUsd: usage._sum.costUsd ?? 0,
        credits: usage._sum.credits ?? 0,
        inputTokens: usage._sum.inputTokens ?? 0,
        outputTokens: usage._sum.outputTokens ?? 0,
        cachedTokens: usage._sum.cachedTokens ?? 0,
      },
      models,
      packs,
    };
  }

  setSettings(next: Partial<BillingSettings>) {
    return this.settings.setBilling(next);
  }

  // --- model prices -------------------------------------------------------------------------

  async createModel(input: ModelInput) {
    if (!input.model?.trim())
      throw new BadRequestException('A model id is required.');
    try {
      const row = await this.prisma.aiModel.create({
        data: {
          provider: input.provider?.trim() || 'openai',
          model: input.model.trim(),
          label: input.label?.trim() || input.model.trim(),
          kind: input.kind ?? 'CHAT',
          inputPerM: input.inputPerM ?? 0,
          outputPerM: input.outputPerM ?? 0,
          cachedPerM: input.cachedPerM ?? 0,
          active: input.active ?? true,
        },
      });
      this.pricing.clear();
      return row;
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        throw new BadRequestException('That model is already listed.');
      }
      throw e;
    }
  }

  /** Setting a price confirms it, so the "needs review" flag clears. */
  async updateModel(id: string, input: ModelInput) {
    const priced =
      input.inputPerM !== undefined ||
      input.outputPerM !== undefined ||
      input.cachedPerM !== undefined;
    try {
      const row = await this.prisma.aiModel.update({
        where: { id },
        data: {
          ...input,
          ...(priced && { needsReview: false }),
        },
      });
      this.pricing.clear();
      return row;
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2025'
      ) {
        throw new NotFoundException('Model not found');
      }
      throw e;
    }
  }

  /** Confirm a model's price as it stands. */
  async confirmModel(id: string) {
    const row = await this.prisma.aiModel.update({
      where: { id },
      data: { needsReview: false },
    });
    this.pricing.clear();
    return row;
  }

  // --- packs --------------------------------------------------------------------------------

  createPack(input: PackInput) {
    if (!input.name?.trim() || !(input.usd && input.usd > 0)) {
      throw new BadRequestException('A pack needs a name and a USD price.');
    }
    return this.prisma.creditPack.create({
      data: {
        name: input.name.trim(),
        usd: input.usd,
        bonusPercent: input.bonusPercent ?? 0,
        active: input.active ?? true,
        sortOrder: input.sortOrder ?? 0,
      },
    });
  }

  async updatePack(id: string, input: PackInput) {
    try {
      return await this.prisma.creditPack.update({
        where: { id },
        data: input,
      });
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2025'
      ) {
        throw new NotFoundException('Pack not found');
      }
      throw e;
    }
  }

  /** Payments keep their own copy of the pack's terms, so deleting a pack loses nothing. */
  async deletePack(id: string) {
    await this.prisma.creditPack.delete({ where: { id } }).catch(() => {
      throw new NotFoundException('Pack not found');
    });
    return { ok: true };
  }

  // --- payments and accounts ----------------------------------------------------------------

  async payments(status: PaymentStatus | undefined, take = 50, skip = 0) {
    const rows = await this.prisma.payment.findMany({
      where: status ? { status } : undefined,
      orderBy: { createdAt: 'desc' },
      take,
      skip,
      include: {
        user: { select: { id: true, fullName: true, email: true, phone: true } },
      },
    });
    return rows.map((p) => ({
      id: p.id,
      transactionId: p.transactionId,
      status: p.status,
      packName: p.packName,
      usd: p.usd,
      credits: Number(p.credits),
      amountGhs: p.amountMinor / 100,
      usdToGhs: p.usdToGhs,
      reason: p.providerReason,
      user: p.user,
      createdAt: p.createdAt,
      paidAt: p.paidAt,
    }));
  }

  /** Accounts with their balance and what they used in the last 30 days. */
  async accounts(search: string | undefined, take = 50, skip = 0) {
    const since = new Date(Date.now() - 30 * DAY_MS);
    const users = await this.prisma.user.findMany({
      where: search
        ? {
            OR: [
              { fullName: { contains: search, mode: 'insensitive' } },
              { email: { contains: search, mode: 'insensitive' } },
              { phone: { contains: search } },
            ],
          }
        : undefined,
      orderBy: { createdAt: 'desc' },
      take,
      skip,
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        role: true,
        creditBalance: true,
      },
    });
    const usage = await this.prisma.usageLog.groupBy({
      by: ['userId'],
      where: {
        userId: { in: users.map((u) => u.id) },
        ok: true,
        createdAt: { gte: since },
      },
      _count: true,
      _sum: {
        inputTokens: true,
        outputTokens: true,
        cachedTokens: true,
        credits: true,
        costUsd: true,
      },
    });
    const byUser = new Map(usage.map((u) => [u.userId, u]));
    return users.map((u) => {
      const t = byUser.get(u.id);
      return {
        id: u.id,
        fullName: u.fullName,
        email: u.email,
        phone: u.phone,
        role: u.role,
        balance: u.creditBalance.toNumber(),
        requests30: t?._count ?? 0,
        inputTokens30: t?._sum.inputTokens ?? 0,
        outputTokens30: t?._sum.outputTokens ?? 0,
        cachedTokens30: t?._sum.cachedTokens ?? 0,
        credits30: t?._sum.credits ?? 0,
        costUsd30: t?._sum.costUsd ?? 0,
      };
    });
  }

  /** One account: balance, credit movements and usage by kind. */
  async account(userId: string) {
    const since = new Date(Date.now() - 30 * DAY_MS);
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        role: true,
        creditBalance: true,
        createdAt: true,
        consentAt: true,
        students: {
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            name: true,
            grade: true,
            stats: { select: { xp: true, questions: true, lastActiveAt: true } },
          },
        },
      },
    });
    if (!user) throw new NotFoundException('Account not found');
    const [history, payments, byKind] = await Promise.all([
      this.credits.history(userId, 50),
      this.prisma.payment.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 30,
      }),
      this.prisma.usageLog.groupBy({
        by: ['kind'],
        where: { userId, ok: true, createdAt: { gte: since } },
        _count: true,
        _sum: {
          inputTokens: true,
          outputTokens: true,
          cachedTokens: true,
          credits: true,
          costUsd: true,
        },
      }),
    ]);
    return {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      role: user.role,
      createdAt: user.createdAt,
      consentAt: user.consentAt,
      balance: user.creditBalance.toNumber(),
      learners: user.students.map((s) => ({
        id: s.id,
        name: s.name,
        grade: s.grade,
        xp: s.stats?.xp ?? 0,
        questions: s.stats?.questions ?? 0,
        lastActiveAt: s.stats?.lastActiveAt ?? null,
      })),
      payments: payments.map((p) => ({
        id: p.id,
        transactionId: p.transactionId,
        status: p.status,
        packName: p.packName,
        credits: Number(p.credits),
        amountGhs: p.amountMinor / 100,
        reason: p.providerReason,
        createdAt: p.createdAt,
        paidAt: p.paidAt,
      })),
      history,
      usage30: byKind.map((k) => ({
        kind: k.kind,
        requests: k._count,
        inputTokens: k._sum.inputTokens ?? 0,
        outputTokens: k._sum.outputTokens ?? 0,
        cachedTokens: k._sum.cachedTokens ?? 0,
        credits: k._sum.credits ?? 0,
        costUsd: k._sum.costUsd ?? 0,
      })),
    };
  }

  /** Add credits to (or take from) an account, with a note. */
  async adjust(userId: string, credits: number, note: string | undefined) {
    if (!credits || !Number.isFinite(credits)) {
      throw new BadRequestException('Enter a number of credits.');
    }
    const exists = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    if (!exists) throw new NotFoundException('Account not found');
    const balance = await this.credits.apply(userId, credits, 'ADJUSTMENT', {
      note: note?.trim() || 'Added by admin',
    });
    return { balance };
  }

  /** Welcome credits for accounts that have never had any: used when credits are first switched on. */
  async grantToNewcomers(credits: number, note: string | undefined) {
    if (!(credits > 0))
      throw new BadRequestException('Enter a number of credits.');
    const users = await this.prisma.user.findMany({
      where: { creditEntries: { none: {} } },
      select: { id: true },
    });
    for (const u of users) {
      await this.credits.apply(u.id, credits, 'ADJUSTMENT', {
        note: note?.trim() || 'Launch credits',
      });
    }
    return { granted: users.length, credits };
  }
}
