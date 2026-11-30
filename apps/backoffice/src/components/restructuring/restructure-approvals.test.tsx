// @vitest-environment jsdom
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { RestructureView } from '@/lib/types';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
vi.mock('next/link', () => ({ default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }));
const approveRestructure = vi.fn();
const retryRestructureBooking = vi.fn();
const rejectRestructure = vi.fn();
vi.mock('@/app/actions', () => ({
  approveRestructure: (...a: unknown[]) => approveRestructure(...a),
  retryRestructureBooking: (...a: unknown[]) => retryRestructureBooking(...a),
  rejectRestructure: (...a: unknown[]) => rejectRestructure(...a),
}));

import { RestructureApprovals } from './restructure-approvals';

const teresa: RestructureView = {
  id: 'r1', loanAccountId: 'l1', accountNumber: 'LN-90001', borrowerName: 'Teresa Villanueva', source: 'BORROWER',
  reason: 'Reduced working hours; requests longer term', status: 'PROPOSED', tenorMonths: 2, holiday: false,
  outstandingPrincipalCentavos: 1000001,
  preview: [
    { number: 13, dueDate: '2026-12-29', principalCentavos: 500000, interestCentavos: 0, totalCentavos: 500000 },
    { number: 14, dueDate: '2027-01-29', principalCentavos: 500001, interestCentavos: 0, totalCentavos: 500001 },
  ],
  proposedByName: 'Jun Ramos', proposedAt: '2026-11-29T02:00:00.000Z', approvedByName: null, approvedAt: null, bookedAt: null,
  rejectedByName: null, rejectedReason: null, rejectedAt: null, createdAt: '2026-11-29T01:00:00.000Z',
};
const approved: RestructureView = { ...teresa, id: 'r2', status: 'APPROVED', approvedByName: 'Rina Aquino' };

const breach = {
  ok: false as const,
  problem: {
    status: 403, type: '/problems/authority-breach', title: 'Approval authority breach',
    detail: 'The outstanding principal is above your approval authority.', hint: 'Route to credit committee.',
  },
};

describe('RestructureApprovals', () => {
  beforeEach(() => {
    for (const m of [refresh, approveRestructure, retryRestructureBooking, rejectRestructure]) m.mockReset();
  });
  afterEach(cleanup);

  it("lists Teresa's PROPOSED request with its preview, Jun Ramos as proposer, and Approve and Reject", () => {
    render(<RestructureApprovals requests={[teresa]} />);
    const row = screen.getByTestId('restructure-row');
    expect(within(row).getByText('Teresa Villanueva')).toBeTruthy();
    expect(within(row).getByText(/proposed by Jun Ramos/)).toBeTruthy();
    expect(within(row).getByText('₱10,000.01')).toBeTruthy(); // preview total
    expect(within(row).getByRole('button', { name: 'Approve' })).toBeTruthy();
    expect(within(row).getByRole('button', { name: 'Reject' })).toBeTruthy();
    expect(within(row).queryByRole('button', { name: 'Retry booking' })).toBeNull();
  });

  it('says so when there is nothing to approve', () => {
    render(<RestructureApprovals requests={[]} />);
    expect(screen.getByText('Nothing to approve')).toBeTruthy();
  });

  it('approves with an Idempotency-Key and refreshes the page', async () => {
    approveRestructure.mockResolvedValue({ ok: true });
    render(<RestructureApprovals requests={[teresa]} />);
    await userEvent.click(screen.getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(approveRestructure).toHaveBeenCalledTimes(1));
    expect(approveRestructure.mock.calls[0][0]).toBe('r1');
    expect(String(approveRestructure.mock.calls[0][1]).length).toBeGreaterThan(10);
    await waitFor(() => expect(refresh).toHaveBeenCalled());
  });

  it('shows an authority-breach refusal on the row: the detail and the credit-committee hint', async () => {
    approveRestructure.mockResolvedValue(breach);
    render(<RestructureApprovals requests={[teresa]} />);
    await userEvent.click(screen.getByRole('button', { name: 'Approve' }));
    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText('The outstanding principal is above your approval authority.')).toBeTruthy();
    expect(within(alert).getByText('Route to credit committee.')).toBeTruthy();
    expect(screen.getByTestId('restructure-row').contains(alert)).toBe(true);
  });

  it("shows the proposer's own approval refusal inline", async () => {
    approveRestructure.mockResolvedValue({
      ok: false,
      problem: { status: 403, type: '/problems/same-maker-checker', title: 'Maker-checker violation', detail: 'The proposer of a restructure cannot approve it.' },
    });
    render(<RestructureApprovals requests={[teresa]} />);
    await userEvent.click(screen.getByRole('button', { name: 'Approve' }));
    expect(await screen.findByText('The proposer of a restructure cannot approve it.')).toBeTruthy();
  });

  it('takes a new Idempotency-Key for the next click once the API has answered, but reuses it after a transport failure', async () => {
    render(<RestructureApprovals requests={[teresa]} />);
    approveRestructure.mockResolvedValueOnce(breach);
    await userEvent.click(screen.getByRole('button', { name: 'Approve' }));
    await screen.findByRole('alert');
    approveRestructure.mockResolvedValueOnce({ ok: false, problem: { status: 503, title: 'API unavailable', detail: 'Could not reach the lending API.' } });
    await userEvent.click(await screen.findByRole('button', { name: 'Approve' }, { timeout: 3000 }));
    await waitFor(() => expect(approveRestructure).toHaveBeenCalledTimes(2));
    approveRestructure.mockResolvedValueOnce({ ok: true });
    await userEvent.click(await screen.findByRole('button', { name: 'Approve' }, { timeout: 3000 }));
    await waitFor(() => expect(approveRestructure).toHaveBeenCalledTimes(3));
    const [k1, k2, k3] = approveRestructure.mock.calls.map((c) => c[1]);
    expect(k1).not.toBe(k2); // a real refusal settled the first click
    expect(k2).toBe(k3); // the second never reached the API, so the same key was resent
  });

  it('shows Retry booking only on an APPROVED request, and every click takes a new key so a stored 503 is never replayed', async () => {
    retryRestructureBooking.mockResolvedValue({
      ok: false, problem: { status: 503, type: '/problems/core-unavailable', title: 'Core banking unavailable', detail: 'Core banking is unavailable.', hint: 'Retry the booking.' },
    });
    render(<RestructureApprovals requests={[approved]} />);
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull();
    expect(screen.getByText('Approved, not yet booked in core banking.')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Retry booking' }));
    expect(await screen.findByText('Retry the booking.')).toBeTruthy();
    // Wait for the button to be re-enabled after the first attempt settles.
    await userEvent.click(await screen.findByRole('button', { name: 'Retry booking' }, { timeout: 3000 }));
    await waitFor(() => expect(retryRestructureBooking).toHaveBeenCalledTimes(2), { timeout: 3000 });
    const [k1, k2] = retryRestructureBooking.mock.calls.map((c) => c[1]);
    expect(retryRestructureBooking.mock.calls[0][0]).toBe('r2');
    expect(k1).not.toBe(k2);
  });

  it('asks for a reason before rejecting and sends it', async () => {
    rejectRestructure.mockResolvedValue({ ok: true });
    render(<RestructureApprovals requests={[teresa]} />);
    await userEvent.click(screen.getByRole('button', { name: 'Reject' }));
    await userEvent.type(screen.getByLabelText('Reason for rejecting'), 'Income not verified');
    await userEvent.click(screen.getByRole('button', { name: 'Confirm reject' }));
    await waitFor(() => expect(rejectRestructure).toHaveBeenCalledWith('r1', 'Income not verified'));
  });

  it("shows the API's refusal when the reject reason is empty (the API enforces it)", async () => {
    rejectRestructure.mockResolvedValue({ ok: false, problem: { status: 400, title: 'Bad Request', detail: 'reason must be a non-empty string of at most 500 characters' } });
    render(<RestructureApprovals requests={[teresa]} />);
    await userEvent.click(screen.getByRole('button', { name: 'Reject' }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirm reject' }));
    expect(await screen.findByText(/reason must be a non-empty string/)).toBeTruthy();
  });
});
