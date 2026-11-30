import type { BlockedReason, ContactChannel, ContactRules, PromiseStatus } from './types';

/** Outcomes a collector may log, by channel. Mirrors the API's table; the API is what enforces it. */
export const CONTACT_OUTCOMES: Record<ContactChannel, { value: string; label: string }[]> = {
  CALL: [
    { value: 'SPOKE', label: 'Spoke to borrower' },
    { value: 'NO_ANSWER', label: 'No answer' },
    { value: 'WRONG_NUMBER', label: 'Wrong number' },
    { value: 'REFUSED', label: 'Refused to talk' },
  ],
  SMS: [{ value: 'SMS_SENT', label: 'SMS sent' }],
};

export const NOTE_MAX_LENGTH = 500;

export const PROMISE_STATUS_LABEL: Record<PromiseStatus, string> = { OPEN: 'Open', KEPT: 'Kept', BROKEN: 'Broken' };

/** Plain-language reason a contact is blocked right now, or null when it is allowed. */
export function blockedMessage(rules: ContactRules): string | null {
  const reason: BlockedReason | null = rules.blockedReason;
  switch (reason) {
    case 'CONTACT_HOURS': return 'Outside contact hours (8:00 AM–8:00 PM Manila)';
    case 'CONTACT_LIMIT': return `Daily limit reached (${rules.contactsToday} of ${rules.dailyLimit})`;
    case 'NOT_DELINQUENT': return 'Loan is current';
    default: return null;
  }
}
