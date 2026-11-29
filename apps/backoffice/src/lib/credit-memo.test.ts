import { describe, expect, it } from 'vitest';
import { buildCreditMemo } from './credit-memo';
import type { Applicant, ApplicationView, DecisionRecord } from './types';

const application = { amount: 30000000, tenorMonths: 24, product: { id: 'p', code: 'PL', name: 'Salary loan' } } as unknown as ApplicationView;
const applicant = { id: 'a', fullName: 'Angela Reyes', dateOfBirth: '1980-03-10' } as Applicant;
const decision = {
  score: 748, grade: 'A', probabilityOfDefaultBp: 170, dtiBasisPoints: 2600,
  reasons: [{ code: 'REF_ABOVE_AUTO_LIMIT', staff: 'Amount above auto-approval limit.', borrower: 'b' }],
  inputSnapshot: {
    decisionDate: '2026-11-21',
    applicant: { dateOfBirth: '1980-03-10', yearsAsCustomer: 8, verifiedMonthlyIncomeCentavos: 11800000, stableInflow: true },
    bureau: { status: 'OK', fileType: 'FULL' },
  },
} as unknown as DecisionRecord;

describe('buildCreditMemo', () => {
  it('drafts a memo from the case data and leaves the recommendation blank', () => {
    const memo = buildCreditMemo({ application, applicant, decision });
    expect(memo).toContain('Applicant: Angela Reyes, 46.');
    expect(memo).toContain('Request: Salary loan ₱300,000.00 over 24 months.');
    expect(memo).toContain('Score: 748 (A), PD 1.70%.');
    expect(memo).toContain('Referral: Amount above auto-approval limit.');
    expect(memo.endsWith('Recommendation: ')).toBe(true);
  });
  it('still drafts without a decision', () => {
    const memo = buildCreditMemo({ application, applicant, decision: null });
    expect(memo).toContain('Applicant: Angela Reyes');
    expect(memo).not.toContain('Score:');
  });
});
