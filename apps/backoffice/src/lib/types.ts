export type Role = 'LOAN_OFFICER' | 'APPROVER' | 'LOAN_OPS' | 'LOAN_OPS_SUPERVISOR' | 'COLLECTIONS' | 'TENANT_ADMIN' | 'COMPLIANCE' | 'CREDIT_RISK';

export interface User { id: string; name: string; role: Role }

/** `GET /auth/me`: the identity plus the optional modules currently enabled. */
export interface Me extends User { enabledModules: string[] }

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
  requiredDocuments: RequiredDocument[];
}

export interface RequiredDocument {
  type: string;
  label: string;
}

/** Metadata returned by POST /documents. */
export interface UploadedDocument {
  id: string;
  type: string;
  fileName: string;
  sizeBytes: number;
  contentType: string;
}

/** A saved, partly filled application (GET /applications/drafts). */
export interface DraftSummary {
  id: string;
  applicant: { id: string; fullName: string };
  product: { id: string; code: string; name: string } | null;
  amount: number | null;
  tenorMonths: number | null;
  purpose: string | null;
  /** "Form", "Partner spreadsheet, row N" or "Email from <sender>". */
  source: string;
  /** Extraction flags: missing or out-of-limit loan fields, missing documents. Empty when complete. */
  flags: string[];
  intakeBatchId: string | null;
  createdAt: string;
  updatedAt: string;
}

/** One spreadsheet import or email bundle (GET /intake/batches). */
export interface IntakeBatch {
  id: string;
  kind: 'SPREADSHEET' | 'EMAIL';
  fileName: string | null;
  subject: string | null;
  sender: string | null;
  imported: number;
  needsAttention: number;
  notImported: number;
  rejected: { row: number; reason: string }[];
  createdAt: string;
}

export interface EmailBundleBody {
  applicantId?: string;
  newApplicant?: { fullName: string; dateOfBirth: string; employer?: string; declaredMonthlyIncome: number; monthlyObligations: number };
  sender: string;
  subject: string;
  productId?: string;
  amount?: number;
  tenorMonths?: number;
  purpose?: string;
  documentIds: string[];
}

export interface DraftDetail extends DraftSummary {
  documents: Array<UploadedDocument & { label: string }>;
}

export interface DocumentView extends UploadedDocument {
  label: string;
  uploadedBy: { id: string; name: string | null };
  uploadedAt: string;
}

/** A customer in the picker: only what prefills the customer card. */
export interface ApplicantOption {
  id: string;
  fullName: string;
  dateOfBirth: string;
  employer: string | null;
  declaredMonthlyIncomeCentavos: number;
  monthlyObligationsCentavos: number;
  yearsAsCustomer: number;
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

export type SlaState = 'ON_TRACK' | 'DUE_SOON' | 'BREACHED' | 'WAY_PAST';

/** A row of `GET /applications`: the application plus its work-queue fields (null where they do not apply). */
export interface ApplicationSummary extends ApplicationView {
  grade: string | null;
  reason: string | null;
  owner: string | null;
  officer: { name: string; role: Role } | null;
  stageEnteredAt: string;
  slaDueAt: string | null;
  slaMinutesLeft: number | null;
  slaState: SlaState | null;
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

export type BureauFileType = 'FULL' | 'THIN' | 'NONE';
export type BureauSnapshot = { status: 'OK'; fileType: BureauFileType } | { status: 'UNAVAILABLE' };
export type ScreeningSnapshot = { status: 'OK'; match: boolean } | { status: 'UNAVAILABLE'; kind: 'OUTAGE' | 'TIMEOUT' };

/** One AML screening check of a case (append-only). */
export interface ScreeningCheck {
  id: number;
  stage: 'DECISION' | 'RESCREEN' | 'MANUAL_CLEARANCE' | 'PRE_DISBURSEMENT';
  status: 'OK' | 'UNAVAILABLE';
  match: boolean | null;
  kind: string | null;
  note: string | null;
  actorId: string | null;
  actorName: string | null;
  at: string;
}

/** GET /applications/:id/screening */
export interface CaseScreening {
  hold: 'NONE' | 'AWAITING_SCREENING' | 'SANCTIONS_MATCH';
  latest: ScreeningCheck | null;
  checks: ScreeningCheck[];
}

/** GET /integrations/status: services that are not Normal. */
export interface DegradedService { key: string; label: string; mode: string; banner: string }

/** What the engine saw (`DecisionInput` in packages/base). Money is integer centavos. */
export interface DecisionInputSnapshot {
  decisionDate: string;
  application: { amountCentavos: number; tenorMonths: number };
  applicant: {
    dateOfBirth: string;
    yearsAsCustomer: number;
    declaredMonthlyIncomeCentavos: number;
    verifiedMonthlyIncomeCentavos: number;
    existingMonthlyObligationsCentavos: number;
    /** null when AML screening was unavailable at decision time. */
    sanctionsMatch: boolean | null;
    existingDefault: boolean;
    stableInflow: boolean;
    recentMissedPayment: boolean;
  };
  bureau: BureauSnapshot;
  /** Absent on records made before screening was a service: read as available. */
  screening?: ScreeningSnapshot;
  product: { code: string; configVersion: string; autoApproveLimitCentavos: number };
}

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
  inputSnapshot: DecisionInputSnapshot;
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

export interface BookingRequest {
  id: string;
  status: 'PENDING' | 'CONFIRMING' | 'REJECTED' | 'COMPLETED';
  preparedBy: string;
  checkedBy: string | null;
  amount: number;
  tenorMonths: number;
  grade: string;
  monthlyRateBps: number;
  totalInterestCentavos: number;
  processingFeeCentavos: number;
  totalRepayableCentavos: number;
  firstDueDate: string;
  lastError: string | null;
  rejectNote: string | null;
  createdAt: string;
}

export interface LoanAccount {
  id: string;
  accountNumber: string;
  principalCentavos: number;
  tenorMonths: number;
  grade: string;
  monthlyRateBps: number;
  totalInterestCentavos: number;
  processingFeeCentavos: number;
  totalRepayableCentavos: number;
  firstDueDate: string;
}

export interface InstallmentView {
  number: number;
  dueDate: string;
  principalCentavos: number;
  interestCentavos: number;
  totalCentavos: number;
}

export interface DisbursementView {
  reference: string;
  amountCentavos: number;
  createdAt: string;
}

export interface ChecklistItem {
  code: 'APPROVED_TERMS' | 'DECISION_RECORD' | 'REQUIRED_DOCUMENTS' | 'DIFFERENT_CHECKER';
  label: string;
  passed: boolean;
  detail: string;
}

/** Pre-booking checklist computed by the API for the signed-in viewer (GET /applications/:id). */
export interface BookingChecklist {
  items: ChecklistItem[];
  readyToPrepare: boolean;
}

/** A row of GET /booking/workspace. Amounts are integer centavos. */
export interface WorkspaceRow {
  applicationId: string;
  reference: string;
  applicantName: string;
  productCode: string;
  amount: number;
  tenorMonths: number;
  grade: string | null;
  enteredStageAt: string;
  slaMinutesLeft: number | null;
  slaState: SlaState | null;
  booking: { preparedBy: { id: string; name: string }; createdAt: string; lastError: string | null; attemptStartedAt: string | null } | null;
}

export interface DisbursedRow {
  applicationId: string;
  reference: string;
  applicantName: string;
  accountNumber: string;
  amount: number;
  disbursementReference: string;
  disbursedAt: string;
}

export interface BookingWorkspace {
  counts: { readyToBook: number; waitingForChecker: number; exceptions: number; disbursedToday: number };
  readyToBook: WorkspaceRow[];
  waitingForChecker: WorkspaceRow[];
  exceptions: WorkspaceRow[];
  disbursed: DisbursedRow[];
  reconciliation: { sentToCore: number; accountsConfirmed: number; openExceptions: number; duplicateAccounts: number };
}

export type SimulatorMode = 'NORMAL' | 'OUTAGE' | 'TIMEOUT';

/** Admin console (tenant administrator only). */
export type AdapterStatus = 'HEALTHY' | 'OUTAGE' | 'TIMEOUT' | 'OVERRIDDEN';
export type CallOutcome = 'OK' | 'OUTAGE' | 'TIMEOUT' | 'ERROR';

export interface IntegrationAdapter {
  key: string;
  category: string;
  provider: string;
  providerMode: 'SIMULATED';
  /** A `SimulatorMode`; the business clock reports `REAL` or its override ISO date-time. */
  mode: string;
  status: AdapterStatus;
  modesAllowed: string[];
  /** Restore target (`NORMAL`; `REAL` for the clock). */
  normalMode: string;
  fallback: string;
  banner: string;
  lastCall: { outcome: CallOutcome; operation: string; at: string } | null;
}

export interface IntegrationsOverview {
  providerModes: { mode: 'SIMULATED' | 'SANDBOX' | 'LIVE'; available: boolean }[];
  adapters: IntegrationAdapter[];
}

export interface IntegrationCallRow {
  id: number;
  at: string;
  service: string;
  operation: string;
  outcome: CallOutcome;
  latencyMs: number;
  applicationId: string | null;
  applicationRef: string | null;
}

export interface AdminAuditRow {
  id: number;
  at: string;
  actor: { id: string; name: string; role: string };
  action: string;
  target: string;
  from: string | null;
  to: string | null;
}

/** Tenant settings (tenant-settings): read-only card, switchable modules, read-only users list. */
export interface TenantCard { name: string; region: string; currency: string; languages: string[]; holidayCalendar: string }
export interface TenantModuleState { key: string; label: string; description: string; enabled: boolean; updatedAt: string | null }
export interface TenantOverview { tenant: TenantCard; modules: TenantModuleState[] }
/** Product and policy configuration (product-and-policy-configuration). Money is integer centavos. */
export type ConfigStatus = 'DRAFT' | 'IN_REVIEW' | 'PUBLISHED' | 'SUPERSEDED' | 'DISCARDED';
export type ConfigAction = 'submit' | 'approve' | 'return' | 'discard';
export interface ConfigPerson { id: string; name: string }
export interface ProductVersionView {
  id: string;
  productCode: string;
  version: number;
  status: ConfigStatus;
  name: string;
  coreProductRef: string;
  minAmountCentavos: number;
  maxAmountCentavos: number;
  minTenorMonths: number;
  maxTenorMonths: number;
  autoApproveLimitCentavos: number;
  requiredDocuments: RequiredDocument[];
  declineBelow: number;
  approveFrom: number;
  ruleSetVersion: number;
  author: ConfigPerson;
  reviewer: ConfigPerson | null;
  reviewNote: string | null;
  submittedAt: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}
/** `GET /config/products` row. */
export interface ConfigProductRow { code: string; name: string; published: ProductVersionView | null; draft: ProductVersionView | null }
/** `GET /config/products/:code`: the row plus every version, newest first. */
export interface ConfigProductDetail extends ConfigProductRow { versions: ProductVersionView[] }
export type ReferralKey = 'dti' | 'mismatch' | 'thin' | 'limit';
export interface RuleSetVersionView {
  id: string;
  version: number;
  status: ConfigStatus;
  minAge: number;
  maxAge: number;
  dtiCapBasisPoints: number;
  incomeMismatchPct: number;
  dtiProxyGrade: string;
  referrals: Record<ReferralKey, boolean>;
  author: ConfigPerson;
  reviewer: ConfigPerson | null;
  reviewNote: string | null;
  submittedAt: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  /** Product codes whose published version uses this rule set. */
  usedBy: string[];
}
/** Editable product fields as sent to PATCH / POST (all money in centavos). */
export type ProductFieldsBody = Partial<Pick<ProductVersionView,
  'name' | 'coreProductRef' | 'minAmountCentavos' | 'maxAmountCentavos' | 'minTenorMonths' | 'maxTenorMonths' | 'autoApproveLimitCentavos' |
  'requiredDocuments' | 'declineBelow' | 'approveFrom' | 'ruleSetVersion'>>;
export type RuleSetFieldsBody = Partial<Pick<RuleSetVersionView, 'minAge' | 'maxAge' | 'dtiCapBasisPoints' | 'incomeMismatchPct' | 'dtiProxyGrade'>> & { referrals?: Partial<Record<ReferralKey, boolean>> };

export interface AdminUser { id: string; name: string; role: Role; approvalLimitCentavos: number | null; allowedGrades: string[] }

/** One thing the officer asked the borrower for. Every item is optional: there is no required flag. */
export interface InformationRequestItem { label: string }

/** The borrower's e-signature on the loan agreement (append-only). */
export interface SignatureCertificate {
  envelopeId: string;
  signerName: string;
  signedAt: string;
  documentHash: string;
  termsVersion: string;
  channel: string;
}

/** The OPEN request on an INFO_REQUESTED case (GET /applications/:id). */
export interface OpenInformationRequest {
  id: string;
  items: InformationRequestItem[];
  message: string | null;
  requestedBy: { id: string; name: string | null };
  requestedAt: string;
  /** When and what the borrower answered through the portal (latest wins); null until they respond. */
  borrowerRespondedAt?: string | null;
  borrowerNote?: string | null;
}

/** Any request ever sent on the case; COMPLIED means the officer marked it so (nothing is checked). */
export interface InformationRequestSummary {
  id: string;
  items: InformationRequestItem[];
  message: string | null;
  status: 'OPEN' | 'COMPLIED' | 'WITHDRAWN';
  requestedAt: string;
  closedAt: string | null;
}

/** A loan officer a case can be reassigned to (GET /staff?role=LOAN_OFFICER). */
export interface OfficerOption { id: string; name: string }
export type CommitteeVoteType = 'APPROVE' | 'APPROVE_WITH_CONDITIONS' | 'DECLINE';

export interface CommitteeMember {
  id: string;
  name: string;
  /** Null until the member has voted. */
  vote: CommitteeVoteType | null;
  conditions: string | null;
  note: string | null;
  votedAt: string | null;
}

/** `committee` on `GET /applications/:id`: null when the case was never routed to committee. */
export interface CommitteeDetail {
  routedBy: { id: string; name: string };
  routedAt: string;
  reason: string;
  note: string;
  quorum: number;
  memberCount: number;
  members: CommitteeMember[];
  approvals: number;
  resolution: { outcome: 'APPROVED' | 'DECLINED'; conditions: string | null; minutes: string; decidedAt: string } | null;
}

/** A row of `GET /committee`. */
export interface AgendaRow {
  applicationId: string;
  reference: string;
  applicantName: string;
  amount: number;
  tenorMonths: number;
  score: number | null;
  grade: string | null;
  approvals: number;
  voted: number;
  quorum: number;
  memberCount: number;
  status: string;
  routedAt: string;
  myVote: CommitteeVoteType | null;
  /** Routing reason code and its text, e.g. "above committee threshold". */
  reason: string;
  reasonText: string;
}

export interface CommitteeAgenda {
  waiting: AgendaRow[];
  resolved: AgendaRow[];
}

/** Screening result as stored on an AML escalation. */
export type ScreeningView = { status: 'OK'; match: boolean } | { status: 'UNAVAILABLE'; kind: 'OUTAGE' | 'TIMEOUT' };

/** Read-only AML escalation to Compliance (PRD F6 step 2). */
export interface AmlEscalationView {
  id: string;
  decisionRecordId: string;
  screening: ScreeningView;
  reasonCodes: string[];
  escalatedAt: string;
}

export interface AmlEscalationRow {
  id: string;
  applicationId: string;
  reference: string;
  applicantName: string;
  amountCentavos: number;
  screening: ScreeningView;
  reasonCodes: string[];
  escalatedAt: string;
}

export interface ApplicationDetail {
  application: ApplicationView;
  bookingChecklist: BookingChecklist;
  /** Informational only (set by Reassign); null until first assigned. */
  assignedOfficer: { id: string; name: string | null } | null;
  openInformationRequest: OpenInformationRequest | null;
  informationRequests?: InformationRequestSummary[];
  /** Proof the borrower e-signed the agreement; null until signed. */
  signatureCertificate?: SignatureCertificate | null;
  documents: DocumentView[];
  applicant: Applicant;
  product: Product;
  decision: DecisionRecord | null;
  /** Set when a sanctions decline was escalated to Compliance; read-only. */
  amlEscalation?: AmlEscalationView | null;
  approvedTerms: ApprovedTerms | null;
  committee: CommitteeDetail | null;
  reviewActions: ReviewAction[];
  bookingRequest: BookingRequest | null;
  loanAccount: LoanAccount | null;
  schedule: InstallmentView[];
  disbursement: DisbursementView | null;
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

/** Collections (LND-CLX-001/004). Money in integer centavos. */
export type Bucket = '1-30' | '31-60' | '61-90' | '90+';

/** Promise to pay (LND-CLX-004). Status is derived by the API. */
export type PromiseStatus = 'OPEN' | 'KEPT' | 'BROKEN';

export interface PromiseView {
  id: string;
  amountCentavos: number;
  payBy: string;
  status: PromiseStatus;
  recordedAt: string;
  recordedByName: string | null;
}

export interface RecordPromiseBody {
  amountCentavos: number;
  payBy: string;
}

export interface CollectionsQueueRow {
  loanAccountId: string;
  accountNumber: string;
  borrowerName: string;
  dpd: number;
  bucket: Bucket;
  overdueCentavos: number;
  outstandingPrincipalCentavos: number;
  nextAction: string;
  latestActivity: { occurredAt: string; channel: string; summary: string; automated: boolean } | null;
  promise: { amountCentavos: number; payBy: string; status: PromiseStatus } | null;
  escalated: boolean;
}

export interface CollectionsSummary {
  businessDate: string;
  buckets: { bucket: Bucket; count: number; overdueCentavos: number }[];
  totalCount: number;
  totalOverdueCentavos: number;
}

/** Loan collection view and contact rules (LND-CLX-004/007, CMP-009). */
export type ContactChannel = 'CALL' | 'SMS';
export type BlockedReason = 'NOT_DELINQUENT' | 'CONTACT_HOURS' | 'CONTACT_LIMIT';

export interface ContactRules {
  allowedNow: boolean;
  blockedReason: BlockedReason | null;
  contactsToday: number;
  dailyLimit: number;
  window: { start: string; end: string; timeZone: string };
}

export interface CollectionContact {
  id: string;
  occurredAt: string;
  channel: ContactChannel;
  outcome: string | null;
  summary: string;
  automated: boolean;
  actorName: string | null;
}

export interface CollectionAccountView {
  loanAccountId: string;
  accountNumber: string;
  borrowerName: string;
  dpd: number;
  bucket: Bucket | null;
  overdueCentavos: number;
  outstandingPrincipalCentavos: number;
  principalCentavos: number;
  maskedPhone: string;
  nextAction: string | null;
  installments: { number: number; dueDate: string; totalCentavos: number; paidCentavos: number }[];
  history: CollectionContact[];
  contactRules: ContactRules;
  promises: PromiseView[];
  restructure: RestructureView | null;
  writeOff: WriteOffView | null;
}

/** Restructuring (LND-CLX-005). Money in integer centavos; the status is a stored workflow state. */
export type RestructureStatus = 'REQUESTED' | 'PROPOSED' | 'APPROVED' | 'BOOKED' | 'REJECTED';

export interface PreviewInstallment {
  number: number;
  dueDate: string;
  principalCentavos: number;
  interestCentavos: number;
  totalCentavos: number;
}

export interface RestructureView {
  id: string;
  loanAccountId: string;
  accountNumber: string;
  borrowerName: string;
  source: 'BORROWER' | 'COLLECTOR';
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

export interface ProposeRestructureBody {
  tenorMonths: number;
  holiday: boolean;
}

export interface CreateRestructureBody extends ProposeRestructureBody {
  reason: string;
}

/** Write-off (LND-CLX-008). Money in integer centavos; the status is a stored workflow state. */
export type WriteOffStatus = 'RECOMMENDED' | 'WRITTEN_OFF' | 'REJECTED';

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

export interface RecoveryBody {
  amountCentavos: number;
  receivedOn: string;
  note?: string;
}
