import {
  MoneyError,
  add,
  allocateEvenly,
  bigintCentavos,
  multiplyRate,
  roundHalfUp,
  subtract,
  formatCentavos,
} from './money';

describe('money', () => {
  it('adds and subtracts integer centavos', () => {
    expect(add(15000000, 250, 1)).toBe(15000251);
    expect(subtract(100, 1)).toBe(99);
  });

  it('rejects fractional and unsafe values', () => {
    expect(() => add(1.5)).toThrow(MoneyError);
    expect(() => add(Number.MAX_SAFE_INTEGER, 1)).toThrow(MoneyError);
  });

  it('rounds half up', () => {
    expect(roundHalfUp('2.5')).toBe(3);
    expect(roundHalfUp('2.4999')).toBe(2);
    expect(multiplyRate(15000000, '0.012')).toBe(180000);
    expect(multiplyRate(333, '0.5')).toBe(167);
  });

  it('allocates the remainder to the last part', () => {
    const parts = allocateEvenly(1000, 3);
    expect(parts).toEqual([333, 333, 334]);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(1000);
  });

  it('bigint transformer rejects values beyond the safe range', () => {
    expect(bigintCentavos.from('15000000')).toBe(15000000);
    expect(() => bigintCentavos.from('9007199254740993')).toThrow(MoneyError);
    expect(() => bigintCentavos.to(1.1)).toThrow(MoneyError);
  });
});

describe('formatCentavos', () => {
  it('formats without floats', () => {
    expect(formatCentavos(15000000)).toBe('₱150,000.00');
    expect(formatCentavos(5)).toBe('₱0.05');
    expect(() => formatCentavos(1.5)).toThrow();
  });
});
