// @vitest-environment jsdom
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const proposeRestructure = vi.fn();
const createRestructure = vi.fn();
vi.mock('@/app/actions', () => ({
  proposeRestructure: (...a: unknown[]) => proposeRestructure(...a),
  createRestructure: (...a: unknown[]) => createRestructure(...a),
}));

import { ProposeRestructureForm } from './propose-restructure-form';

describe('ProposeRestructureForm', () => {
  beforeEach(() => {
    proposeRestructure.mockReset();
    createRestructure.mockReset();
  });
  afterEach(cleanup);

  it('shows an estimate that follows the months and the holiday, with the remainder on the last installment', async () => {
    render(<ProposeRestructureForm loanId="l1" outstandingCentavos={1_000_001} />);
    const tenor = screen.getByLabelText('Months to repay');
    await userEvent.clear(tenor);
    await userEvent.type(tenor, '3');
    const est = screen.getByTestId('restructure-estimate').textContent!;
    expect(est).toContain('₱10,000.01 over 3 months: ₱3,333.33 a month, last ₱3,333.35');
    expect(est).toContain('First due 1 month from today');
    await userEvent.click(screen.getByLabelText('One-month payment holiday'));
    expect(screen.getByTestId('restructure-estimate').textContent).toContain('First due 2 months from today');
  });

  it('starts a collector request with the reason when there is no REQUESTED request', async () => {
    createRestructure.mockResolvedValue({ ok: true });
    render(<ProposeRestructureForm loanId="l1" outstandingCentavos={1_200_000} />);
    await userEvent.type(screen.getByLabelText('Reason'), 'Borrower called in');
    await userEvent.click(screen.getByLabelText('One-month payment holiday'));
    await userEvent.click(screen.getByRole('button', { name: 'Propose restructure' }));
    await waitFor(() => expect(createRestructure).toHaveBeenCalledWith('l1', { reason: 'Borrower called in', tenorMonths: 12, holiday: true }));
    expect(proposeRestructure).not.toHaveBeenCalled();
    expect(await screen.findByText('Proposal saved.')).toBeTruthy();
  });

  it('proposes terms on the REQUESTED request, without a reason field', async () => {
    proposeRestructure.mockResolvedValue({ ok: true });
    render(<ProposeRestructureForm loanId="l1" outstandingCentavos={1_200_000} requestId="r1" />);
    expect(screen.queryByLabelText('Reason')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Propose restructure' }));
    await waitFor(() => expect(proposeRestructure).toHaveBeenCalledWith('r1', { tenorMonths: 12, holiday: false }));
    expect(createRestructure).not.toHaveBeenCalled();
  });

  it('does not call the API for a tenor outside 1-36 or a missing reason', async () => {
    render(<ProposeRestructureForm loanId="l1" outstandingCentavos={1_200_000} />);
    const tenor = screen.getByLabelText('Months to repay');
    await userEvent.clear(tenor);
    await userEvent.type(tenor, '37');
    await userEvent.click(screen.getByRole('button', { name: 'Propose restructure' }));
    expect(await screen.findByText('Enter a whole number of months from 1 to 36.')).toBeTruthy();
    await userEvent.clear(tenor);
    await userEvent.type(tenor, '12');
    await userEvent.click(screen.getByRole('button', { name: 'Propose restructure' }));
    expect(await screen.findByText('Give a reason for the restructure.')).toBeTruthy();
    expect(createRestructure).not.toHaveBeenCalled();
  });

  it('shows an API refusal inline', async () => {
    createRestructure.mockResolvedValue({
      ok: false, problem: { status: 422, title: 'Open restructure request exists', detail: 'This loan already has an active restructure request.' },
    });
    render(<ProposeRestructureForm loanId="l1" outstandingCentavos={1_200_000} />);
    await userEvent.type(screen.getByLabelText('Reason'), 'Again');
    await userEvent.click(screen.getByRole('button', { name: 'Propose restructure' }));
    expect(await screen.findByText(/already has an active restructure request/)).toBeTruthy();
  });
});
