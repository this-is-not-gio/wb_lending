import type { DecisionReason } from './types';

/**
 * Standardised reason codes (LND-DEC-007, LND-AIS-003). Borrower text must not reveal
 * scores, thresholds or watchlist details.
 */
export const REASON_CODES: Record<string, { staff: string; borrower: string }> = {
  KO_AGE: {
    staff: 'Applicant age outside policy range 21–65.',
    borrower: 'The application does not meet our eligibility requirements.',
  },
  KO_SANCTIONS: {
    staff: 'Sanctions / watchlist match.',
    borrower: 'We are unable to offer this loan at this time.',
  },
  KO_DEFAULT: {
    staff: 'Applicant has an existing default.',
    borrower: 'Your current credit commitments do not allow us to offer this loan.',
  },
  SCORE_BELOW_CUTOFF: {
    staff: 'Credit score below the decline band.',
    borrower: 'Based on your credit assessment we are unable to offer this loan.',
  },
  REF_DTI: {
    staff: 'Debt-to-income above 40% cap.',
    borrower: 'Your application needs further review of your repayment capacity.',
  },
  REF_INCOME_MISMATCH: {
    staff: 'Declared and verified income differ by more than 15%.',
    borrower: 'Your application needs further review of your income details.',
  },
  REF_THIN_FILE: {
    staff: 'Bureau file thin or no bureau hit.',
    borrower: 'Your application needs further review of your credit history.',
  },
  REF_ABOVE_AUTO_LIMIT: {
    staff: 'Amount above the product auto-approval limit.',
    borrower: 'Your application needs further review due to the amount requested.',
  },
  REF_GREY_ZONE: {
    staff: 'Score in grey zone (600–699).',
    borrower: 'Your application needs further review.',
  },
  AML_UNAVAILABLE: {
    staff: 'AML screening unavailable: routed to manual review.',
    borrower: 'Your application needs further review.',
  },
  BUREAU_UNAVAILABLE: {
    staff: 'Credit bureau unavailable: routed to manual review.',
    borrower: 'Your application needs further review.',
  },
};

export function reason(code: string): DecisionReason {
  const entry = REASON_CODES[code];
  if (!entry) throw new Error(`Unknown reason code ${code}`);
  return { code, ...entry };
}
