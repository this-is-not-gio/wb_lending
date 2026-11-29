import { describe, expect, it } from 'vitest';
import { buildApplicationSchema, toCreatePayload } from './application-schema';

const product = {
  id: 'p1',
  minAmountCentavos: 1000000,
  maxAmountCentavos: 100000000,
  minTenorMonths: 6,
  maxTenorMonths: 36,
};
const schema = buildApplicationSchema([product]);
const valid = { applicantId: 'a1', productId: 'p1', amountPesos: '150000.50', tenorMonths: '12', purpose: 'Home renovation', documentIds: ['d1', 'd2'] };

describe('application form schema', () => {
  it('accepts valid input and converts to centavos', () => {
    const r = schema.safeParse(valid);
    expect(r.success).toBe(true);
    if (r.success) expect(toCreatePayload(r.data)).toEqual({ applicantId: 'a1', productId: 'p1', amount: 15000050, tenorMonths: 12, purpose: 'Home renovation', documentIds: ['d1', 'd2'] });
  });

  it('reports missing fields', () => {
    const r = schema.safeParse({ applicantId: '', productId: '', amountPesos: '', tenorMonths: '', purpose: '', documentIds: [] });
    expect(r.success).toBe(false);
    const paths = r.error!.issues.map((i) => i.path[0]);
    expect(paths).toEqual(expect.arrayContaining(['applicantId', 'productId', 'amountPesos', 'tenorMonths', 'purpose', 'documentIds']));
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
