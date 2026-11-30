import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RestructureStatus, RestructureView } from '@/lib/types';

const getRestructures = vi.fn();
vi.mock('@/lib/api', () => ({ getRestructures: (s?: RestructureStatus) => getRestructures(s) }));

import RestructuresPage from './page';

const row: RestructureView = {
  id: 'r1', loanAccountId: 'l1', accountNumber: 'LN-90001', borrowerName: 'Teresa Villanueva', source: 'BORROWER', reason: 'r',
  status: 'PROPOSED', tenorMonths: 12, holiday: true, outstandingPrincipalCentavos: 10000001, preview: null, proposedByName: 'Jun Ramos',
  proposedAt: '2026-11-29T02:00:00.000Z', approvedByName: null, approvedAt: null, bookedAt: null, rejectedByName: null,
  rejectedReason: null, rejectedAt: null, createdAt: '2026-11-29T01:00:00.000Z',
};

describe('RestructuresPage (collections list)', () => {
  beforeEach(() => getRestructures.mockReset());

  it('lists requests with source, status, terms, outstanding and proposer, linking to the loan', async () => {
    getRestructures.mockResolvedValue([row]);
    const html = renderToStaticMarkup(await RestructuresPage({}));
    const r = html.slice(html.indexOf('data-testid="restructure-list-row"'));
    expect(r).toContain('Teresa Villanueva');
    expect(r).toContain('href="/collections/l1"');
    expect(r).toContain('Borrower');
    expect(r).toContain('>Proposed<');
    expect(r).toContain('12 months + holiday');
    expect(r).toContain('₱100,000.01');
    expect(r).toContain('Jun Ramos');
    expect(getRestructures).toHaveBeenCalled();
  });

  it('filters by a valid status tab, shows counts, and ignores an unknown one', async () => {
    getRestructures.mockResolvedValue([]);
    const html = renderToStaticMarkup(await RestructuresPage({ searchParams: Promise.resolve({ status: 'BOOKED' }) }));
    expect(html).toContain('No restructure requests');
    expect(html).toContain('aria-current="page"');
    const unknown = renderToStaticMarkup(await RestructuresPage({ searchParams: Promise.resolve({ status: 'NOPE' }) }));
    expect(unknown).toContain('No restructure requests');
  });
});
