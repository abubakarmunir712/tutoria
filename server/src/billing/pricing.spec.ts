import {
  costUsd,
  ghsMinor,
  packCredits,
  parseAiUsage,
  sumUsage,
  tellerAmount,
  toCredits,
} from './pricing';

const mini = { inputPerM: 0.4, outputPerM: 1.6, cachedPerM: 0.1 };
const entry = (over = {}) => ({
  model: 'gpt-4.1-mini',
  kind: 'chat' as const,
  input_tokens: 0,
  output_tokens: 0,
  cached_tokens: 0,
  estimated: false,
  ...over,
});

describe('costUsd', () => {
  it('prices input, output and cached tokens separately', () => {
    // 1M fresh in + 1M cached + 1M out
    const e = entry({
      input_tokens: 2_000_000,
      cached_tokens: 1_000_000,
      output_tokens: 1_000_000,
    });
    expect(costUsd(e, mini)).toBeCloseTo(0.4 + 0.1 + 1.6, 9);
  });

  it('bills cached tokens once, at the cached price, not also as input', () => {
    const all = entry({ input_tokens: 1000, cached_tokens: 1000 });
    expect(costUsd(all, mini)).toBeCloseTo((1000 * 0.1) / 1e6, 12);
  });

  it('is zero for no tokens', () => {
    expect(costUsd(entry(), mini)).toBe(0);
  });

  it('follows a changed price', () => {
    const e = entry({ input_tokens: 1_000_000, output_tokens: 1_000_000 });
    expect(costUsd(e, { ...mini, outputPerM: 3.2 })).toBeCloseTo(3.6, 9);
  });
});

describe('credits', () => {
  it('turns USD into credits at the configured rate', () => {
    expect(toCredits(0.0013, 100)).toBeCloseTo(0.13, 6);
    expect(toCredits(1, 100)).toBe(100);
    expect(toCredits(1, 250)).toBe(250);
  });

  it('adds the bonus to a pack', () => {
    expect(packCredits(5, 10, 100)).toBe(550);
    expect(packCredits(1, 0, 100)).toBe(100);
  });
});

describe('theTeller amounts', () => {
  it('rounds the GHS charge up to the pesewa', () => {
    expect(ghsMinor(1, 12)).toBe(1200);
    expect(ghsMinor(0.99, 12.3)).toBe(1218); // 12.177 -> 12.18
    expect(ghsMinor(5, 12.5)).toBe(6250);
  });

  it('is not thrown off by floating point', () => {
    expect(ghsMinor(0.1, 3)).toBe(30); // 0.1 * 3 * 100 = 30.000000000000004
  });

  it('pads to 12 digits of minor units', () => {
    expect(tellerAmount(100)).toBe('000000000100');
    expect(tellerAmount(6250)).toBe('000000006250');
  });
});

describe('parseAiUsage', () => {
  it('keeps well-formed entries and clamps cached to input', () => {
    const [e] = parseAiUsage([
      {
        model: ' gpt-4.1-mini ',
        kind: 'chat',
        input_tokens: 100,
        output_tokens: 20.4,
        cached_tokens: 500,
        estimated: true,
      },
    ]);
    expect(e).toEqual({
      model: 'gpt-4.1-mini',
      kind: 'chat',
      input_tokens: 100,
      output_tokens: 20,
      cached_tokens: 100,
      estimated: true,
    });
  });

  it('drops junk and defaults the rest', () => {
    expect(parseAiUsage(undefined)).toEqual([]);
    expect(parseAiUsage('x')).toEqual([]);
    const out = parseAiUsage([
      null,
      { model: '' },
      { model: 'm', kind: 'weird', input_tokens: -5, output_tokens: 'a' },
    ]);
    expect(out).toEqual([
      {
        model: 'm',
        kind: 'chat',
        input_tokens: 0,
        output_tokens: 0,
        cached_tokens: 0,
        estimated: false,
      },
    ]);
  });
});

describe('sumUsage', () => {
  it('adds up several calls and flags any estimate', () => {
    const t = sumUsage([
      entry({ input_tokens: 10, output_tokens: 2, cached_tokens: 4 }),
      entry({ input_tokens: 5, output_tokens: 1, estimated: true }),
    ]);
    expect(t).toEqual({ input: 15, output: 3, cached: 4, estimated: true });
  });
});
