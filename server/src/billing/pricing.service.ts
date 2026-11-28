import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AiModel, AiModelKind } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AiUsageEntry, costUsd, ModelPrice } from './pricing';

export interface PricedUsage extends AiUsageEntry {
  price: ModelPrice;
  usd: number;
}

const CACHE_MS = 30_000;

const KIND: Record<AiUsageEntry['kind'], AiModelKind> = {
  chat: 'CHAT',
  transcribe: 'TRANSCRIBE',
  speech: 'SPEECH',
};

/** Looks up what a model costs. Prices are edited by an admin and read fresh every 30 seconds. */
@Injectable()
export class PricingService {
  private readonly logger = new Logger(PricingService.name);
  private cache = new Map<string, { at: number; model: AiModel }>();
  private readonly fallback: ModelPrice;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService,
  ) {
    // Used only for a model nobody has priced yet; it is then added for review.
    const num = (key: string, d: number) => {
      const n = Number(config.get<string>(key));
      return config.get<string>(key) && Number.isFinite(n) ? n : d;
    };
    this.fallback = {
      inputPerM: num('PRICE_INPUT_PER_M_TOKENS', 0.4),
      outputPerM: num('PRICE_OUTPUT_PER_M_TOKENS', 1.6),
      cachedPerM: num('PRICE_CACHED_PER_M_TOKENS', 0.1),
    };
  }

  /** Forget cached prices (after an admin edit). */
  clear() {
    this.cache.clear();
  }

  async modelFor(entry: AiUsageEntry): Promise<AiModel> {
    const hit = this.cache.get(entry.model);
    if (hit && Date.now() - hit.at < CACHE_MS) return hit.model;
    let model = await this.prisma.aiModel.findUnique({
      where: { model: entry.model },
    });
    if (!model) {
      // Never bill a request for free just because a model is new: price it by default and
      // flag it so an admin sets the real price.
      this.logger.warn(`No price for model "${entry.model}"; using defaults`);
      model = await this.prisma.aiModel.upsert({
        where: { model: entry.model },
        update: {},
        create: {
          model: entry.model,
          provider: /gemini/i.test(entry.model) ? 'gemini' : 'openai',
          label: entry.model,
          kind: KIND[entry.kind],
          ...this.fallback,
          needsReview: true,
        },
      });
    }
    this.cache.set(entry.model, { at: Date.now(), model });
    return model;
  }

  /** The USD cost of each call, with the price it used, ready to store as the audit trail. */
  async price(entries: AiUsageEntry[]): Promise<PricedUsage[]> {
    const lines: PricedUsage[] = [];
    for (const e of entries) {
      const m = await this.modelFor(e);
      const price = {
        inputPerM: m.inputPerM,
        outputPerM: m.outputPerM,
        cachedPerM: m.cachedPerM,
      };
      lines.push({ ...e, price, usd: costUsd(e, price) });
    }
    return lines;
  }
}
