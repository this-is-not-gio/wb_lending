export type StatusTone = 'neutral' | 'info' | 'warning' | 'success' | 'danger' | 'dark';

export interface StatusMeta {
  label: string;
  tone: StatusTone;
}

/**
 * Plain-English label and colour tone for every application status the API emits
 * (`ApplicationStatus` in packages/base; there is no BOOKED status — a booked loan is DISBURSED).
 * Keep in step with `STATUSES` in config.ts; status.test.ts fails when one is missing.
 */
const KNOWN: Record<string, StatusMeta> = {
  SUBMITTED: { label: 'Submitted', tone: 'neutral' },
  REFERRED: { label: 'Referred', tone: 'warning' },
  PENDING_APPROVAL: { label: 'Pending approval', tone: 'info' },
  PENDING_COMMITTEE: { label: 'Credit committee', tone: 'warning' },
  APPROVED: { label: 'Approved', tone: 'success' },
  DECLINED: { label: 'Declined', tone: 'danger' },
  PENDING_CHECKER: { label: 'Pending checker', tone: 'info' },
  DISBURSED: { label: 'Disbursed', tone: 'dark' },
  INFO_REQUESTED: { label: 'Info requested', tone: 'info' },
  WITHDRAWN: { label: 'Withdrawn', tone: 'neutral' },
  OFFER_SENT: { label: 'Offer sent', tone: 'info' },
  OFFER_ACCEPTED: { label: 'Offer accepted', tone: 'info' },
  OFFER_DECLINED: { label: 'Offer declined', tone: 'neutral' },
  SIGNED: { label: 'Signed', tone: 'success' },
};

/** An unknown status falls back to a neutral badge that shows the raw value. */
export function statusMeta(status: string): StatusMeta {
  return KNOWN[status] ?? { label: status, tone: 'neutral' };
}
