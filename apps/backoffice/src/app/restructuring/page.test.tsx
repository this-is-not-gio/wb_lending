import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { RestructureStatus, RestructureView } from '@/lib/types';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('@/app/actions', () => ({ approveRestructure: vi.fn(), retryRestructureBooking: vi.fn(), rejectRestructure: vi.fn() }));

const make = (id: string, name: string, status: RestructureStatus): RestructureView => ({
  id, loanAccountId: `l-${id}`, accountNumber: `LN-${id}`, borrowerName: name, source: 'COLLECTOR', reason: 'r', status,
  tenorMonths: 12, holiday: false, outstandingPrincipalCentavos: 1200000, preview: null, proposedByName: 'Jun Ramos',
  proposedAt: '2026-11-29T02:00:00.000Z', approvedByName: null, approvedAt: null, bookedAt: null, rejectedByName: null,
  rejectedReason: null, rejectedAt: null, createdAt: '2026-11-29T01:00:00.000Z',
});
const all = [
  make('1', 'Teresa Villanueva', 'PROPOSED'),
  make('2', 'Edwin Salazar', 'REQUESTED'),
  make('3', 'Lorna Medina', 'APPROVED'),
  make('4', 'Arnel Pascual', 'BOOKED'),
  make('5', 'Old Request', 'REJECTED'),
];
let failure: unknown = null;
vi.mock('@/lib/api', () => ({ getRestructures: async () => { if (failure) throw failure; return all; } }));

import RestructuringPage from './page';

describe('RestructuringPage (approver tab)', () => {
  it('lists PROPOSED and APPROVED requests only, with Approve on the first and Retry booking on the second', async () => {
    const html = renderToStaticMarkup(await RestructuringPage());
    expect(html).toContain('Teresa Villanueva');
    expect(html).toContain('Lorna Medina');
    for (const hidden of ['Edwin Salazar', 'Arnel Pascual', 'Old Request']) expect(html).not.toContain(hidden);
    expect(html.match(/data-testid="restructure-row"/g)).toHaveLength(2);
    expect(html).toContain('>Approve<');
    expect(html).toContain('>Retry booking<');
    expect(html).toContain('2 requests');
  });

  it('shows the notice when Collections is off', async () => {
    failure = Object.assign(new Error('off'), { problem: { status: 404, type: '/problems/module-disabled' } });
    try {
      expect(renderToStaticMarkup(await RestructuringPage())).toContain('This module is turned off.');
    } finally {
      failure = null;
    }
  });
});
