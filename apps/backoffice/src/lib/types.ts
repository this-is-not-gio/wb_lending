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

export interface ApplicationDetail {
  application: ApplicationView;
  applicant: Applicant;
  product: Product;
  history: HistoryEntry[];
}

export interface ProblemDetails {
  type?: string;
  title?: string;
  status: number;
  detail?: string;
  instance?: string;
  errors?: string[];
}
