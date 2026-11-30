// @vitest-environment jsdom
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { WriteOffView } from '@/lib/types';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
vi.mock('next/link', () => ({ default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }));
const approveWriteOff = vi.fn();
const rejectWriteOff = vi.fn();
vi.mock('@/app/actions', () => ({
  approveWriteOff: (...a: unknown[]) => approveWriteOff(...a),
  rejectWriteOff: (...a: unknown[]) => rejectWriteOff(...a),
}));

import { WriteOffApprovals } from './write-off-approvals';

const arnel: WriteOffView = {
  id: 'w1', loanAccountId: 'l4', accountNumber: 'LN-90004', borrowerName: 'Arnel Pascual', reason: 'No contact for 90 days',
  status: 'RECOMMENDED', amountCentavos: 18333334, recommendedByName: 'Jun Ramos', recommendedAt: '2026-11-29T02:00:00.000Z',
  approvedByName: null, approvedAt: null, rejectedByName: null, rejectedReason: null, rejectedAt: null,
  recoveries: [], recoveredCentavos: 0, remainingCentavos: 18333334,
};

describe('WriteOffApprovals', () => {
  beforeEach(() => {
    for (const m of [refresh, approveWriteOff, rejectWriteOff]) m.mockReset();
  });
  afterEach(cleanup);

  it("lists Arnel's RECOMMENDED request with Jun Ramos as recommender and Approve and Reject", () => {
    render(<WriteOffApprovals requests={[arnel]} />);
    const row = screen.getByTestId('write-off-row');
    expect(within(row).getByText('Arnel Pascual')).toBeTruthy();
    expect(within(row).getByText(/recommended by Jun Ramos/)).toBeTruthy();
    expect(within(row).getAllByText(/₱183,333\.34/).length).toBeGreaterThan(0);
    expect(within(row).getByRole('button', { name: 'Approve' })).toBeTruthy();
    expect(within(row).getByRole('button', { name: 'Reject' })).toBeTruthy();
  });

  it('says so when there is nothing to approve', () => {
    render(<WriteOffApprovals requests={[]} />);
    expect(screen.getByText('Nothing to approve')).toBeTruthy();
  });

  it('an authority-breach result shows the detail and the committee hint on the row', async () => {
    approveWriteOff.mockResolvedValue({
      ok: false,
      problem: {
        status: 403, type: '/problems/authority-breach', title: 'Approval authority breach',
        detail: 'The write-off amount is above your approval authority.', hint: 'Route to credit committee.',
      },
    });
    render(<WriteOffApprovals requests={[arnel]} />);
    await userEvent.click(screen.getByRole('button', { name: 'Approve' }));
    const alert = await screen.findByRole('alert');
    expect(within(screen.getByTestId('write-off-row')).getByRole('alert')).toBe(alert);
    expect(alert.textContent).toContain('The write-off amount is above your approval authority.');
    expect(alert.textContent).toContain('Route to credit committee.');
    expect(approveWriteOff).toHaveBeenCalledWith('w1');
  });

  it('Reject asks for a reason and sends it', async () => {
    rejectWriteOff.mockResolvedValue({ ok: true });
    render(<WriteOffApprovals requests={[arnel]} />);
    await userEvent.click(screen.getByRole('button', { name: 'Reject' }));
    await userEvent.type(screen.getByLabelText('Reason for rejecting'), 'Try agency first');
    await userEvent.click(screen.getByRole('button', { name: 'Confirm reject' }));
    expect(rejectWriteOff).toHaveBeenCalledWith('w1', 'Try agency first');
  });
});
