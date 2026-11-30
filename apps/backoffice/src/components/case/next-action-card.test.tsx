// @vitest-environment jsdom
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TooltipProvider } from '@/components/ui/tooltip';

const refresh = vi.fn();
const takeApproverAction = vi.fn();
const prepareBooking = vi.fn();
const sendInformationRequest = vi.fn();
const completeInformationRequest = vi.fn();
const withdrawApplication = vi.fn();
const reassignApplication = vi.fn();
const sendOffer = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push: vi.fn() }) }));
vi.mock('@/app/committee/actions', () => ({ routeToCommittee: vi.fn(), castVote: vi.fn() }));
vi.mock('@/app/actions', () => ({
  recommend: vi.fn(), takeApproverAction: (...a: unknown[]) => takeApproverAction(...a), prepareBooking: (...a: unknown[]) => prepareBooking(...a), checkBooking: vi.fn(), setSimulatorMode: vi.fn(),
  sendInformationRequest: (...a: unknown[]) => sendInformationRequest(...a),
  completeInformationRequest: (...a: unknown[]) => completeInformationRequest(...a),
  withdrawApplication: (...a: unknown[]) => withdrawApplication(...a),
  reassignApplication: (...a: unknown[]) => reassignApplication(...a),
  sendOffer: (...a: unknown[]) => sendOffer(...a),
}));

import { routeToCommittee } from '@/app/committee/actions';
import { NextActionCard } from './next-action-card';
import type { Role } from '@/lib/types';

// Radix measures the tooltip and dialogs with ResizeObserver, which jsdom lacks.
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };

const props = (role: Role, status: string) => ({
  applicationId: 'app1', role, status, grade: 'C', documentOptions: ['Payslip (latest month)', 'Government ID'],
  requested: { amount: 20000000, tenorMonths: 36 },
  bookingRequest: null,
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
    expect(dialog.textContent).toContain('Payslip (latest month)');
    expect(dialog.textContent).toContain('Government ID');
    expect(dialog.textContent).toContain('Other document');
    expect(dialog.textContent).not.toContain('Bank statements');
    expect(dialog.textContent).toContain('upload files');
  });

  it('the credit memo icon opens the drafted memo', async () => {
    render(<TooltipProvider><NextActionCard {...props('LOAN_OFFICER', 'REFERRED')} creditMemo="Applicant: Angela Reyes, 46." /></TooltipProvider>);
    await userEvent.click(screen.getByRole('button', { name: 'Credit memo' }));
    const memo = (await screen.findByLabelText('Credit memo text')) as HTMLTextAreaElement;
    expect(memo.value).toContain('Angela Reyes');
  });

  it.each(['REFERRED', 'PENDING_APPROVAL', 'APPROVED', 'PENDING_CHECKER', 'INFO_REQUESTED'])('Compliance on %s sees no action button', (status) => {
    render(<TooltipProvider><NextActionCard {...props('COMPLIANCE', status)} /></TooltipProvider>);
    expect(screen.queryAllByRole('button')).toEqual([]);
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

  it('the approver card has no heading or note box; Return asks for its required note in a dialog', async () => {
    takeApproverAction.mockReset();
    takeApproverAction.mockResolvedValue({ ok: true });
    const user = userEvent.setup();
    render(<NextActionCard {...props('APPROVER', 'PENDING_APPROVAL')} />);
    expect(screen.queryByText('Decision on the recommendation')).toBeNull();
    expect(screen.queryByText(/Note \(required to return\)/)).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Return to officer' }));
    const dialog = await screen.findByRole('dialog');
    const send = Array.from(dialog.querySelectorAll('button')).find((b) => b.textContent === 'Return to officer') as HTMLButtonElement;
    expect(send.disabled).toBe(true);
    await user.type(screen.getByLabelText('Note (required)'), 'Please verify income');
    expect(send.disabled).toBe(false);
    await user.click(send);
    await waitFor(() => expect(takeApproverAction).toHaveBeenCalledWith('app1', { action: 'RETURN', note: 'Please verify income' }));
  });

  it('Approve asks for confirmation first, then sends with no note', async () => {
    takeApproverAction.mockReset();
    takeApproverAction.mockResolvedValue({ ok: true });
    const user = userEvent.setup();
    render(<NextActionCard {...props('APPROVER', 'PENDING_APPROVAL')} />);
    await user.click(screen.getByRole('button', { name: 'Approve' }));
    const dialog = await screen.findByRole('dialog');
    expect(takeApproverAction).not.toHaveBeenCalled();
    expect(dialog.textContent).toContain('Approve this application?');
    const summary = screen.getByTestId('approve-summary').textContent ?? '';
    expect(summary).toContain('Amount');
    expect(summary).toContain('Term');
    await user.click(screen.getByRole('button', { name: 'Confirm approval' }));
    await waitFor(() => expect(takeApproverAction).toHaveBeenCalledWith('app1', { action: 'APPROVE', note: undefined }));
  });

  it('renders the shared booking actions for loan ops on SIGNED', () => {
    render(<NextActionCard {...props('LOAN_OPS', 'SIGNED')} />);
    expect(screen.getByRole('button', { name: 'Prepare booking' })).toBeTruthy();
  });

  it('Loan ops on APPROVED, OFFER_SENT or OFFER_ACCEPTED: no booking action, someone else acts next', () => {
    for (const [status, text] of [['APPROVED', 'An approver acts next'], ['OFFER_SENT', 'accept or decline'], ['OFFER_ACCEPTED', 'sign the agreement']] as const) {
      const { container, unmount } = render(<NextActionCard {...props('LOAN_OPS', status)} approvedTerms={{ amount: 12_000_000, tenorMonths: 24, grade: 'C', monthlyPaymentCentavos: 600_000 }} />);
      expect(screen.queryByRole('button', { name: 'Prepare booking' })).toBeNull();
      expect(container.textContent).toContain(text);
      unmount();
    }
  });

  it('Switches gone: no core banking or disbursement select on SIGNED or PENDING_CHECKER', () => {
    for (const [role, status] of [['LOAN_OPS', 'SIGNED'], ['LOAN_OPS_SUPERVISOR', 'PENDING_CHECKER']] as const) {
      const { unmount } = render(<NextActionCard {...props(role, status)} bookingRequest={{ status: 'PENDING', lastError: null } as never} />);
      expect(screen.queryByLabelText('Core banking')).toBeNull();
      expect(screen.queryByLabelText('Disbursement')).toBeNull();
      unmount();
    }
  });

  it('Next action has no confirm, reject or retry buttons: the check happens on the Booking screen', () => {
    render(<NextActionCard {...props('LOAN_OPS_SUPERVISOR', 'PENDING_CHECKER')} bookingRequest={{ status: 'PENDING', lastError: 'core banking unavailable' } as never} />);
    expect(screen.getByText('Core banking unavailable: retry when restored')).toBeTruthy();
    for (const name of ['Confirm and disburse', 'Reject', 'Retry confirm']) expect(screen.queryByRole('button', { name })).toBeNull();
    expect(screen.getByRole('link', { name: 'Go to booking' })).toBeTruthy();
  });

  describe('approved callout', () => {
    const approval = {
      id: 2, kind: 'APPROVAL', action: 'APPROVE', actorId: 'a1', actorName: 'Ana Reyes', reasonCode: null,
      note: 'Income verified', amountCentavos: null, tenorMonths: null, createdAt: '2026-11-30T02:00:00.000Z',
    } as never;
    const terms = { amount: 12_000_000, tenorMonths: 24, grade: 'C', monthlyPaymentCentavos: 600_000 };

    it('shows who approved, the approved terms and the next step', () => {
      render(<NextActionCard {...props('LOAN_OPS', 'APPROVED')} latestReview={approval} approvedTerms={terms} />);
      const callout = screen.getByTestId('approved-callout');
      expect(callout.textContent).toContain('Application approved');
      expect(callout.textContent).toContain('Ana Reyes');
      expect(callout.textContent).toContain('24 months');
      expect(callout.textContent).toContain('Income verified');
      expect(callout.textContent).toContain('sends the offer');
      expect(screen.queryByText(/No action for your role/)).toBeNull();
    });

    describe('offer step', () => {
      beforeEach(() => { sendOffer.mockReset(); refresh.mockReset(); });

      it('approver sees Send offer to borrower on APPROVED and others see who acts next', () => {
        const a = render(<NextActionCard {...props('APPROVER', 'APPROVED')} approvedTerms={terms} />);
        expect(screen.getByRole('button', { name: /Send offer to borrower/ })).toBeTruthy();
        a.unmount();
        render(<NextActionCard {...props('LOAN_OFFICER', 'APPROVED')} approvedTerms={terms} />);
        expect(screen.queryByRole('button', { name: /Send offer to borrower/ })).toBeNull();
        expect(screen.getByText(/An approver acts next/)).toBeTruthy();
      });

      it('sends the offer and refreshes', async () => {
        sendOffer.mockResolvedValue({ ok: true });
        const user = userEvent.setup();
        render(<NextActionCard {...props('APPROVER', 'APPROVED')} approvedTerms={terms} />);
        await user.click(screen.getByRole('button', { name: /Send offer to borrower/ }));
        await waitFor(() => expect(sendOffer).toHaveBeenCalledWith('app1'));
        await waitFor(() => expect(refresh).toHaveBeenCalled());
      });

      it('a 409 shows a friendly message and refreshes', async () => {
        sendOffer.mockResolvedValue({ ok: false, problem: { status: 409 } });
        const user = userEvent.setup();
        render(<NextActionCard {...props('APPROVER', 'APPROVED')} approvedTerms={terms} />);
        await user.click(screen.getByRole('button', { name: /Send offer to borrower/ }));
        await waitFor(() => expect(screen.getByText(/can no longer be sent/)).toBeTruthy());
        expect(refresh).toHaveBeenCalled();
      });

      it('OFFER_SENT shows the held banner, the sent date and the portal link, with no staff accept, decline or sign button', () => {
        for (const role of ['APPROVER', 'LOAN_OPS', 'LOAN_OFFICER'] as Role[]) {
          const { unmount } = render(<NextActionCard {...props(role, 'OFFER_SENT')} offerSentAt="2026-11-30T03:00:00.000Z" />);
          const banner = screen.getByTestId('offer-held-banner');
          expect(banner.textContent).toContain('Offer sent, waiting for the borrower');
          expect(banner.textContent).toContain('2026');
          expect(banner.querySelector('a')?.getAttribute('href')).toContain('/applications/app1');
          expect(screen.queryByRole('button', { name: /accept|decline|sign|send offer/i })).toBeNull();
          unmount();
        }
      });

      it('SIGNED tells every role the borrower accepted and acknowledged the offer, and booking stays with loan ops', () => {
        for (const role of ['APPROVER', 'LOAN_OFFICER', 'LOAN_OPS'] as Role[]) {
          const { unmount } = render(<NextActionCard {...props(role, 'SIGNED')} borrowerName="Noel Garcia" offerAcceptedAt="2026-11-30T04:00:00.000Z" signedAt="2026-11-30T04:05:00.000Z" />);
          const box = screen.getByTestId('offer-acknowledged');
          expect(box.textContent).toContain('Offer accepted and acknowledged');
          expect(box.textContent).toContain('Noel Garcia accepted the offer and signed the agreement');
          expect(box.textContent).toContain('ready for booking');
          expect(screen.queryByTestId('offer-held-banner')).toBeNull();
          expect(screen.queryByRole('button', { name: /accept|decline|send offer/i })).toBeNull();
          unmount();
        }
        render(<NextActionCard {...props('LOAN_OPS', 'SIGNED')} />);
        expect(screen.getByRole('button', { name: 'Prepare booking' })).toBeTruthy();
      });

      it('the acknowledgement is not shown before the borrower signs', () => {
        for (const status of ['APPROVED', 'OFFER_SENT', 'OFFER_ACCEPTED']) {
          const { unmount } = render(<NextActionCard {...props('APPROVER', status)} />);
          expect(screen.queryByTestId('offer-acknowledged')).toBeNull();
          unmount();
        }
      });

      it('OFFER_ACCEPTED says the borrower must sign and booking stays unavailable', () => {
        render(<NextActionCard {...props('LOAN_OPS', 'OFFER_ACCEPTED')} />);
        expect(screen.getByTestId('offer-held-banner').textContent).toContain('must now sign');
        expect(screen.queryByRole('button', { name: 'Prepare booking' })).toBeNull();
      });
    });

    it('loan ops prepares the booking from the signed state, after confirming the terms', async () => {
      prepareBooking.mockReset();
      prepareBooking.mockResolvedValue({ ok: true });
      const user = userEvent.setup();
      render(<NextActionCard {...props('LOAN_OPS', 'SIGNED')} latestReview={approval} approvedTerms={terms} />);
      await user.click(screen.getByRole('button', { name: 'Prepare booking' }));
      await screen.findByRole('dialog');
      expect(prepareBooking).not.toHaveBeenCalled();
      expect(screen.getByTestId('prepare-summary').textContent).toContain('24 months');
      await user.click(screen.getByRole('button', { name: 'Confirm and send for checking' }));
      await waitFor(() => expect(prepareBooking).toHaveBeenCalledTimes(1));
      expect(prepareBooking).toHaveBeenCalledWith('app1', expect.any(String));
    });

    it('other roles get no prepare button on an approved case', () => {
      render(<NextActionCard {...props('LOAN_OFFICER', 'APPROVED')} latestReview={approval} approvedTerms={terms} />);
      expect(screen.queryByRole('button', { name: 'Prepare booking' })).toBeNull();
    });

    it('is shown to every role, with a waiting message for those who do not act', () => {
      render(<NextActionCard {...props('LOAN_OFFICER', 'APPROVED')} latestReview={approval} approvedTerms={terms} />);
      expect(screen.getByTestId('approved-callout').textContent).toContain('sends the offer');
    });

    it('says so when the rules approved it with no approver', () => {
      render(<NextActionCard {...props('LOAN_OPS', 'APPROVED')} latestReview={null} approvedTerms={terms} />);
      expect(screen.getByTestId('approved-callout').textContent).toContain('Approved automatically');
    });

    it('is not shown before approval', () => {
      render(<NextActionCard {...props('APPROVER', 'PENDING_APPROVAL')} />);
      expect(screen.queryByTestId('approved-callout')).toBeNull();
    });
  });

  describe('recommendation callout', () => {
    const rec = {
      id: 1, kind: 'RECOMMENDATION', action: 'COUNTER_OFFER', actorId: 'o1', actorName: 'Paolo Tan', reasonCode: 'RR_REDUCED_EXPOSURE',
      note: null, amountCentavos: 12_000_000, tenorMonths: 36, createdAt: '2026-11-30T01:00:00.000Z',
    } as never;

    it('the loan officer who recommended sees what was sent, and no "no action" text', () => {
      render(<NextActionCard {...props('LOAN_OFFICER', 'PENDING_APPROVAL')} latestReview={rec} />);
      const callout = screen.getByRole('status');
      expect(callout.textContent).toContain('Recommendation sent');
      expect(callout.textContent).toContain('Counter offer');
      expect(callout.textContent).toContain('36 months');
      expect(callout.textContent).toContain('Paolo Tan');
      expect(callout.textContent).toContain('Waiting for an approver');
      expect(screen.queryByText(/No action for your role/)).toBeNull();
    });

    it('the approver sees the officer’s recommendation above the decision buttons', () => {
      render(<NextActionCard {...props('APPROVER', 'PENDING_APPROVAL')} latestReview={rec} />);
      const callout = screen.getByRole('status');
      expect(callout.textContent).toContain('Loan officer’s recommendation');
      expect(callout.textContent).toContain('Your decision is needed');
      expect(screen.getByRole('button', { name: 'Approve' })).toBeTruthy();
    });

    it('other roles see the recommendation too', () => {
      render(<NextActionCard {...props('LOAN_OPS', 'PENDING_APPROVAL')} latestReview={rec} />);
      expect(screen.getByRole('status').textContent).toContain('Loan officer’s recommendation');
    });

    it('an approver’s return shows to the loan officer on REFERRED with the reason', () => {
      const returned = { ...(rec as object), id: 2, kind: 'APPROVAL', action: 'RETURN', actorName: 'Rina Aquino', reasonCode: null, note: 'Please verify income', amountCentavos: null, tenorMonths: null } as never;
      render(<TooltipProvider><NextActionCard {...props('LOAN_OFFICER', 'REFERRED')} latestReview={returned} /></TooltipProvider>);
      const callout = screen.getByRole('status');
      expect(callout.textContent).toContain('Returned by the approver');
      expect(callout.textContent).toContain('Rina Aquino');
      expect(callout.textContent).toContain('Please verify income');
      expect(screen.getByRole('button', { name: /Request information/ })).toBeTruthy();
    });

    it('no recommendation callout once the case has left approval (the approved callout takes over)', () => {
      render(<NextActionCard {...props('LOAN_OFFICER', 'APPROVED')} latestReview={rec} />);
      expect(screen.queryByText(/Recommendation sent/)).toBeNull();
      expect(screen.getByTestId('approved-callout')).toBeTruthy();
    });
  });

  it('a closed case names no next actor', () => {
    render(<NextActionCard {...props('LOAN_OFFICER', 'DISBURSED')} />);
    expect(screen.getByText(/This case is closed/)).toBeTruthy();
  });

  describe('credit committee', () => {
    const breach = {
      ok: false as const,
      problem: { status: 403, type: '/problems/authority-breach', reason: 'NO_GRADE', hint: 'Route to credit committee.' },
    };
    beforeEach(() => {
      vi.mocked(takeApproverAction).mockReset();
      vi.mocked(routeToCommittee).mockReset().mockResolvedValue({ ok: true });
    });

    it('Blocked approval offers routing', async () => {
      vi.mocked(takeApproverAction).mockResolvedValue(breach);
      render(<NextActionCard {...props('APPROVER', 'PENDING_APPROVAL')} />);
      expect(screen.queryByRole('button', { name: /Route to committee/ })).toBeNull();
      await userEvent.click(screen.getByRole('button', { name: 'Approve' }));
      await userEvent.click(await screen.findByRole('button', { name: 'Confirm approval' }));
      const alert = await screen.findByRole('alert');
      expect(alert.textContent).toContain('no grade');
      expect(screen.getByRole('button', { name: /Route to committee/ })).toBeTruthy();
    });

    it('does not offer routing for a refusal a committee cannot fix', async () => {
      vi.mocked(takeApproverAction).mockResolvedValue({ ok: false, problem: { status: 403, type: '/problems/maker-checker' } });
      render(<NextActionCard {...props('APPROVER', 'PENDING_APPROVAL')} />);
      await userEvent.click(screen.getByRole('button', { name: 'Approve' }));
      await userEvent.click(await screen.findByRole('button', { name: 'Confirm approval' }));
      await screen.findByRole('alert');
      expect(screen.queryByRole('button', { name: /Route to committee/ })).toBeNull();
    });

    it('routes with a note', async () => {
      vi.mocked(takeApproverAction).mockResolvedValue(breach);
      render(<NextActionCard {...props('APPROVER', 'PENDING_APPROVAL')} />);
      await userEvent.click(screen.getByRole('button', { name: 'Approve' }));
      await userEvent.click(await screen.findByRole('button', { name: 'Confirm approval' }));
      await userEvent.click(await screen.findByRole('button', { name: /Route to committee/ }));
      const dialog = await screen.findByRole('dialog');
      const submit = Array.from(dialog.querySelectorAll('button')).find((b) => b.textContent === 'Route to committee') as HTMLButtonElement;
      expect(submit.disabled).toBe(true); // the note is required
      await userEvent.type(screen.getByLabelText('Note for the committee'), 'No bureau score; needs committee');
      await userEvent.click(submit);
      expect(routeToCommittee).toHaveBeenCalledWith('app1', 'No bureau score; needs committee');
    });

    it('Waiting case on the case page', () => {
      render(<NextActionCard {...props('APPROVER', 'PENDING_COMMITTEE')} committee={{ approvals: 1, quorum: 2 }} />);
      expect(screen.getByText('Credit committee: 1 of 2 approvals')).toBeTruthy();
      expect(screen.getByRole('link', { name: 'Open committee' }).getAttribute('href')).toBe('/committee?case=app1');
      expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull();
    });

    it('a loan officer sees the votes but no link to the screen', () => {
      render(<NextActionCard {...props('LOAN_OFFICER', 'PENDING_COMMITTEE')} committee={{ approvals: 0, quorum: 2 }} />);
      expect(screen.getByText('Credit committee: 0 of 2 approvals')).toBeTruthy();
      expect(screen.queryByRole('link', { name: 'Open committee' })).toBeNull();
      expect(screen.getByText(/No action for your role/)).toBeTruthy();
    });
  });
});

describe('NextActionCard: information request loop', () => {
  const OK = { ok: true as const };
  const REQUEST = {
    id: 'ir1', items: [{ label: 'Proof of income' }, { label: 'Valid ID' }], message: 'Please send both.',
    requestedBy: { id: 'o1', name: 'Paolo Tan' }, requestedAt: '2026-11-23T03:00:00.000Z',
  };
  const OFFICERS = [{ id: 'o1', name: 'Paolo Tan' }, { id: 'o2', name: 'Joel Reyes' }];
  const card = (role: Role, status: string, extra: object = {}) =>
    render(<TooltipProvider><NextActionCard {...props(role, status)} officers={OFFICERS} {...extra} /></TooltipProvider>);

  beforeEach(() => {
    for (const f of [refresh, sendInformationRequest, completeInformationRequest, withdrawApplication, reassignApplication]) f.mockReset();
    for (const f of [sendInformationRequest, completeInformationRequest, withdrawApplication, reassignApplication]) f.mockResolvedValue(OK);
  });
  afterEach(cleanup);

  it('Send without a message: one item is enough, the request is sent, the modal closes and the case refreshes', async () => {
    const user = userEvent.setup();
    card('LOAN_OFFICER', 'REFERRED');
    await user.click(screen.getByRole('button', { name: /Request information/ }));
    const send = await screen.findByRole('button', { name: 'Send request' });
    // Nothing picked and no message: nothing to send yet.
    expect((send as HTMLButtonElement).disabled).toBe(true);
    await user.click(screen.getByRole('checkbox', { name: 'Payslip (latest month)' }));
    expect((send as HTMLButtonElement).disabled).toBe(false);
    await user.click(send);
    await waitFor(() => expect(sendInformationRequest).toHaveBeenCalledTimes(1));
    // No message is sent, and the item carries a label only (no required flag).
    expect(sendInformationRequest).toHaveBeenCalledWith('app1', { items: [{ label: 'Payslip (latest month)' }], message: undefined });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(refresh).toHaveBeenCalled();
  });

  it('a message alone is enough to send', async () => {
    const user = userEvent.setup();
    card('LOAN_OFFICER', 'REFERRED');
    await user.click(screen.getByRole('button', { name: /Request information/ }));
    const send = (await screen.findByRole('button', { name: 'Send request' })) as HTMLButtonElement;
    await user.type(screen.getByLabelText(/Message to the borrower/), '  Please clarify your employer  ');
    expect(send.disabled).toBe(false);
    await user.click(send);
    await waitFor(() => expect(sendInformationRequest).toHaveBeenCalledWith('app1', { items: [], message: 'Please clarify your employer' }));
  });

  it('a refused request keeps the modal open and shows the reason', async () => {
    sendInformationRequest.mockResolvedValue({ ok: false, problem: { status: 409, title: 'Conflict', detail: 'An information request needs a REFERRED case.' } });
    const user = userEvent.setup();
    card('LOAN_OFFICER', 'REFERRED');
    await user.click(screen.getByRole('button', { name: /Request information/ }));
    await user.click(await screen.findByRole('checkbox', { name: 'Government ID' }));
    await user.click(screen.getByRole('button', { name: 'Send request' }));
    expect(await screen.findByText(/needs a REFERRED case/)).toBeTruthy();
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('Sent callout and compliance trigger: items and message, the button below, footer controls', () => {
    card('LOAN_OFFICER', 'INFO_REQUESTED', { openInformationRequest: REQUEST });
    const callout = screen.getByRole('status');
    expect(callout.textContent).toContain('Information request sent');
    expect(callout.textContent).toContain('Proof of income');
    expect(callout.textContent).toContain('Valid ID');
    expect(callout.textContent).toContain('Please send both.');
    expect(callout.textContent).toContain('by Paolo Tan');
    expect(screen.getByRole('button', { name: 'Borrower has complied' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Withdraw' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Reassign' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Recommend decision/ })).toBeNull();
  });

  it("Borrower's portal response: time and note show on the request card", () => {
    card('LOAN_OFFICER', 'INFO_REQUESTED', {
      openInformationRequest: { ...REQUEST, borrowerRespondedAt: '2026-11-24T05:30:00.000Z', borrowerNote: 'Statements attached' },
    });
    const resp = screen.getByTestId('borrower-response');
    expect(resp.textContent).toContain('Borrower responded');
    expect(resp.textContent).toContain('Nov 24, 2026');
    expect(resp.textContent).toContain('Statements attached');
  });

  it('No borrower response block until the borrower responds', () => {
    card('LOAN_OFFICER', 'INFO_REQUESTED', { openInformationRequest: REQUEST });
    expect(screen.queryByTestId('borrower-response')).toBeNull();
  });

  it('Borrower has complied: one press, no note, calls the API and refreshes', async () => {
    const user = userEvent.setup();
    card('LOAN_OFFICER', 'INFO_REQUESTED', { openInformationRequest: REQUEST });
    await user.click(screen.getByRole('button', { name: 'Borrower has complied' }));
    await waitFor(() => expect(completeInformationRequest).toHaveBeenCalledWith('app1'));
    expect(refresh).toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('Withdraw from the footer: confirm in a dialog, note optional', async () => {
    const user = userEvent.setup();
    card('LOAN_OFFICER', 'INFO_REQUESTED', { openInformationRequest: REQUEST });
    await user.click(screen.getByRole('button', { name: 'Withdraw' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog.textContent).toContain('This ends the whole application');
    expect(withdrawApplication).not.toHaveBeenCalled(); // opening the dialog changes nothing
    await user.click(screen.getByRole('button', { name: 'Withdraw application' }));
    await waitFor(() => expect(withdrawApplication).toHaveBeenCalledWith('app1', { note: undefined }));
    expect(refresh).toHaveBeenCalled();
  });

  it('Withdraw with a note sends the trimmed note', async () => {
    const user = userEvent.setup();
    card('LOAN_OFFICER', 'REFERRED');
    await user.click(screen.getByRole('button', { name: 'Withdraw' }));
    await user.type(await screen.findByLabelText(/Note \(optional\)/), '  Borrower chose another lender ');
    await user.click(screen.getByRole('button', { name: 'Withdraw application' }));
    await waitFor(() => expect(withdrawApplication).toHaveBeenCalledWith('app1', { note: 'Borrower chose another lender' }));
  });

  it('Cancel in the withdraw dialog does nothing', async () => {
    const user = userEvent.setup();
    card('LOAN_OFFICER', 'REFERRED');
    await user.click(screen.getByRole('button', { name: 'Withdraw' }));
    await user.click(await screen.findByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(withdrawApplication).not.toHaveBeenCalled();
  });

  it('Reassign from the footer: pick another loan officer, the current assignee is not offered', async () => {
    const user = userEvent.setup();
    card('LOAN_OFFICER', 'REFERRED', { assignedOfficer: { id: 'o1', name: 'Paolo Tan' } });
    expect(screen.getByText('Paolo Tan', { selector: 'span' })).toBeTruthy(); // "Assigned to Paolo Tan"
    await user.click(screen.getByRole('button', { name: 'Reassign' }));
    const confirm = (await screen.findByRole('button', { name: 'Reassign case' })) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    await user.click(screen.getByRole('combobox', { name: 'Loan officer' }));
    expect(screen.queryByRole('option', { name: 'Paolo Tan' })).toBeNull();
    await user.click(await screen.findByRole('option', { name: 'Joel Reyes' }));
    expect(confirm.disabled).toBe(false);
    await user.click(confirm);
    await waitFor(() => expect(reassignApplication).toHaveBeenCalledWith('app1', 'o2'));
    expect(refresh).toHaveBeenCalled();
  });

  it('Reassign with no other officer says so', async () => {
    const user = userEvent.setup();
    card('LOAN_OFFICER', 'REFERRED', { officers: [{ id: 'o1', name: 'Paolo Tan' }], assignedOfficer: { id: 'o1', name: 'Paolo Tan' } });
    await user.click(screen.getByRole('button', { name: 'Reassign' }));
    expect(await screen.findByText('There is no other loan officer to assign.')).toBeTruthy();
  });

  it('Other roles see no officer footer: no complied, Withdraw or Reassign, and a loan officer acts next', () => {
    card('APPROVER', 'INFO_REQUESTED', { openInformationRequest: REQUEST });
    expect(screen.getByText(/No action for your role at this stage/)).toBeTruthy();
    expect(screen.getByText(/A loan officer acts next/)).toBeTruthy();
    for (const name of ['Borrower has complied', 'Withdraw', 'Reassign']) expect(screen.queryByRole('button', { name })).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('a withdrawn case says it is closed and has no controls', () => {
    card('LOAN_OFFICER', 'WITHDRAWN');
    expect(screen.getByText(/This case is closed/)).toBeTruthy();
    for (const name of ['Borrower has complied', 'Withdraw', 'Reassign']) expect(screen.queryByRole('button', { name })).toBeNull();
  });

  it('PENDING_CHECKER shows who created the booking and links to the booking screen', async () => {
    render(<NextActionCard {...props('LOAN_OPS_SUPERVISOR', 'PENDING_CHECKER')} bookingPreparedBy="Marco Bautista" bookingPreparedAt="2026-11-30T01:00:00.000Z" bookingRequest={{ status: 'PENDING', lastError: null } as never} />);
    const box = screen.getByTestId('booking-prepared');
    expect(box.textContent).toContain('Marco Bautista already created the booking');
    expect(box.textContent).toContain('checks it and disburses');
    expect(screen.getByRole('link', { name: 'Go to booking' }).getAttribute('href')).toBe('/booking?case=app1');
    expect((await screen.findByTestId('booking-key')).textContent).toMatch(/Idempotency key: [0-9a-f-]{36}/);
  });

  it('PENDING_CHECKER has no booking link for roles outside booking', () => {
    render(<NextActionCard {...props('APPROVER', 'PENDING_CHECKER')} />);
    expect(screen.getByTestId('booking-prepared')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Go to booking' })).toBeNull();
  });
});
