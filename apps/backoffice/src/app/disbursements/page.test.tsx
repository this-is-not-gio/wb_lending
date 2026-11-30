// @vitest-environment jsdom
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import type { BookingWorkspace } from '@/lib/types';

globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };

let ws: BookingWorkspace | null = null;
vi.mock('@/lib/api', () => ({ getBookingWorkspace: async () => ws }));

import DisbursementsPage from './page';

const workspace = (disbursed: BookingWorkspace['disbursed']): BookingWorkspace => ({
  counts: { readyToBook: 0, waitingForChecker: 0, exceptions: 0, disbursedToday: disbursed.length },
  readyToBook: [], waitingForChecker: [], exceptions: [], disbursed,
  reconciliation: { sentToCore: 1, accountsConfirmed: 1, openExceptions: 0, duplicateAccounts: 0 },
});

describe('Disbursements screen', () => {
  afterEach(cleanup);

  it('Disbursed loan listed', async () => {
    ws = workspace([
      {
        applicationId: 'app-maria', reference: 'APP-00001', applicantName: 'Maria Santos', accountNumber: 'LN-100001',
        amount: 15000000, disbursementReference: 'DSB-000001', disbursedAt: '2026-11-29T03:00:00.000Z',
      },
    ]);
    render(await DisbursementsPage());
    expect(screen.getByText('LN-100001')).toBeTruthy();
    expect(screen.getByText('DSB-000001')).toBeTruthy();
    expect(screen.getByText('₱150,000.00')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Maria Santos' }).getAttribute('href')).toBe('/cases/app-maria');
  });

  it('No disbursements yet', async () => {
    ws = workspace([]);
    render(await DisbursementsPage());
    expect(screen.getByText('No disbursements yet.')).toBeTruthy();
  });

  it('shows a notice when the API refuses the role', async () => {
    ws = null;
    render(await DisbursementsPage());
    expect(screen.getByText('Not available for your role')).toBeTruthy();
  });
});
