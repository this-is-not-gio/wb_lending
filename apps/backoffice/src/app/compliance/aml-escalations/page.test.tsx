import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AmlEscalationRow } from '@/lib/types';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

const state: { rows: AmlEscalationRow[] | 'FORBIDDEN' } = { rows: [] };

vi.mock('@/lib/api', () => {
  class ApiError extends Error {
    constructor(public problem: { status: number }) {
      super('refused');
    }
  }
  return {
    ApiError,
    getAmlEscalations: async () => {
      if (state.rows === 'FORBIDDEN') throw new ApiError({ status: 403 });
      return state.rows;
    },
  };
});

import AmlEscalationsPage from './page';

const row: AmlEscalationRow = {
  id: 'e1', applicationId: 'app-1', reference: 'APP-00001', applicantName: 'Carlos Mendoza', amountCentavos: 5_000_000,
  screening: { status: 'OK', match: true }, reasonCodes: ['KO_SANCTIONS'], escalatedAt: '2026-11-30T01:00:00.000Z',
};

const render = async () => renderToStaticMarkup(await AmlEscalationsPage());

describe('AML escalations page', () => {
  beforeEach(() => {
    state.rows = [row];
  });

  it('Diane opens a case from the list: each row links to its case and offers no action', async () => {
    const html = await render();
    expect(html).toContain('Carlos Mendoza');
    expect(html).toContain('APP-00001');
    expect(html).toContain('₱50,000.00');
    expect(html).toContain('Sanctions match');
    expect(html).toContain('Sanctions match');
    expect(html).toContain('href="/cases/app-1"');
    expect(html).not.toMatch(/<button|<form/);
  });

  it('shows an empty state', async () => {
    state.rows = [];
    expect(await render()).toContain('No AML escalations');
  });

  it('explains a refusal for a role other than Compliance', async () => {
    state.rows = 'FORBIDDEN';
    expect(await render()).toContain('Not available for your role');
  });
});
