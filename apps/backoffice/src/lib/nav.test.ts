import { describe, expect, it } from 'vitest';
import { homeFor, isActive, navItems } from './nav';

const labels = (role: Parameters<typeof navItems>[0]) => navItems(role).map((i) => i.label);

describe('navItems', () => {
  it('shows Work queues, New application and Email and file intake to a loan officer', () => {
    expect(labels('LOAN_OFFICER')).toEqual(['Work queues', 'New application', 'Email and file intake']);
  });

  it.each(['APPROVER', 'LOAN_OPS', 'LOAN_OPS_SUPERVISOR'] as const)('shows %s Work queues but not New application', (role) => {
    expect(labels(role)).toContain('Work queues');
    expect(labels(role)).not.toContain('New application');
    expect(labels(role)).not.toContain('Email and file intake');
  });
});

describe('Configuration group', () => {
  it('Six items: the tenant administrator sees Products, Policies, Integrations, Tenant settings, Users and roles and Audit log', () => {
    expect(navItems('TENANT_ADMIN').map((i) => [i.label, i.href, i.group])).toEqual([
      ['Products', '/admin/products', 'Configuration'],
      ['Policies', '/admin/policies', 'Configuration'],
      ['Integrations', '/admin/integrations', 'Configuration'],
      ['Tenant settings', '/admin/tenant', 'Configuration'],
      ['Users and roles', '/admin/users', 'Configuration'],
      ['Audit log', '/admin/audit', 'Configuration'],
    ]);
    expect(labels('TENANT_ADMIN')).not.toContain('Work queues');
  });

  it.each(['LOAN_OFFICER', 'APPROVER', 'LOAN_OPS', 'LOAN_OPS_SUPERVISOR'] as const)('%s has no Configuration group', (role) => {
    expect(navItems(role).filter((i) => i.group === 'Configuration')).toEqual([]);
  });

  it('Integrations is active on its own path', () => {
    expect(isActive('/admin/integrations', '/admin/integrations')).toBe(true);
    expect(isActive('/cases', '/admin/integrations')).toBe(false);
  });

  it('Active item: on /admin/users only Users and roles is active', () => {
    const active = navItems('TENANT_ADMIN').filter((i) => isActive(i.href, '/admin/users')).map((i) => i.label);
    expect(active).toEqual(['Users and roles']);
  });
});

describe('Module flags', () => {
  it('Collections entry hidden when COLLECTIONS is not enabled', () => {
    expect(labels('COLLECTIONS')).toEqual(['Collections', 'Restructuring', 'Write-offs']);
    expect(navItems('COLLECTIONS', ['EMAIL_INTAKE'])).toEqual([]);
  });

  it('Intake entry hidden when EMAIL_INTAKE is not enabled, New application stays', () => {
    expect(navItems('LOAN_OFFICER', ['COLLECTIONS']).map((i) => i.label)).toEqual(['Work queues', 'New application']);
  });

  it('All modules on: entries are shown as before', () => {
    const both = ['COLLECTIONS', 'EMAIL_INTAKE'];
    expect(navItems('LOAN_OFFICER', both).map((i) => i.label)).toEqual(['Work queues', 'New application', 'Email and file intake']);
    expect(navItems('COLLECTIONS', both).map((i) => i.label)).toEqual(['Collections', 'Restructuring', 'Write-offs']);
  });

  it('a module being off does not touch other roles entries', () => {
    expect(navItems('APPROVER', []).map((i) => i.label)).toEqual(['Work queues', 'Credit committee']);
    expect(navItems('LOAN_OPS', []).map((i) => i.label)).toEqual(labels('LOAN_OPS'));
    expect(navItems('TENANT_ADMIN', []).length).toBe(6);
  });
});

describe('Closing and booking group', () => {
  const group = (role: Parameters<typeof navItems>[0]) => navItems(role).filter((i) => i.group === 'Closing and booking');

  it.each(['LOAN_OPS', 'LOAN_OPS_SUPERVISOR'] as const)('%s sees Booking, Booking exceptions and Disbursements', (role) => {
    expect(group(role).map((i) => [i.label, i.href])).toEqual([
      ['Booking', '/booking'],
      ['Booking exceptions', '/booking/exceptions'],
      ['Disbursements', '/disbursements'],
    ]);
  });

  it.each(['LOAN_OFFICER', 'APPROVER'] as const)('%s does not see the group', (role) => {
    expect(group(role)).toEqual([]);
  });
});

describe('collections navigation', () => {
  it('shows the collections role only Collections, linking to /collections', () => {
    expect(navItems('COLLECTIONS')).toEqual([
      { label: 'Collections', href: '/collections', icon: 'collections', group: 'Collections', module: 'COLLECTIONS' },
      { label: 'Restructuring', href: '/collections/restructures', icon: 'restructuring', group: 'Collections', module: 'COLLECTIONS' },
      { label: 'Write-offs', href: '/collections/write-offs', icon: 'writeoff', group: 'Collections', module: 'COLLECTIONS' },
    ]);
    expect(isActive('/collections', '/collections/loan-1')).toBe(true);
    expect(isActive('/collections', '/collections/restructures')).toBe(false);
    expect(isActive('/collections/write-offs', '/collections/write-offs')).toBe(true);
  });

  it.each(['LOAN_OFFICER', 'APPROVER', 'LOAN_OPS', 'LOAN_OPS_SUPERVISOR'] as const)('does not show Collections to %s', (role) => {
    expect(labels(role)).not.toContain('Collections');
  });

  it('lands the collections role on /collections and others on /cases', () => {
    expect(homeFor('COLLECTIONS')).toBe('/collections');
    expect(homeFor('LOAN_OFFICER')).toBe('/cases');
  });
});

describe('Credit committee nav', () => {
  it('Approver sees Credit committee', () => {
    expect(labels('APPROVER')).toEqual(['Work queues', 'Credit committee', 'Restructuring', 'Write-offs']);
    expect(navItems('APPROVER')[1]).toMatchObject({ href: '/committee', icon: 'committee' });
  });

  it.each(['LOAN_OFFICER', 'LOAN_OPS', 'LOAN_OPS_SUPERVISOR'] as const)('%s does not see Credit committee', (role) => {
    expect(labels(role)).not.toContain('Credit committee');
  });

  it('marks Credit committee active on its own page', () => {
    expect(isActive('/committee', '/committee')).toBe(true);
    expect(isActive('/cases', '/committee')).toBe(false);
  });
});

describe('restructuring navigation', () => {
  it('shows an approver a Restructuring entry linking to /restructuring, after Credit committee', () => {
    expect(navItems('APPROVER')[2]).toEqual({ label: 'Restructuring', href: '/restructuring', icon: 'restructuring', group: 'Collections', module: 'COLLECTIONS' });
  });

  it.each(['LOAN_OFFICER', 'LOAN_OPS', 'LOAN_OPS_SUPERVISOR'] as const)('does not show Restructuring to %s', (role) => {
    expect(labels(role)).not.toContain('Restructuring');
  });

  it('marks Restructuring active on its own page', () => {
    expect(isActive('/restructuring', '/restructuring')).toBe(true);
    expect(isActive('/restructuring', '/cases')).toBe(false);
  });
});

describe('Collections flag and approver sub-features', () => {
  it('Restructuring and Write-offs are hidden with Collections off, shown when on', () => {
    expect(navItems('APPROVER', ['EMAIL_INTAKE']).map((i) => i.label)).toEqual(['Work queues', 'Credit committee']);
    expect(navItems('APPROVER', ['COLLECTIONS']).map((i) => i.label)).toEqual(['Work queues', 'Credit committee', 'Restructuring', 'Write-offs']);
  });
});

describe('write-off navigation', () => {
  it('shows an approver a Write-offs entry linking to /write-offs, after Restructuring', () => {
    expect(navItems('APPROVER')[3]).toEqual({ label: 'Write-offs', href: '/write-offs', icon: 'writeoff', group: 'Collections', module: 'COLLECTIONS' });
  });

  it.each(['LOAN_OFFICER', 'LOAN_OPS', 'LOAN_OPS_SUPERVISOR', 'TENANT_ADMIN'] as const)('does not show Write-offs to %s', (role) => {
    expect(labels(role)).not.toContain('Write-offs');
  });
});

describe('isActive', () => {
  it('marks New application active and Work queues not on /cases/new', () => {
    expect(isActive('/cases/new', '/cases/new')).toBe(true);
    expect(isActive('/cases', '/cases/new')).toBe(false);
  });

  it('marks Work queues active on the list and on a case detail page', () => {
    expect(isActive('/cases', '/cases')).toBe(true);
    expect(isActive('/cases', '/cases/abc')).toBe(true);
    expect(isActive('/cases/new', '/cases/abc')).toBe(false);
  });

  it('keeps Booking and Booking exceptions apart', () => {
    expect(isActive('/booking', '/booking')).toBe(true);
    expect(isActive('/booking', '/booking/exceptions')).toBe(false);
    expect(isActive('/booking/exceptions', '/booking/exceptions')).toBe(true);
    expect(isActive('/disbursements', '/disbursements')).toBe(true);
    expect(isActive('/booking', '/cases')).toBe(false);
  });
});

describe('Compliance group', () => {
  it("Diane's nav is Work queues and Compliance > AML escalations", () => {
    expect(navItems('COMPLIANCE')).toEqual([
      { label: 'Work queues', href: '/cases', icon: 'cases', group: 'Loan Application' },
      { label: 'AML escalations', href: '/compliance/aml-escalations', icon: 'compliance', group: 'Compliance' },
      { label: 'Products', href: '/admin/products', icon: 'products', group: 'Configuration' },
      { label: 'Policies', href: '/admin/policies', icon: 'policy', group: 'Configuration' },
    ]);
  });

  it('AML escalations is active on its own path, and not Work queues', () => {
    expect(isActive('/compliance/aml-escalations', '/compliance/aml-escalations')).toBe(true);
    expect(isActive('/cases', '/compliance/aml-escalations')).toBe(false);
  });

  it.each(['LOAN_OFFICER', 'APPROVER', 'LOAN_OPS', 'LOAN_OPS_SUPERVISOR', 'COLLECTIONS', 'TENANT_ADMIN'] as const)('%s has no Compliance group', (role) => {
    expect(navItems(role).filter((i) => i.group === 'Compliance')).toEqual([]);
  });

  it('Diane lands on Work queues', () => {
    expect(homeFor('COMPLIANCE')).toBe('/cases');
  });
});

describe('Credit risk (product-and-policy-configuration)', () => {
  it("Celia's nav shows only Products and Policies", () => {
    expect(navItems('CREDIT_RISK').map((i) => [i.label, i.href, i.group])).toEqual([
      ['Products', '/admin/products', 'Configuration'],
      ['Policies', '/admin/policies', 'Configuration'],
    ]);
  });

  it('Celia lands on Products', () => {
    expect(homeFor('CREDIT_RISK')).toBe('/admin/products');
  });

  it('Products is active on its detail and new pages, Policies on a rule-set page', () => {
    expect(isActive('/admin/products', '/admin/products/PL')).toBe(true);
    expect(isActive('/admin/products', '/admin/products/new')).toBe(true);
    expect(isActive('/admin/policies', '/admin/policies/4')).toBe(true);
    expect(isActive('/admin/products', '/admin/policies')).toBe(false);
  });

  it('Products and Policies are not offered to case roles', () => {
    for (const role of ['LOAN_OFFICER', 'APPROVER', 'LOAN_OPS', 'LOAN_OPS_SUPERVISOR', 'COLLECTIONS'] as const) {
      expect(navItems(role).some((i) => i.href.startsWith('/admin/products') || i.href.startsWith('/admin/policies'))).toBe(false);
    }
  });
});

describe('Loan Application group', () => {
  const group = (role: Parameters<typeof navItems>[0]) => navItems(role).filter((i) => i.group === 'Loan Application').map((i) => i.label);
  it('groups Work queues, New application and Email and file intake for an officer', () => {
    expect(group('LOAN_OFFICER')).toEqual(['Work queues', 'New application', 'Email and file intake']);
  });
  it('groups Work queues and Credit committee for an approver', () => {
    expect(group('APPROVER')).toEqual(['Work queues', 'Credit committee']);
  });
});

describe('Credit committee placement', () => {
  it('sits in the Loan Application group for an approver', () => {
    const item = navItems('APPROVER').find((i) => i.href === '/committee');
    expect(item?.group).toBe('Loan Application');
  });
});

describe('Collections group', () => {
  it('puts Collections, Restructuring and Write-offs in the Collections group for the collector', () => {
    expect(navItems('COLLECTIONS').map((i) => [i.label, i.group])).toEqual([
      ['Collections', 'Collections'], ['Restructuring', 'Collections'], ['Write-offs', 'Collections'],
    ]);
  });
  it('puts the approver Restructuring and Write-offs in the Collections group', () => {
    const items = navItems('APPROVER').filter((i) => i.group === 'Collections');
    expect(items.map((i) => i.label)).toEqual(['Restructuring', 'Write-offs']);
  });
});
