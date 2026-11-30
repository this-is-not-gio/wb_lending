import { statusMeta } from './status';
import type { HistoryEntry } from './types';

const RECOMMENDED: Record<string, string> = {
  APPROVE: 'recommended approving the application',
  DECLINE: 'recommended declining the application',
  COUNTER_OFFER: 'recommended a counter-offer',
  RETURN: 'sent the application back to the officer',
};

const OUTCOME: Record<string, string> = {
  APPROVE: 'approved the application automatically',
  REFER: 'referred the application for manual review',
  DECLINE: 'declined the application automatically',
};

const EXACT: Record<string, string> = {
  'Application submitted': 'submitted the application',
  'Returned to officer': 'sent the application back to the officer',
  Declined: 'declined the application',
  Approved: 'approved the application',
  'Booking prepared': 'prepared the loan booking for checking',
  'Booking rejected': 'rejected the booking and sent it back',
  'Loan booked and disbursed': 'confirmed the booking and released the funds',
  'Information requested': 'requested information from the borrower',
  'Borrower marked as complied': 'recorded that the borrower complied',
  'Application withdrawn': 'withdrew the application',
  'Escalated to Compliance (AML)': 'escalated the case to Compliance (AML)',
};

/** Plain-English sentence for an activity entry, completing "<actor> …". Unknown actions fall back to the stored text. */
export function activityMessage(action: string): string {
  const exact = EXACT[action];
  if (exact) return exact;
  // "Application withdrawn: <note>": the optional note follows the first colon and may itself contain one.
  const withdrawn = /^Application withdrawn: (.+)$/s.exec(action);
  if (withdrawn) return `withdrew the application: ${withdrawn[1]}`;
  // "Created from <draft source>": the source keeps its case (row numbers, email addresses).
  const created = /^Created from (.+)$/s.exec(action);
  if (created) return `created the application from ${created[1] === 'Form' ? 'a saved draft' : created[1]}`;
  const reassigned = /^Reassigned from (.+) to (.+)$/.exec(action);
  if (reassigned) return `reassigned the case from ${reassigned[1]} to ${reassigned[2]}`;
  const [prefix, value] = action.split(': ');
  if (value && prefix === 'Recommended') return RECOMMENDED[value] ?? `recommended ${value.toLowerCase().replace(/_/g, ' ')}`;
  if (value && prefix === 'Automated decision') return OUTCOME[value] ?? `made an automated decision: ${value.toLowerCase()}`;
  return action.replace(/_/g, ' ').toLowerCase();
}

/** "Submitted → Referred", or null when the entry did not move the status. */
export function statusChange(h: Pick<HistoryEntry, 'fromStatus' | 'toStatus'>): string | null {
  if (!h.toStatus || h.fromStatus === h.toStatus) return null;
  const to = statusMeta(h.toStatus).label;
  return h.fromStatus ? `${statusMeta(h.fromStatus).label} → ${to}` : to;
}
