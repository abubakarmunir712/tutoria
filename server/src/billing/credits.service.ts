import { HttpException, Injectable } from '@nestjs/common';
import { CreditEntryType, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { roundCredits } from './pricing';
import { SettingsService } from '../usage/settings.service';

export const OUT_OF_CREDITS = 'OUT_OF_CREDITS';

type Db = Prisma.TransactionClient;

/** A user's credit balance. All changes are ledger entries, applied atomically with the balance. */
@Injectable()
export class CreditsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
  ) {}

  async balance(userId: string): Promise<number> {
    const u = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { creditBalance: true },
    });
    return u ? u.creditBalance.toNumber() : 0;
  }

  /** Add (or, with a negative amount, take) credits and record why. Returns the new balance. */
  async apply(
    userId: string,
    credits: number,
    type: CreditEntryType,
    refs: { note?: string; paymentId?: string; usageLogId?: string } = {},
    db?: Db,
  ): Promise<number> {
    const run = async (tx: Db) => {
      const amount = roundCredits(credits);
      const user = await tx.user.update({
        where: { id: userId },
        data: { creditBalance: { increment: amount } },
        select: { creditBalance: true },
      });
      await tx.creditLedger.create({
        data: {
          userId,
          type,
          credits: amount,
          balanceAfter: user.creditBalance,
          ...refs,
        },
      });
      return user.creditBalance.toNumber();
    };
    return db ? run(db) : this.prisma.$transaction(run);
  }

  /** The starting credits for a new account, if any are configured. */
  async signupBonus(userId: string) {
    const { signupBonusCredits } = await this.settings.billing();
    if (signupBonusCredits > 0) {
      await this.apply(userId, signupBonusCredits, 'SIGNUP_BONUS', {
        note: 'Welcome credits',
      });
    }
  }

  /** 402 when credits are enforced and the account is empty. */
  async requireCredits(userId: string) {
    const { creditsEnforced } = await this.settings.billing();
    if (!creditsEnforced) return;
    if ((await this.balance(userId)) <= 0) {
      throw new HttpException(
        {
          statusCode: 402,
          code: OUT_OF_CREDITS,
          message:
            "You're out of credits. Top up to keep learning with Tutoria.",
        },
        402,
      );
    }
  }

  async history(userId: string, take = 30) {
    const rows = await this.prisma.creditLedger.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take,
      include: { usageLog: { select: { kind: true, subject: true } } },
    });
    return rows.map((r) => ({
      id: r.id,
      type: r.type,
      credits: r.credits.toNumber(),
      balanceAfter: r.balanceAfter.toNumber(),
      note: r.note,
      kind: r.usageLog?.kind ?? null,
      subject: r.usageLog?.subject ?? null,
      createdAt: r.createdAt,
    }));
  }
}
