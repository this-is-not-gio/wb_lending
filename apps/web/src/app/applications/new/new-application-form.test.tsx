// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, refresh: vi.fn() }) }));
const uploadDocument = vi.fn();
const applyForLoan = vi.fn();
vi.mock('@/app/actions', () => ({ uploadDocument: (f: FormData) => uploadDocument(f), applyForLoan: (i: unknown) => applyForLoan(i) }));

import { NewApplicationForm } from './new-application-form';

const pdf = (name: string) => new File(['%PDF-1.4'], name, { type: 'application/pdf' });

afterEach(cleanup);
beforeEach(() => {
  push.mockReset();
  uploadDocument.mockReset();
  applyForLoan.mockReset();
  let n = 0;
  uploadDocument.mockImplementation(async (f: FormData) => ({ ok: true, document: { id: `doc-${++n}`, type: f.get('type'), fileName: 'x.pdf', sizeBytes: 8 } }));
  applyForLoan.mockResolvedValue({ ok: true, id: 'app-1' });
});

async function fillValid(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('Loan amount (₱)'), '150,000.00');
  await user.type(screen.getByLabelText('Purpose'), 'Home renovation');
  await user.upload(screen.getByLabelText('Government ID'), pdf('id.pdf'));
  await user.upload(screen.getByLabelText('Payslip (latest month)'), pdf('payslip.pdf'));
  for (const c of screen.getAllByRole('checkbox')) await user.click(c);
}

describe('NewApplicationForm', () => {
  it('Apply from the portal: pesos in, centavos out, uploads first, then lands on the application page', async () => {
    const user = userEvent.setup();
    render(<NewApplicationForm />);
    await fillValid(user);
    await user.click(screen.getByRole('button', { name: 'Submit application' }));
    await waitFor(() => expect(push).toHaveBeenCalledWith('/applications/app-1'));
    expect(uploadDocument).toHaveBeenCalledTimes(2);
    expect(applyForLoan).toHaveBeenCalledWith({
      amount: 15000000,
      tenorMonths: 24,
      purpose: 'Home renovation',
      documentIds: ['doc-1', 'doc-2'],
      consents: { creditCheck: true, dataProcessing: true, terms: true },
    });
  });

  it('shows the API problem and stays on the form (for example a missing consent)', async () => {
    applyForLoan.mockResolvedValue({ ok: false, problem: { status: 422, detail: 'All three consents are required.', errors: ['consent creditCheck is required'] } });
    const user = userEvent.setup();
    render(<NewApplicationForm />);
    await fillValid(user);
    await user.click(screen.getAllByRole('checkbox')[0]); // untick the credit check
    await user.click(screen.getByRole('button', { name: 'Submit application' }));
    expect((await screen.findByRole('alert')).textContent).toContain('consent creditCheck is required');
    expect(push).not.toHaveBeenCalled();
  });

  it('rejects a bad amount before calling the API', async () => {
    const user = userEvent.setup();
    render(<NewApplicationForm />);
    await user.type(screen.getByLabelText('Loan amount (₱)'), '12.345');
    await user.type(screen.getByLabelText('Purpose'), 'Home renovation');
    await user.click(screen.getByRole('button', { name: 'Submit application' }));
    expect((await screen.findByRole('alert')).textContent).toContain('up to 2 decimals');
    expect(uploadDocument).not.toHaveBeenCalled();
    expect(applyForLoan).not.toHaveBeenCalled();
  });

  it('stops and shows the problem when an upload is refused', async () => {
    uploadDocument.mockResolvedValue({ ok: false, problem: { status: 422, detail: 'Only PDF, JPG or PNG files are accepted.' } });
    const user = userEvent.setup();
    render(<NewApplicationForm />);
    await fillValid(user);
    await user.click(screen.getByRole('button', { name: 'Submit application' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Only PDF, JPG or PNG');
    expect(applyForLoan).not.toHaveBeenCalled();
  });
});
