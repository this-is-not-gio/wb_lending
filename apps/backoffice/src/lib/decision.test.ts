import { describe, expect, it } from 'vitest';
import { formatBasisPoints, formatProbabilityOfDefault, formatRuleThreshold, formatRuleValue, ruleLabel } from './decision';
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
  it('labels the AML screening rule', () => {
    expect(ruleLabel('screening')).toBe('AML screening');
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
    expect(DEMO_STAFF.map((s) => s.name)).toEqual(['Paolo Tan', 'Rina Aquino', 'Marco Bautista', 'Ella Reyes', 'Jun Ramos', 'Jose Santos', 'Maria Villareal', 'Leo Santiago', 'Diane Yu', 'Celia Ortiz']);
    expect(DEMO_STAFF.find((s) => s.name === 'Celia Ortiz')).toMatchObject({ role: 'CREDIT_RISK', employeeId: 'WB-1011' });
    expect(DEMO_STAFF.find((s) => s.name === 'Leo Santiago')?.role).toBe('TENANT_ADMIN');
    expect(DEMO_STAFF.find((s) => s.name === 'Diane Yu')).toMatchObject({ role: 'COMPLIANCE', employeeId: 'WB-1010' });
    expect(DEMO_STAFF.some((s) => s.id === '00000000-0000-4000-8000-000000000000')).toBe(false);
    expect(DEMO_STAFF.every((s) => s.role !== ('SYSTEM' as string))).toBe(true);
  });
  it('Status filter covers the decided statuses', () => {
    expect(STATUSES).toEqual(expect.arrayContaining(['SUBMITTED', 'APPROVED', 'REFERRED', 'DECLINED']));
  });
});

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { APPROVE_FROM, DECLINE_BELOW, SCORE_MAX, SCORE_MIN, formatRecordValue, notScoredReason, scorePosition } from './decision';

describe('score bands', () => {
  it('match the engine config', () => {
    // Read as text: importing the engine would pull in @wb-lending/core, which the backoffice does not depend on.
    const engine = readFileSync(path.resolve(__dirname, '../../../../packages/base/src/decisioning/engine/config.ts'), 'utf8');
    const num = (re: RegExp) => Number(re.exec(engine)?.[1]);
    expect(DECLINE_BELOW).toBe(num(/declineBelow:\s*(\d+)/));
    expect(APPROVE_FROM).toBe(num(/approveFrom:\s*(\d+)/));
    expect(SCORE_MIN).toBe(num(/\bmin:\s*(\d+),\s+max:/));
    expect(SCORE_MAX).toBe(num(/\bmax:\s*(\d+),\s+grades:/));
  });
  it('positions a score along the scale', () => {
    expect(scorePosition(450)).toBe(0);
    expect(scorePosition(820)).toBe(100);
    expect(scorePosition(612)).toBe(44); // (612-450)/370
    expect(scorePosition(100)).toBe(0);
    expect(scorePosition(900)).toBe(100);
  });
});

describe('notScoredReason', () => {
  it('names a knockout or the bureau', () => {
    const ko = { ruleResults: [{ id: 'sanctions', type: 'KNOCKOUT', passed: false, value: true, threshold: 'none', reasonCode: 'X' }] } as never;
    expect(notScoredReason(ko)).toMatch(/knockout/i);
    expect(notScoredReason({ ruleResults: [] })).toMatch(/bureau/i);
  });
});

describe('formatRecordValue', () => {
  it('formats money with raw centavos in brackets', () => {
    expect(formatRecordValue('amountCentavos', 15000000)).toBe('₱150,000.00 [15000000]');
  });
  it('formats booleans, nulls and plain values', () => {
    expect(formatRecordValue('stableInflow', true)).toBe('Yes');
    expect(formatRecordValue('stableInflow', false)).toBe('No');
    expect(formatRecordValue('x', null)).toBe('—');
    expect(formatRecordValue('tenorMonths', 24)).toBe('24');
  });
});
