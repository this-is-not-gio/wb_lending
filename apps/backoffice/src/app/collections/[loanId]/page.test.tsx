import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CollectionAccountView, RestructureView } from '@/lib/types';

vi.mock('@/app/actions', () => ({ logContact: vi.fn(), recordPromise: vi.fn(), proposeRestructure: vi.fn(), createRestructure: vi.fn(), recommendWriteOff: vi.fn() }));

const request: RestructureView = {
  id: 'r1', loanAccountId: 'l1', accountNumber: 'LN-90002', borrowerName: 'Edwin Salazar', source: 'BORROWER',
  reason: 'Reduced working hours', status: 'REQUESTED', tenorMonths: null, holiday: null, outstandingPrincipalCentavos: null, preview: null,
  proposedByName: null, proposedAt: null, approvedByName: null, approvedAt: null, bookedAt: null,
  rejectedByName: null, rejectedReason: null, rejectedAt: null, createdAt: '2026-11-29T01:00:00.000Z',
};

const base: CollectionAccountView = {
  loanAccountId: 'l1', accountNumber: 'LN-90002', borrowerName: 'Edwin Salazar', dpd: 12, bucket: '1-30',
  overdueCentavos: 500000, outstandingPrincipalCentavos: 5000000, principalCentavos: 6000000, maskedPhone: '0997 •••• 615', nextAction: 'Call borrower',
  installments: [
    { number: 1, dueDate: '2026-10-17', totalCentavos: 500000, paidCentavos: 500000 },
    { number: 2, dueDate: '2026-11-17', totalCentavos: 500000, paidCentavos: 0 },
  ],
  history: [
    { id: '3', occurredAt: '2026-11-29T03:00:00.000Z', channel: 'CALL', outcome: 'NO_ANSWER', summary: 'Call · No answer', automated: false, actorName: 'Jun Ramos' },
    { id: '1', occurredAt: '2026-11-28T01:00:00.000Z', channel: 'SMS', outcome: 'SMS_SENT', summary: 'SMS reminder sent', automated: true, actorName: null },
  ],
  contactRules: {
    allowedNow: false, blockedReason: 'CONTACT_LIMIT', contactsToday: 3, dailyLimit: 3,
    window: { start: '08:00', end: '20:00', timeZone: 'Asia/Manila' },
  },
  promises: [],
  restructure: null,
  writeOff: null,
};
let view = base;
vi.mock('@/lib/api', () => ({ getCollectionAccount: async () => view }));

import CollectionAccountPage from './page';

// The button's Tailwind classes contain "disabled:", so match the attribute itself.
const disabledButton = (label: string) => new RegExp(String.raw`<button[^>]*\s+disabled=""[^>]*>(?:<svg(?:(?!</svg>).)*</svg>)?${label}</button>`);
const DISABLED_BUTTON = disabledButton('Log call');
const WRITE_OFF_BUTTON = /Recommend write-off<\/button>/;
const render = async () => renderToStaticMarkup(await CollectionAccountPage({ params: Promise.resolve({ loanId: 'l1' }) }));

describe('CollectionAccountPage', () => {
  beforeEach(() => { view = base; });

  it('shows the summary and history with an Automated badge', async () => {
    const html = await render();
    expect(html).toContain('Edwin Salazar');
    expect(html).toContain('LN-90002');
    expect(html).toContain('₱5,000.00');
    expect(html).toContain('Read live from core banking');
    expect(html).toContain('₱60,000.00');
    expect(html).toContain('0997 •••• 615');
    expect(html).not.toContain('data-testid="schedule"');
    const history = html.slice(html.indexOf('data-testid="history"'));
    expect(history).toContain('Call · No answer');
    expect(history).toContain('Jun Ramos');
    expect(history.match(/Automated/g)).toHaveLength(1);
  });

  it('shows "Daily limit reached (3 of 3)" in the policy card and disables Log call and Send SMS reminder', async () => {
    const html = await render();
    expect(html).toContain('Daily limit reached (3 of 3)');
    expect(html).toMatch(DISABLED_BUTTON);
    expect(html).toMatch(disabledButton('Send SMS reminder'));
    expect(html).toContain('Fair collection policy');
  });

  it('shows a callout in the Contact card when a contact is outside the fair collection policy', async () => {
    const html = await render();
    const contact = html.slice(html.indexOf('data-slot="contact-actions"'), html.indexOf('Fair collection policy'));
    expect(contact).toContain('data-testid="contact-blocked-callout"');
    expect(contact).toContain('Contact not possible now.');
    expect(contact).toContain('Daily limit reached (3 of 3)');
  });

  it('shows no blocked callout when a contact is allowed', async () => {
    view = { ...base, contactRules: { ...base.contactRules, allowedNow: true, blockedReason: null, contactsToday: 1 } };
    expect(await render()).not.toContain('contact-blocked-callout');
  });

  it('offers Record promise to pay when there is no OPEN promise', async () => {
    const html = await render();
    expect(html).toContain('Record promise to pay');
    expect(html).not.toMatch(disabledButton('Record promise to pay'));
  });

  it('shows the latest promise as Open and disables Record promise to pay while it is OPEN', async () => {
    view = {
      ...base,
      promises: [{ id: 'p1', amountCentavos: 500000, payBy: '2026-12-06', status: 'OPEN', recordedAt: '2026-11-29T02:00:00.000Z', recordedByName: 'Jun Ramos' }],
    };
    const html = await render();
    expect(html).not.toContain('data-testid="promises"');
    expect(html).toContain('Promise to pay ₱5,000.00 by 6 Dec');
    expect(html).toMatch(disabledButton('Record promise to pay'));
  });

  it('logs a promise in the contact history and shows the callout while it is open', async () => {
    view = {
      ...base,
      promises: [{ id: 'p1', amountCentavos: 1451300, payBy: '2026-11-28', status: 'OPEN', recordedAt: '2026-11-29T04:00:00.000Z', recordedByName: 'Jun Ramos' }],
    };
    const html = await render();
    const history = html.slice(html.indexOf('data-testid="history"'));
    expect(history).toContain('Promise to pay ₱14,513.00 by 28 Nov');
    expect(history.indexOf('Promise to pay')).toBeLessThan(history.indexOf('Call · No answer'));
    expect(html).toContain('data-testid="promise-callout"');
    expect(html).toContain('A missed promise escalates the case automatically.');
  });

  it('shows the days past due as a badge and no Write-off button in the Contact card', async () => {
    const html = await render();
    expect(html).toMatch(/data-testid="dpd-badge"[^>]*>12 days past due</);
    const contact = html.slice(html.indexOf('data-slot="contact-actions"'), html.indexOf('Fair collection policy'));
    expect(contact).not.toContain('Write-off');
  });

  it('shows no promise callout without an open promise', async () => {
    expect(await render()).not.toContain('data-testid="promise-callout"');
  });

  it('enables Record promise to pay again when the latest promise is BROKEN', async () => {
    view = {
      ...base,
      promises: [{ id: 'p1', amountCentavos: 500000, payBy: '2026-11-26', status: 'BROKEN', recordedAt: '2026-11-19T02:00:00.000Z', recordedByName: 'Jun Ramos' }],
    };
    const html = await render();
    expect(html).toContain('Promise to pay ₱5,000.00 by 26 Nov');
    expect(html).not.toMatch(disabledButton('Record promise to pay'));
  });

  it('hides the Restructuring card when there is no restructure request', async () => {
    const html = await render();
    expect(html).not.toContain('data-slot="restructure-panel"');
    expect(html).not.toContain('Propose new terms');
  });

  it('proposes terms on a REQUESTED borrower request, without asking for a reason again', async () => {
    view = { ...base, restructure: request };
    const card = (await render()).split('data-slot="restructure-panel"')[1];
    expect(card).toContain('Borrower request');
    expect(card).toContain('Reduced working hours');
    expect(card).toContain('>Requested<');
    expect(card).toContain('Propose new terms');
  });

  it('shows a PROPOSED request with its preview and total and hides the form', async () => {
    view = {
      ...base,
      restructure: {
        ...request, status: 'PROPOSED', tenorMonths: 2, holiday: false, outstandingPrincipalCentavos: 1000001, proposedByName: 'Jun Ramos',
        preview: [
          { number: 3, dueDate: '2026-12-29', principalCentavos: 500000, interestCentavos: 0, totalCentavos: 500000 },
          { number: 4, dueDate: '2027-01-29', principalCentavos: 500001, interestCentavos: 0, totalCentavos: 500001 },
        ],
      },
    };
    const card = (await render()).split('data-slot="restructure-panel"')[1];
    expect(card).toContain('>Proposed<');
    expect(card).toContain('proposed by Jun Ramos');
    const preview = card.slice(card.indexOf('data-testid="restructure-preview"'));
    expect(preview).toContain('2026-12-29');
    expect(preview).toContain('₱5,000.01');
    expect(preview).toContain('₱10,000.01');
    expect(card).not.toContain('Propose new terms');
  });

  it('says an APPROVED request is not yet booked and hides the form', async () => {
    view = { ...base, restructure: { ...request, status: 'APPROVED', tenorMonths: 12, holiday: false } };
    const card = (await render()).split('data-slot="restructure-panel"')[1];
    expect(card).toContain('Approved, not yet booked in core banking.');
    expect(card).not.toContain('Propose new terms');
  });

  it('hides the form on a booked, current loan', async () => {
    view = { ...base, dpd: 0, bucket: null, overdueCentavos: 0, restructure: { ...request, status: 'BOOKED', tenorMonths: 12, holiday: false } };
    const card = (await render()).split('data-slot="restructure-panel"')[1];
    expect(card).toContain('>Booked<');
    expect(card).not.toContain('Propose new terms');
  });

  it('shows the rejection reason and lets a new request be started', async () => {
    view = { ...base, restructure: { ...request, status: 'REJECTED', rejectedReason: 'Income not verified', rejectedByName: 'Rina Aquino' } };
    const card = (await render()).split('data-slot="restructure-panel"')[1];
    expect(card).toContain('Rejected: Income not verified');
    expect(card).toContain('Propose new terms');
  });

  it('takes n from contactsToday', async () => {
    view = { ...base, contactRules: { ...base.contactRules, contactsToday: 4 } };
    expect(await render()).toContain('Daily limit reached (4 of 3)');
  });

  it('enables the button and shows no reason when a contact is allowed', async () => {
    view = { ...base, contactRules: { ...base.contactRules, allowedNow: true, blockedReason: null, contactsToday: 1 } };
    const html = await render();
    expect(html).not.toContain('Daily limit reached');
    expect(html).toContain('A contact is allowed now.');
    expect(html).not.toMatch(DISABLED_BUTTON);
  });

  it('explains hours and current-loan blocks in plain language', async () => {
    view = { ...base, contactRules: { ...base.contactRules, blockedReason: 'CONTACT_HOURS' } };
    expect(await render()).toContain('Outside contact hours (8:00 AM–8:00 PM Manila)');
    view = { ...base, dpd: 0, bucket: null, nextAction: null, contactRules: { ...base.contactRules, blockedReason: 'NOT_DELINQUENT' } };
    expect(await render()).toContain('Loan is current');
  });

  it('shows Recommend write-off at 120 DPD but not at 119 or while a request is live', async () => {
    view = { ...base, dpd: 119, bucket: '90+' };
    expect(await render()).not.toMatch(WRITE_OFF_BUTTON);
    view = { ...base, dpd: 120, bucket: '90+' };
    expect(await render()).toMatch(WRITE_OFF_BUTTON);
    view = {
      ...base, dpd: 128, bucket: '90+',
      writeOff: {
        id: 'w1', loanAccountId: 'l1', accountNumber: 'LN-90002', borrowerName: 'Edwin Salazar', reason: 'No contact', status: 'WRITTEN_OFF',
        amountCentavos: 5000000, recommendedByName: 'Jun Ramos', recommendedAt: '2026-11-29T01:00:00.000Z', approvedByName: 'Rina Aquino',
        approvedAt: '2026-11-29T02:00:00.000Z', rejectedByName: null, rejectedReason: null, rejectedAt: null, recoveries: [],
        recoveredCentavos: 1500000, remainingCentavos: 3500000,
      },
    };
    const html = await render();
    expect(html).not.toMatch(WRITE_OFF_BUTTON);
    expect(html).toContain('Written off');
    expect(html).toContain('₱35,000.00');
  });
});
