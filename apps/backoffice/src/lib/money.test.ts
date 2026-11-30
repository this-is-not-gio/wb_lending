import { describe, expect, it } from 'vitest';
import { formatCentavos, pesosToCentavos } from './money';

describe('pesosToCentavos', () => {
  it.each([
    ['150000', 15000000],
    ['150000.5', 15000050],
    ['150000.05', 15000005],
    ['0.1', 10],
    ['1,234.56', 123456],
    ['1,234.50', 123450],
    ['0.29', 29], // classic float trap: 0.29 * 100 = 28.999...
    ['1.15', 115],
  ])('%s -> %i', (input, expected) => {
    expect(pesosToCentavos(input)).toBe(expected);
  });

  it.each(['1.234', 'abc', '', '-5', '1.', '.5', '1e5', '12a'])('rejects %j', (input) => {
    expect(() => pesosToCentavos(input)).toThrow();
  });
});

describe('formatCentavos', () => {
  it('formats with peso sign, grouping and 2 decimals', () => {
    expect(formatCentavos(15000000)).toBe('₱150,000.00');
    expect(formatCentavos(5)).toBe('₱0.05');
    expect(formatCentavos(100000000)).toBe('₱1,000,000.00');
    expect(formatCentavos(-12345)).toBe('-₱123.45');
  });
  it('rejects non-integers', () => {
    expect(() => formatCentavos(1.5)).toThrow();
  });
});
