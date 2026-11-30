import { DocumentType } from '../documents/document-type';
import { ALL_REFERRALS_ACTIVE, type ProductFields, type RuleSetFields } from './config-types';
import { validateProductDraft, validateRuleSet } from './validators';

const PRODUCT: ProductFields = {
  name: 'Personal loan', coreProductRef: 'CBS-PL-001', minAmountCentavos: 2_000_000, maxAmountCentavos: 50_000_000,
  minTenorMonths: 6, maxTenorMonths: 36, autoApproveLimitCentavos: 30_000_000,
  requiredDocuments: [{ type: DocumentType.GOVERNMENT_ID, label: 'Government ID' }],
  declineBelow: 600, approveFrom: 700, ruleSetVersion: 4,
};
const RULES: RuleSetFields = { minAge: 21, maxAge: 65, dtiCapBasisPoints: 4000, incomeMismatchPct: 15, dtiProxyGrade: 'C', referrals: { ...ALL_REFERRALS_ACTIVE } };
const published = new Set([4]);

describe('validateProductDraft', () => {
  it('accepts the seeded PL v6 values', () => expect(validateProductDraft(PRODUCT, published)).toEqual([]));

  it.each([
    [{ autoApproveLimitCentavos: 60_000_000 }, 'autoApproveLimitCentavos'],
    [{ minAmountCentavos: 60_000_000 }, 'minAmountCentavos'],
    [{ minAmountCentavos: 1.5 }, 'minAmountCentavos'],
    [{ maxAmountCentavos: 0 }, 'maxAmountCentavos'],
    [{ minTenorMonths: 0 }, 'minTenorMonths'],
    [{ minTenorMonths: 40 }, 'minTenorMonths'],
    [{ declineBelow: 700, approveFrom: 650 }, 'bands'],
    [{ declineBelow: 600, approveFrom: 600 }, 'bands'],
    [{ declineBelow: 440 }, 'bands'],
    [{ approveFrom: 830 }, 'bands'],
    [{ ruleSetVersion: 5 }, 'ruleSetVersion'],
    [{ name: ' ' }, 'name'],
  ])('rejects %j naming %s', (over, field) => {
    const errors = validateProductDraft({ ...PRODUCT, ...over }, published);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.join(' ')).toContain(field);
  });

  it('rejects duplicate or unknown required documents', () => {
    expect(validateProductDraft({ ...PRODUCT, requiredDocuments: [{ type: 'X' as DocumentType, label: 'x' }] }, published)).not.toEqual([]);
    const twice = { type: DocumentType.PAYSLIP, label: 'p' };
    expect(validateProductDraft({ ...PRODUCT, requiredDocuments: [twice, twice] }, published)).not.toEqual([]);
  });
});

describe('validateRuleSet', () => {
  it('accepts the seeded v4 values', () => expect(validateRuleSet(RULES)).toEqual([]));

  it.each([
    [{ minAge: 70, maxAge: 65 }, 'age range'],
    [{ minAge: 17 }, 'age range'],
    [{ maxAge: 101 }, 'age range'],
    [{ minAge: 20.5 }, 'age range'],
    [{ dtiCapBasisPoints: 0 }, 'dtiCapBasisPoints'],
    [{ dtiCapBasisPoints: 10001 }, 'dtiCapBasisPoints'],
    [{ incomeMismatchPct: 0 }, 'incomeMismatchPct'],
    [{ incomeMismatchPct: 101 }, 'incomeMismatchPct'],
    [{ dtiProxyGrade: 'Z' }, 'dtiProxyGrade'],
  ])('rejects %j naming %s', (over, field) => {
    expect(validateRuleSet({ ...RULES, ...(over as Partial<RuleSetFields>) }).join(' ')).toContain(field);
  });

  it('knockouts cannot be switched off and unknown rules are refused', () => {
    const ko = validateRuleSet({ ...RULES, referrals: { ...RULES.referrals, sanctions: false } as never });
    expect(ko.join(' ')).toContain('sanctions');
    expect(validateRuleSet({ ...RULES, referrals: { ...RULES.referrals, bogus: true } as never }).join(' ')).toContain('bogus');
  });

  it('every referral toggle is required and boolean', () => {
    expect(validateRuleSet({ ...RULES, referrals: { dti: true } as never }).length).toBeGreaterThan(0);
  });
});
