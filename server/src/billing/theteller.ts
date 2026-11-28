// Reading theTeller's replies. Pure, so it can be tested without the HTTP client.

export type TellerOutcome = 'PAID' | 'FAILED' | 'PENDING';

export interface TellerStatus {
  outcome: TellerOutcome;
  code: string;
  reason: string;
  amount: number | null;
}

// Response codes from the docs that mean the customer's payment did not go through.
const FAILURE_CODES = new Set([
  '100',
  '101',
  '102',
  '103',
  '104',
  '105',
  '107',
  '114',
]);

/** Reads theTeller's status reply: only an approved 000 is a payment. */
export function interpretStatus(body: unknown): TellerStatus {
  const b = (body && typeof body === 'object' ? body : {}) as Record<
    string,
    string | number | undefined
  >;
  const code = String(b.code ?? '');
  const status = String(b.status ?? '').toLowerCase();
  const amount = Number(b.amount);
  const approved =
    code === '000' && ['approved', 'successful', 'success'].includes(status);
  return {
    outcome: approved
      ? 'PAID'
      : FAILURE_CODES.has(code) || status === 'declined'
        ? 'FAILED'
        : 'PENDING',
    code,
    reason: String(b.reason ?? ''),
    amount: Number.isFinite(amount) ? amount : null,
  };
}

/**
 * Whether the amount theTeller reports is what we asked for. The docs' sample shows `1` for a
 * 000000000100 charge (cedis), so a cedi figure is expected; pesewas are accepted too.
 */
export function amountMatches(reported: number | null, minor: number) {
  if (reported === null) return true; // not reported: the approved status stands
  return Math.abs(reported - minor / 100) < 0.005 || reported === minor;
}
