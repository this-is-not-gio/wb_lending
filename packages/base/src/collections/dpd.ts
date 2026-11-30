/**
 * Delinquency rules (LND-CLX-001). Pure functions of the schedule and the business date, so they are
 * unit tested without a database. Dates are YYYY-MM-DD (Asia/Manila); money is integer centavos.
 */

export interface ScheduledInstallment {
  dueDate: string;
  principalCentavos: number;
  totalCentavos: number;
  paidCentavos: number;
}

export type Bucket = '1-30' | '31-60' | '61-90' | '90+';
export const BUCKETS: readonly Bucket[] = ['1-30', '31-60', '61-90', '90+'];

const DAY_MS = 86_400_000;

/** Whole calendar days from `from` to `to` (both YYYY-MM-DD), counted on UTC midnights. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
}

const unpaid = (i: ScheduledInstallment) => i.paidCentavos < i.totalCentavos;

/** Days from the oldest not-fully-paid installment's due date to the business date; 0 if nothing is late. */
export function dpd(installments: ScheduledInstallment[], businessDate: string): number {
  const late = installments.filter((i) => unpaid(i) && i.dueDate < businessDate);
  if (late.length === 0) return 0;
  const oldest = late.reduce((a, b) => (a.dueDate <= b.dueDate ? a : b));
  return daysBetween(oldest.dueDate, businessDate);
}

export function bucket(days: number): Bucket | null {
  if (days <= 0) return null;
  if (days <= 30) return '1-30';
  if (days <= 60) return '31-60';
  if (days <= 90) return '61-90';
  return '90+';
}

/** Unpaid part of every installment due before the business date. */
export function overdueCentavos(installments: ScheduledInstallment[], businessDate: string): number {
  return installments
    .filter((i) => i.dueDate < businessDate)
    .reduce((sum, i) => sum + Math.max(0, i.totalCentavos - i.paidCentavos), 0);
}

/** Principal of every installment that is not fully paid. */
export function outstandingPrincipalCentavos(installments: ScheduledInstallment[]): number {
  return installments.filter(unpaid).reduce((sum, i) => sum + i.principalCentavos, 0);
}
