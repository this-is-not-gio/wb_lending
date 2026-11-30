import type { Centavos, Grade } from '@wb-lending/core';
import type { ScreeningResult } from '@wb-lending/contracts';

export type { ScreeningResult };

/** Moved to core; re-exported so existing imports keep working. */
export type { Grade };
export type Outcome = 'APPROVE' | 'REFER' | 'DECLINE';
export type BureauFileType = 'FULL' | 'THIN' | 'NONE';

/** Result of the simulated bureau call, converted to a value before deciding (outage/timeout => UNAVAILABLE). */
export type BureauResult = { status: 'OK'; fileType: BureauFileType } | { status: 'UNAVAILABLE'; kind?: 'OUTAGE' | 'TIMEOUT' };

export interface ApplicantFacts {
  dateOfBirth: string; // YYYY-MM-DD
  yearsAsCustomer: number;
  declaredMonthlyIncomeCentavos: Centavos;
  verifiedMonthlyIncomeCentavos: Centavos;
  existingMonthlyObligationsCentavos: Centavos;
  /** null when AML screening was unavailable: unknown, never recorded as a false fact. */
  sanctionsMatch: boolean | null;
  existingDefault: boolean;
  stableInflow: boolean;
  recentMissedPayment: boolean;
}

export interface ProductConfig {
  code: string;
  configVersion: string;
  autoApproveLimitCentavos: Centavos;
}

/** Everything a decision depends on. Stored verbatim in the decision record (ADR-0001 R4). */
export interface DecisionInput {
  decisionDate: string; // YYYY-MM-DD; the engine never reads the clock
  application: { amountCentavos: Centavos; tenorMonths: number };
  applicant: ApplicantFacts;
  bureau: BureauResult;
  /** AML screening result. Absent (records made before screening was a service) means available. */
  screening?: ScreeningResult;
  product: ProductConfig;
}

export interface RuleResult {
  id: string;
  type: 'KNOCKOUT' | 'REFERRAL';
  passed: boolean;
  value: number | boolean | string | null;
  threshold: string;
  reasonCode: string;
}

export interface ScoreBreakdown {
  score: number;
  grade: Grade;
  probabilityOfDefaultPct: number;
  factors: { factor: string; points: number }[];
}

export interface DecisionReason {
  code: string;
  staff: string;
  borrower: string;
}

export interface DecisionResult {
  outcome: Outcome;
  versions: { ruleSet: string; scorecard: string; productConfig: string };
  input: DecisionInput;
  ruleResults: RuleResult[];
  dtiBasisPoints: number | null;
  score: ScoreBreakdown | null; // null when the bureau is unavailable
  reasons: DecisionReason[];
  triggers: string[];
}
