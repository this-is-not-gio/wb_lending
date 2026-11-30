import type { CoreInstallment } from '@wb-lending/contracts';
import { addMonths } from '../booking/schedule/pricing';

/**
 * Restructuring rules (LND-CLX-005). Pure functions, so they are unit tested without a database. Dates are
 * YYYY-MM-DD (Asia/Manila); money is integer centavos (ADR-0001 R1, R2).
 */

export const RESTRUCTURE_MIN_TENOR = 1;
export const RESTRUCTURE_MAX_TENOR = 36;

export type RestructureStatus = 'REQUESTED' | 'PROPOSED' | 'APPROVED' | 'BOOKED' | 'REJECTED';
export type RestructureSource = 'BORROWER' | 'COLLECTOR';

/** A request in one of these statuses blocks a new request on the loan. */
export const ACTIVE_RESTRUCTURE_STATUSES: readonly RestructureStatus[] = ['REQUESTED', 'PROPOSED', 'APPROVED'];

export interface PreviewInstallment {
  number: number;
  dueDate: string;
  principalCentavos: number;
  interestCentavos: number;
  totalCentavos: number;
}

export interface ProposeBody {
  tenorMonths: number;
  holiday: boolean;
}

export interface CreateRestructureBody extends ProposeBody {
  reason: string;
}

export interface RejectBody {
  reason: string;
}

export interface RestructureView {
  id: string;
  loanAccountId: string;
  accountNumber: string;
  borrowerName: string;
  source: RestructureSource;
  reason: string;
  status: RestructureStatus;
  tenorMonths: number | null;
  holiday: boolean | null;
  outstandingPrincipalCentavos: number | null;
  preview: PreviewInstallment[] | null;
  proposedByName: string | null;
  proposedAt: string | null;
  approvedByName: string | null;
  approvedAt: string | null;
  bookedAt: string | null;
  rejectedByName: string | null;
  rejectedReason: string | null;
  rejectedAt: string | null;
  createdAt: string;
}

/** Latest request on the loan collection view. */
export type LoanRestructure = RestructureView;

export const validTenor = (t: unknown): t is number =>
  typeof t === 'number' && Number.isInteger(t) && t >= RESTRUCTURE_MIN_TENOR && t <= RESTRUCTURE_MAX_TENOR;

/**
 * The new schedule: the outstanding principal split into `tenor` equal monthly installments, the remainder on the last
 * one, no interest or fees. The first due date is the business date + 1 month, or + 2 with the payment holiday.
 */
export function restructureSchedule(
  outstandingCentavos: number,
  tenor: number,
  holiday: boolean,
  businessDate: string,
): PreviewInstallment[] {
  if (!validTenor(tenor)) throw new Error(`tenor must be an integer from ${RESTRUCTURE_MIN_TENOR} to ${RESTRUCTURE_MAX_TENOR}`);
  if (!Number.isSafeInteger(outstandingCentavos) || outstandingCentavos <= 0) throw new Error('outstanding principal must be positive centavos');
  const each = Math.floor(outstandingCentavos / tenor);
  const first = addMonths(businessDate, holiday ? 2 : 1);
  return Array.from({ length: tenor }, (_, i) => {
    const amount = i === tenor - 1 ? outstandingCentavos - each * (tenor - 1) : each;
    return { number: i + 1, dueDate: addMonths(first, i), principalCentavos: amount, interestCentavos: 0, totalCentavos: amount };
  });
}

/** The same installments in the core banking port's shape, numbered from `startNumber`. */
export function toCoreSchedule(preview: PreviewInstallment[], startNumber = 1): CoreInstallment[] {
  return preview.map((i, k) => ({ ...i, number: startNumber + k }));
}

const TRANSITIONS: Record<RestructureStatus, readonly RestructureStatus[]> = {
  REQUESTED: ['PROPOSED', 'REJECTED'],
  PROPOSED: ['APPROVED', 'REJECTED'],
  APPROVED: ['BOOKED'],
  BOOKED: [],
  REJECTED: [],
};

export function canTransition(from: RestructureStatus, to: RestructureStatus): boolean {
  return TRANSITIONS[from].includes(to);
}
