import type { ApprovedTerms, ProblemDetails, ReviewAction } from './types';

export const REASON_LABELS: Record<string, string> = {
  RR_THIN_FILE_MITIGATED: 'Thin bureau file, mitigated by other evidence',
  RR_INCOME_VERIFIED: 'Income verified by the officer',
  RR_REDUCED_EXPOSURE: 'Reduced exposure through a smaller amount or shorter tenor',
  RR_GREY_ZONE_ACCEPTABLE: 'Score in the grey zone but risk is acceptable',
  RR_POLICY_CONCERN: 'Policy or affordability concern',
  RR_OTHER: 'Other (note required)',
};

/** Flat monthly add-on rate by grade in basis points. UX preview only: the API's price() is the authority. */
const MONTHLY_ADD_ON_BPS: Record<string, number> = { A: 120, B: 140, C: 160, D: 180, E: 200 };

/**
 * Monthly payment preview for a counter-offer, in integer centavos (BigInt, no floats).
 * Mirrors the API rule: interest = principal x rate x tenor, half-up; installment = floor(total / tenor).
 * Returns null when the inputs are not a valid preview.
 */
export function previewMonthlyPayment(amountCentavos: number, tenorMonths: number, grade: string | null): number | null {
  const bps = grade ? MONTHLY_ADD_ON_BPS[grade] : undefined;
  if (!bps || !Number.isSafeInteger(amountCentavos) || amountCentavos <= 0) return null;
  if (!Number.isInteger(tenorMonths) || tenorMonths < 1) return null;
  const principal = BigInt(amountCentavos);
  const rate = BigInt(bps * tenorMonths);
  const interest = (principal * rate + 5_000n) / 10_000n;
  return Number((principal + interest) / BigInt(tenorMonths));
}

/** Plain-language versions of validation messages the API words for developers; anything unknown passes through. */
function friendlyDetail(detail: string | undefined): string | undefined {
  const other = detail?.match(/note is required when the reason is (\w+)/);
  if (other) {
    const label = REASON_LABELS[other[1]]?.replace(/ \(note required\)$/, '') ?? other[1];
    return `Please add a rationale. It is required when the reason is "${label}".`;
  }
  return detail;
}

/** Staff-facing text for an API refusal on the review endpoints. */
export function refusalMessage(problem: Pick<ProblemDetails, 'type' | 'reason' | 'hint' | 'detail' | 'title' | 'errors'>): string {
  const hint = problem.hint ?? 'Route to credit committee.';
  if (problem.type === '/problems/authority-breach') {
    switch (problem.reason) {
      case 'ABOVE_AUTHORITY':
        return `Above your approval authority. ${hint}`;
      case 'GRADE_NOT_ALLOWED':
        return `This risk grade is outside your approval authority. ${hint}`;
      case 'NO_GRADE':
        return `This referral has no grade, so it cannot be approved here. ${hint}`;
      default:
        return `${problem.detail ?? 'Approval refused.'} ${hint}`;
    }
  }
  if (problem.type === '/problems/maker-checker') {
    return 'You made this recommendation, so you cannot approve or decline it. A different approver must act.';
  }
  const detail = friendlyDetail(problem.detail) ?? problem.title ?? 'The request was refused.';
  return problem.errors?.length ? `${detail} ${problem.errors.join('; ')}` : detail;
}

/**
 * The terms the case is now on, when they replace what the borrower asked for: the approved terms once approved,
 * otherwise the latest review action if it is a counter-offer. Null when nothing replaces the request.
 * Display only: the API holds the real terms.
 */
export function replacedTerms(
  actions: ReviewAction[],
  approvedTerms: ApprovedTerms | null,
): { amount: number; tenorMonths: number } | null {
  if (approvedTerms) return { amount: approvedTerms.amount, tenorMonths: approvedTerms.tenorMonths };
  const last = actions[actions.length - 1];
  if (last?.action === 'COUNTER_OFFER' && last.amountCentavos != null && last.tenorMonths != null) {
    return { amount: last.amountCentavos, tenorMonths: last.tenorMonths };
  }
  return null;
}
