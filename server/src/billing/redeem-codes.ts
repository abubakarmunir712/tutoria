// Redeem codes: how they are written, compared and imported. Pure, so it is easy to test.

/** What is stored and compared: upper case, only letters and digits. "ab-12 cd" and "AB12CD" match. */
export function normalizeCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export const MIN_CODE_LENGTH = 4;
export const MAX_CODE_LENGTH = 40;
export const MAX_IMPORT_ROWS = 2000;

export interface ImportRow {
  code: string;
  credits: number;
  maxUses?: number;
}

export interface ImportProblem {
  line: number;
  text: string;
  reason: string;
}

/** Reads pasted or uploaded text, one code per line: `CODE,credits` (comma, semicolon, tab or space
 *  between). A third column is how many accounts may use the code. A header line is skipped. */
export function parseImport(text: string): {
  rows: ImportRow[];
  problems: ImportProblem[];
} {
  const rows: ImportRow[] = [];
  const problems: ImportProblem[] = [];
  const seen = new Set<string>();
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  lines.forEach((raw, i) => {
    const line = raw.trim();
    if (!line) return;
    const parts = line.split(/[,;\t]+|\s+/).filter(Boolean);
    const credits = Number(parts[1]);
    // A header such as "code,credits" is not a problem.
    if (i === 0 && parts.length >= 2 && !Number.isFinite(credits)) return;
    const fail = (reason: string) =>
      problems.push({ line: i + 1, text: line.slice(0, 80), reason });
    const code = normalizeCode(parts[0] ?? '');
    if (code.length < MIN_CODE_LENGTH || code.length > MAX_CODE_LENGTH) {
      return fail(
        `A code needs ${MIN_CODE_LENGTH} to ${MAX_CODE_LENGTH} letters or digits`,
      );
    }
    if (!(credits > 0) || credits > 1_000_000) {
      return fail('Credits must be a number above 0');
    }
    let maxUses: number | undefined;
    if (parts[2] !== undefined) {
      maxUses = Number(parts[2]);
      if (!Number.isInteger(maxUses) || maxUses < 1 || maxUses > 1_000_000) {
        return fail('Uses must be a whole number from 1');
      }
    }
    if (seen.has(code)) return fail('Repeated in this list');
    seen.add(code);
    rows.push({ code, credits, maxUses });
  });
  return { rows, problems };
}

/** A new random code like "TUT-7K2M-Q9XD", without look-alike characters. */
export function generateCode(
  random: (n: number) => number = (n) => Math.floor(Math.random() * n),
): string {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const pick = (n: number) =>
    Array.from({ length: n }, () => alphabet[random(alphabet.length)]).join('');
  return `${pick(4)}-${pick(4)}-${pick(4)}`;
}

/** Shows the code the way people type it. */
export function displayCode(code: string): string {
  return code.replace(/(.{4})(?=.)/g, '$1-');
}
