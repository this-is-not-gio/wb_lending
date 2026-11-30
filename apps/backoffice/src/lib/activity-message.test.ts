import { describe, expect, it } from 'vitest';
import { activityMessage, statusChange } from './activity-message';

describe('activityMessage', () => {
  it('words every action the API records', () => {
    expect(activityMessage('Application submitted')).toBe('submitted the application');
    expect(activityMessage('Created from Partner spreadsheet, row 2')).toBe('created the application from Partner spreadsheet, row 2');
    expect(activityMessage('Created from Form')).toBe('created the application from a saved draft');
    expect(activityMessage('Automated decision: REFER')).toBe('referred the application for manual review');
    expect(activityMessage('Automated decision: APPROVE')).toBe('approved the application automatically');
    expect(activityMessage('Recommended: COUNTER_OFFER')).toBe('recommended a counter-offer');
    expect(activityMessage('Recommended: RETURN')).toBe('sent the application back to the officer');
    expect(activityMessage('Approved')).toBe('approved the application');
    expect(activityMessage('Declined')).toBe('declined the application');
    expect(activityMessage('Booking prepared')).toBe('prepared the loan booking for checking');
    expect(activityMessage('Loan booked and disbursed')).toBe('confirmed the booking and released the funds');
  });
  it('words the information request actions', () => {
    expect(activityMessage('Information requested')).toBe('requested information from the borrower');
    expect(activityMessage('Borrower marked as complied')).toBe('recorded that the borrower complied');
    expect(activityMessage('Application withdrawn')).toBe('withdrew the application');
    expect(activityMessage('Application withdrawn: Borrower chose: another lender')).toBe(
      'withdrew the application: Borrower chose: another lender',
    );
    expect(activityMessage('Reassigned from unassigned to Paolo Tan')).toBe('reassigned the case from unassigned to Paolo Tan');
  });
  it('falls back to the stored text for an unknown action', () => {
    expect(activityMessage('SOMETHING_NEW')).toBe('something new');
  });
});

describe('statusChange', () => {
  it('shows plain status labels', () => {
    expect(statusChange({ fromStatus: 'SUBMITTED', toStatus: 'REFERRED' })).toBe('Submitted → Referred');
    expect(statusChange({ fromStatus: null, toStatus: 'SUBMITTED' })).toBe('Submitted');
    expect(statusChange({ fromStatus: 'APPROVED', toStatus: 'APPROVED' })).toBeNull();
  });
});
