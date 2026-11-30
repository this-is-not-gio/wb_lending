import { Role } from '@wb-lending/core';
import { ApplicationStatus } from './application.entity';

export type SlaState = 'ON_TRACK' | 'DUE_SOON' | 'BREACHED' | 'WAY_PAST';

export interface SlaPolicyEntry {
  /** Target time to leave the status, in wall-clock hours (no business calendar, PLT-005). Null: waiting on the borrower, no clock. */
  hours: number | null;
  /** Owner queue label shown in the work queue. */
  owner: string;
  /** The role that acts on a case in this status. */
  role: Role;
}

/** Closed statuses are null: no SLA and no owner. Any status not listed is treated as closed. INFO_REQUESTED has an owner but no hours. */
export const SLA_POLICY: Record<ApplicationStatus, SlaPolicyEntry | null> = {
  [ApplicationStatus.SUBMITTED]: { hours: 1, owner: 'Loan officers', role: Role.LOAN_OFFICER },
  [ApplicationStatus.REFERRED]: { hours: 8, owner: 'Loan officers', role: Role.LOAN_OFFICER },
  [ApplicationStatus.PENDING_APPROVAL]: { hours: 4, owner: 'Approvers', role: Role.APPROVER },
  [ApplicationStatus.PENDING_COMMITTEE]: { hours: 48, owner: 'Credit committee', role: Role.APPROVER },
  // Approved: an approver sends the offer next (24h).
  [ApplicationStatus.APPROVED]: { hours: 24, owner: 'Approvers', role: Role.APPROVER },
  // Offer sent or accepted: the borrower acts next, so no staff role owns it and there is no SLA clock.
  [ApplicationStatus.OFFER_SENT]: { hours: null, owner: 'Borrower', role: Role.BORROWER },
  [ApplicationStatus.OFFER_ACCEPTED]: { hours: null, owner: 'Borrower', role: Role.BORROWER },
  [ApplicationStatus.SIGNED]: { hours: 24, owner: 'Loan operations', role: Role.LOAN_OPS },
  [ApplicationStatus.PENDING_CHECKER]: { hours: 4, owner: 'Ops supervisor', role: Role.LOAN_OPS_SUPERVISOR },
  // Waiting on the borrower: the case keeps an owner queue (Loan officers) but has no SLA target.
  [ApplicationStatus.INFO_REQUESTED]: { hours: null, owner: 'Loan officers', role: Role.LOAN_OFFICER },
  [ApplicationStatus.DECLINED]: null,
  [ApplicationStatus.DISBURSED]: null,
  [ApplicationStatus.WITHDRAWN]: null,
  [ApplicationStatus.OFFER_DECLINED]: null,
};

export interface SlaResult {
  dueAt: Date;
  /** Whole minutes until due, rounded toward "less time left"; negative when overdue. */
  minutesLeft: number;
  state: SlaState;
}

/** DUE_SOON when 0 to 120 minutes are left, inclusive. */
export const DUE_SOON_MINUTES = 120;

const MINUTE_MS = 60_000;

export function policyFor(status: string): SlaPolicyEntry | null {
  return Object.prototype.hasOwnProperty.call(SLA_POLICY, status) ? SLA_POLICY[status as ApplicationStatus] : null;
}

/**
 * SLA of a case that entered `status` at `stageEnteredAt`. Null for closed or unknown statuses.
 * `now` is a parameter so callers and tests are deterministic.
 */
export function slaFor(status: string, stageEnteredAt: Date, now: Date): SlaResult | null {
  const policy = policyFor(status);
  if (!policy || policy.hours === null) return null;
  const targetMs = policy.hours * 60 * MINUTE_MS;
  const dueAt = new Date(stageEnteredAt.getTime() + targetMs);
  const msLeft = dueAt.getTime() - now.getTime();
  // floor: 119.5 minutes left reads as 119, so a case never looks safer than it is.
  const minutesLeft = Math.floor(msLeft / MINUTE_MS);
  let state: SlaState;
  if (msLeft < -targetMs) state = 'WAY_PAST';
  else if (msLeft < 0) state = 'BREACHED';
  else if (msLeft <= DUE_SOON_MINUTES * MINUTE_MS) state = 'DUE_SOON';
  else state = 'ON_TRACK';
  return { dueAt, minutesLeft, state };
}
