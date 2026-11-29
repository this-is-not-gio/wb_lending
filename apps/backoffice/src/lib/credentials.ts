import { DEMO_STAFF, type DemoStaff } from './config';

/**
 * Simulated credentials for the synthetic demo staff. The API has no passwords: `POST /auth/demo-login`
 * takes a staff id. This check only gates the form; the backend still enforces every role and limit.
 */
export const DEMO_PASSWORD = 'whitebank-demo';

/** Match a staff member by email or employee ID (case-insensitive, trimmed) and the demo password. */
export function findStaffByCredentials(identifier: string, password: string): DemoStaff | undefined {
  const id = identifier.trim().toLowerCase();
  if (!id || password !== DEMO_PASSWORD) return undefined;
  return DEMO_STAFF.find((s) => s.email.toLowerCase() === id || s.employeeId.toLowerCase() === id);
}
