import type { RestructureStatus } from './types';

export const RESTRUCTURE_STATUS_LABEL: Record<RestructureStatus, string> = {
  REQUESTED: 'Requested', PROPOSED: 'Proposed', APPROVED: 'Approved', BOOKED: 'Booked', REJECTED: 'Rejected',
};

export const MIN_TENOR = 1;
export const MAX_TENOR = 36;

export const validTenor = (t: number) => Number.isInteger(t) && t >= MIN_TENOR && t <= MAX_TENOR;

/**
 * What the form shows before proposing: equal monthly installments in integer centavos with the remainder on the last
 * one, as the API builds them. Illustrative only: the API computes and stores the real preview (with dates) and checks
 * every rule.
 */
export function previewAmounts(outstandingCentavos: number, tenor: number): { count: number; eachCentavos: number; lastCentavos: number } | null {
  if (!validTenor(tenor) || !Number.isSafeInteger(outstandingCentavos) || outstandingCentavos <= 0) return null;
  const each = Math.floor(outstandingCentavos / tenor);
  return { count: tenor, eachCentavos: each, lastCentavos: outstandingCentavos - each * (tenor - 1) };
}
