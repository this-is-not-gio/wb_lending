// @vitest-environment jsdom
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { BookingWorkspace, Role } from '@/lib/types';

const checkBooking = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
vi.mock('@/app/actions', () => ({
  checkBooking: (...a: unknown[]) => checkBooking(...a),
  prepareBooking: vi.fn(),
}));

const state: { role: Role; ws: BookingWorkspace | null } = { role: 'LOAN_OPS_SUPERVISOR', ws: null };
vi.mock('@/lib/api', () => ({
  getMe: async () => ({ id: 'u', name: 'Test', role: state.role }),
  getBookingWorkspace: async () => state.ws,
}));

import BookingExceptionsPage from './page';

const FAILED = {
  applicationId: 'app-maria', reference: 'APP-00001', applicantName: 'Maria Santos', productCode: 'PL', amount: 15000000, tenorMonths: 24,
  grade: 'A', enteredStageAt: '2026-11-29T01:30:00.000Z', slaMinutesLeft: null, slaState: null,
  booking: { preparedBy: { id: 'marco', name: 'Marco Bautista' }, createdAt: '2026-11-29T01:00:00.000Z', lastError: 'core banking unavailable', attemptStartedAt: null },
};
const ws = (exceptions: BookingWorkspace['exceptions']): BookingWorkspace => ({
  counts: { readyToBook: 0, waitingForChecker: 0, exceptions: exceptions.length, disbursedToday: 0 },
  readyToBook: [], waitingForChecker: [], exceptions, disbursed: [],
  reconciliation: { sentToCore: 2, accountsConfirmed: 1, openExceptions: exceptions.length, duplicateAccounts: 0 },
});

describe('Booking exceptions screen', () => {
  beforeEach(() => {
    state.role = 'LOAN_OPS_SUPERVISOR';
    state.ws = ws([FAILED]);
    checkBooking.mockReset();
    checkBooking.mockResolvedValue({ ok: false, problem: { status: 503, title: 'Service unavailable', detail: 'Booking failed.' } });
  });
  afterEach(cleanup);

  it('lists the failed booking with its error and a link to the case', async () => {
    render(await BookingExceptionsPage());
    expect(screen.getByText('Maria Santos')).toBeTruthy();
    expect(screen.getByText('core banking unavailable')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open case' }).getAttribute('href')).toBe('/cases/app-maria');
  });

  it('shows the reconciliation summary', async () => {
    render(await BookingExceptionsPage());
    const dl = screen.getByText('Bookings sent to core').closest('dl') as HTMLElement;
    expect(dl.textContent).toContain('Bookings sent to core2');
    expect(dl.textContent).toContain('Accounts confirmed1');
    expect(dl.textContent).toContain('Open exceptions1');
    expect(dl.textContent).toContain('Duplicate accounts0');
  });

  it('Retry calls the confirm action with a new key each time', async () => {
    render(await BookingExceptionsPage());
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    // The button reads 'Retrying…' (disabled) until the first attempt settles; wait for it to come back.
    await userEvent.click(await screen.findByRole('button', { name: 'Retry' }, { timeout: 3000 }));
    await waitFor(() => expect(checkBooking).toHaveBeenCalledTimes(2), { timeout: 3000 });
    expect(checkBooking.mock.calls[0].slice(0, 2)).toEqual(['app-maria', { action: 'CONFIRM' }]);
    expect(checkBooking.mock.calls[0][2]).not.toBe(checkBooking.mock.calls[1][2]);
  });

  it('only the supervisor gets a Retry button', async () => {
    state.role = 'LOAN_OPS';
    render(await BookingExceptionsPage());
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Open case' })).toBeTruthy();
  });

  it('No exceptions', async () => {
    state.ws = ws([]);
    render(await BookingExceptionsPage());
    expect(screen.getByText('No exceptions. Every booking reconciled with core.')).toBeTruthy();
  });
});
