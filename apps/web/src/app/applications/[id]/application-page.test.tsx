// @vitest-environment jsdom
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Agreement, ApplicationDetail } from '@/lib/types';

const state: { detail: ApplicationDetail; agreement: Agreement | null } = { detail: undefined as never, agreement: null };
const refresh = vi.fn();
vi.mock('@/lib/api', () => ({ getApplication: async () => state.detail, getAgreement: async () => state.agreement }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push: vi.fn() }) }));
vi.mock('next/link', () => ({ default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }));
const uploadDocument = vi.fn();
const respondToRequest = vi.fn();
const acceptOffer = vi.fn();
const declineOffer = vi.fn();
const signAgreement = vi.fn();
vi.mock('@/app/actions', () => ({
  uploadDocument: (f: FormData) => uploadDocument(f),
  respondToRequest: (...a: unknown[]) => respondToRequest(...a),
  acceptOffer: (...a: unknown[]) => acceptOffer(...a),
  declineOffer: (...a: unknown[]) => declineOffer(...a),
  signAgreement: (...a: unknown[]) => signAgreement(...a),
}));

import ApplicationPage from './page';
import { RequestResponseForm } from './respond-form';
import { OfferCard } from './offer-actions';
import { AgreementCard } from './agreement-card';

const OFFER = {
  principalCentavos: 15000000, tenorMonths: 24, monthlyRateBps: 120, processingFeeCentavos: 300000,
  installmentCentavos: 695833, totalInterestCentavos: 4320000, totalRepayableCentavos: 19320000, firstDueDate: '2026-12-30',
};
const base = (over: Partial<ApplicationDetail> = {}): ApplicationDetail => ({
  id: 'app-1', reference: 'APP-00001', product: 'Personal loan', amount: 15000000, tenorMonths: 24, purpose: 'Home renovation',
  submittedAt: '2026-11-30T01:00:00.000Z', borrowerStatus: { label: 'Offer ready', nextAction: 'Review your offer, then accept or decline it.' },
  documents: [], openRequest: null, offer: OFFER, offerDeclineReason: null, certificate: null, ...over,
});
const AGREEMENT: Agreement = { html: '<p>Loan Agreement</p>', documentHash: 'h'.repeat(64), disclosure: ['I understand the total repayable.'], termsVersion: '2026-11' };

async function page(): Promise<string> {
  const el = await ApplicationPage({ params: Promise.resolve({ id: 'app-1' }) });
  return renderToStaticMarkup(el as React.ReactElement);
}

afterEach(cleanup);
beforeEach(() => {
  for (const f of [refresh, uploadDocument, respondToRequest, acceptOffer, declineOffer, signAgreement]) f.mockReset();
  state.agreement = null;
});

describe('Application page', () => {
  it('Maria after applying: shows "Offer ready", the offer terms and Accept / Decline', async () => {
    state.detail = base();
    const html = await page();
    expect(html).toContain('Offer ready');
    expect(html).toContain('₱150,000.00');
    expect(html).toContain('Accept offer');
    expect(html).toContain('Decline offer');
    expect(html).not.toContain('Sign agreement');
  });

  it('shows plain-language status only, never internal statuses', async () => {
    state.detail = base({ borrowerStatus: { label: 'Not approved', nextAction: 'We are unable to approve this application at this time.' }, offer: null });
    const html = await page();
    expect(html).toContain('Not approved');
    expect(html).toContain('We are unable to approve this application at this time.');
    expect(html).not.toMatch(/DECLINED|APPROVED|REFERRED|reason/);
  });

  it('Joel with an open request: shows the requested items and the upload-and-respond form', async () => {
    state.detail = base({
      borrowerStatus: { label: 'Action needed', nextAction: 'Please send the information we asked for.' },
      offer: null,
      openRequest: { items: [{ label: '3 months bank statements' }], message: 'Please send them', requestedAt: '2026-11-30T02:00:00.000Z', respondedAt: null, note: null },
    });
    const html = await page();
    expect(html).toContain('3 months bank statements');
    expect(html).toContain('Upload documents');
    expect(html).toContain('Send response');
  });

  it('OFFER_ACCEPTED: the agreement, disclosure and Sign button show; the offer has no Accept', async () => {
    state.detail = base({ borrowerStatus: { label: 'Sign your agreement', nextAction: 'Review your loan agreement and sign it.' } });
    state.agreement = AGREEMENT;
    const html = await page();
    expect(html).toContain('Disclosure statement');
    expect(html).toContain('Sign agreement');
    expect(html).not.toContain('Accept offer');
  });

  it('SIGNED: the certificate shows', async () => {
    state.detail = base({
      borrowerStatus: { label: 'Signed, preparing your loan', nextAction: 'We are preparing your loan. No action is needed from you.' },
      certificate: { envelopeId: 'SIM-ENV-00001', signedAt: '2026-11-30T03:00:00.000Z', documentHash: 'c'.repeat(64) },
    });
    const html = await page();
    expect(html).toContain('SIM-ENV-00001');
    expect(html).not.toContain('Sign agreement');
  });
});

describe('RequestResponseForm', () => {
  const request = { items: [{ label: '3 months bank statements' }], message: null, requestedAt: '2026-11-30T02:00:00.000Z', respondedAt: null, note: null };

  it('uploads the files, then sends the response with their ids and the note', async () => {
    uploadDocument.mockResolvedValue({ ok: true, document: { id: 'doc-9', type: 'PAYSLIP', fileName: 's.pdf', sizeBytes: 8 } });
    respondToRequest.mockResolvedValue({ ok: true });
    const user = userEvent.setup();
    render(<RequestResponseForm applicationId="app-1" request={request} />);
    expect(screen.getByRole('list', { name: 'Requested items' }).textContent).toContain('3 months bank statements');
    await user.upload(screen.getByLabelText('Upload documents'), new File(['%PDF-1.4'], 's.pdf', { type: 'application/pdf' }));
    await user.type(screen.getByLabelText('Note (optional)'), 'Attached');
    await user.click(screen.getByRole('button', { name: 'Send response' }));
    await waitFor(() => expect(respondToRequest).toHaveBeenCalledWith('app-1', { documentIds: ['doc-9'], note: 'Attached' }));
    expect(refresh).toHaveBeenCalled();
  });

  it('shows the API refusal (an empty response is 422)', async () => {
    respondToRequest.mockResolvedValue({ ok: false, problem: { status: 422, detail: 'The response is empty.', errors: ['send at least one document or a note'] } });
    const user = userEvent.setup();
    render(<RequestResponseForm applicationId="app-1" request={request} />);
    await user.click(screen.getByRole('button', { name: 'Send response' }));
    expect((await screen.findByRole('alert')).textContent).toContain('The response is empty.');
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe('OfferCard', () => {
  it('Accept calls the API and refreshes', async () => {
    acceptOffer.mockResolvedValue({ ok: true });
    const user = userEvent.setup();
    render(<OfferCard applicationId="app-1" offer={OFFER} canRespond />);
    await user.click(screen.getByRole('button', { name: 'Accept offer' }));
    await waitFor(() => expect(acceptOffer).toHaveBeenCalledWith('app-1'));
    expect(refresh).toHaveBeenCalled();
  });

  it('Decline asks for an optional reason, then declines', async () => {
    declineOffer.mockResolvedValue({ ok: true });
    const user = userEvent.setup();
    render(<OfferCard applicationId="app-1" offer={OFFER} canRespond />);
    await user.click(screen.getByRole('button', { name: 'Decline offer' }));
    await user.type(screen.getByLabelText('Reason (optional)'), 'Found a better rate');
    await user.click(screen.getByRole('button', { name: 'Confirm decline' }));
    await waitFor(() => expect(declineOffer).toHaveBeenCalledWith('app-1', 'Found a better rate'));
  });

  it('has no buttons when the borrower cannot respond', () => {
    render(<OfferCard applicationId="app-1" offer={OFFER} canRespond={false} />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('AgreementCard', () => {
  it('Sign is disabled until the disclosure is acknowledged, then signs with an idempotency key', async () => {
    signAgreement.mockResolvedValue({ ok: true });
    const user = userEvent.setup();
    render(<AgreementCard applicationId="app-1" agreement={AGREEMENT} />);
    const sign = screen.getByRole('button', { name: 'Sign agreement' }) as HTMLButtonElement;
    expect(sign.disabled).toBe(true);
    await user.click(screen.getByRole('checkbox'));
    await user.click(sign);
    await waitFor(() => expect(signAgreement).toHaveBeenCalledWith('app-1', expect.any(String), true));
    expect(refresh).toHaveBeenCalled();
  });

  it('E-sign outage (503): shows the message and Retry reuses the same key; success after restore', async () => {
    signAgreement
      .mockResolvedValueOnce({ ok: false, problem: { status: 503, detail: 'E-signature is unavailable. Please try again later.' } })
      .mockResolvedValueOnce({ ok: true });
    const user = userEvent.setup();
    render(<AgreementCard applicationId="app-1" agreement={AGREEMENT} />);
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'Sign agreement' }));
    expect((await screen.findByRole('alert')).textContent).toContain('E-signature is unavailable');
    await user.click(screen.getByRole('button', { name: 'Retry signing' }));
    await waitFor(() => expect(signAgreement).toHaveBeenCalledTimes(2));
    expect(signAgreement.mock.calls[1][1]).toBe(signAgreement.mock.calls[0][1]);
    expect(refresh).toHaveBeenCalled();
  });

  it('Any other refusal gets a new key for the next attempt', async () => {
    signAgreement.mockResolvedValue({ ok: false, problem: { status: 409, detail: 'You cannot sign this application right now.' } });
    const user = userEvent.setup();
    render(<AgreementCard applicationId="app-1" agreement={AGREEMENT} />);
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'Sign agreement' }));
    await screen.findByRole('alert');
    await user.click(screen.getByRole('button', { name: 'Sign agreement' }));
    await waitFor(() => expect(signAgreement).toHaveBeenCalledTimes(2));
    expect(signAgreement.mock.calls[1][1]).not.toBe(signAgreement.mock.calls[0][1]);
  });
});
