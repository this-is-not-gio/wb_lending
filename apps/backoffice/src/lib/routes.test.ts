import { describe, expect, it } from 'vitest';
import { resolveBreadcrumb } from './routes';

describe('resolveBreadcrumb', () => {
  it('List screen', () => {
    expect(resolveBreadcrumb('/cases')).toEqual({
      group: 'Loan Application',
      items: [{ label: 'All applications', current: true }],
    });
  });
  it('New screen wins over the detail pattern', () => {
    expect(resolveBreadcrumb('/cases/new')?.items).toEqual([{ label: 'New application', current: true }]);
  });
  it('Email and file intake', () => {
    expect(resolveBreadcrumb('/intake')).toEqual({
      group: 'Loan Application',
      items: [{ label: 'Email and file intake', current: true }],
    });
  });
  it('Detail screen', () => {
    expect(resolveBreadcrumb('/cases/abc-1', 'LN-000123')).toEqual({
      group: 'Loan Application',
      items: [
        { label: 'All applications', href: '/cases' },
        { label: 'LN-000123', current: true },
      ],
    });
  });
  it('Unknown route', () => {
    expect(resolveBreadcrumb('/nowhere')).toBeNull();
    expect(resolveBreadcrumb('/cases/a/b')).toBeNull();
  });
});
