/** Why an adapter could not answer: it failed at once (OUTAGE) or did not answer in time (TIMEOUT). */
export type FailureKind = 'OUTAGE' | 'TIMEOUT';

/** Bureau file types the simulated credit bureau can return. */
export type BureauFileType = 'FULL' | 'THIN' | 'NONE';

/** Thrown by a credit bureau adapter when it cannot answer (outage or timeout). */
export class BureauUnavailableError extends Error {
  constructor(message = 'Credit bureau unavailable', readonly kind: FailureKind = 'OUTAGE') {
    super(message);
    this.name = 'BureauUnavailableError';
  }
}

/** Port for the credit bureau (ADR-0001 R6). Simulated in-app; never a real provider. */
export interface CreditBureau {
  getFile(applicantId: string): Promise<{ fileType: BureauFileType }>;
}

/** Failure-injection modes of the simulated bureau. */
export const BUREAU_MODES = ['NORMAL', 'OUTAGE', 'TIMEOUT'] as const;
export type BureauMode = (typeof BUREAU_MODES)[number];

/** Thrown by a core banking or disbursement adapter when it cannot answer (outage or timeout). */
export class ServiceUnavailableError extends Error {
  constructor(message = 'Service unavailable', readonly kind: FailureKind = 'OUTAGE') {
    super(message);
    this.name = 'ServiceUnavailableError';
  }
}

/** Port for sanctions / watchlist screening (ADR-0001 R6). Simulated in-app; never a real provider. Throws ServiceUnavailableError when it cannot answer. */
export interface AmlScreening {
  screen(applicantId: string): Promise<{ match: boolean }>;
}

/** Screening result as the decision engine sees it (outage/timeout => UNAVAILABLE). */
export type ScreeningResult = { status: 'OK'; match: boolean } | { status: 'UNAVAILABLE'; kind: FailureKind };

/** One repayment installment sent to core banking. Integer centavos only. */
export interface CoreInstallment {
  number: number;
  dueDate: string; // YYYY-MM-DD
  principalCentavos: number;
  interestCentavos: number;
  totalCentavos: number;
}

export interface OpenAccountRequest {
  /** Idempotency key: the same application always gets the same account. */
  applicationRef: string;
  principalCentavos: number;
  schedule: CoreInstallment[];
}

export interface RestructureAccountRequest {
  accountNumber: string;
  /** Idempotency key: the same restructure request is applied once. */
  restructureRef: string;
  /** The account's new remaining schedule. */
  schedule: CoreInstallment[];
}

/** Port for the core banking system (ADR-0001 R6). Simulated in-app; never a real provider. */
export interface CoreBanking {
  openAccount(req: OpenAccountRequest): Promise<{ accountNumber: string }>;
  /** Replaces the account's remaining schedule. Idempotent per `restructureRef`. */
  restructureAccount(req: RestructureAccountRequest): Promise<{ confirmation: string }>;
}

export interface PayRequest {
  /** Idempotency key: the same loan account is paid out once. */
  loanAccountNumber: string;
  netAmountCentavos: number;
}

/** Port for the disbursement (payout) service (ADR-0001 R6). Simulated in-app. */
export interface Disbursement {
  pay(req: PayRequest): Promise<{ reference: string }>;
}

/** Failure-injection modes of the simulated core banking and disbursement services. */
export const SERVICE_MODES = BUREAU_MODES;
export type ServiceMode = BureauMode;

/** Simulated e-signature service (borrower portal). Sits behind its own failure switch like the other simulators. */
export interface ESignRequest {
  envelopeRef: string;
  signerName: string;
  /** SHA-256 hex of the agreement content being signed. */
  documentHash: string;
}
export interface ESignResult {
  envelopeId: string;
  signedAt: string;
}
export interface ESign {
  sign(req: ESignRequest): Promise<ESignResult>;
}
