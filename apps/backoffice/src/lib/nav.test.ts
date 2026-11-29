import { describe, expect, it } from 'vitest';
import { isActive, navItems } from './nav';

const labels = (role: Parameters<typeof navItems>[0]) => navItems(role).map((i) => i.label);

describe('navItems', () => {
  it('shows Work queues and New application to a loan officer', () => {
    expect(labels('LOAN_OFFICER')).toEqual(['Work queues', 'New application']);
  });

  it.each(['APPROVER', 'LOAN_OPS', 'LOAN_OPS_SUPERVISOR'] as const)('shows %s Work queues but not New application', (role) => {
    expect(labels(role)).toContain('Work queues');
    expect(labels(role)).not.toContain('New application');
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
});
