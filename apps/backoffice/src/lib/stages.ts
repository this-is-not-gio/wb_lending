import type { HistoryEntry } from './types';

export const STAGES = ['Submitted', 'Decision', 'Review', 'Approval', 'Offer', 'Booking', 'Pending checker', 'Disbursed'] as const;
export type StageState = 'done' | 'current' | 'todo' | 'skipped';
export interface StageMark { label: (typeof STAGES)[number]; state: StageState }
export interface StageTrack { stages: StageMark[]; stop: 'Declined' | 'Withdrawn' | 'Offer declined' | null }

const CURRENT_INDEX: Record<string, number> = {
  SUBMITTED: 0,
  REFERRED: 2,
  // Waiting on the borrower is still the Review stage.
  INFO_REQUESTED: 2,
  PENDING_APPROVAL: 3,
  PENDING_COMMITTEE: 3,
  APPROVED: 4,
  OFFER_SENT: 4,
  OFFER_ACCEPTED: 4,
  SIGNED: 5,
  PENDING_CHECKER: 6,
};
const REVIEW = 2;
const APPROVAL = 3;
const OFFER = 4;

/**
 * Lifecycle stages for the case page, from the status and the activity history.
 * Review and Approval are skipped on an auto-approved case (history never entered REFERRED or PENDING_APPROVAL).
 * A declined case lists only the stages it reached, then a Declined stop marker.
 */
export function stageTrack(status: string, history: Pick<HistoryEntry, 'toStatus'>[]): StageTrack {
  const reached = new Set(history.map((h) => h.toStatus));
  const referred = reached.has('REFERRED') || reached.has('PENDING_APPROVAL');

  if (status === 'OFFER_DECLINED') {
    // The borrower walked away after approval: every stage through Offer was reached.
    return { stages: STAGES.slice(0, OFFER + 1).map((label) => ({ label, state: 'done' as const })), stop: 'Offer declined' };
  }

  if (status === 'DECLINED' || status === 'WITHDRAWN') {
    // Withdrawal only happens from REFERRED or INFO_REQUESTED, so it always stops at Review.
    const last = reached.has('PENDING_APPROVAL') || reached.has('PENDING_COMMITTEE') ? APPROVAL : referred ? REVIEW : 1;
    return {
      stages: STAGES.slice(0, last + 1).map((label) => ({ label, state: 'done' as const })),
      stop: status === 'WITHDRAWN' ? 'Withdrawn' : 'Declined',
    };
  }

  const current = status === 'DISBURSED' ? STAGES.length : (CURRENT_INDEX[status] ?? 0);
  const stages = STAGES.map((label, i): StageMark => {
    if ((i === REVIEW || i === APPROVAL) && i < current && !referred) return { label, state: 'skipped' };
    if (i < current) return { label, state: 'done' };
    if (i === current) return { label, state: 'current' };
    return { label, state: 'todo' };
  });
  return { stages, stop: null };
}
