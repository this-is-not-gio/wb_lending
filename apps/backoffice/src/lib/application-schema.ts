import { z } from 'zod';
import { isValidPesoString, pesosToCentavos } from './money';
import type { Product } from './types';

/** UX-only validation; the API is the authority and its problem details are always shown. */
export function buildApplicationSchema(products: Pick<Product, 'id' | 'minAmountCentavos' | 'maxAmountCentavos' | 'minTenorMonths' | 'maxTenorMonths'>[] = []) {
  return z
    .object({
      applicantId: z.string().min(1, 'Select an applicant'),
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
      documentIds: z.array(z.string().min(1)).min(1, 'Upload the required documents').max(10),
    })
    .superRefine((v, ctx) => {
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
