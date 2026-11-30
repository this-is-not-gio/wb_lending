import { describe, expect, it } from 'vitest';
import { previewAmounts, RESTRUCTURE_STATUS_LABEL, validTenor } from './restructure';

describe('previewAmounts', () => {
  it('splits integer centavos with the remainder on the last installment: ₱10,000.01 over 3 months', () => {
    expect(previewAmounts(1_000_001, 3)).toEqual({ count: 3, eachCentavos: 333_333, lastCentavos: 333_335 });
  });

  it('keeps the total exact for every tenor', () => {
    for (let t = 1; t <= 36; t++) {
      const p = previewAmounts(9_876_543, t)!;
      expect(p.eachCentavos * (t - 1) + p.lastCentavos).toBe(9_876_543);
    }
  });

  it('is null for an invalid tenor or a non-positive outstanding', () => {
    expect(previewAmounts(1_000, 0)).toBeNull();
    expect(previewAmounts(1_000, 37)).toBeNull();
    expect(previewAmounts(1_000, 6.5)).toBeNull();
    expect(previewAmounts(0, 12)).toBeNull();
  });
});

describe('validTenor', () => {
  it('accepts integers 1 to 36', () => {
    expect([1, 36].every(validTenor)).toBe(true);
    expect([0, 37, 1.5, NaN].some(validTenor)).toBe(false);
  });
});

describe('RESTRUCTURE_STATUS_LABEL', () => {
  it('labels every status', () => {
    expect(Object.values(RESTRUCTURE_STATUS_LABEL)).toEqual(['Requested', 'Proposed', 'Approved', 'Booked', 'Rejected']);
  });
});
