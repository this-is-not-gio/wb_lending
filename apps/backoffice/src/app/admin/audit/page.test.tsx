// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const getAdminAudit = vi.fn();
vi.mock('@/lib/api', () => ({ ApiError: class extends Error {}, getAdminAudit: (n: number) => getAdminAudit(n) }));

import AuditPage from './page';

afterEach(cleanup);

const leo = { id: 'l', name: 'Leo Santiago', role: 'TENANT_ADMIN' };

describe('/admin/audit page', () => {
  it('Audit rows shown: both changes, newest first, with from → to', async () => {
    getAdminAudit.mockResolvedValue([
      { id: 2, at: '2026-11-30T02:00:00Z', actor: leo, action: 'MODULE_SET', target: 'COLLECTIONS', from: 'ON', to: 'OFF' },
      { id: 1, at: '2026-11-30T01:00:00Z', actor: leo, action: 'SIMULATOR_MODE_SET', target: 'credit-bureau', from: 'NORMAL', to: 'OUTAGE' },
    ]);
    render(await AuditPage());
    expect(getAdminAudit).toHaveBeenCalledWith(100);
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Time', 'Person', 'Action', 'Target', 'Change']);
    const rows = screen.getAllByTestId('audit-row');
    expect(rows).toHaveLength(2);
    expect(within(rows[0]).getByText('COLLECTIONS')).toBeTruthy();
    expect(within(rows[0]).getByText('On → Off')).toBeTruthy();
    expect(within(rows[1]).getByText('credit-bureau')).toBeTruthy();
    expect(within(rows[1]).getByText('Normal → Outage')).toBeTruthy();
    expect(within(rows[0]).getByText('Leo Santiago')).toBeTruthy();
  });

  it('Empty: shows the empty state', async () => {
    getAdminAudit.mockResolvedValue([]);
    render(await AuditPage());
    expect(screen.getByText('No configuration changes yet.')).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
  });
});
