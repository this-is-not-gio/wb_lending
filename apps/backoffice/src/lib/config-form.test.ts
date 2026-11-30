import { describe, expect, it } from 'vitest';
import { actionStates, EMPTY_PRODUCT_FORM, fieldOfMessage, formFromVersion, parseProductForm, parseRuleSetForm, SELF_REVIEW_REASON, serverFieldErrors } from './config-form';
import type { ProductVersionView } from './types';

const v: ProductVersionView = {
  id: 'pv7', productCode: 'PL', version: 7, status: 'DRAFT', name: 'Personal loan', coreProductRef: 'CBS-PL-001',
  minAmountCentavos: 2_000_000, maxAmountCentavos: 50_000_000, minTenorMonths: 6, maxTenorMonths: 36, autoApproveLimitCentavos: 30_000_000,
  requiredDocuments: [{ type: 'GOVERNMENT_ID', label: 'Government ID' }], declineBelow: 600, approveFrom: 700, ruleSetVersion: 4,
  author: { id: 'leo', name: 'Leo Santiago' }, reviewer: null, reviewNote: null, submittedAt: null, publishedAt: null,
  createdAt: '2026-11-30T00:00:00.000Z', updatedAt: '2026-11-30T00:00:00.000Z',
};

const filled = { ...EMPTY_PRODUCT_FORM, name: 'Salary loan', coreProductRef: 'CBS-SL-001', minAmount: '10,000', maxAmount: '300000.50', autoApproveLimit: '200000', minTenorMonths: '6', maxTenorMonths: '24', ruleSetVersion: '4' };

describe('parseProductForm: pesos become integer centavos', () => {
  it('converts by string arithmetic, with separators and up to two decimals', () => {
    const r = parseProductForm(filled);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.body).toMatchObject({
        minAmountCentavos: 1_000_000, maxAmountCentavos: 30_000_050, autoApproveLimitCentavos: 20_000_000,
        minTenorMonths: 6, maxTenorMonths: 24, declineBelow: 600, approveFrom: 700, ruleSetVersion: 4,
      });
      expect(Object.values(r.body).every((x) => typeof x !== 'number' || Number.isSafeInteger(x))).toBe(true);
    }
  });

  it('a float-prone amount stays exact', () => {
    const r = parseProductForm({ ...filled, maxAmount: '1234567.89' });
    expect(r.ok && r.body.maxAmountCentavos).toBe(123_456_789);
    const tiny = parseProductForm({ ...filled, minAmount: '0.29' });
    expect(tiny.ok && tiny.body.minAmountCentavos).toBe(29);
  });

  it('reports bad input against its field and sends nothing', () => {
    const r = parseProductForm({ ...filled, minAmount: '1e5', maxTenorMonths: '2.5', autoApproveLimit: '10.123' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(['autoApproveLimit', 'maxTenorMonths', 'minAmount']);
  });

  it('round-trips a stored version back to the same centavos', () => {
    const r = parseProductForm(formFromVersion(v));
    expect(r.ok && r.body).toMatchObject({ minAmountCentavos: 2_000_000, maxAmountCentavos: 50_000_000, autoApproveLimitCentavos: 30_000_000 });
  });
});

describe('parseRuleSetForm', () => {
  const form = { minAge: '21', maxAge: '65', dtiCapBasisPoints: '4000', incomeMismatchPct: '15', dtiProxyGrade: 'C', referrals: { dti: true, mismatch: true, thin: false, limit: true } };
  it('parses whole numbers and keeps the toggles', () => {
    const r = parseRuleSetForm(form);
    expect(r.ok && r.body).toMatchObject({ minAge: 21, dtiCapBasisPoints: 4000, referrals: { thin: false } });
  });
  it('rejects a non-integer', () => {
    const r = parseRuleSetForm({ ...form, incomeMismatchPct: '15.5' });
    expect(r.ok).toBe(false);
  });
});

describe('server errors land on their field', () => {
  it('uses the first word of each message', () => {
    expect(fieldOfMessage('autoApproveLimitCentavos (auto-approval limit) must not exceed maxAmountCentavos')).toBe('autoApproveLimitCentavos');
    expect(fieldOfMessage('bands: declineBelow must be lower than approveFrom')).toBe('bands');
    expect(fieldOfMessage('age range: minAge and maxAge must be whole numbers')).toBe('age');
  });

  it('maps API field names to form fields; unknown messages go to _', () => {
    const errors = serverFieldErrors({ status: 422, title: 'x', errors: ['autoApproveLimitCentavos must not exceed maxAmountCentavos', 'bands: declineBelow must be lower than approveFrom', 'something odd'] });
    expect(Object.keys(errors).sort()).toEqual(['_', 'autoApproveLimit', 'bands']);
  });
});

describe('actionStates (mirrors the backend; the API still enforces)', () => {
  const leo = { id: 'leo', role: 'TENANT_ADMIN' };
  const celia = { id: 'celia', role: 'CREDIT_RISK' };

  it('the author of an in-review version has Approve and Return disabled with the reason', () => {
    const s = actionStates({ ...v, status: 'IN_REVIEW' }, leo);
    expect(s.approve).toEqual({ visible: true, disabledReason: SELF_REVIEW_REASON });
    expect(s.return.disabledReason).toBe(SELF_REVIEW_REASON);
    expect(s.submit.visible).toBe(false);
  });

  it('a different configuration user can approve', () => {
    expect(actionStates({ ...v, status: 'IN_REVIEW' }, celia).approve).toEqual({ visible: true, disabledReason: null });
  });

  it('only the author can save, discard or submit a draft', () => {
    expect(actionStates(v, leo).submit.disabledReason).toBeNull();
    expect(actionStates(v, celia).submit.disabledReason).not.toBeNull();
  });

  it('compliance and a published version get no actions', () => {
    const none = { visible: false, disabledReason: null };
    expect(actionStates(v, { id: 'diane', role: 'COMPLIANCE' }).save).toEqual(none);
    expect(actionStates({ ...v, status: 'PUBLISHED' }, leo).approve).toEqual(none);
    expect(actionStates(null, leo).save).toEqual(none);
  });
});
