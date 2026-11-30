// @vitest-environment jsdom
import * as React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const recordPromise = vi.fn();
vi.mock('@/app/actions', () => ({ recordPromise: (...a: unknown[]) => recordPromise(...a) }));

import { RecordPromiseForm } from './record-promise-form';

describe('RecordPromiseForm', () => {
  beforeEach(() => recordPromise.mockReset());

  it('converts the peso amount to integer centavos by string parsing and submits it with the date', async () => {
    recordPromise.mockResolvedValue({ ok: true });
    render(<RecordPromiseForm loanId="l1" />);
    await userEvent.type(screen.getByLabelText('Amount (₱)'), '1,234.50');
    await userEvent.type(screen.getByLabelText('Pay by'), '2026-12-06');
    await userEvent.click(screen.getByRole('button', { name: 'Record promise' }));
    await waitFor(() => expect(recordPromise).toHaveBeenCalledWith('l1', { amountCentavos: 123450, payBy: '2026-12-06' }));
    expect(await screen.findByText('Promise recorded.')).toBeTruthy();
  });

  it('does not call the API for an invalid peso amount or a missing date', async () => {
    render(<RecordPromiseForm loanId="l1" />);
    await userEvent.type(screen.getByLabelText('Amount (₱)'), 'abc');
    await userEvent.click(screen.getByRole('button', { name: 'Record promise' }));
    expect(await screen.findByText(/Enter the amount in pesos/)).toBeTruthy();
    await userEvent.clear(screen.getByLabelText('Amount (₱)'));
    await userEvent.type(screen.getByLabelText('Amount (₱)'), '100');
    await userEvent.click(screen.getByRole('button', { name: 'Record promise' }));
    expect(await screen.findByText('Choose a pay-by date.')).toBeTruthy();
    expect(recordPromise).not.toHaveBeenCalled();
  });

  it('shows an API refusal inline', async () => {
    recordPromise.mockResolvedValue({ ok: false, problem: { status: 422, title: 'Invalid promise amount', detail: 'The promised amount must be above 0 and no more than the overdue amount.' } });
    render(<RecordPromiseForm loanId="l1" />);
    await userEvent.type(screen.getByLabelText('Amount (₱)'), '999999');
    await userEvent.type(screen.getByLabelText('Pay by'), '2026-12-06');
    await userEvent.click(screen.getByRole('button', { name: 'Record promise' }));
    expect(await screen.findByText(/no more than the overdue amount/)).toBeTruthy();
  });
});
