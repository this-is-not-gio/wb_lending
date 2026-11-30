import type { WriteOffStatus } from './types';

export const WRITE_OFF_STATUS_LABEL: Record<WriteOffStatus, string> = {
  RECOMMENDED: 'Recommended', WRITTEN_OFF: 'Written off', REJECTED: 'Rejected',
};

/** Mirrors the API rule, for showing the Recommend action only. The API decides eligibility. */
export const WRITE_OFF_MIN_DPD = 120;

export const writeOffBadgeVariant = (s: WriteOffStatus) =>
  s === 'WRITTEN_OFF' ? 'destructive' : s === 'REJECTED' ? 'outline' : 'secondary';

/** Cosmetic: shown at 120+ DPD when the loan has no live request (RECOMMENDED or WRITTEN_OFF). */
export function canRecommendWriteOff(dpd: number, latest: WriteOffStatus | undefined): boolean {
  return dpd >= WRITE_OFF_MIN_DPD && latest !== 'RECOMMENDED' && latest !== 'WRITTEN_OFF';
}
