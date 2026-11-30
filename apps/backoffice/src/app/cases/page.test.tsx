import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ApplicationSummary, Role } from '@/lib/types';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

let role: Role = 'LOAN_OFFICER';
let apps: ApplicationSummary[] = [];
let awaiting: ApplicationSummary[] = [];
vi.mock('@/lib/api', () => ({
  getMe: async () => ({ id: 'u', name: 'Test', role }),
  listDrafts: async () => [],

  listApplications: async () => apps,
  listAwaitingScreening: async () => awaiting,
}));

import CasesPage from './page';

let n = 0;
function row(name: string, status: string, over: Partial<ApplicationSummary> = {}): ApplicationSummary {
  n += 1;
  return {
    id: `id-${n}`,
    reference: `APP-${String(n).padStart(5, '0')}`,
    status,
    amount: 10000000,
    tenorMonths: 12,
    purpose: 'x',
    createdById: 'u',
    createdAt: '2026-12-01T00:00:00.000Z',
    applicant: { id: `a-${n}`, fullName: name },
    product: { id: 'p', code: 'PL', name: 'Personal loan' },
    grade: 'B',
    reason: null,
    owner: 'Loan officers',
    officer: { name: 'Paolo Tan', role: 'LOAN_OFFICER' },
    stageEnteredAt: '2026-12-01T00:00:00.000Z',
    slaDueAt: '2026-12-01T08:00:00.000Z',
    slaMinutesLeft: 300,
    slaState: 'ON_TRACK',
    ...over,
  };
}

const NONE = { slaDueAt: null, slaMinutesLeft: null, slaState: null, owner: null, officer: null };

async function render(tab?: string | string[]) {
  return renderToStaticMarkup(await CasesPage({ searchParams: Promise.resolve(tab === undefined ? {} : { tab }) }));
}

/** Text of the four KPI values in card order. */
function kpiValues(html: string): string[] {
  return [...html.matchAll(/data-testid="kpi-value">(\d+)</g)].map((m) => m[1]!);
}

function tabCount(html: string, label: string): string {
  const m = html.match(new RegExp(`${label}<span[^>]*>(\\d+)</span>`));
  return m![1]!;
}

beforeEach(() => {
  role = 'LOAN_OFFICER';
  apps = [
    row('Joel Reyes', 'REFERRED', { slaState: 'ON_TRACK' }),
    row('Ana Villanueva', 'REFERRED', { slaState: 'BREACHED', slaMinutesLeft: -60 }),
    row('Ramon Cruz', 'REFERRED', { slaState: 'WAY_PAST', slaMinutesLeft: -720 }),
    row('Liza Fernandez', 'REFERRED', { slaState: 'DUE_SOON', slaMinutesLeft: 60 }),
    row('Rina Pending', 'PENDING_APPROVAL', { slaState: 'ON_TRACK', owner: 'Approvers' }),
    row('Maria Santos', 'APPROVED', { slaState: 'ON_TRACK', owner: 'Loan operations' }),
    row('Carlos Mendoza', 'DECLINED', NONE),
  ];
});

describe('Work queues page', () => {
  it('titles the page and describes the role', async () => {
    const html = await render();
    expect(html).toContain('Work queues');
    expect(html).toContain('Cases referred to you for a recommendation');
  });

  it('shows the four KPI values: breached includes way past, due soon, way past, total', async () => {
    const html = await render();
    expect(html).toContain('Breached SLA');
    expect(html).toContain('Due within 2 hours');
    expect(html).toContain('Way past SLA');
    expect(html).toContain('Total applications');
    expect(kpiValues(html)).toEqual(['2', '1', '1', '7']);
  });

  it('shows the tab counts for the signed-in role', async () => {
    const html = await render();
    expect(tabCount(html, 'My queue')).toBe('4');
    expect(tabCount(html, 'All open')).toBe('6');
    expect(tabCount(html, 'Closed')).toBe('1');
    expect(tabCount(html, 'All')).toBe('7');
  });

  it('links each tab to ?tab= and marks the active one', async () => {
    const html = await render('open');
    for (const t of ['mine', 'open', 'closed', 'all']) expect(html).toContain(`href="?tab=${t}"`);
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
    expect(html).toMatch(/aria-current="page"[^>]*>All open</);
  });

  it('defaults to My queue when the tab is absent or invalid', async () => {
    for (const tab of [undefined, 'bogus']) {
      const html = await render(tab);
      expect(html).toMatch(/aria-current="page"[^>]*>My queue</);
      expect(html).toContain('Joel Reyes');
      expect(html).not.toContain('Rina Pending');
      expect(html).not.toContain('Carlos Mendoza');
    }
  });

  it('selects which rows show by tab', async () => {
    const closed = await render('closed');
    expect(closed).toContain('Carlos Mendoza');
    expect(closed).not.toContain('Joel Reyes');
    const open = await render('open');
    expect(open).toContain('Rina Pending');
    expect(open).toContain('Maria Santos');
    expect(open).not.toContain('Carlos Mendoza');
    const all = await render('all');
    for (const name of ['Joel Reyes', 'Rina Pending', 'Maria Santos', 'Carlos Mendoza']) expect(all).toContain(name);
  });

  it('uses the role to fill My queue', async () => {
    role = 'APPROVER';
    const html = await render();
    expect(html).toContain('Rina Pending');
    // An approved case waits for the approver to send the offer.
    expect(html).toContain('Maria Santos');
    expect(html).not.toContain('Joel Reyes');
    expect(tabCount(html, 'My queue')).toBe('2');
  });

  it('keeps the column header order', async () => {
    const html = await render();
    const heads = [...html.matchAll(/<th[^>]*>([^<]+)<\/th>/g)].map((m) => m[1]);
    expect(heads).toEqual(['Applicant', 'Product', 'Amount', 'Status', 'Reason', 'Grade', 'SLA', 'Owner']);
  });

  it('shows "Queue is clear" instead of the table on an empty tab', async () => {
    apps = [row('Carlos Mendoza', 'DECLINED', NONE)];
    const html = await render('mine');
    expect(html).toContain('Queue is clear');
    expect(html).not.toContain('<table');
  });

  it('offers New application to officers only', async () => {
    expect(await render()).toContain('href="/cases/new"');
    role = 'APPROVER';
    expect(await render()).not.toContain('href="/cases/new"');
  });

  it('has no status filter any more', async () => {
    const html = await render();
    expect(html).not.toContain('Status filter');
    expect(html).not.toContain('<select');
  });
});

describe('Awaiting AML screening filter', () => {
  it('shows the chip with a count and filters the rows', async () => {
    role = 'LOAN_OFFICER';
    const held = row('Maria Santos', 'REFERRED');
    apps = [held, row('Joel Reyes', 'REFERRED')];
    awaiting = [held];
    const all = renderToStaticMarkup(await CasesPage({ searchParams: Promise.resolve({}) }));
    expect(all).toContain('Awaiting AML screening (1)');
    const filtered = renderToStaticMarkup(await CasesPage({ searchParams: Promise.resolve({ awaiting: 'aml-screening' }) }));
    expect(filtered).toContain('Maria Santos');
    expect(filtered).not.toContain('Joel Reyes');
    awaiting = [];
  });

  it('hides the chip when nothing is held', async () => {
    awaiting = [];
    apps = [row('Joel Reyes', 'REFERRED')];
    const html = renderToStaticMarkup(await CasesPage({ searchParams: Promise.resolve({}) }));
    expect(html).not.toContain('Awaiting AML screening');
  });
});
