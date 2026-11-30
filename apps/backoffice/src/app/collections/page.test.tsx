import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { CollectionsQueueRow, CollectionsSummary } from '@/lib/types';

const summary: CollectionsSummary = {
  businessDate: '2026-11-29',
  buckets: [
    { bucket: '1-30', count: 1, overdueCentavos: 1100000 },
    { bucket: '31-60', count: 1, overdueCentavos: 2200000 },
    { bucket: '61-90', count: 1, overdueCentavos: 3300000 },
    { bucket: '90+', count: 1, overdueCentavos: 4400000 },
  ],
  totalCount: 4,
  totalOverdueCentavos: 11000000,
};
const rows: CollectionsQueueRow[] = [
  {
    loanAccountId: 'l1', accountNumber: 'LN-90001', borrowerName: 'Teresa Villanueva', dpd: 34, bucket: '31-60',
    overdueCentavos: 2200000, outstandingPrincipalCentavos: 10000000, nextAction: 'Call and request promise to pay',
    latestActivity: { occurredAt: '2026-11-28T01:00:00.000Z', channel: 'SMS', summary: 'SMS reminder sent', automated: true },
  },
];
vi.mock('@/lib/api', () => ({ getCollectionsSummary: async () => summary, getCollectionsQueue: async () => rows }));

import CollectionsPage from './page';

describe('CollectionsPage', () => {
  it("shows four bucket cards and Teresa Villanueva's row at 34 DPD in 31-60", async () => {
    const html = renderToStaticMarkup(await CollectionsPage());
    expect(html.match(/data-slot="bucket-card"/g)).toHaveLength(4);
    const row = html.slice(html.indexOf('data-testid="collections-row"'));
    expect(row).toContain('Teresa Villanueva');
    expect(row).toMatch(/>34</);
    expect(row).toContain('>31-60<');
    expect(row).toContain('₱22,000.00');
    expect(row).toContain('SMS reminder sent · Automated');
  });

  it("links Teresa Villanueva's row to her loan collection page", async () => {
    const html = renderToStaticMarkup(await CollectionsPage());
    expect(html).toMatch(/<a [^>]*href="\/collections\/l1"[^>]*>Teresa Villanueva<\/a>/);
  });
});
