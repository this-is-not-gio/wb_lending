import { describe, expect, it } from 'vitest';
import { formatBasisPoints, formatProbabilityOfDefault, formatRuleThreshold, formatRuleValue } from './decision';
import { DEMO_STAFF, STATUSES } from './config';

describe('formatBasisPoints / probability of default', () => {
  it.each([
    [2950, '29.50%'],
    [60, '0.60%'],
    [5, '0.05%'],
    [4000, '40.00%'],
    [0, '0.00%'],
  ])('%i -> %s', (bp, expected) => {
    expect(formatBasisPoints(bp)).toBe(expected);
    expect(formatProbabilityOfDefault(bp)).toBe(expected);
  });
  it('shows a dash when there is no value', () => {
    expect(formatProbabilityOfDefault(null)).toBe('—');
    expect(formatBasisPoints(undefined)).toBe('—');
  });
});

describe('rule formatting', () => {
  it('formats centavo values as pesos', () => {
    expect(formatRuleValue({ id: 'limit', value: 15000000 })).toBe('₱150,000.00');
    expect(formatRuleValue({ id: 'mismatch', value: 4000000 })).toBe('₱40,000.00');
    expect(formatRuleThreshold({ id: 'limit', threshold: '<= 30000000' })).toBe('≤ ₱300,000.00');
  });
  it('formats DTI basis points as a percent', () => {
    expect(formatRuleValue({ id: 'dti', value: 2950 })).toBe('29.50%');
    expect(formatRuleThreshold({ id: 'dti', threshold: '<= 4000 bps' })).toBe('≤ 40.00%');
  });
  it('formats flags, numbers, strings and null', () => {
    expect(formatRuleValue({ id: 'sanctions', value: false })).toBe('No');
    expect(formatRuleValue({ id: 'age', value: 34 })).toBe('34');
    expect(formatRuleValue({ id: 'thin', value: 'THIN' })).toBe('THIN');
    expect(formatRuleValue({ id: 'dti', value: null })).toBe('—');
    expect(formatRuleThreshold({ id: 'age', threshold: '21–65' })).toBe('21–65');
  });
});

describe('console config', () => {
  it('Sign-in list shows only people', () => {
    expect(DEMO_STAFF.map((s) => s.name)).toEqual(['Paolo Tan', 'Rina Aquino', 'Marco Bautista', 'Ella Reyes']);
    expect(DEMO_STAFF.some((s) => s.id === '00000000-0000-4000-8000-000000000000')).toBe(false);
    expect(DEMO_STAFF.every((s) => s.role !== ('SYSTEM' as string))).toBe(true);
  });
  it('Status filter covers the decided statuses', () => {
    expect(STATUSES).toEqual(expect.arrayContaining(['SUBMITTED', 'APPROVED', 'REFERRED', 'DECLINED']));
  });
});
