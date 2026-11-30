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
  it('Tenant administrator sees Configuration with Integrations only', () => {
    expect(navItems('TENANT_ADMIN')).toEqual([{ label: 'Integrations', href: '/admin/integrations', icon: 'plug', group: 'Configuration' }]);
    expect(labels('TENANT_ADMIN')).not.toContain('Work queues');
  });

  it.each(['LOAN_OFFICER', 'APPROVER', 'LOAN_OPS', 'LOAN_OPS_SUPERVISOR'] as const)('%s has no Configuration group', (role) => {
    expect(navItems(role).filter((i) => i.group === 'Configuration')).toEqual([]);
  });

  it('Integrations is active on its own path', () => {
    expect(isActive('/admin/integrations', '/admin/integrations')).toBe(true);
    expect(isActive('/cases', '/admin/integrations')).toBe(false);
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
    expect(navItems('COLLECTIONS')).toEqual([{ label: 'Collections', href: '/collections', icon: 'collections' }]);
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
    expect(navItems('APPROVER')[2]).toEqual({ label: 'Restructuring', href: '/restructuring', icon: 'restructuring' });
  });

  it.each(['LOAN_OFFICER', 'LOAN_OPS', 'LOAN_OPS_SUPERVISOR', 'COLLECTIONS'] as const)('does not show Restructuring to %s', (role) => {
    expect(labels(role)).not.toContain('Restructuring');
  });

  it('marks Restructuring active on its own page', () => {
    expect(isActive('/restructuring', '/restructuring')).toBe(true);
    expect(isActive('/restructuring', '/cases')).toBe(false);
  });
});

describe('write-off navigation', () => {
  it('shows an approver a Write-offs entry linking to /write-offs, after Restructuring', () => {
    expect(navItems('APPROVER')[3]).toEqual({ label: 'Write-offs', href: '/write-offs', icon: 'writeoff' });
  });

  it.each(['LOAN_OFFICER', 'LOAN_OPS', 'LOAN_OPS_SUPERVISOR', 'COLLECTIONS', 'TENANT_ADMIN'] as const)('does not show Write-offs to %s', (role) => {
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
      { label: 'Work queues', href: '/cases', icon: 'cases' },
      { label: 'AML escalations', href: '/compliance/aml-escalations', icon: 'compliance', group: 'Compliance' },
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
