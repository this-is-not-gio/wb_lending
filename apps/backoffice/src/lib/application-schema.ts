import { z } from 'zod';
import { isValidPesoString, pesosToCentavos } from './money';
import type { Product } from './types';

/** UX-only validation; the API is the authority and its problem details are always shown. */
export function buildApplicationSchema(products: Pick<Product, 'id' | 'minAmountCentavos' | 'maxAmountCentavos' | 'minTenorMonths' | 'maxTenorMonths'>[] = []) {
  return z
    .object({
      /** '' means a new customer: the details below are registered first. */
      applicantId: z.string(),
      fullName: z.string().trim().max(200),
      dateOfBirth: z.string().trim(),
      employer: z.string().trim().max(200, 'Employer is too long'),
      incomePesos: z.string().trim(),
      obligationsPesos: z.string().trim(),
      productId: z.string().min(1, 'Select a product'),
      amountPesos: z
        .string()
        .trim()
        .min(1, 'Enter an amount')
        .refine(isValidPesoString, 'Enter a peso amount with up to 2 decimals'),
      tenorMonths: z
        .string()
        .trim()
        .min(1, 'Enter a tenor')
        .regex(/^\d+$/, 'Tenor must be a whole number of months'),
      purpose: z.string().trim().min(3, 'Describe the purpose').max(500),
      // Documents are optional: none, some or all may be uploaded.
      documentIds: z.array(z.string().min(1)).max(10),
    })
    .superRefine((v, ctx) => {
      if (!v.applicantId) {
        if (!v.fullName) ctx.addIssue({ code: 'custom', path: ['fullName'], message: 'Enter the customer’s full name' });
        if (!isValidDateOfBirth(v.dateOfBirth)) {
          ctx.addIssue({ code: 'custom', path: ['dateOfBirth'], message: 'Enter a valid date of birth in the past' });
        }
        if (!isValidPesoString(v.incomePesos)) {
          ctx.addIssue({ code: 'custom', path: ['incomePesos'], message: 'Enter the monthly income in pesos (up to 2 decimals)' });
        }
        if (!isValidPesoString(v.obligationsPesos)) {
          ctx.addIssue({ code: 'custom', path: ['obligationsPesos'], message: 'Enter monthly obligations in pesos (0 if none)' });
        }
      }
      const p = products.find((x) => x.id === v.productId);
      if (!p) return;
      if (isValidPesoString(v.amountPesos)) {
        const c = pesosToCentavos(v.amountPesos);
        if (c < p.minAmountCentavos || c > p.maxAmountCentavos) {
          ctx.addIssue({ code: 'custom', path: ['amountPesos'], message: 'Amount is outside the product limits' });
        }
      }
      if (/^\d+$/.test(v.tenorMonths)) {
        const t = Number(v.tenorMonths);
        if (t < p.minTenorMonths || t > p.maxTenorMonths) {
          ctx.addIssue({ code: 'custom', path: ['tenorMonths'], message: 'Tenor is outside the product limits' });
        }
      }
    });
}

export function isValidDateOfBirth(input: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input)) return false;
  const d = new Date(`${input}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === input && d.getTime() < Date.now() && input >= '1900-01-01';
}

export type ApplicationFormValues = z.infer<ReturnType<typeof buildApplicationSchema>>;

export function toCreatePayload(v: ApplicationFormValues) {
  return {
    applicantId: v.applicantId,
    productId: v.productId,
    amount: pesosToCentavos(v.amountPesos),
    tenorMonths: Number(v.tenorMonths),
    purpose: v.purpose.trim(),
    documentIds: v.documentIds,
  };
}

/** Body for POST /applicants (a walk-in customer who is not in core yet). */
export function toApplicantPayload(v: ApplicationFormValues) {
  return {
    fullName: v.fullName.trim(),
    dateOfBirth: v.dateOfBirth,
    ...(v.employer.trim() ? { employer: v.employer.trim() } : {}),
    declaredMonthlyIncome: pesosToCentavos(v.incomePesos),
    monthlyObligations: pesosToCentavos(v.obligationsPesos),
  };
}
