import { describe, expect, it } from 'vitest';
import { scopeText } from './scope';

describe('scopeText', () => {
  it('reads Authority ₱1,000,000 · grades A–C for an approver', () => {
    expect(scopeText(100000000, ['A', 'B', 'C'])).toBe('Authority ₱1,000,000 · grades A–C');
  });
  it('is an em dash without a limit', () => {
    expect(scopeText(null, [])).toBe('—');
  });
  it('lists non-consecutive grades and a single grade', () => {
    expect(scopeText(50000, ['A', 'C'])).toBe('Authority ₱500 · grades A, C');
    expect(scopeText(50000, ['B'])).toBe('Authority ₱500 · grades B');
  });
  it('keeps centavos that are not whole pesos', () => {
    expect(scopeText(150050, [])).toBe('Authority ₱1,500.50');
  });
});
