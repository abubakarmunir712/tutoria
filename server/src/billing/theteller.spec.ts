import { amountMatches, interpretStatus } from './theteller';

describe('interpretStatus', () => {
  it('counts only an approved 000 as paid', () => {
    const s = interpretStatus({
      code: '000',
      status: 'approved',
      reason: 'Transaction Successful',
      amount: 1,
    });
    expect(s.outcome).toBe('PAID');
    expect(s.amount).toBe(1);
  });

  it('does not trust a success code with a non-approved status', () => {
    expect(interpretStatus({ code: '000', status: 'pending' }).outcome).toBe(
      'PENDING',
    );
  });

  it('maps the documented failure codes', () => {
    for (const code of ['101', '103', '104', '114']) {
      expect(interpretStatus({ code, status: 'failed' }).outcome).toBe(
        'FAILED',
      );
    }
  });

  it('leaves anything unclear pending, including garbage', () => {
    expect(interpretStatus({ code: '111' }).outcome).toBe('PENDING');
    expect(interpretStatus(null).outcome).toBe('PENDING');
    expect(interpretStatus('nope').outcome).toBe('PENDING');
  });
});

describe('amountMatches', () => {
  it('accepts cedis or pesewas for the amount asked', () => {
    expect(amountMatches(12.5, 1250)).toBe(true);
    expect(amountMatches(1250, 1250)).toBe(true);
  });
  it('rejects a different amount', () => {
    expect(amountMatches(1, 1250)).toBe(false);
    expect(amountMatches(12, 1250)).toBe(false);
  });
  it('accepts a missing amount', () => {
    expect(amountMatches(null, 1250)).toBe(true);
  });
});
