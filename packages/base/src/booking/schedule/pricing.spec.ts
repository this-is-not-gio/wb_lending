import { addMonths, buildSchedule, price, type PricingGrade } from './pricing';

describe('Rate and fee by grade', () => {
  it('F1 pricing', () => {
    const p = price(15_000_000, 24, 'A');
    expect(p).toMatchObject({ totalInterestCentavos: 4_320_000, processingFeeCentavos: 300_000, installmentCentavos: 805_000 });
  });

  it('Fractional money rejected', () => {
    expect(() => price(15_000_000.5, 24, 'A')).toThrow();
    expect(() => price(Number.MAX_SAFE_INTEGER + 2, 24, 'A')).toThrow();
    expect(() => price(15_000_000, 0, 'A')).toThrow();
  });

  it('interest rounds half-up to the centavo', () => {
    // 2_000_001 x 1.6% x 1 = 32_000.016 -> 32_000 ; 2_000_032 x 1.6% = 32_000.512 -> 32_001
    expect(price(2_000_001, 1, 'C').totalInterestCentavos).toBe(32_000);
    expect(price(2_000_032, 1, 'C').totalInterestCentavos).toBe(32_001);
  });
});

describe('Exact schedule with remainder on last installment', () => {
  it('F2 counter-offer schedule', () => {
    const p = price(12_000_000, 36, 'C');
    expect(p.totalInterestCentavos).toBe(6_912_000);
    const s = buildSchedule(p, '2027-01-15');
    expect(s).toHaveLength(36);
    expect(s.slice(0, 35).every((i) => i.totalCentavos === 525_333)).toBe(true);
    expect(s[35].totalCentavos).toBe(525_345);
    expect(s.reduce((a, i) => a + i.totalCentavos, 0)).toBe(18_912_000);
    expect(s[0].dueDate).toBe('2027-01-15');
    expect(s[35].dueDate).toBe('2029-12-15');
  });

  it('Totals always reconcile', () => {
    const principals = [2_000_000, 2_000_001, 12_345_678, 30_000_000, 49_999_999, 50_000_000];
    for (const grade of ['A', 'B', 'C', 'D', 'E'] as PricingGrade[]) {
      for (let tenor = 6; tenor <= 36; tenor++) {
        for (const principal of principals) {
          const p = price(principal, tenor, grade);
          const s = buildSchedule(p, '2027-01-31');
          const sum = (k: 'totalCentavos' | 'principalCentavos' | 'interestCentavos') => s.reduce((a, i) => a + i[k], 0);
          expect(sum('totalCentavos')).toBe(principal + p.totalInterestCentavos);
          expect(sum('principalCentavos')).toBe(principal);
          expect(sum('interestCentavos')).toBe(p.totalInterestCentavos);
          expect(s.every((i) => i.totalCentavos > 0 && Number.isInteger(i.totalCentavos))).toBe(true);
          expect(s[s.length - 1].totalCentavos).toBeGreaterThanOrEqual(s[0].totalCentavos);
        }
      }
    }
  });

  it('month-end due dates clamp', () => {
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28');
    expect(addMonths('2028-01-31', 1)).toBe('2028-02-29');
  });
});
