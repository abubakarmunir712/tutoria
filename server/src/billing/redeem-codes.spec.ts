import {
  displayCode,
  generateCode,
  normalizeCode,
  parseImport,
} from './redeem-codes';

describe('redeem codes', () => {
  it('compares codes ignoring case, spaces and dashes', () => {
    expect(normalizeCode(' ab-12 cd ')).toBe('AB12CD');
    expect(displayCode('AB12CD34')).toBe('AB12-CD34');
  });

  it('reads CODE,credits lines with any separator, skipping a header and blanks', () => {
    const { rows, problems } = parseImport(
      '﻿code,credits\nabcd-1234, 50\n\nWXYZ9999;120;5\r\nQQQQ1111\t10\nRRRR2222 7.5',
    );
    expect(problems).toEqual([]);
    expect(rows).toEqual([
      { code: 'ABCD1234', credits: 50, maxUses: undefined },
      { code: 'WXYZ9999', credits: 120, maxUses: 5 },
      { code: 'QQQQ1111', credits: 10, maxUses: undefined },
      { code: 'RRRR2222', credits: 7.5, maxUses: undefined },
    ]);
  });

  it('reports bad lines with their line number and keeps the good ones', () => {
    const { rows, problems } = parseImport(
      'GOOD1111,10\nab,10\nNOCREDIT1,abc\nZERO0001,0\nGOOD1111,20\nUSES0001,5,0',
    );
    expect(rows.map((r) => r.code)).toEqual(['GOOD1111']);
    expect(problems.map((p) => [p.line, p.reason.split(' ')[0]])).toEqual([
      [2, 'A'],
      [3, 'Credits'],
      [4, 'Credits'],
      [5, 'Repeated'],
      [6, 'Uses'],
    ]);
  });

  it('generates codes that survive normalising and avoid look-alikes', () => {
    const c = generateCode();
    expect(c).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    expect(c).not.toMatch(/[ILO01]/);
    expect(normalizeCode(c)).toHaveLength(12);
  });
});
