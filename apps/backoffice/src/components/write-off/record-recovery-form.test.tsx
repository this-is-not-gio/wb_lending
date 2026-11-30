// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const recordRecovery = vi.fn();
vi.mock('@/app/actions', () => ({ recordRecovery: (...a: unknown[]) => recordRecovery(...a) }));

import { RecordRecoveryForm } from './record-recovery-form';

describe('RecordRecoveryForm', () => {
  beforeEach(() => recordRecovery.mockReset());
  afterEach(cleanup);

  const fill = async (amount: string) => {
    const a = screen.getByLabelText('Amount (₱)');
    await userEvent.clear(a);
    await userEvent.type(a, amount);
    const d = screen.getByLabelText('Received on');
    await userEvent.clear(d);
    await userEvent.type(d, '2026-11-29');
  };

  it('sends centavos with a fresh Idempotency-Key per submit and shows a refusal inline', async () => {
    recordRecovery
      .mockResolvedValueOnce({ ok: true })
      .mockResolvedValueOnce({
        ok: false,
        problem: { status: 422, type: '/problems/recovery-exceeds-balance', title: 'Recovery exceeds balance', detail: 'The recovery is more than the amount still unrecovered.' },
      });
    render(<RecordRecoveryForm writeOffId="w1" />);
    await fill('15,000.00');
    await userEvent.click(screen.getByRole('button', { name: 'Record recovery' }));
    expect(await screen.findByText('Recovery recorded.')).toBeTruthy();
    expect(recordRecovery.mock.calls[0][0]).toBe('w1');
    expect(recordRecovery.mock.calls[0][1]).toEqual({ amountCentavos: 1500000, receivedOn: '2026-11-29' });
    await fill('999,999.00');
    await userEvent.click(await screen.findByRole('button', { name: 'Record recovery' }));
    expect((await screen.findByRole('alert')).textContent).toContain('more than the amount still unrecovered');
    expect(recordRecovery.mock.calls[1][2]).not.toBe(recordRecovery.mock.calls[0][2]);
  });

  it('refuses a non-numeric amount locally', async () => {
    render(<RecordRecoveryForm writeOffId="w1" />);
    await fill('abc');
    await userEvent.click(screen.getByRole('button', { name: 'Record recovery' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Enter the amount in pesos');
    expect(recordRecovery).not.toHaveBeenCalled();
  });
});
