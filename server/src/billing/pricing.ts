// Pure money and token maths for AI billing. Everything is priced in USD first; credits are a
// fixed multiple of USD (the creditsPerUsd setting), so a price change is just a setting change.

/** One model call, as the AI service reports it (snake_case, straight from its JSON). */
export interface AiUsageEntry {
  model: string;
  kind: 'chat' | 'transcribe' | 'speech';
  input_tokens: number;
  output_tokens: number;
  /** the part of input_tokens the provider served from its prompt cache */
  cached_tokens: number;
  /** the provider did not report usage, so these are estimated from sizes */
  estimated: boolean;
}

/** USD per million tokens. */
export interface ModelPrice {
  inputPerM: number;
  outputPerM: number;
  cachedPerM: number;
}

const KINDS = new Set(['chat', 'transcribe', 'speech']);
const count = (v: unknown) =>
  typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : 0;

/** The AI service's `usage` field. It crosses a network, so anything malformed is dropped. */
export function parseAiUsage(raw: unknown): AiUsageEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: AiUsageEntry[] = [];
  for (const item of raw as unknown[]) {
    if (!item || typeof item !== 'object') continue;
    const e = item as Record<string, unknown>;
    if (typeof e.model !== 'string' || !e.model.trim()) continue;
    const input = count(e.input_tokens);
    out.push({
      model: e.model.trim(),
      kind: KINDS.has(String(e.kind))
        ? (e.kind as AiUsageEntry['kind'])
        : 'chat',
      input_tokens: input,
      output_tokens: count(e.output_tokens),
      cached_tokens: Math.min(count(e.cached_tokens), input),
      estimated: e.estimated === true,
    });
  }
  return out;
}

/**
 * What one call costs in USD. Cached tokens are part of the input, so they are billed at the
 * cached price and the rest of the input at the full price.
 */
export function costUsd(e: AiUsageEntry, p: ModelPrice): number {
  const fresh = Math.max(0, e.input_tokens - e.cached_tokens);
  return (
    (fresh * p.inputPerM +
      e.cached_tokens * p.cachedPerM +
      e.output_tokens * p.outputPerM) /
    1_000_000
  );
}

/** Credits are kept to six decimals, the precision of the stored balance. */
export const roundCredits = (n: number) => Math.round(n * 1e6) / 1e6;

export const toCredits = (usd: number, creditsPerUsd: number) =>
  roundCredits(usd * creditsPerUsd);

/** What a pack of `usd` dollars gives: the base credits plus the bonus. */
export function packCredits(
  usd: number,
  bonusPercent: number,
  creditsPerUsd: number,
) {
  return roundCredits(usd * creditsPerUsd * (1 + bonusPercent / 100));
}

/** The GHS amount to charge, in pesewas, rounded up so a rate never undercharges. */
export const ghsMinor = (usd: number, usdToGhs: number) =>
  Math.ceil(Math.round(usd * usdToGhs * 100 * 1e6) / 1e6);

/** theTeller wants the amount as 12 digits of minor units: GHS 1.00 is "000000000100". */
export const tellerAmount = (minor: number) =>
  String(Math.round(minor)).padStart(12, '0');

export function sumUsage(entries: AiUsageEntry[]) {
  return entries.reduce(
    (t, e) => ({
      input: t.input + e.input_tokens,
      output: t.output + e.output_tokens,
      cached: t.cached + e.cached_tokens,
      estimated: t.estimated || e.estimated,
    }),
    { input: 0, output: 0, cached: 0, estimated: false },
  );
}
