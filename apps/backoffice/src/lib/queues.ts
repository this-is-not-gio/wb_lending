import type { ApplicationSummary, Role, SlaState } from './types';

/**
 * Status -> the role that acts on a case in it. Mirrors `SLA_POLICY` in packages/base (the API owns the SLA
 * rules and enforces who may act); this only decides what "My queue" shows, so it is cosmetic.
 * queues.test.ts reads the API table and fails if the two drift. Closed statuses are absent.
 */
export const QUEUE_ROLE: Record<string, Role | 'BORROWER'> = {
  SUBMITTED: 'LOAN_OFFICER',
  REFERRED: 'LOAN_OFFICER',
  // Waiting on the borrower: no SLA, but it stays in the loan officer's queue.
  INFO_REQUESTED: 'LOAN_OFFICER',
  PENDING_APPROVAL: 'APPROVER',
  PENDING_COMMITTEE: 'APPROVER',
  // Approved but not yet sent: an approver sends the offer.
  APPROVED: 'APPROVER',
  // Offer held with the borrower (accept, then sign): no staff queue owns the case until it is SIGNED.
  OFFER_SENT: 'BORROWER',
  OFFER_ACCEPTED: 'BORROWER',
  SIGNED: 'LOAN_OPS',
  PENDING_CHECKER: 'LOAN_OPS_SUPERVISOR',
};

export type QueueTab = 'mine' | 'open' | 'closed' | 'all';
export const QUEUE_TABS: readonly QueueTab[] = ['mine', 'open', 'closed', 'all'];

/** `?tab=` value to a tab; anything missing or unknown falls back to "mine". */
export function parseTab(value: string | string[] | undefined): QueueTab {
  const v = Array.isArray(value) ? value[0] : value;
  return QUEUE_TABS.find((t) => t === v) ?? 'mine';
}

const isOpen = (r: ApplicationSummary) => Object.prototype.hasOwnProperty.call(QUEUE_ROLE, r.status);

export interface QueueLists {
  mine: ApplicationSummary[];
  open: ApplicationSummary[];
  closed: ApplicationSummary[];
  all: ApplicationSummary[];
}

export function queueTabs(rows: ApplicationSummary[], role: Role): QueueLists {
  return {
    mine: rows.filter((r) => QUEUE_ROLE[r.status] === role),
    open: rows.filter(isOpen),
    closed: rows.filter((r) => !isOpen(r)),
    all: rows,
  };
}

export interface Kpis {
  /** BREACHED plus WAY_PAST. */
  breached: number;
  dueSoon: number;
  /** A subset of breached, shown separately. */
  wayPast: number;
  total: number;
}

/** Counts across all cases (the team view), not only "my queue". */
export function kpis(rows: ApplicationSummary[]): Kpis {
  const n = (...s: SlaState[]) => rows.filter((r) => r.slaState && s.includes(r.slaState)).length;
  return { breached: n('BREACHED', 'WAY_PAST'), dueSoon: n('DUE_SOON'), wayPast: n('WAY_PAST'), total: rows.length };
}

export type SlaTone = 'ok' | 'warn' | 'bad' | 'critical' | 'none';

const TONE: Record<SlaState, SlaTone> = { ON_TRACK: 'ok', DUE_SOON: 'warn', BREACHED: 'bad', WAY_PAST: 'critical' };

/**
 * "5h left", "45m left", "2h over". Rounds toward the safer side: hours left are floored, hours over are
 * ceiled; under one hour shows minutes. Closed cases (no state) show a dash.
 */
export function slaLabel(minutesLeft: number | null, state: SlaState | null): { text: string; tone: SlaTone } {
  if (minutesLeft == null || state == null || !Number.isFinite(minutesLeft)) return { text: '—', tone: 'none' };
  const tone = TONE[state];
  if (minutesLeft >= 0) {
    return { text: minutesLeft < 60 ? `${minutesLeft}m left` : `${Math.floor(minutesLeft / 60)}h left`, tone };
  }
  const over = -minutesLeft;
  return { text: over < 60 ? `${over}m over` : `${Math.ceil(over / 60)}h over`, tone };
}

/** Role-specific page description. */
export function queueDescription(role: Role): string {
  switch (role) {
    case 'LOAN_OFFICER':
      return 'Cases referred to you for a recommendation. Review each one, then recommend approve, counter-offer or decline.';
    case 'APPROVER':
      return 'Cases recommended for your decision, and cases waiting for credit committee. Review the recommendation, then approve, counter-offer or decline within your authority.';
    case 'LOAN_OPS':
      return 'Signed cases ready for booking. Prepare the loan account and repayment schedule, then pass it on for confirmation.';
    case 'LOAN_OPS_SUPERVISOR':
      return 'Prepared bookings waiting on you. Confirm each one to book the loan and release the funds.';
    case 'COLLECTIONS':
      return 'Collections works delinquent loans from the Collections page, not application queues.';
    case 'COMPLIANCE':
      return 'Read-only view of every application. Sanctions declines are escalated to you under AML escalations.';
    case 'TENANT_ADMIN':
      return 'Case queues are not available to the tenant administrator.';
    case 'CREDIT_RISK':
      return 'Case queues are not available to credit risk. Configure products and policy instead.';
  }
}
