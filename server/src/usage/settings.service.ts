import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

/** The rate limits an admin can change. 0 switches a limit off. */
export interface Limits {
  /** AI questions (typed, spoken or photo) one learner can ask per day */
  dailyQuestionLimit: number;
  /** estimated AI spend, in USD, across everyone per day before the tutor pauses */
  dailyCostCapUsd: number;
  /** AI-marked quiz answers and assignments one learner can have marked per day; past this
   *  the offline check marks instead, so practice keeps working */
  dailyMarkingLimit: number;
  /** percent of the daily cost cap at which the admin dashboard warns */
  costAlertPercent: number;
}

export const DEFAULT_LIMITS: Limits = {
  dailyQuestionLimit: 100,
  dailyCostCapUsd: 10,
  dailyMarkingLimit: 150,
  costAlertPercent: 80,
};

/** How credits work. Changing these takes effect on the next request or checkout. */
export interface BillingSettings {
  /** credits per US dollar: 100 means $1 of AI cost, or $1 paid, is 100 credits */
  creditsPerUsd: number;
  /** the exchange rate used to charge a USD pack in Ghana cedis through theTeller */
  usdToGhs: number;
  /** credits a new account starts with */
  signupBonusCredits: number;
  /** 1 = requests are charged to the balance and blocked at zero; 0 = usage is only measured */
  creditsEnforced: number;
}

export const DEFAULT_BILLING: BillingSettings = {
  creditsPerUsd: 100,
  usdToGhs: 12,
  signupBonusCredits: 50,
  creditsEnforced: 0,
};

@Injectable()
export class SettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async limits(): Promise<Limits> {
    const rows = await this.prisma.setting.findMany();
    const byKey = new Map(rows.map((r) => [r.key, r.value]));
    const read = (key: keyof Limits) => {
      const n = Number(byKey.get(key));
      return byKey.has(key) && Number.isFinite(n) && n >= 0
        ? n
        : DEFAULT_LIMITS[key];
    };
    return {
      dailyQuestionLimit: read('dailyQuestionLimit'),
      dailyCostCapUsd: read('dailyCostCapUsd'),
      dailyMarkingLimit: read('dailyMarkingLimit'),
      costAlertPercent: read('costAlertPercent'),
    };
  }

  async setLimits(next: Partial<Limits>): Promise<Limits> {
    for (const key of Object.keys(DEFAULT_LIMITS) as (keyof Limits)[]) {
      const value = next[key];
      if (value === undefined) continue;
      await this.prisma.setting.upsert({
        where: { key },
        create: { key, value: String(value) },
        update: { value: String(value) },
      });
    }
    return this.limits();
  }

  async billing(): Promise<BillingSettings> {
    const rows = await this.prisma.setting.findMany({
      where: { key: { in: Object.keys(DEFAULT_BILLING) } },
    });
    const byKey = new Map(rows.map((r) => [r.key, r.value]));
    const read = (key: keyof BillingSettings) => {
      const n = Number(byKey.get(key));
      return byKey.has(key) && Number.isFinite(n) && n >= 0
        ? n
        : DEFAULT_BILLING[key];
    };
    const rate = read('creditsPerUsd');
    const ghs = read('usdToGhs');
    return {
      // A zero rate would make everything free (or every pack worthless): fall back instead.
      creditsPerUsd: rate > 0 ? rate : DEFAULT_BILLING.creditsPerUsd,
      usdToGhs: ghs > 0 ? ghs : DEFAULT_BILLING.usdToGhs,
      signupBonusCredits: read('signupBonusCredits'),
      creditsEnforced: read('creditsEnforced') ? 1 : 0,
    };
  }

  async setBilling(next: Partial<BillingSettings>): Promise<BillingSettings> {
    for (const key of Object.keys(
      DEFAULT_BILLING,
    ) as (keyof BillingSettings)[]) {
      const value = next[key];
      if (value === undefined) continue;
      await this.prisma.setting.upsert({
        where: { key },
        create: { key, value: String(value) },
        update: { value: String(value) },
      });
    }
    return this.billing();
  }
}
