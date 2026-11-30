import { createHash } from 'crypto';
import { formatCentavos } from '@wb-lending/core';

export const TERMS_VERSION = '2026-11';

export const DISCLOSURE_TEXT = [
  'I have read the loan terms and understand the total amount I will repay, including interest and the processing fee.',
  'I understand that the monthly installment is fixed and that late payment may carry penalties under the loan terms.',
  'I agree to sign this agreement electronically and to be bound by it.',
];

export interface OfferTerms {
  principalCentavos: number;
  tenorMonths: number;
  monthlyRateBps: number;
  processingFeeCentavos: number;
  installmentCentavos: number;
  totalInterestCentavos: number;
  totalRepayableCentavos: number;
  /** Informational on the offer; the agreement states "one month after disbursement" so its hash never drifts. */
  firstDueDate: string;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Deterministic agreement HTML from the frozen offer terms (same input, same bytes, same hash). */
export function renderAgreement(i: { reference: string; borrowerName: string; productName: string; terms: OfferTerms }): string {
  const t = i.terms;
  const row = (k: string, v: string) => `<tr><th>${k}</th><td>${esc(v)}</td></tr>`;
  return [
    '<article class="loan-agreement">',
    '<h1>Loan Agreement</h1>',
    `<p>Reference ${esc(i.reference)}. Between WhiteBank and ${esc(i.borrowerName)} (the borrower), for a ${esc(i.productName)}.</p>`,
    '<table>',
    row('Principal', formatCentavos(t.principalCentavos)),
    row('Tenor', `${t.tenorMonths} months`),
    row('Monthly rate (add-on)', `${(t.monthlyRateBps / 100).toFixed(2)}%`),
    row('Processing fee', formatCentavos(t.processingFeeCentavos)),
    row('Monthly installment', formatCentavos(t.installmentCentavos)),
    row('Total interest', formatCentavos(t.totalInterestCentavos)),
    row('Total repayable', formatCentavos(t.totalRepayableCentavos)),
    row('First installment', 'Due one month after the loan is disbursed'),
    '</table>',
    '<p>The last installment carries any rounding remainder so that installments add up exactly to the total repayable.</p>',
    `<p>Terms version ${TERMS_VERSION}. Synthetic demonstration agreement.</p>`,
    '</article>',
  ].join('\n');
}

export const hashAgreement = (html: string): string => createHash('sha256').update(html).digest('hex');
