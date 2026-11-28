import {
  BadRequestException,
  HttpException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreditsService } from './credits.service';
import {
  displayCode,
  generateCode,
  MAX_IMPORT_ROWS,
  normalizeCode,
  parseImport,
} from './redeem-codes';

// Guessing codes: a few wrong tries per account, then a wait.
const MAX_MISSES = 8;
const MISS_WINDOW_MS = 15 * 60 * 1000;

export interface ImportOptions {
  text: string;
  batch?: string;
  maxUses?: number;
  expiresAt?: Date | null;
}

@Injectable()
export class RedeemService {
  private readonly misses = new Map<string, number[]>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly credits: CreditsService,
  ) {}

  // --- The learner's side

  /** Turns a code into credits, once per account. Wrong or used-up codes are all "not valid" apart
   *  from the ones the learner can act on (expired, already used by them). */
  async redeem(userId: string, raw: string) {
    this.checkNotGuessing(userId);
    const code = normalizeCode(raw ?? '');
    if (!code) throw new BadRequestException('Enter your code.');

    const row = await this.prisma.redeemCode.findUnique({ where: { code } });
    if (!row || !row.active) return this.miss(userId, "That code isn't valid.");
    if (row.expiresAt && row.expiresAt.getTime() <= Date.now()) {
      return this.miss(userId, 'This code has expired.');
    }

    try {
      const balance = await this.prisma.$transaction(async (tx) => {
        // The claim: only succeeds while the code is live and has uses left, even with many
        // people redeeming at once.
        const claimed = await tx.$executeRaw`
          UPDATE "RedeemCode" SET "uses" = "uses" + 1
          WHERE "id" = ${row.id} AND "active" = true AND "uses" < "maxUses"
            AND ("expiresAt" IS NULL OR "expiresAt" > now())`;
        if (claimed !== 1) throw new Used();
        // One redemption per account: the unique (code, user) pair rejects a repeat.
        await tx.redeemCodeUse.create({
          data: { codeId: row.id, userId, credits: row.credits },
        });
        return this.credits.apply(
          userId,
          row.credits.toNumber(),
          'REDEMPTION',
          { note: `Code ${displayCode(code)}` },
          tx,
        );
      });
      this.misses.delete(userId);
      return { credits: row.credits.toNumber(), balance };
    } catch (e) {
      if (e instanceof Used) {
        return this.miss(userId, 'This code has already been used.');
      }
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        throw new BadRequestException('You have already used this code.');
      }
      throw e;
    }
  }

  private miss(userId: string, message: string): never {
    const now = Date.now();
    const list = (this.misses.get(userId) ?? []).filter(
      (t) => now - t < MISS_WINDOW_MS,
    );
    list.push(now);
    this.misses.set(userId, list);
    throw new BadRequestException(message);
  }

  private checkNotGuessing(userId: string) {
    const now = Date.now();
    const list = (this.misses.get(userId) ?? []).filter(
      (t) => now - t < MISS_WINDOW_MS,
    );
    if (list.length >= MAX_MISSES) {
      throw new HttpException(
        {
          statusCode: 429,
          message: 'Too many wrong codes. Try again in a few minutes.',
        },
        429,
      );
    }
  }

  // --- The admin's side

  /** Saves a pasted list. Bad lines and codes that already exist are reported, the rest is saved. */
  async import(opts: ImportOptions) {
    const { rows, problems } = parseImport(opts.text ?? '');
    if (rows.length > MAX_IMPORT_ROWS) {
      throw new BadRequestException(
        `Import at most ${MAX_IMPORT_ROWS} codes at a time.`,
      );
    }
    if (rows.length === 0) {
      throw new BadRequestException(
        problems.length
          ? `No usable lines. Line ${problems[0].line}: ${problems[0].reason}.`
          : 'Paste at least one line like ABCD-1234,50.',
      );
    }
    const existing = new Set(
      (
        await this.prisma.redeemCode.findMany({
          where: { code: { in: rows.map((r) => r.code) } },
          select: { code: true },
        })
      ).map((r) => r.code),
    );
    const fresh = rows.filter((r) => !existing.has(r.code));
    const created = await this.prisma.redeemCode.createMany({
      data: fresh.map((r) => ({
        code: r.code,
        credits: r.credits,
        maxUses: r.maxUses ?? opts.maxUses ?? 1,
        batch: opts.batch?.trim() || null,
        expiresAt: opts.expiresAt ?? null,
      })),
      skipDuplicates: true,
    });
    return {
      created: created.count,
      credits: fresh.reduce((s, r) => s + r.credits, 0),
      alreadyExisted: [...existing].map(displayCode),
      problems,
    };
  }

  /** Makes `count` new random codes worth `credits` each, returned so they can be exported. */
  async generate(opts: {
    count: number;
    credits: number;
    maxUses?: number;
    batch?: string;
    expiresAt?: Date | null;
  }) {
    const made = new Set<string>();
    while (made.size < opts.count) made.add(normalizeCode(generateCode()));
    const created = await this.prisma.redeemCode.createMany({
      data: [...made].map((code) => ({
        code,
        credits: opts.credits,
        maxUses: opts.maxUses ?? 1,
        batch: opts.batch?.trim() || null,
        expiresAt: opts.expiresAt ?? null,
      })),
      skipDuplicates: true,
    });
    return { created: created.count, codes: [...made].map(displayCode) };
  }

  async list(
    opts: {
      search?: string;
      batch?: string;
      status?: string;
      take?: number;
      skip?: number;
    } = {},
  ) {
    const search = opts.search ? normalizeCode(opts.search) : '';
    const now = new Date();
    const where: Prisma.RedeemCodeWhereInput = {
      ...(search ? { code: { contains: search } } : {}),
      ...(opts.batch ? { batch: opts.batch } : {}),
    };
    if (opts.status === 'inactive') where.active = false;
    if (opts.status === 'expired') where.expiresAt = { lte: now };
    const [rows, total, sums, batches] = await Promise.all([
      this.prisma.redeemCode.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: opts.take ?? 50,
        skip: opts.skip ?? 0,
      }),
      this.prisma.redeemCode.count({ where }),
      this.prisma.redeemCodeUse.aggregate({
        _count: true,
        _sum: { credits: true },
      }),
      this.prisma.redeemCode.groupBy({
        by: ['batch'],
        where: { batch: { not: null } },
        orderBy: { batch: 'asc' },
      }),
    ]);
    return {
      total,
      redeemed: sums._count,
      creditsRedeemed: sums._sum.credits?.toNumber() ?? 0,
      batches: batches.map((b) => b.batch),
      codes: rows.map((r) => ({
        id: r.id,
        code: displayCode(r.code),
        credits: r.credits.toNumber(),
        maxUses: r.maxUses,
        uses: r.uses,
        batch: r.batch,
        active: r.active,
        expiresAt: r.expiresAt,
        createdAt: r.createdAt,
      })),
    };
  }

  async setActive(id: string, active: boolean) {
    const r = await this.prisma.redeemCode
      .update({ where: { id }, data: { active } })
      .catch(() => null);
    if (!r) throw new NotFoundException('Code not found');
    return { ok: true, active };
  }

  /** Removes a code nobody has used. A used one is kept for the record: switch it off instead. */
  async remove(id: string) {
    const r = await this.prisma.redeemCode.deleteMany({
      where: { id, uses: 0 },
    });
    if (r.count === 0) {
      throw new BadRequestException(
        'That code has been used, or does not exist. Switch it off instead.',
      );
    }
    return { ok: true };
  }
}

class Used extends Error {}
