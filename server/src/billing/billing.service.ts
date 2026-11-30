import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Payment, Prisma } from '@prisma/client';
import { randomInt } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../usage/settings.service';
import { CreditsService } from './credits.service';
import { ghsMinor, packCredits, tellerAmount } from './pricing';
import { amountMatches } from './theteller';
import { TheTellerService } from './theteller.service';

const DAY_MS = 24 * 60 * 60 * 1000;

/** A pending payment older than this is shown as expired (a late success still settles). */
const EXPIRES_MS = 2 * 60 * 60 * 1000;

@Injectable()
export class BillingService {
  private readonly logger = new Logger(BillingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly credits: CreditsService,
    private readonly teller: TheTellerService,
  ) {}

  /** The packs on sale, priced in USD and in the cedis theTeller will charge. */
  async packs() {
    const [rows, billing] = await Promise.all([
      this.prisma.creditPack.findMany({
        where: { active: true },
        orderBy: [{ sortOrder: 'asc' }, { usd: 'asc' }],
      }),
      this.settings.billing(),
    ]);
    return {
      paymentsEnabled: this.teller.configured,
      creditsPerUsd: billing.creditsPerUsd,
      currency: 'GHS',
      packs: rows.map((p) => ({
        id: p.id,
        name: p.name,
        usd: p.usd,
        bonusPercent: p.bonusPercent,
        credits: packCredits(p.usd, p.bonusPercent, billing.creditsPerUsd),
        amountGhs: ghsMinor(p.usd, billing.usdToGhs) / 100,
      })),
    };
  }

  /** Balance, recent movements and what the account used over the last 30 days. */
  async summary(userId: string) {
    const [balance, billing, history, usage] = await Promise.all([
      this.credits.balance(userId),
      this.settings.billing(),
      this.credits.history(userId, 30),
      this.prisma.usageLog.aggregate({
        where: {
          userId,
          ok: true,
          createdAt: { gte: new Date(Date.now() - 30 * DAY_MS) },
        },
        _count: true,
        _sum: {
          inputTokens: true,
          outputTokens: true,
          cachedTokens: true,
          credits: true,
        },
      }),
    ]);
    return {
      balance,
      enforced: billing.creditsEnforced === 1,
      creditsPerUsd: billing.creditsPerUsd,
      history,
      usage30: {
        requests: usage._count,
        inputTokens: usage._sum.inputTokens ?? 0,
        outputTokens: usage._sum.outputTokens ?? 0,
        cachedTokens: usage._sum.cachedTokens ?? 0,
        credits: usage._sum.credits ?? 0,
      },
    };
  }

  /** Start buying a pack: record the payment with its terms, then get theTeller's checkout link. */
  async checkout(userId: string, packId: string) {
    if (!this.teller.configured) {
      throw new ServiceUnavailableException(
        'Payments are not set up yet. Please try again later.',
      );
    }
    const [pack, billing, user] = await Promise.all([
      this.prisma.creditPack.findFirst({ where: { id: packId, active: true } }),
      this.settings.billing(),
      this.prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: { email: true },
      }),
    ]);
    if (!pack) throw new NotFoundException('That pack is no longer available.');

    const credits = packCredits(
      pack.usd,
      pack.bonusPercent,
      billing.creditsPerUsd,
    );
    const amountMinor = ghsMinor(pack.usd, billing.usdToGhs);
    if (amountMinor < 1) throw new BadRequestException('Invalid price.');

    const payment = await this.createPayment({
      userId,
      packName: pack.name,
      usd: pack.usd,
      credits,
      amountMinor,
      usdToGhs: billing.usdToGhs,
    });
    try {
      const { checkoutUrl } = await this.teller.initiate({
        transactionId: payment.transactionId,
        amount: tellerAmount(amountMinor),
        description: `Tutoria ${pack.name}: ${credits} credits`.slice(0, 60),
        email: user.email,
      });
      await this.prisma.payment.update({
        where: { id: payment.id },
        data: { checkoutUrl },
      });
      return {
        paymentId: payment.id,
        checkoutUrl,
        credits,
        amountGhs: amountMinor / 100,
      };
    } catch (e) {
      await this.prisma.payment.update({
        where: { id: payment.id },
        data: { status: 'FAILED', providerReason: 'Could not start checkout' },
      });
      throw e;
    }
  }

  /** theTeller wants a unique 12-digit reference; a clash is vanishingly rare but retried. */
  private async createPayment(data: {
    userId: string;
    packName: string;
    usd: number;
    credits: number;
    amountMinor: number;
    usdToGhs: number;
  }): Promise<Payment> {
    for (let attempt = 0; ; attempt++) {
      const transactionId = String(randomInt(0, 1_000_000_000_000)).padStart(
        12,
        '0',
      );
      try {
        return await this.prisma.payment.create({
          data: { ...data, transactionId },
        });
      } catch (e) {
        const clash =
          e instanceof Prisma.PrismaClientKnownRequestError &&
          e.code === 'P2002';
        if (!clash || attempt >= 4) throw e;
      }
    }
  }

  /** One of the caller's payments, checked with theTeller first if it is still open. */
  async payment(userId: string, id: string) {
    const found = await this.prisma.payment.findFirst({
      where: { id, userId },
    });
    if (!found) throw new NotFoundException('Payment not found');
    return this.view(await this.refresh(found));
  }

  async payments(userId: string) {
    const rows = await this.prisma.payment.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    return rows.map((p) => this.view(p));
  }

  private view(p: Payment) {
    const expired =
      p.status === 'PENDING' && Date.now() - p.createdAt.getTime() > EXPIRES_MS;
    return {
      id: p.id,
      status: expired ? 'EXPIRED' : p.status,
      packName: p.packName,
      usd: p.usd,
      credits: Number(p.credits),
      amountGhs: p.amountMinor / 100,
      currency: p.currency,
      reason: p.providerReason,
      createdAt: p.createdAt,
      paidAt: p.paidAt,
    };
  }

  /**
   * Settle a payment from what theTeller says. Safe to call any number of times: the credits are
   * given once, by whichever call first moves the payment to PAID.
   */
  async refresh(payment: Payment): Promise<Payment> {
    if (payment.status === 'PAID' || !this.teller.configured) return payment;
    const result = await this.teller.status(payment.transactionId);

    if (result.outcome === 'PAID') {
      if (!amountMatches(result.amount, payment.amountMinor)) {
        this.logger.error(
          `Payment ${payment.id}: theTeller reports ${result.amount}, expected ${payment.amountMinor / 100}. Not credited.`,
        );
        return this.prisma.payment.update({
          where: { id: payment.id },
          data: {
            providerCode: result.code,
            providerReason: 'Amount mismatch',
          },
        });
      }
      return this.settle(payment, result.code, result.reason);
    }
    if (result.outcome === 'FAILED' && payment.status !== 'FAILED') {
      return this.prisma.payment.update({
        where: { id: payment.id },
        data: {
          status: 'FAILED',
          providerCode: result.code,
          providerReason: result.reason,
        },
      });
    }
    return payment;
  }

  private async settle(payment: Payment, code: string, reason: string) {
    return this.prisma.$transaction(async (tx) => {
      const claimed = await tx.payment.updateMany({
        where: { id: payment.id, status: { not: 'PAID' } },
        data: {
          status: 'PAID',
          paidAt: new Date(),
          providerCode: code,
          providerReason: reason,
        },
      });
      // Another request already settled it: the credits are theirs to give, not ours.
      // The account was deleted while the payment was out: there is nobody to credit. The payment
      // stays on record as paid so it can be refunded by hand.
      if (claimed.count > 0 && payment.userId) {
        await this.credits.apply(
          payment.userId,
          Number(payment.credits),
          'PURCHASE',
          { paymentId: payment.id, note: `${payment.packName} pack` },
          tx,
        );
      }
      return tx.payment.findUniqueOrThrow({ where: { id: payment.id } });
    });
  }

  /** theTeller's redirect after checkout: confirm with them and report. */
  async handleReturn(transactionId: string | undefined) {
    const found = transactionId
      ? await this.prisma.payment.findUnique({ where: { transactionId } })
      : null;
    return found ? this.view(await this.refresh(found)) : null;
  }
}
