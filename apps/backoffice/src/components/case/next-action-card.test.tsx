// @vitest-environment jsdom
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
vi.mock('@/app/actions', () => ({
  recommend: vi.fn(), takeApproverAction: vi.fn(), prepareBooking: vi.fn(), checkBooking: vi.fn(), setSimulatorMode: vi.fn(),
}));

import { NextActionCard } from './next-action-card';
import type { Role } from '@/lib/types';

const props = (role: Role, status: string) => ({
  applicationId: 'app1', role, status, grade: 'C',
  requested: { amount: 20000000, tenorMonths: 36 },
  bookingRequest: null,
  simulators: { coreBanking: 'NORMAL' as const, disbursement: 'NORMAL' as const },
});

describe('NextActionCard', () => {
  it('officer on REFERRED sees the recommendation form', () => {
    render(<NextActionCard {...props('LOAN_OFFICER', 'REFERRED')} />);
    expect(screen.getByText('Recommend an outcome')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Submit recommendation' })).toBeTruthy();
    expect(screen.queryByText(/No action for your role/)).toBeNull();
  });

  it('approver on REFERRED sees no action and that a loan officer acts next', () => {
    render(<NextActionCard {...props('APPROVER', 'REFERRED')} />);
    expect(screen.getByText(/No action for your role at this stage/)).toBeTruthy();
    expect(screen.getByText(/a loan officer acts next/i)).toBeTruthy();
    expect(screen.queryByText('Recommend an outcome')).toBeNull();
  });

  it('approver on PENDING_APPROVAL sees approve, decline and return', () => {
    render(<NextActionCard {...props('APPROVER', 'PENDING_APPROVAL')} />);
    expect(screen.getByRole('button', { name: 'Approve' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Decline' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Return to officer' })).toBeTruthy();
  });

  it('loan ops on APPROVED sees prepare booking and the simulator switches', () => {
    render(<NextActionCard {...props('LOAN_OPS', 'APPROVED')} />);
    expect(screen.getByRole('button', { name: 'Prepare booking' })).toBeTruthy();
    expect(screen.getByLabelText('Core banking')).toBeTruthy();
    expect(screen.getByLabelText('Disbursement')).toBeTruthy();
  });

  it('supervisor on a failed PENDING_CHECKER sees the failure and Retry confirm', () => {
    const booking = { status: 'PENDING', lastError: 'Core banking is unavailable' } as never;
    render(<NextActionCard {...props('LOAN_OPS_SUPERVISOR', 'PENDING_CHECKER')} bookingRequest={booking} />);
    expect(screen.getByText('Last booking attempt failed')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Retry confirm' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Reject' })).toBeNull();
  });

  it('a closed case names no next actor', () => {
    render(<NextActionCard {...props('LOAN_OFFICER', 'DISBURSED')} />);
    expect(screen.getByText(/This case is closed/)).toBeTruthy();
  });
});
