import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CollectionAccountView } from '@/lib/types';

vi.mock('@/app/actions', () => ({ logContact: vi.fn(), recordPromise: vi.fn() }));

const base: CollectionAccountView = {
  loanAccountId: 'l1', accountNumber: 'LN-90002', borrowerName: 'Edwin Salazar', dpd: 12, bucket: '1-30',
  overdueCentavos: 500000, outstandingPrincipalCentavos: 5000000, nextAction: 'Call borrower',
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
};
let view = base;
vi.mock('@/lib/api', () => ({ getCollectionAccount: async () => view }));

import CollectionAccountPage from './page';

// The button's Tailwind classes contain "disabled:", so match the attribute itself.
const DISABLED_BUTTON = /<button[^>]*\sdisabled=""[^>]*>Log contact<\/button>/;
const render = async () => renderToStaticMarkup(await CollectionAccountPage({ params: Promise.resolve({ loanId: 'l1' }) }));

describe('CollectionAccountPage', () => {
  beforeEach(() => { view = base; });

  it('shows the summary, schedule and history with an Automated badge', async () => {
    const html = await render();
    expect(html).toContain('Edwin Salazar');
    expect(html).toContain('LN-90002');
    expect(html).toContain('₱5,000.00');
    expect(html.match(/<tr>/g)?.length).toBe(3); // header row plus two installment rows
    const history = html.slice(html.indexOf('data-testid="history"'));
    expect(history).toContain('Call · No answer');
    expect(history).toContain('Jun Ramos');
    expect(history.match(/Automated/g)).toHaveLength(1);
  });

  it('shows "Daily limit reached (3 of 3)" in the rules panel and disables the Log contact button', async () => {
    const html = await render();
    expect(html).toContain('Daily limit reached (3 of 3)');
    expect(html).toMatch(DISABLED_BUTTON);
  });

  it('shows the Record promise form when there is no OPEN promise', async () => {
    const html = await render();
    expect(html).toContain('Promise to pay');
    expect(html).toContain('No promises yet.');
    expect(html).toContain('Record promise');
  });

  it('shows the latest promise as Open and renders no Record promise form while it is OPEN', async () => {
    view = {
      ...base,
      promises: [{ id: 'p1', amountCentavos: 500000, payBy: '2026-12-06', status: 'OPEN', recordedAt: '2026-11-29T02:00:00.000Z', recordedByName: 'Jun Ramos' }],
    };
    const html = await render();
    const panel = html.slice(html.indexOf('data-testid="promises"'));
    expect(panel).toContain('₱5,000.00 by 2026-12-06');
    expect(panel).toContain('>Open<');
    expect(html).not.toContain('Record promise');
  });

  it('shows the form again when the latest promise is BROKEN', async () => {
    view = {
      ...base,
      promises: [{ id: 'p1', amountCentavos: 500000, payBy: '2026-11-26', status: 'BROKEN', recordedAt: '2026-11-19T02:00:00.000Z', recordedByName: 'Jun Ramos' }],
    };
    const html = await render();
    expect(html).toContain('>Broken<');
    expect(html).toContain('Record promise');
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
});
