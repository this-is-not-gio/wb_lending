// @vitest-environment jsdom
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TooltipProvider } from '@/components/ui/tooltip';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
vi.mock('@/app/actions', () => ({
  recommend: vi.fn(), takeApproverAction: vi.fn(), prepareBooking: vi.fn(), checkBooking: vi.fn(), setSimulatorMode: vi.fn(),
}));

import { NextActionCard } from './next-action-card';
import type { Role } from '@/lib/types';

// Radix measures the tooltip and dialogs with ResizeObserver, which jsdom lacks.
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };

const props = (role: Role, status: string) => ({
  applicationId: 'app1', role, status, grade: 'C',
  requested: { amount: 20000000, tenorMonths: 36 },
  bookingRequest: null,
  simulators: { coreBanking: 'NORMAL' as const, disbursement: 'NORMAL' as const },
});

describe('NextActionCard', () => {
  it('officer on REFERRED sees three buttons instead of the full form', () => {
    render(<TooltipProvider><NextActionCard {...props('LOAN_OFFICER', 'REFERRED')} /></TooltipProvider>);
    expect(screen.getByRole('button', { name: /Request information/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Recommend decision/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Credit memo' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Submit recommendation' })).toBeNull();
    expect(screen.queryByText(/No action for your role/)).toBeNull();
  });

  it('Recommend decision opens the recommendation form in a modal', async () => {
    render(<TooltipProvider><NextActionCard {...props('LOAN_OFFICER', 'REFERRED')} /></TooltipProvider>);
    await userEvent.click(screen.getByRole('button', { name: /Recommend decision/ }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog.textContent).toContain('Recommend a decision');
    expect(screen.getByRole('button', { name: 'Submit recommendation' })).toBeTruthy();
  });

  it('Request information opens a modal with the items to ask for', async () => {
    render(<TooltipProvider><NextActionCard {...props('LOAN_OFFICER', 'REFERRED')} /></TooltipProvider>);
    await userEvent.click(screen.getByRole('button', { name: /Request information/ }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog.textContent).toContain('Proof of income');
    expect(dialog.textContent).toContain('upload files');
  });

  it('the credit memo icon opens the drafted memo', async () => {
    render(<TooltipProvider><NextActionCard {...props('LOAN_OFFICER', 'REFERRED')} creditMemo="Applicant: Angela Reyes, 46." /></TooltipProvider>);
    await userEvent.click(screen.getByRole('button', { name: 'Credit memo' }));
    const memo = (await screen.findByLabelText('Credit memo text')) as HTMLTextAreaElement;
    expect(memo.value).toContain('Angela Reyes');
  });

  it('approver on REFERRED sees no action and that a loan officer acts next', () => {
    render(<NextActionCard {...props('APPROVER', 'REFERRED')} />);
    expect(screen.getByText(/No action for your role at this stage/)).toBeTruthy();
    expect(screen.getByText(/a loan officer acts next/i)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Recommend decision/ })).toBeNull();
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
