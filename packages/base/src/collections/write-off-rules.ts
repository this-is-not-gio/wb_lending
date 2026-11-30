/**
 * Write-off rules (LND-CLX-008). Pure functions, so they are unit tested without a database. Money is integer
 * centavos; dates are YYYY-MM-DD (Asia/Manila) (ADR-0001 R1, R2).
 */

/** From the collections strategy table: 120+ DPD is reviewed for write-off. */
export const WRITE_OFF_MIN_DPD = 120;

export type WriteOffStatus = 'RECOMMENDED' | 'WRITTEN_OFF' | 'REJECTED';
export const WRITE_OFF_STATUSES: readonly WriteOffStatus[] = ['RECOMMENDED', 'WRITTEN_OFF', 'REJECTED'];

/** A request in one of these statuses blocks a new recommendation (the partial unique index mirrors this). */
export const LIVE_WRITE_OFF_STATUSES: readonly WriteOffStatus[] = ['RECOMMENDED', 'WRITTEN_OFF'];

export interface RecommendWriteOffBody {
  reason: string;
}

export interface RejectWriteOffBody {
  reason: string;
}

export interface RecoveryBody {
  amountCentavos: number;
  receivedOn: string;
  note: string | null;
}

export interface RecoveryView {
  id: string;
  amountCentavos: number;
  receivedOn: string;
  note: string | null;
  recordedByName: string | null;
  createdAt: string;
}

export interface WriteOffView {
  id: string;
  loanAccountId: string;
  accountNumber: string;
  borrowerName: string;
  reason: string;
  status: WriteOffStatus;
  amountCentavos: number;
  recommendedByName: string | null;
  recommendedAt: string;
  approvedByName: string | null;
  approvedAt: string | null;
  rejectedByName: string | null;
  rejectedReason: string | null;
  rejectedAt: string | null;
  recoveries: RecoveryView[];
  recoveredCentavos: number;
  remainingCentavos: number;
}

export function canRecommend(dpd: number): boolean {
  return Number.isInteger(dpd) && dpd >= WRITE_OFF_MIN_DPD;
}

const TRANSITIONS: Record<WriteOffStatus, readonly WriteOffStatus[]> = {
  RECOMMENDED: ['WRITTEN_OFF', 'REJECTED'],
  WRITTEN_OFF: [],
  REJECTED: [],
};

export function canWriteOffTransition(from: WriteOffStatus, to: WriteOffStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

/** Written-off amount minus everything recovered so far; never negative. */
export function remaining(amountCentavos: number, recoveries: readonly number[]): number {
  const recovered = recoveries.reduce((s, r) => s + r, 0);
  return Math.max(0, amountCentavos - recovered);
}

/** A recovery must be a positive integer no larger than what is still unrecovered. */
export function recoveryAllowed(amountCentavos: number, recoveries: readonly number[], recovery: number): boolean {
  return Number.isInteger(recovery) && recovery > 0 && recovery <= remaining(amountCentavos, recoveries);
}
