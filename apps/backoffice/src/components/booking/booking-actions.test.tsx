// @vitest-environment jsdom
import * as React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

// Radix measures dialogs with ResizeObserver, which jsdom lacks.
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };

const refresh = vi.fn();
const prepareBooking = vi.fn();
const checkBooking = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push: vi.fn() }) }));
vi.mock('@/app/committee/actions', () => ({ routeToCommittee: vi.fn(), castVote: vi.fn() }));
vi.mock('@/app/actions', () => ({
  prepareBooking: (...a: unknown[]) => prepareBooking(...a),
  checkBooking: (...a: unknown[]) => checkBooking(...a),
  takeApproverAction: vi.fn(),
  recommend: vi.fn(),
}));

import { BookingActions, RetryButton } from './booking-actions';
import { NextActionCard } from '@/components/case/next-action-card';
import type { BookingChecklist, Role } from '@/lib/types';

// Radix measures selects with ResizeObserver, which jsdom lacks.
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };

const props = (role: Role, status: string) => ({ applicationId: 'app1', role, status, bookingRequest: null });

const READY: BookingChecklist = {
  readyToPrepare: true,
  items: [{ code: 'APPROVED_TERMS', label: 'Approved terms', passed: true, detail: '₱150,000.00 / 24 months · grade A' }],
};
const BLOCKED: BookingChecklist = {
  readyToPrepare: false,
  items: [
    { code: 'APPROVED_TERMS', label: 'Approved terms', passed: true, detail: '₱150,000.00 / 24 months · grade A' },
    { code: 'REQUIRED_DOCUMENTS', label: 'Required documents attached', passed: false, detail: 'Missing: Payslip (latest month)' },
  ],
};

describe('BookingActions', () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    prepareBooking.mockResolvedValue({ ok: true });
    checkBooking.mockResolvedValue({ ok: true });
  });

  it('loan ops on SIGNED sees prepare booking and no simulator switches', () => {
    render(<BookingActions {...props('LOAN_OPS', 'SIGNED')} checklist={READY} />);
    expect((screen.getByRole('button', { name: 'Prepare booking' }) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.queryByLabelText('Core banking')).toBeNull();
    expect(screen.queryByLabelText('Disbursement')).toBeNull();
  });

  it('Retryable failure hint: shows the stored error with the retry action', () => {
    const booking = { status: 'PENDING', lastError: 'core banking unavailable' } as never;
    render(<BookingActions {...props('LOAN_OPS_SUPERVISOR', 'PENDING_CHECKER')} bookingRequest={booking} />);
    expect(screen.getByText('Core banking unavailable: retry when restored')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Retry confirm' })).toBeTruthy();
  });

  it('Retryable failure hint: names disbursement when that is what failed', () => {
    const booking = { status: 'PENDING', lastError: 'disbursement unavailable' } as never;
    render(<BookingActions {...props('LOAN_OPS_SUPERVISOR', 'PENDING_CHECKER')} bookingRequest={booking} />);
    expect(screen.getByText('Disbursement unavailable: retry when restored')).toBeTruthy();
  });

  it('prepare is disabled and names the failed item while the checklist is incomplete', () => {
    render(<BookingActions {...props('LOAN_OPS', 'SIGNED')} checklist={BLOCKED} />);
    expect((screen.getByRole('button', { name: 'Prepare booking' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/Complete the checklist first: Required documents attached/)).toBeTruthy();
  });

  it('prepare asks for confirmation, then sends an idempotency key and refreshes', async () => {
    render(<BookingActions {...props('LOAN_OPS', 'SIGNED')} checklist={READY} />);
    await userEvent.click(screen.getByRole('button', { name: 'Prepare booking' }));
    expect(prepareBooking).not.toHaveBeenCalled();
    await userEvent.click(await screen.findByRole('button', { name: 'Confirm and send for checking' }));
    await waitFor(() => expect(prepareBooking).toHaveBeenCalledWith('app1', expect.any(String)));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
  });

  it('supervisor on a failed PENDING_CHECKER sees the failure and Retry confirm', () => {
    const booking = { status: 'PENDING', lastError: 'Core banking is unavailable' } as never;
    render(<BookingActions {...props('LOAN_OPS_SUPERVISOR', 'PENDING_CHECKER')} bookingRequest={booking} />);
    expect(screen.getByText('Last booking attempt failed')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Retry confirm' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Reject' })).toBeNull();
  });

  it('supervisor on a waiting booking can confirm; there is no reject, and the idempotency key is shown', async () => {
    const booking = { status: 'PENDING', lastError: null } as never;
    render(<BookingActions {...props('LOAN_OPS_SUPERVISOR', 'PENDING_CHECKER')} bookingRequest={booking} />);
    expect(screen.getByRole('button', { name: 'Confirm and disburse' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Reject' })).toBeNull();
    expect((await screen.findByTestId('idempotency-key')).textContent).toMatch(/Idempotency key: [0-9a-f-]{36}/);
  });

  it('hideCheck leaves the supervisor check to the Booking screen', () => {
    const booking = { status: 'PENDING', lastError: null } as never;
    render(<BookingActions {...props('LOAN_OPS_SUPERVISOR', 'PENDING_CHECKER')} bookingRequest={booking} hideCheck />);
    expect(screen.queryByRole('button', { name: 'Confirm and disburse' })).toBeNull();
  });

  it('shows nothing for a role or status without a booking action', () => {
    const { container } = render(<BookingActions {...props('APPROVER', 'REFERRED')} />);
    expect(container.textContent).toBe('');
  });

  it('every Retry click takes a new idempotency key', async () => {
    checkBooking.mockResolvedValue({ ok: false, problem: { status: 503, title: 'Service unavailable', detail: 'Booking failed.' } });
    render(<RetryButton applicationId="app1" />);
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    // The button is 'Retrying…' (disabled) until the first attempt settles; wait for it to come back.
    await userEvent.click(await screen.findByRole('button', { name: 'Retry' }, { timeout: 3000 }));
    await waitFor(() => expect(checkBooking).toHaveBeenCalledTimes(2), { timeout: 3000 });
    expect(checkBooking.mock.calls[0][1]).toEqual({ action: 'CONFIRM' });
    expect(checkBooking.mock.calls[0][2]).not.toBe(checkBooking.mock.calls[1][2]);
  });

  it('Same actions on case page and booking screen', () => {
    const { unmount } = render(<BookingActions {...props('LOAN_OPS', 'SIGNED')} checklist={BLOCKED} />);
    const onBookingScreen = (screen.getByRole('button', { name: 'Prepare booking' }) as HTMLButtonElement).disabled;
    unmount();
    render(
      <NextActionCard
        {...props('LOAN_OPS', 'SIGNED')}
        grade="A"
        requested={{ amount: 15000000, tenorMonths: 24 }}
        bookingChecklist={BLOCKED}
      />,
    );
    const onCasePage = (screen.getByRole('button', { name: 'Prepare booking' }) as HTMLButtonElement).disabled;
    expect(onCasePage).toBe(onBookingScreen);
    expect(onCasePage).toBe(true);
  });
});
