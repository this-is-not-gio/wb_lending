export type Role = 'LOAN_OFFICER' | 'APPROVER' | 'LOAN_OPS' | 'LOAN_OPS_SUPERVISOR';

export interface User { id: string; name: string; role: Role }

export interface Product {
  id: string;
  code: string;
  name: string;
  minAmountCentavos: number;
  maxAmountCentavos: number;
  minTenorMonths: number;
  maxTenorMonths: number;
  autoApproveLimitCentavos: number;
  configVersion: string | number;
}

export interface Applicant {
  id: string;
  fullName: string;
  dateOfBirth: string;
  [key: string]: unknown;
}

export interface ApplicationView {
  id: string;
  reference: string;
  status: string;
  amount: number;
  tenorMonths: number;
  purpose: string;
  createdById: string;
  createdAt: string;
  applicant: { id: string; fullName: string };
  product: { id: string; code: string; name: string };
}

export interface HistoryEntry {
  actorId: string;
  actorName: string;
  actorRole: string;
  action: string;
  fromStatus: string | null;
  toStatus: string | null;
  createdAt: string;
}

export interface RuleResult {
  id: string;
  type: 'KNOCKOUT' | 'REFERRAL';
  passed: boolean;
  value: number | boolean | string | null;
  threshold: string;
  reasonCode: string;
}

export interface DecisionReason { code: string; staff: string; borrower: string }

/** Immutable decision record. Money inside `inputSnapshot` is integer centavos; PD is integer basis points. */
export interface DecisionRecord {
  id: string;
  outcome: 'APPROVE' | 'REFER' | 'DECLINE';
  score: number | null;
  grade: string | null;
  probabilityOfDefaultBp: number | null;
  ruleSetVersion: string;
  scorecardVersion: string;
  productConfigVersion: string;
  ruleResults: RuleResult[];
  reasons: DecisionReason[];
  triggers: string[];
  dtiBasisPoints: number | null;
  createdAt: string;
}

export interface ReviewAction {
  id: number;
  kind: 'RECOMMENDATION' | 'APPROVAL';
  action: 'APPROVE' | 'DECLINE' | 'COUNTER_OFFER' | 'RETURN';
  actorId: string;
  actorName: string | null;
  reasonCode: string | null;
  note: string | null;
  amountCentavos: number | null;
  tenorMonths: number | null;
  createdAt: string;
}

export interface ApprovedTerms {
  amount: number;
  tenorMonths: number;
  grade: string;
  monthlyPaymentCentavos: number;
}

export interface ApplicationDetail {
  application: ApplicationView;
  applicant: Applicant;
  product: Product;
  decision: DecisionRecord | null;
  approvedTerms: ApprovedTerms | null;
  reviewActions: ReviewAction[];
  history: HistoryEntry[];
}

export interface ProblemDetails {
  type?: string;
  title?: string;
  status: number;
  detail?: string;
  instance?: string;
  errors?: string[];
  reason?: string;
  hint?: string;
}
