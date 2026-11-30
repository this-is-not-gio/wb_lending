import type { Grade } from './types';

/** Rule set v4 (CONTEXT.md). A new version is a new object, never an edit. */
export type ReferralToggleKey = 'dti' | 'mismatch' | 'thin' | 'limit';

export interface RuleSet {
  version: string; minAge: number; maxAge: number; dtiCapBasisPoints: number; incomeMismatchPct: number; dtiProxyGrade: Grade;
  /**
   * Referral rules a tenant switched off (false). Missing = active, so RULE_SET_V4 is unchanged.
   * Knockouts (age, sanctions, default) and the AML-screening referral have no toggle: they are always on.
   */
  referrals?: Partial<Record<ReferralToggleKey, boolean>>;
}

export const RULE_SET_V4: Readonly<RuleSet> = {
  version: 'v4',
  minAge: 21,
  maxAge: 65,
  dtiCapBasisPoints: 4000, // fires when strictly above
  incomeMismatchPct: 15, // fires when |declared - verified| > 15% of declared
  dtiProxyGrade: 'C', // installment used for DTI before the grade is known
};

/** PL-Score 3.2 expert scorecard (cold-start, LND-AIS-004). */
export interface Scorecard {
  version: string; base: number; perYearAsCustomer: number; maxYears: number;
  bureau: Record<'FULL' | 'THIN' | 'NONE', number>;
  dtiBands: readonly { belowBasisPoints: number; points: number }[]; dtiElsePoints: number;
  stableInflow: number; recentMissedPayment: number; min: number; max: number;
  grades: readonly { grade: Grade; min: number }[];
}

export const PL_SCORE_3_2: Readonly<Scorecard> = {
  version: 'PL-Score 3.2',
  base: 560,
  perYearAsCustomer: 11,
  maxYears: 8,
  bureau: { FULL: 45, THIN: 5, NONE: -10 },
  dtiBands: [
    { belowBasisPoints: 2500, points: 45 },
    { belowBasisPoints: 3500, points: 25 },
    { belowBasisPoints: 4500, points: 0 },
  ],
  dtiElsePoints: -35,
  stableInflow: 30,
  recentMissedPayment: -40,
  min: 450,
  max: 820,
  grades: [
    { grade: 'A', min: 740 },
    { grade: 'B', min: 700 },
    { grade: 'C', min: 600 },
    { grade: 'D', min: 560 },
  ],
};

/** Decision bands per product (LND-DEC-005). */
export interface Bands { declineBelow: number; approveFrom: number }

export const PL_BANDS: Readonly<Bands> = {
  declineBelow: 600,
  approveFrom: 700, // 600..699 is the grey zone
};
