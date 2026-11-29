import { describe, expect, it } from 'vitest';
import { buildApplicationSchema, isValidDateOfBirth, toApplicantPayload, toCreatePayload } from './application-schema';

const product = {
  id: 'p1',
  minAmountCentavos: 1000000,
  maxAmountCentavos: 100000000,
  minTenorMonths: 6,
  maxTenorMonths: 36,
};
const schema = buildApplicationSchema([product]);
const valid = { applicantId: 'a1', fullName: '', dateOfBirth: '', employer: '', incomePesos: '', obligationsPesos: '', productId: 'p1', amountPesos: '150000.50', tenorMonths: '12', purpose: 'Home renovation', documentIds: ['d1', 'd2'] };

describe('application form schema', () => {
  it('accepts valid input and converts to centavos', () => {
    const r = schema.safeParse(valid);
    expect(r.success).toBe(true);
    if (r.success) expect(toCreatePayload(r.data)).toEqual({ applicantId: 'a1', productId: 'p1', amount: 15000050, tenorMonths: 12, purpose: 'Home renovation', documentIds: ['d1', 'd2'] });
  });

  it('reports missing fields', () => {
    const r = schema.safeParse({ ...valid, applicantId: '', productId: '', amountPesos: '', tenorMonths: '', purpose: '', documentIds: [] });
    expect(r.success).toBe(false);
    const paths = r.error!.issues.map((i) => i.path[0]);
    expect(paths).toEqual(
      expect.arrayContaining(['fullName', 'dateOfBirth', 'incomePesos', 'obligationsPesos', 'productId', 'amountPesos', 'tenorMonths', 'purpose']),
    );
    // Documents are optional: an empty list is never reported.
    expect(paths).not.toContain('documentIds');
  });

  it('documents are optional: none or some are accepted', () => {
    for (const documentIds of [[], ['d1']]) {
      const r = schema.safeParse({ ...valid, documentIds });
      expect(r.success).toBe(true);
      if (r.success) expect(toCreatePayload(r.data).documentIds).toEqual(documentIds);
    }
  });

  it('an existing customer needs no customer details', () => {
    expect(schema.safeParse(valid).success).toBe(true);
  });

  it('a new customer converts to the applicant payload in centavos', () => {
    const r = schema.safeParse({ ...valid, applicantId: '', fullName: ' Liza Navarro ', dateOfBirth: '1992-04-18', incomePesos: '85,000', obligationsPesos: '0' });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(toApplicantPayload(r.data)).toEqual({ fullName: 'Liza Navarro', dateOfBirth: '1992-04-18', declaredMonthlyIncome: 8500000, monthlyObligations: 0 });
    }
  });

  it('employer is optional and left out of the payload when blank', () => {
    const base = { ...valid, applicantId: '', fullName: 'Liza Navarro', dateOfBirth: '1992-04-18', incomePesos: '85000', obligationsPesos: '0' };
    const blank = schema.safeParse(base);
    const given = schema.safeParse({ ...base, employer: ' Meridian Logistics Inc. ' });
    expect(blank.success && given.success).toBe(true);
    if (blank.success && given.success) {
      expect(toApplicantPayload(blank.data)).not.toHaveProperty('employer');
      expect(toApplicantPayload(given.data).employer).toBe('Meridian Logistics Inc.');
    }
  });

  it('validates date of birth', () => {
    expect(isValidDateOfBirth('1992-04-18')).toBe(true);
    for (const bad of ['', 'yesterday', '1992-13-40', '2999-01-01', '1992-02-30', '1800-01-01']) expect(isValidDateOfBirth(bad)).toBe(false);
  });

  it('rejects more than 2 decimals', () => {
    const r = schema.safeParse({ ...valid, amountPesos: '1000.123' });
    expect(r.success).toBe(false);
    expect(r.error!.issues[0].path).toEqual(['amountPesos']);
  });

  it('rejects non-numeric amount and tenor', () => {
    expect(schema.safeParse({ ...valid, amountPesos: 'ten' }).success).toBe(false);
    expect(schema.safeParse({ ...valid, tenorMonths: '1.5' }).success).toBe(false);
  });

  it('mirrors product limits', () => {
    expect(schema.safeParse({ ...valid, amountPesos: '5000000' }).success).toBe(false);
    expect(schema.safeParse({ ...valid, tenorMonths: '48' }).success).toBe(false);
  });
});
