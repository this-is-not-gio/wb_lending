import { Role } from '@wb-lending/core';
import { assertMakerChecker, canApprove, MakerCheckerError, type ApproverFacts } from './authority';

const rina: ApproverFacts = { id: 'rina', role: Role.APPROVER, approvalLimitCentavos: 100_000_000, allowedGrades: ['A', 'B', 'C'] };
const paolo: ApproverFacts = { id: 'paolo', role: Role.LOAN_OFFICER, approvalLimitCentavos: null, allowedGrades: [] };

describe('Approver authority limit', () => {
  it('F2 within authority', () => expect(canApprove(rina, 12_000_000, 'C')).toEqual({ allowed: true }));
  it('At the limit', () => expect(canApprove(rina, 100_000_000, 'B')).toEqual({ allowed: true }));
  it('Above limit', () =>
    expect(canApprove(rina, 100_000_001, 'A')).toMatchObject({ allowed: false, reason: 'ABOVE_AUTHORITY', hint: expect.stringMatching(/credit committee/) }));
  it('Grade not allowed', () => expect(canApprove(rina, 10_000_000, 'D')).toMatchObject({ allowed: false, reason: 'GRADE_NOT_ALLOWED' }));
  it('Officer cannot approve', () => expect(canApprove(paolo, 10_000_000, 'A')).toMatchObject({ allowed: false, reason: 'NOT_APPROVER' }));
  it('F5 ₱4.5M home loan is above Rina\'s authority', () =>
    expect(canApprove(rina, 450_000_000, 'B')).toMatchObject({ allowed: false, reason: 'ABOVE_AUTHORITY', hint: expect.stringMatching(/credit committee/i) }));
});

describe('Maker-checker', () => {
  it('Booking checked by its maker', () => {
    expect(() => assertMakerChecker('marco', 'marco')).toThrow(MakerCheckerError);
    expect(() => assertMakerChecker('marco', 'marco')).toThrow(expect.objectContaining({ code: 'SAME_MAKER_CHECKER' }));
  });
  it('Different checker', () => expect(() => assertMakerChecker('marco', 'ella')).not.toThrow());
});
