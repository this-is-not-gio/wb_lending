import { describe, expect, it } from 'vitest';
import { homePath } from './home';

describe('homePath', () => {
  it('Leo lands on Integrations', () => {
    expect(homePath('TENANT_ADMIN')).toBe('/admin/integrations');
  });

  it('Celia lands on Products', () => {
    expect(homePath('CREDIT_RISK')).toBe('/admin/products');
  });

  it('Others land on work queues', () => {
    for (const role of ['LOAN_OFFICER', 'APPROVER', 'LOAN_OPS', 'LOAN_OPS_SUPERVISOR'] as const) {
      expect(homePath(role)).toBe('/cases');
    }
  });
});
