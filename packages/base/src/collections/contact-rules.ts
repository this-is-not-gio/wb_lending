import type { CollectionChannel } from './collection-activity.entity';

/**
 * Contact rules (LND-CLX-004, LND-CLX-007, CMP-009). Pure functions of the business clock, the contacts already
 * made today and the loan's DPD, so they are unit tested without a database and shared by the POST and the view.
 */

/** Allowed contact window in Asia/Manila. Half-open: 08:00 <= t < 20:00. */
export const CONTACT_WINDOW = { start: '08:00', end: '20:00' } as const;
export const DAILY_CONTACT_LIMIT = 3;

export type BlockedReason = 'NOT_DELINQUENT' | 'CONTACT_HOURS' | 'CONTACT_LIMIT';

export interface ContactRules {
  allowedNow: boolean;
  blockedReason: BlockedReason | null;
  contactsToday: number;
  dailyLimit: number;
  window: { start: string; end: string; timeZone: 'Asia/Manila' };
}

const MANILA_CLOCK = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Manila', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

/** Hour and minute of an instant in Asia/Manila. */
export function manilaTime(at: Date): { hour: number; minute: number } {
  const parts = MANILA_CLOCK.formatToParts(at);
  const num = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? '0');
  return { hour: num('hour'), minute: num('minute') };
}

const minutesOf = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

export function withinContactHours(at: Date): boolean {
  const { hour, minute } = manilaTime(at);
  const t = hour * 60 + minute;
  return t >= minutesOf(CONTACT_WINDOW.start) && t < minutesOf(CONTACT_WINDOW.end);
}

/** Checks in order NOT_DELINQUENT, CONTACT_HOURS, CONTACT_LIMIT so the most basic reason is reported first. */
export function contactRules(input: { now: Date; contactsToday: number; dpd: number }): ContactRules {
  let blockedReason: BlockedReason | null = null;
  if (input.dpd <= 0) blockedReason = 'NOT_DELINQUENT';
  else if (!withinContactHours(input.now)) blockedReason = 'CONTACT_HOURS';
  else if (input.contactsToday >= DAILY_CONTACT_LIMIT) blockedReason = 'CONTACT_LIMIT';
  return {
    allowedNow: blockedReason === null,
    blockedReason,
    contactsToday: input.contactsToday,
    dailyLimit: DAILY_CONTACT_LIMIT,
    window: { ...CONTACT_WINDOW, timeZone: 'Asia/Manila' },
  };
}

/** Outcomes a collector may log, by channel. */
export const CONTACT_OUTCOMES: Readonly<Record<CollectionChannel, readonly string[]>> = Object.freeze({
  CALL: ['SPOKE', 'NO_ANSWER', 'WRONG_NUMBER', 'REFUSED'],
  SMS: ['SMS_SENT'],
});

export const NOTE_MAX_LENGTH = 500;

const OUTCOME_LABEL: Record<string, string> = {
  SPOKE: 'Spoke', NO_ANSWER: 'No answer', WRONG_NUMBER: 'Wrong number', REFUSED: 'Refused',
};

/** e.g. "Call · Spoke: Will pay Friday" or "SMS sent". */
export function contactSummary(channel: CollectionChannel, outcome: string, note?: string | null): string {
  const text = note?.trim();
  if (channel === 'SMS') return text ? `SMS sent: ${text}` : 'SMS sent';
  const base = `Call · ${OUTCOME_LABEL[outcome] ?? outcome}`;
  return text ? `${base}: ${text}` : base;
}
