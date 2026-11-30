export interface ProblemDetails {
  type?: string;
  title?: string;
  status: number;
  detail?: string;
  errors?: string[];
  hint?: string;
}

export type Result<T = object> = ({ ok: true } & T) | { ok: false; problem: ProblemDetails };

export interface BorrowerStatus {
  label: string;
  nextAction: string;
}

export interface ApplicantOption {
  id: string;
  fullName: string;
}

export interface PortalUser {
  id: string;
  name: string;
  role: 'BORROWER';
}

export interface ApplicationListItem {
  id: string;
  reference: string;
  product: string;
  /** Integer centavos. */
  amount: number;
  tenorMonths: number;
  borrowerStatus: BorrowerStatus;
  submittedAt: string;
}

export interface OfferTerms {
  principalCentavos: number;
  tenorMonths: number;
  monthlyRateBps: number;
  processingFeeCentavos: number;
  installmentCentavos: number;
  totalInterestCentavos: number;
  totalRepayableCentavos: number;
  firstDueDate: string;
}

export interface OpenRequest {
  items: { label: string }[];
  message: string | null;
  requestedAt: string;
  respondedAt: string | null;
  note: string | null;
}

export interface PortalCertificate {
  envelopeId: string;
  signedAt: string;
  documentHash: string;
}

export interface ApplicationDetail extends ApplicationListItem {
  purpose: string;
  documents: { id: string; type: string; fileName: string; sizeBytes: number }[];
  openRequest: OpenRequest | null;
  offer: OfferTerms | null;
  offerDeclineReason: string | null;
  certificate: PortalCertificate | null;
}

export interface Agreement {
  html: string;
  documentHash: string;
  disclosure: string[];
  termsVersion: string;
}

export interface UploadedDocument {
  id: string;
  type: string;
  fileName: string;
  sizeBytes: number;
}
