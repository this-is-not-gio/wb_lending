import { formatPesosShort, parsePesos } from './money';

describe('parsePesos', () => {
  it('converts "120000.50" to 12,000,050 centavos exactly', () => {
    expect(parsePesos('120000.50')).toEqual({ ok: true, centavos: 12_000_050 });
  });
  it('accepts whole pesos, one decimal and thousands separators', () => {
    expect(parsePesos('750000')).toEqual({ ok: true, centavos: 75_000_000 });
    expect(parsePesos(' 0.1 ')).toEqual({ ok: true, centavos: 10 });
    expect(parsePesos('120,000.05')).toEqual({ ok: true, centavos: 12_000_005 });
  });
  it('flags junk, more than 2 decimals, signs and empty', () => {
    expect(parsePesos('abc').ok).toBe(false);
    expect(parsePesos('1.234')).toEqual({ ok: false, reason: 'more than 2 decimal places' });
    expect(parsePesos('-5').ok).toBe(false);
    expect(parsePesos('12,34').ok).toBe(false);
    expect(parsePesos('')).toEqual({ ok: false, reason: 'missing' });
  });
});

describe('formatPesosShort', () => {
  it('drops .00 only', () => {
    expect(formatPesosShort(2_000_000)).toBe('₱20,000');
    expect(formatPesosShort(2_000_050)).toBe('₱20,000.50');
  });
});
