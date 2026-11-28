import { allocateEvenly, assertCentavos, multiplyRate, MoneyError, type Centavos } from '@wb-lending/core';

export type PricingGrade = 'A' | 'B' | 'C' | 'D' | 'E';

/** Flat monthly add-on rate by grade, in basis points (1.2% = 120). */
export const MONTHLY_ADD_ON_BPS: Record<PricingGrade, number> = { A: 120, B: 140, C: 160, D: 180, E: 200 };
export const PROCESSING_FEE_BPS = 200;

/** amount x (bps / 10000), half-up to the centavo, via the core decimal helper (exact, no float overflow). */
function bpsHalfUp(amount: Centavos, bps: number): Centavos {
  return multiplyRate(amount, String(bps / 10000));
}

function assertTenor(tenorMonths: number) {
  if (!Number.isInteger(tenorMonths) || tenorMonths < 1) throw new MoneyError('tenor must be a positive integer');
}

export interface Pricing {
  principalCentavos: Centavos;
  tenorMonths: number;
  grade: PricingGrade;
  monthlyRateBps: number;
  totalInterestCentavos: Centavos;
  processingFeeCentavos: Centavos;
  totalRepayableCentavos: Centavos;
  /** Regular installment (installments 1..n-1); the last one carries the remainder. */
  installmentCentavos: Centavos;
}

/**
 * Rounding rule (ADR-0001 R1/R2): total interest = principal x rate x tenor, half-up to the centavo;
 * fee = 2% of principal, half-up. The schedule floors each split and puts the remainder on the last installment.
 */
export function price(principalCentavos: Centavos, tenorMonths: number, grade: PricingGrade): Pricing {
  assertCentavos(principalCentavos, 'principal');
  if (principalCentavos <= 0) throw new MoneyError('principal must be positive');
  assertTenor(tenorMonths);
  const monthlyRateBps = MONTHLY_ADD_ON_BPS[grade];
  if (monthlyRateBps === undefined) throw new MoneyError(`unknown grade ${grade}`);
  const totalInterestCentavos = bpsHalfUp(principalCentavos, monthlyRateBps * tenorMonths);
  const processingFeeCentavos = bpsHalfUp(principalCentavos, PROCESSING_FEE_BPS);
  const totalRepayableCentavos = principalCentavos + totalInterestCentavos;
  return {
    principalCentavos,
    tenorMonths,
    grade,
    monthlyRateBps,
    totalInterestCentavos,
    processingFeeCentavos,
    totalRepayableCentavos,
    installmentCentavos: Math.floor(totalRepayableCentavos / tenorMonths),
  };
}

export interface Installment {
  number: number;
  dueDate: string; // YYYY-MM-DD
  principalCentavos: Centavos;
  interestCentavos: Centavos;
  totalCentavos: Centavos;
}

/** Add months to a YYYY-MM-DD date, clamping to the month's last day (Jan 31 + 1 => Feb 28/29). */
export function addMonths(isoDate: string, months: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return target.toISOString().slice(0, 10);
}

export function buildSchedule(pricing: Pricing, firstDueDate: string): Installment[] {
  const principalParts = allocateEvenly(pricing.principalCentavos, pricing.tenorMonths);
  const interestParts = allocateEvenly(pricing.totalInterestCentavos, pricing.tenorMonths);
  return principalParts.map((p, i) => ({
    number: i + 1,
    dueDate: addMonths(firstDueDate, i),
    principalCentavos: p,
    interestCentavos: interestParts[i],
    totalCentavos: p + interestParts[i],
  }));
}
