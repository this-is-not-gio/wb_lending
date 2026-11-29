import { describe, expect, it } from 'vitest';
import { isActive, navItems } from './nav';

const labels = (role: Parameters<typeof navItems>[0]) => navItems(role).map((i) => i.label);

describe('navItems', () => {
  it('shows Cases and New application to a loan officer', () => {
    expect(labels('LOAN_OFFICER')).toEqual(['Cases', 'New application']);
  });

  it.each(['APPROVER', 'LOAN_OPS', 'LOAN_OPS_SUPERVISOR'] as const)('shows %s Cases but not New application', (role) => {
    expect(labels(role)).toContain('Cases');
    expect(labels(role)).not.toContain('New application');
  });
});

describe('isActive', () => {
  it('marks New application active and Cases not on /cases/new', () => {
    expect(isActive('/cases/new', '/cases/new')).toBe(true);
    expect(isActive('/cases', '/cases/new')).toBe(false);
  });

  it('marks Cases active on the list and on a case detail page', () => {
    expect(isActive('/cases', '/cases')).toBe(true);
    expect(isActive('/cases', '/cases/abc')).toBe(true);
    expect(isActive('/cases/new', '/cases/abc')).toBe(false);
  });
});
