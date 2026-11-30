import { randomUUID } from 'node:crypto';
import { Applicant } from './applicant.entity';

export interface WalkInInput {
  fullName: string;
  dateOfBirth: string;
  employer?: string | null;
  declaredMonthlyIncome: number;
  monthlyObligations: number;
}

/**
 * A walk-in customer as `POST /applicants` registers one. Nothing is known about them yet, so: verified income
 * equals declared (no mismatch trigger), 0 years as customer, no bureau file (thin-file referral), no flags.
 * Shared by the catalog endpoint and intake so both register customers the same way.
 */
export function walkInApplicant(input: WalkInInput): Applicant {
  return {
    id: randomUUID(),
    fullName: input.fullName.trim(),
    dateOfBirth: input.dateOfBirth.slice(0, 10),
    employer: input.employer?.trim() || null,
    declaredMonthlyIncomeCentavos: input.declaredMonthlyIncome,
    verifiedMonthlyIncomeCentavos: input.declaredMonthlyIncome,
    monthlyObligationsCentavos: input.monthlyObligations,
    yearsAsCustomer: 0,
    sanctionsMatch: false,
    existingDefault: false,
    bureauFile: 'NONE',
    stableInflow: false,
    recentMissedPayment: false,
  };
}
