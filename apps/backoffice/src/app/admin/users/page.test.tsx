// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const getAdminUsers = vi.fn();
vi.mock('@/lib/api', () => ({ ApiError: class extends Error {}, getAdminUsers: () => getAdminUsers() }));

import UsersPage from './page';

afterEach(cleanup);

describe('/admin/users page', () => {
  it('Users table: one row per person, Rina scope from centavos, every sign-in simulated', async () => {
    getAdminUsers.mockResolvedValue([
      { id: '1', name: 'Marco Bautista', role: 'LOAN_OPS', approvalLimitCentavos: null, allowedGrades: [] },
      { id: '2', name: 'Rina Aquino', role: 'APPROVER', approvalLimitCentavos: 100000000, allowedGrades: ['A', 'B', 'C'] },
    ]);
    render(await UsersPage());
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Person', 'Role', 'Scope', 'Sign-in']);
    const rows = screen.getAllByTestId('user-row');
    expect(rows).toHaveLength(2);
    const rina = rows[1];
    expect(within(rina).getByText('Rina Aquino')).toBeTruthy();
    expect(within(rina).getByText('Approver')).toBeTruthy();
    expect(within(rina).getByText('Authority ₱1,000,000 · grades A–C')).toBeTruthy();
    expect(within(rows[0]).getByText('—')).toBeTruthy();
    expect(screen.getAllByText('Simulated SSO')).toHaveLength(2);
  });
});
