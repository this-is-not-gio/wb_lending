import { DocumentType } from '../documents/document-type';
import { draftFlags, loanFieldFlags } from './draft-flags';

const PL = {
  minAmountCentavos: 2_000_000, maxAmountCentavos: 50_000_000, minTenorMonths: 6, maxTenorMonths: 36,
  requiredDocuments: [{ type: DocumentType.GOVERNMENT_ID, label: 'Government ID' }, { type: DocumentType.PAYSLIP, label: 'Payslip (latest month)' }],
};

describe('draftFlags', () => {
  it('flags missing product, amount, tenor and fallback documents', () => {
    expect(draftFlags({ product: null, amountCentavos: null, tenorMonths: null, documentTypes: [], fallbackRequired: PL.requiredDocuments })).toEqual([
      'Product missing', 'Amount missing', 'Tenor missing', 'Missing document: Government ID', 'Missing document: payslip',
    ]);
  });
  it('names the limits when amount or tenor is outside them', () => {
    const flags = draftFlags({ product: PL, amountCentavos: 75_000_000, tenorMonths: 48, documentTypes: ['GOVERNMENT_ID', 'PAYSLIP'] });
    expect(flags).toEqual(['Amount outside product limits (₱20,000–₱500,000)', 'Tenor outside product limits (6–36 months)']);
  });
  it('flags a missing document only', () => {
    expect(draftFlags({ product: PL, amountCentavos: 10_000_000, tenorMonths: 12, documentTypes: ['GOVERNMENT_ID'] })).toEqual(['Missing document: payslip']);
  });
  it('has no flags when complete', () => {
    expect(draftFlags({ product: PL, amountCentavos: 10_000_000, tenorMonths: 12, documentTypes: ['GOVERNMENT_ID', 'PAYSLIP'] })).toEqual([]);
  });
  it('loanFieldFlags leaves out document flags', () => {
    expect(loanFieldFlags(['Amount missing', 'Missing document: payslip'])).toEqual(['Amount missing']);
  });
});
