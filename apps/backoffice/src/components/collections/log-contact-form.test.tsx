// @vitest-environment jsdom
import * as React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const logContact = vi.fn();
vi.mock('@/app/actions', () => ({ logContact: (...a: unknown[]) => logContact(...a) }));

import { LogContactForm } from './log-contact-form';
import type { ContactRules } from '@/lib/types';

const allowed: ContactRules = {
  allowedNow: true, blockedReason: null, contactsToday: 1, dailyLimit: 3, window: { start: '08:00', end: '20:00', timeZone: 'Asia/Manila' },
};
const optionValues = (name: string) =>
  Array.from((screen.getByLabelText(name) as HTMLSelectElement).options).map((o) => o.value);

describe('LogContactForm', () => {
  beforeEach(() => logContact.mockReset());

  it('limits the outcomes to SMS_SENT when the channel is SMS', async () => {
    render(<LogContactForm loanId="l1" rules={allowed} />);
    expect(optionValues('Outcome')).toEqual(['SPOKE', 'NO_ANSWER', 'WRONG_NUMBER', 'REFUSED']);
    await userEvent.selectOptions(screen.getByLabelText('Channel'), 'SMS');
    expect(optionValues('Outcome')).toEqual(['SMS_SENT']);
  });

  it('disables the form when a contact is not allowed now', () => {
    render(<LogContactForm loanId="l1" rules={{ ...allowed, allowedNow: false, blockedReason: 'CONTACT_LIMIT', contactsToday: 3 }} />);
    expect((screen.getByRole('button', { name: 'Log contact' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('submits the channel, outcome and note', async () => {
    logContact.mockResolvedValue({ ok: true });
    render(<LogContactForm loanId="l1" rules={allowed} />);
    await userEvent.type(screen.getByLabelText('Note (optional)'), 'Will pay Friday');
    await userEvent.click(screen.getByRole('button', { name: 'Log contact' }));
    await waitFor(() => expect(logContact).toHaveBeenCalledWith('l1', { channel: 'CALL', outcome: 'SPOKE', note: 'Will pay Friday' }));
    expect(await screen.findByText('Contact logged.')).toBeTruthy();
  });

  it("shows the API's refusal inline", async () => {
    logContact.mockResolvedValue({ ok: false, problem: { status: 422, title: 'Outside contact hours', detail: 'Contacts are allowed from 8:00 AM to 8:00 PM Manila time.' } });
    render(<LogContactForm loanId="l1" rules={allowed} />);
    await userEvent.click(screen.getByRole('button', { name: 'Log contact' }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Outside contact hours');
    expect(alert.textContent).toContain('8:00 AM to 8:00 PM');
  });
});
