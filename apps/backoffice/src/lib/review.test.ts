import { describe, expect, it } from 'vitest';
import { COMMITTEE_NOTE, goesToCommittee, previewMonthlyPayment, refusalMessage, replacedTerms } from './review';
import type { ReviewAction } from './types';

describe('replacedTerms', () => {
  const act = (over: Partial<ReviewAction>): ReviewAction => ({
    id: 1, kind: 'RECOMMENDATION', action: 'APPROVE', actorId: 'o', actorName: 'Paolo Tan', reasonCode: null, note: null,
    amountCentavos: null, tenorMonths: null, createdAt: '2026-11-30T01:00:00.000Z', ...over,
  });
  const counter = act({ action: 'COUNTER_OFFER', amountCentavos: 12_000_000, tenorMonths: 36 });

  it('is the latest counter-offer while it awaits approval', () => {
    expect(replacedTerms([counter], null)).toEqual({ amount: 12_000_000, tenorMonths: 36 });
  });
  it('is the approved terms once approved', () => {
    expect(replacedTerms([counter], { amount: 12_000_000, tenorMonths: 36, grade: 'C', monthlyPaymentCentavos: 525_333 })).toEqual({ amount: 12_000_000, tenorMonths: 36 });
  });
  it('is null when the latest action is not a counter-offer, or there are no actions', () => {
    expect(replacedTerms([], null)).toBeNull();
    expect(replacedTerms([counter, act({ id: 2, kind: 'APPROVAL', action: 'RETURN' })], null)).toBeNull();
    expect(replacedTerms([act({})], null)).toBeNull();
  });
});

describe('previewMonthlyPayment', () => {
  it('matches the API price() for the F2 counter-offer (₱120,000 over 36 months, grade C)', () => {
    // interest 12000000 x 160bp x 36 = 6912000; total 18912000; floor(18912000 / 36) = 525333
    expect(previewMonthlyPayment(12_000_000, 36, 'C')).toBe(525_333);
  });

  it('matches the API price() for another grade and a remainder (₱50,000 over 12 months, grade A)', () => {
    // interest 5000000 x 120bp x 12 = 720000; total 5720000; floor(5720000 / 12) = 476666
    expect(previewMonthlyPayment(5_000_000, 12, 'A')).toBe(476_666);
  });

  it('returns whole centavos', () => {
    expect(Number.isInteger(previewMonthlyPayment(12_345_678, 7, 'B'))).toBe(true);
  });

  it('is null without a grade or for invalid input', () => {
    expect(previewMonthlyPayment(12_000_000, 36, null)).toBeNull();
    expect(previewMonthlyPayment(0, 36, 'C')).toBeNull();
    expect(previewMonthlyPayment(12_000_000, 0, 'C')).toBeNull();
  });
});

describe('refusalMessage', () => {
  it('shows the above-authority refusal with its hint (Blocked approval shown)', () => {
    expect(
      refusalMessage({ type: '/problems/authority-breach', reason: 'ABOVE_AUTHORITY', hint: 'Route to credit committee.' }),
    ).toBe('Above your approval authority. Route to credit committee.');
  });

  it('covers grade, ungraded and maker-checker refusals', () => {
    expect(refusalMessage({ type: '/problems/authority-breach', reason: 'GRADE_NOT_ALLOWED', hint: 'Route to credit committee.' })).toMatch(
      /outside your approval authority\. Route to credit committee\.$/,
    );
    expect(refusalMessage({ type: '/problems/authority-breach', reason: 'NO_GRADE', hint: 'Route to credit committee.' })).toMatch(/no grade/);
    expect(refusalMessage({ type: '/problems/maker-checker' })).toMatch(/cannot approve or decline/);
  });

  it('falls back to the problem detail and field errors', () => {
    expect(refusalMessage({ detail: 'The recommendation is incomplete.', errors: ['reasonCode is required'] })).toBe(
      'The recommendation is incomplete. reasonCode is required',
    );
  });
});

describe('refusalMessage friendly wording', () => {
  it('rewrites the missing-note validation error for a person', () => {
    const msg = refusalMessage({ detail: 'The recommendation is incomplete. note is required when the reason is RR_OTHER' });
    expect(msg).toBe('Please add a rationale. It is required when the reason is "Other".');
  });
  it('passes unknown details through unchanged', () => {
    expect(refusalMessage({ detail: 'Something else went wrong.' })).toBe('Something else went wrong.');
  });
});

describe('goesToCommittee', () => {
  it('approve above ₱1,000,000 goes to committee', () => expect(goesToCommittee('APPROVE', 450_000_000)).toBe(true));
  it('one centavo above goes to committee', () => expect(goesToCommittee('COUNTER_OFFER', 100_000_001)).toBe(true));
  it('exactly ₱1,000,000 stays with an approver', () => expect(goesToCommittee('APPROVE', 100_000_000)).toBe(false));
  it('counter-offer below the threshold stays with an approver', () => expect(goesToCommittee('COUNTER_OFFER', 90_000_000)).toBe(false));
  it('decline never goes to committee', () => expect(goesToCommittee('DECLINE', 450_000_000)).toBe(false));
  it('note text', () => expect(COMMITTEE_NOTE).toBe('Goes to credit committee (above ₱1,000,000)'));
  it('refusal text for the threshold', () =>
    expect(refusalMessage({ type: '/problems/authority-breach', reason: 'ABOVE_COMMITTEE_THRESHOLD', hint: 'Route to credit committee.' })).toMatch(/committee threshold/));
});
