import type { Role } from './types';

export const API_URL = process.env.API_URL ?? 'http://localhost:3001';
export const SESSION_COOKIE = 'wb_session';

export const ROLE_LABELS: Record<Role, string> = {
  LOAN_OFFICER: 'Loan Officer',
  APPROVER: 'Approver',
  LOAN_OPS: 'Loan Ops (maker)',
  LOAN_OPS_SUPERVISOR: 'Loan Ops Supervisor (checker)',
};

/** Seeded synthetic staff for the simulated demo login. */
export const DEMO_STAFF: { id: string; name: string; role: Role; blurb: string }[] = [
  { id: '00000000-0000-4000-8000-000000000001', name: 'Paolo Tan', role: 'LOAN_OFFICER', blurb: 'Creates and submits loan applications.' },
  { id: '00000000-0000-4000-8000-000000000002', name: 'Rina Aquino', role: 'APPROVER', blurb: 'Credit authority ₱1,000,000, grades A–C.' },
  { id: '00000000-0000-4000-8000-000000000003', name: 'Marco Bautista', role: 'LOAN_OPS', blurb: 'Prepares bookings (maker).' },
  { id: '00000000-0000-4000-8000-000000000004', name: 'Ella Reyes', role: 'LOAN_OPS_SUPERVISOR', blurb: 'Verifies bookings (checker).' },
];

export const STATUSES = ['SUBMITTED', 'APPROVED', 'REFERRED', 'PENDING_APPROVAL', 'DECLINED', 'PENDING_CHECKER', 'DISBURSED']; // later changes add statuses here, matching the API enum

/** Synthetic bank name; single-tenant for now (staff-header design decision 7). */
export const BANK_NAME = process.env.BANK_NAME ?? 'Kalinaw Bank';

/** Uppercase first letter of the first two words; a one-word name uses its first two letters. */
export function bankInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}
