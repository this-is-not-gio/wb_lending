// @vitest-environment jsdom
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import type { ApplicationDetail, BookingChecklist, BookingWorkspace, Role, WorkspaceRow } from '@/lib/types';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
vi.mock('@/app/actions', () => ({ prepareBooking: vi.fn(), checkBooking: vi.fn() }));

const state: { role: Role; ws: BookingWorkspace | null; detail: Partial<ApplicationDetail> } = {
  role: 'LOAN_OPS',
  ws: null,
  detail: {},
};
vi.mock('@/lib/api', () => ({
  getMe: async () => ({ id: 'u', name: 'Test', role: state.role }),
  getBookingWorkspace: async () => state.ws,
  getApplication: async () => state.detail,
}));

import BookingPage from './page';

globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };

const MARIA: WorkspaceRow = {
  applicationId: 'app-maria', reference: 'APP-00001', applicantName: 'Maria Santos', productCode: 'PL', amount: 15000000, tenorMonths: 24,
  grade: 'A', enteredStageAt: '2026-11-29T00:00:00.000Z', slaMinutesLeft: 300, slaState: 'ON_TRACK', booking: null,
};
const WAITING: WorkspaceRow = {
  ...MARIA, applicationId: 'app-joel', reference: 'APP-00002', applicantName: 'Joel Reyes', amount: 12000000, tenorMonths: 36, grade: 'C',
  booking: { preparedBy: { id: 'marco', name: 'Marco Bautista' }, createdAt: '2026-11-29T00:00:00.000Z', lastError: null, attemptStartedAt: null },
};

const workspace = (over: Partial<BookingWorkspace> = {}): BookingWorkspace => ({
  counts: { readyToBook: 1, waitingForChecker: 1, exceptions: 0, disbursedToday: 0 },
  readyToBook: [MARIA], waitingForChecker: [WAITING], exceptions: [], disbursed: [],
  reconciliation: { sentToCore: 0, accountsConfirmed: 0, openExceptions: 0, duplicateAccounts: 0 },
  ...over,
});

const READY: BookingChecklist = {
  readyToPrepare: true,
  items: [
    { code: 'APPROVED_TERMS', label: 'Approved terms', passed: true, detail: '₱150,000.00 / 24 months · grade A' },
    { code: 'DECISION_RECORD', label: 'Decision record stored', passed: true, detail: 'Rule set RS-1 · scorecard SC-1' },
    { code: 'REQUIRED_DOCUMENTS', label: 'Required documents attached', passed: true, detail: 'Government ID, Payslip (latest month)' },
  ],
};
const BLOCKED: BookingChecklist = {
  readyToPrepare: false,
  items: [
    READY.items[0], READY.items[1],
    { code: 'REQUIRED_DOCUMENTS', label: 'Required documents attached', passed: false, detail: 'Missing: Payslip (latest month)' },
  ],
};

function detail(row: WorkspaceRow, status: string, checklist: BookingChecklist, extra: Partial<ApplicationDetail> = {}): Partial<ApplicationDetail> {
  return {
    application: { id: row.applicationId, reference: row.reference, status, amount: row.amount, tenorMonths: row.tenorMonths, applicant: { id: 'a', fullName: row.applicantName } } as never,
    product: { name: 'Personal loan' } as never,
    decision: { outcome: 'APPROVE', score: 742, grade: row.grade } as never,
    approvedTerms: { amount: row.amount, tenorMonths: row.tenorMonths, grade: row.grade ?? 'A', monthlyPaymentCentavos: 0 },
    bookingRequest: null,
    bookingChecklist: checklist,
    ...extra,
  };
}

async function show(caseId?: string) {
  render(await BookingPage({ searchParams: Promise.resolve(caseId ? { case: caseId } : {}) }));
}

describe('Booking screen', () => {
  beforeEach(() => {
    state.role = 'LOAN_OPS';
    state.ws = workspace();
    state.detail = detail(MARIA, 'SIGNED', READY);
  });
  afterEach(cleanup);

  it('Loan ops selects a case', async () => {
    await show('app-maria');
    expect(screen.queryByText('Case summary')).toBeNull();
    expect(screen.getByTestId('booking-callout').textContent).toContain('A second user must approve before it runs.');
    const checklist = screen.getByText('Pre-booking checklist').closest('[data-slot="card"]') as HTMLElement;
    expect(within(checklist).getByTestId('checklist-applicant').textContent).toContain('Maria Santos');
    expect(within(checklist).getByRole('link', { name: 'Open case' }).getAttribute('href')).toBe('/cases/app-maria');
    expect(within(checklist).getByRole('button', { name: 'Prepare booking' })).toBeTruthy();
    expect(screen.getAllByTestId('checklist-item')).toHaveLength(3);
    expect((screen.getByRole('button', { name: 'Prepare booking' }) as HTMLButtonElement).disabled).toBe(false);
    // The row link selects through ?case=.
    expect(screen.getByRole('link', { name: 'Maria Santos' }).getAttribute('href')).toBe('/booking?case=app-maria');
    expect(screen.getByText('Approved loans ready to be created in core banking. A loan operations supervisor checks every booking.')).toBeTruthy();
  });

  it('shows the four count tiles', async () => {
    await show();
    expect(screen.getAllByTestId('kpi-value').map((e) => e.textContent)).toEqual(['1', '1', '0', '0']);
  });

  it('Checklist blocks prepare', async () => {
    state.detail = detail(MARIA, 'SIGNED', BLOCKED);
    await show('app-maria');
    expect((screen.getByRole('button', { name: 'Prepare booking' }) as HTMLButtonElement).disabled).toBe(true);
    const failed = screen.getAllByTestId('checklist-item').filter((e) => e.getAttribute('data-passed') === 'false');
    expect(failed).toHaveLength(1);
    expect(failed[0].textContent).toContain('Missing: Payslip (latest month)');
  });

  it('Supervisor checks from the workspace', async () => {
    state.role = 'LOAN_OPS_SUPERVISOR';
    state.detail = detail(WAITING, 'PENDING_CHECKER', READY, {
      bookingRequest: { status: 'PENDING', lastError: null, preparedBy: 'marco' } as never,
    });
    await show();
    // No ?case=: the waiting booking is selected by default.
    const checklist = screen.getByText('Pre-booking checklist').closest('[data-slot="card"]') as HTMLElement;
    expect(within(checklist).getByRole('link', { name: 'Open case' }).getAttribute('href')).toBe('/cases/app-joel');
    expect(screen.getByRole('button', { name: 'Confirm and disburse' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Reject' })).toBeNull();
    expect((await screen.findByTestId('idempotency-key')).textContent).toMatch(/Idempotency key: [0-9a-f-]{36}/);
    expect(screen.getByText(/Check bookings submitted by loan operations/)).toBeTruthy();
  });

  it('Nothing to book', async () => {
    state.ws = workspace({ readyToBook: [], waitingForChecker: [], counts: { readyToBook: 0, waitingForChecker: 0, exceptions: 0, disbursedToday: 0 } });
    await show();
    expect(screen.getByText('Nothing ready to book')).toBeTruthy();
    expect(screen.getByText('Nothing waiting for a check')).toBeTruthy();
    expect(screen.getByText('Pick a case to book. Select a row to see its checklist.')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Open case' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Prepare booking' })).toBeNull();
  });

  it('shows a notice, not the lists, when the API refuses the role', async () => {
    state.role = 'APPROVER';
    state.ws = null;
    await show();
    expect(screen.getByText('Not available for your role')).toBeTruthy();
    expect(screen.queryByText('Ready to book')).toBeNull();
  });
});
