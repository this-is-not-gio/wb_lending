import { describe, expect, it } from 'vitest';
import { caseBanner } from './case-banner';
import type { DecisionRecord } from './types';

const rec = (over: Partial<DecisionRecord>) => ({ outcome: 'APPROVE', score: 746, grade: 'A', reasons: [], ...over }) as DecisionRecord;

describe('caseBanner', () => {
  it('APPROVE is ok with score and grade', () => {
    const b = caseBanner(rec({}))!;
    expect(b.tone).toBe('ok');
    expect(b.headline).toBe('Auto-approved');
    expect(b.detail).toBe('Score 746 (A) in the auto-approve band; all policy rules passed.');
  });
  it('REFER is warn and lists reasons', () => {
    const b = caseBanner(rec({ outcome: 'REFER', reasons: [{ code: 'A', staff: 'Thin file.', borrower: '' }, { code: 'B', staff: 'Grey zone.', borrower: '' }] }))!;
    expect(b.tone).toBe('warn');
    expect(b.headline).toBe('Referred to human review');
    expect(b.detail).toBe('Thin file. Grey zone.');
  });
  it('DECLINE is danger with reasons and the borrower note', () => {
    const b = caseBanner(rec({ outcome: 'DECLINE', score: null, grade: null, reasons: [{ code: 'S', staff: 'Sanctions match.', borrower: '' }] }))!;
    expect(b.tone).toBe('danger');
    expect(b.headline).toBe('Auto-declined');
    expect(b.detail).toContain('Sanctions match.');
    expect(b.detail).toContain('without scores');
  });
  it('no decision gives no banner', () => {
    expect(caseBanner(null)).toBeNull();
  });
});
