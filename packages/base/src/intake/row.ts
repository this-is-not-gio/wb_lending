import { parsePesos } from '@wb-lending/core';
import { amountOutsideFlag, draftFlags, FlagProduct, tenorOutsideFlag } from '../application/draft-flags';

/** Columns a partner spreadsheet must have (amounts in pesos). */
export const SPREADSHEET_COLUMNS = [
  'full_name', 'date_of_birth', 'employer', 'monthly_income', 'monthly_obligations', 'product', 'amount', 'tenor_months', 'purpose',
] as const;

export interface RowProduct extends FlagProduct {
  id: string;
  code: string;
}

export interface RowCustomer {
  fullName: string;
  dateOfBirth: string;
  employer: string | null;
  monthlyIncomeCentavos: number;
  monthlyObligationsCentavos: number;
}

export interface RowLoan {
  productId: string | null;
  amountCentavos: number | null;
  tenorMonths: number | null;
  purpose: string | null;
}

export type RowResult =
  | { reject: string; customer?: undefined; loan?: undefined; flags?: undefined }
  | { reject?: undefined; customer: RowCustomer; loan: RowLoan; flags: string[] };

/** A real calendar date, YYYY-MM-DD, strictly before `today` (YYYY-MM-DD). */
function isPastIsoDate(s: string, today: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s && s < today;
}

/**
 * Checks one spreadsheet row (design 2). A row without a usable customer is rejected with a reason; loan fields
 * that are missing, unparseable or outside the product limits are dropped and flagged, never rejected.
 * Pure: `today` is passed in.
 */
export function validateRow(row: Record<string, string>, products: RowProduct[], today: string): RowResult {
  const fullName = (row.full_name ?? '').trim();
  if (!fullName) return { reject: 'full name missing' };
  if (fullName.length > 200) return { reject: 'full name too long' };
  const dob = (row.date_of_birth ?? '').trim();
  if (!dob) return { reject: 'date of birth missing' };
  if (!isPastIsoDate(dob, today)) return { reject: 'date of birth is not a past YYYY-MM-DD date' };
  const income = parsePesos(row.monthly_income ?? '');
  if (!income.ok) return { reject: income.reason === 'missing' ? 'monthly income missing' : `monthly income ${income.reason}` };
  const obligationsText = (row.monthly_obligations ?? '').trim();
  const obligations = obligationsText ? parsePesos(obligationsText) : ({ ok: true, centavos: 0 } as const);
  if (!obligations.ok) return { reject: `monthly obligations ${obligations.reason}` };

  const code = (row.product ?? '').trim().toUpperCase();
  const product = code ? products.find((p) => p.code.toUpperCase() === code) ?? null : null;

  let amountCentavos: number | null = null;
  let amountOutside = false;
  const amount = parsePesos(row.amount ?? '');
  if (amount.ok && amount.centavos > 0) {
    if (product && (amount.centavos < product.minAmountCentavos || amount.centavos > product.maxAmountCentavos)) amountOutside = true;
    else amountCentavos = amount.centavos;
  }

  let tenorMonths: number | null = null;
  let tenorOutside = false;
  const tenorText = (row.tenor_months ?? '').trim();
  if (/^\d{1,4}$/.test(tenorText) && Number(tenorText) > 0) {
    const t = Number(tenorText);
    if (product && (t < product.minTenorMonths || t > product.maxTenorMonths)) tenorOutside = true;
    else tenorMonths = t;
  }

  const recomputed = draftFlags({ product, amountCentavos, tenorMonths, documentTypes: [] });
  // A value dropped for being outside the limits says so instead of "missing"; the next save recomputes it.
  const flags = recomputed.map((f) => {
    if (f === 'Amount missing' && amountOutside && product) return amountOutsideFlag(product);
    if (f === 'Tenor missing' && tenorOutside && product) return tenorOutsideFlag(product);
    return f;
  });
  const purpose = (row.purpose ?? '').trim().slice(0, 200) || null;
  return {
    customer: {
      fullName,
      dateOfBirth: dob,
      employer: (row.employer ?? '').trim().slice(0, 200) || null,
      monthlyIncomeCentavos: income.centavos,
      monthlyObligationsCentavos: obligations.centavos,
    },
    loan: { productId: product?.id ?? null, amountCentavos, tenorMonths, purpose },
    flags,
  };
}
