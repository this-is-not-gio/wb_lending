import { DocumentType } from '../documents/document-type';
import { validateRow } from './row';

const PL = {
  id: 'pl-id', code: 'PL', minAmountCentavos: 2_000_000, maxAmountCentavos: 50_000_000, minTenorMonths: 6, maxTenorMonths: 36,
  requiredDocuments: [{ type: DocumentType.GOVERNMENT_ID, label: 'Government ID' }, { type: DocumentType.PAYSLIP, label: 'Payslip' }],
};
const TODAY = '2026-11-30';
const base = {
  full_name: 'Grace Villamor', date_of_birth: '1993-07-14', employer: 'Cordillera Foods', monthly_income: '45000',
  monthly_obligations: '5000', product: 'pl', amount: '120000.50', tenor_months: '24', purpose: 'Tuition',
};

describe('validateRow', () => {
  it('accepts a valid row, converting pesos to centavos', () => {
    const r = validateRow(base, [PL], TODAY);
    expect(r.reject).toBeUndefined();
    expect(r.customer).toEqual({ fullName: 'Grace Villamor', dateOfBirth: '1993-07-14', employer: 'Cordillera Foods', monthlyIncomeCentavos: 4_500_000, monthlyObligationsCentavos: 500_000 });
    expect(r.loan).toEqual({ productId: 'pl-id', amountCentavos: 12_000_050, tenorMonths: 24, purpose: 'Tuition' });
    expect(r.flags).toEqual(['Missing document: Government ID', 'Missing document: payslip']);
  });
  it('rejects a row without a date of birth', () => {
    expect(validateRow({ ...base, date_of_birth: '' }, [PL], TODAY)).toEqual({ reject: 'date of birth missing' });
    expect(validateRow({ ...base, date_of_birth: '2030-01-01' }, [PL], TODAY).reject).toContain('past');
    expect(validateRow({ ...base, date_of_birth: '1990-02-30' }, [PL], TODAY).reject).toContain('past');
    expect(validateRow({ ...base, full_name: ' ' }, [PL], TODAY)).toEqual({ reject: 'full name missing' });
    expect(validateRow({ ...base, monthly_income: '' }, [PL], TODAY)).toEqual({ reject: 'monthly income missing' });
  });
  it('drops and flags an unknown product', () => {
    const r = validateRow({ ...base, product: 'XX' }, [PL], TODAY);
    expect(r.loan?.productId).toBeNull();
    expect(r.flags).toContain('Product missing');
  });
  it('drops and flags an amount above the product limit', () => {
    const r = validateRow({ ...base, amount: '750000' }, [PL], TODAY);
    expect(r.loan?.amountCentavos).toBeNull();
    expect(r.flags).toContain('Amount outside product limits (₱20,000–₱500,000)');
  });
  it('flags an unparseable amount and tenor as missing', () => {
    const r = validateRow({ ...base, amount: '1.234', tenor_months: 'abc' }, [PL], TODAY);
    expect(r.loan).toMatchObject({ amountCentavos: null, tenorMonths: null });
    expect(r.flags).toEqual(expect.arrayContaining(['Amount missing', 'Tenor missing']));
  });
});
