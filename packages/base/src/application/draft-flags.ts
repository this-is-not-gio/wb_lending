import { formatPesosShort } from '@wb-lending/core';
import { DocumentType, RequiredDocument } from '../documents/document-type';

/** The product facts flags need; a Product entity satisfies it. */
export interface FlagProduct {
  minAmountCentavos: number;
  maxAmountCentavos: number;
  minTenorMonths: number;
  maxTenorMonths: number;
  requiredDocuments: RequiredDocument[];
}

export interface DraftFlagInput {
  product: FlagProduct | null;
  amountCentavos: number | null;
  tenorMonths: number | null;
  /** Types of the documents attached to the draft. */
  documentTypes: string[];
  /** Documents to require when no product is chosen yet (the union over products). */
  fallbackRequired?: RequiredDocument[];
}

const DOC_NAME: Record<string, string> = { [DocumentType.GOVERNMENT_ID]: 'Government ID', [DocumentType.PAYSLIP]: 'payslip' };

export const amountOutsideFlag = (p: FlagProduct) =>
  `Amount outside product limits (${formatPesosShort(p.minAmountCentavos)}–${formatPesosShort(p.maxAmountCentavos)})`;
export const tenorOutsideFlag = (p: FlagProduct) => `Tenor outside product limits (${p.minTenorMonths}–${p.maxTenorMonths} months)`;
export const MISSING_DOCUMENT_PREFIX = 'Missing document: ';

/**
 * Extraction flags of a draft (design 5): every loan field missing or outside product limits, and every required
 * document not attached. One pure function for form drafts, both intake paths and the row validator.
 */
export function draftFlags(input: DraftFlagInput): string[] {
  const { product, amountCentavos, tenorMonths } = input;
  const flags: string[] = [];
  if (!product) flags.push('Product missing');
  if (amountCentavos == null) flags.push('Amount missing');
  else if (product && (amountCentavos < product.minAmountCentavos || amountCentavos > product.maxAmountCentavos)) flags.push(amountOutsideFlag(product));
  if (tenorMonths == null) flags.push('Tenor missing');
  else if (product && (tenorMonths < product.minTenorMonths || tenorMonths > product.maxTenorMonths)) flags.push(tenorOutsideFlag(product));
  const required = product ? product.requiredDocuments ?? [] : input.fallbackRequired ?? [];
  const have = new Set(input.documentTypes);
  for (const r of required) if (!have.has(r.type)) flags.push(`${MISSING_DOCUMENT_PREFIX}${DOC_NAME[r.type] ?? r.label}`);
  return flags;
}

/** Flags about loan fields (not documents): what the intake banner counts as "needs attention". */
export const loanFieldFlags = (flags: string[]) => flags.filter((f) => !f.startsWith(MISSING_DOCUMENT_PREFIX));
