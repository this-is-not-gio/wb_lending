import { describe, expect, it } from 'vitest';
import { formatCentavos, isValidPesoString, pesosToCentavos } from './money';

describe('money', () => {
  it('converts typed pesos to integer centavos without float maths', () => {
    expect(pesosToCentavos('150,000.00')).toBe(15000000);
    expect(pesosToCentavos('1,500.5')).toBe(150050);
    expect(pesosToCentavos('0.07')).toBe(7);
  });

  it('refuses more than two decimals and non-numbers', () => {
    expect(isValidPesoString('12.345')).toBe(false);
    expect(isValidPesoString('abc')).toBe(false);
    expect(() => pesosToCentavos('-5')).toThrow();
  });

  it('formats centavos as pesos', () => {
    expect(formatCentavos(15000000)).toBe('₱150,000.00');
  });
});
