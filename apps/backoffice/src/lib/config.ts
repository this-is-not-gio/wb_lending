import type { Role } from './types';

export const API_URL = process.env.API_URL ?? 'http://localhost:3001';
export const SESSION_COOKIE = 'wb_session';
/** The borrower portal (apps/web) and its session cookie. Cookies are shared across ports on one host, so the shared login can sign a customer in for the portal. */
export const PORTAL_URL = process.env.PORTAL_URL ?? 'http://localhost:3300';
export const PORTAL_SESSION_COOKIE = 'wb_portal_session';

export const ROLE_LABELS: Record<Role, string> = {
  LOAN_OFFICER: 'Loan Officer',
  APPROVER: 'Approver',
  LOAN_OPS: 'Loan Ops (maker)',
  LOAN_OPS_SUPERVISOR: 'Loan Ops Supervisor (checker)',
  COLLECTIONS: 'Collections',
  TENANT_ADMIN: 'Tenant Administrator',
  COMPLIANCE: 'Compliance (read-only)',
  CREDIT_RISK: 'Credit Risk',
};

/** Seeded synthetic staff for the simulated demo login. */
export interface DemoStaff {
  id: string;
  name: string;
  employeeId: string;
  email: string;
  role: Role;
  blurb: string;
  /** Display-only. The backend seed is the authority for the approver's limit and grades. */
  limitLabel?: string;
}

export const DEMO_STAFF: DemoStaff[] = [
  { id: '00000000-0000-4000-8000-000000000001', name: 'Paolo Tan', employeeId: 'WB-1001', email: 'paolo.tan@whitebank.example', role: 'LOAN_OFFICER', blurb: 'Creates and submits loan applications.' },
  { id: '00000000-0000-4000-8000-000000000002', name: 'Rina Aquino', employeeId: 'WB-1002', email: 'rina.aquino@whitebank.example', role: 'APPROVER', blurb: 'Approves referred loans within a credit authority.', limitLabel: 'Limit ₱1,000,000 · grades A–C' },
  { id: '00000000-0000-4000-8000-000000000003', name: 'Marco Bautista', employeeId: 'WB-1003', email: 'marco.bautista@whitebank.example', role: 'LOAN_OPS', blurb: 'Prepares bookings (maker).' },
  { id: '00000000-0000-4000-8000-000000000004', name: 'Ella Reyes', employeeId: 'WB-1004', email: 'ella.reyes@whitebank.example', role: 'LOAN_OPS_SUPERVISOR', blurb: 'Verifies bookings (checker).' },
  { id: '00000000-0000-4000-8000-000000000005', name: 'Jun Ramos', employeeId: 'WB-1005', email: 'jun.ramos@whitebank.example', role: 'COLLECTIONS', blurb: 'Works delinquent loans (collections team lead).' },
  { id: '00000000-0000-4000-8000-000000000006', name: 'Jose Santos', employeeId: 'WB-1006', email: 'jose.santos@whitebank.example', role: 'APPROVER', blurb: 'Approver and credit committee member.', limitLabel: 'Limit ₱1,000,000 · grades A–C' },
  { id: '00000000-0000-4000-8000-000000000007', name: 'Maria Villareal', employeeId: 'WB-1007', email: 'maria.villareal@whitebank.example', role: 'APPROVER', blurb: 'Approver and credit committee member.', limitLabel: 'Limit ₱1,000,000 · grades A–C' },
  { id: '00000000-0000-4000-8000-000000000009', name: 'Leo Santiago', employeeId: 'WB-1009', email: 'leo.santiago@whitebank.example', role: 'TENANT_ADMIN', blurb: 'Configures integrations and failure simulation.' },
  { id: '00000000-0000-4000-8000-000000000010', name: 'Diane Yu', employeeId: 'WB-1010', email: 'diane.yu@whitebank.example', role: 'COMPLIANCE', blurb: 'Reads every case and AML escalations. Cannot change anything.' },
  { id: '00000000-0000-4000-8000-000000000011', name: 'Celia Ortiz', employeeId: 'WB-1011', email: 'celia.ortiz@whitebank.example', role: 'CREDIT_RISK', blurb: 'Configures loan products and credit policy with the tenant administrator (maker-checker).' },
];

export const STATUSES = ['SUBMITTED', 'APPROVED', 'OFFER_SENT', 'REFERRED', 'PENDING_APPROVAL', 'PENDING_COMMITTEE', 'DECLINED', 'PENDING_CHECKER', 'DISBURSED', 'INFO_REQUESTED', 'WITHDRAWN', 'OFFER_ACCEPTED', 'OFFER_DECLINED', 'SIGNED']; // later changes add statuses here, matching the API enum

/** Synthetic bank name; single-tenant for now (staff-header design decision 7). */
export const BANK_NAME = process.env.BANK_NAME ?? 'Kalinaw Bank';

/** Uppercase first letter of the first two words; a one-word name uses its first two letters. */
export function bankInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}
