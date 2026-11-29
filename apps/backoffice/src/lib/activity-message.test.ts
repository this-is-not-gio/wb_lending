import { describe, expect, it } from 'vitest';
import { activityMessage, statusChange } from './activity-message';

describe('activityMessage', () => {
  it('words every action the API records', () => {
    expect(activityMessage('Application submitted')).toBe('submitted the application');
    expect(activityMessage('Automated decision: REFER')).toBe('referred the application for manual review');
    expect(activityMessage('Automated decision: APPROVE')).toBe('approved the application automatically');
    expect(activityMessage('Recommended: COUNTER_OFFER')).toBe('recommended a counter-offer');
    expect(activityMessage('Recommended: RETURN')).toBe('sent the application back to the officer');
    expect(activityMessage('Approved')).toBe('approved the application');
    expect(activityMessage('Declined')).toBe('declined the application');
    expect(activityMessage('Booking prepared')).toBe('prepared the loan booking for checking');
    expect(activityMessage('Loan booked and disbursed')).toBe('confirmed the booking and released the funds');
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
