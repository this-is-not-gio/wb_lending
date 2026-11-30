import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { STATUSES } from './config';
import { kpis, parseTab, queueDescription, queueTabs, QUEUE_ROLE, slaLabel } from './queues';
import type { ApplicationSummary, Role, SlaState } from './types';

let n = 0;
function row(status: string, slaState: SlaState | null = null, extra: Partial<ApplicationSummary> = {}): ApplicationSummary {
  n += 1;
  return {
    id: `id-${n}`,
    reference: `APP-${n}`,
    status,
    amount: 10000000,
    tenorMonths: 12,
    purpose: 'x',
    createdById: 'u',
    createdAt: '2026-12-01T00:00:00.000Z',
    applicant: { id: 'a', fullName: 'Test Person' },
    product: { id: 'p', code: 'PL', name: 'Personal loan' },
    grade: null,
    reason: null,
    owner: null,
    officer: null,
    stageEnteredAt: '2026-12-01T00:00:00.000Z',
    slaDueAt: null,
    slaMinutesLeft: null,
    slaState,
    ...extra,
  };
}

const ALL = STATUSES.map((s) => row(s));

describe('QUEUE_ROLE', () => {
  it('covers exactly the open statuses in STATUSES', () => {
    const open = STATUSES.filter((s) => s !== 'DECLINED' && s !== 'DISBURSED' && s !== 'WITHDRAWN' && s !== 'OFFER_DECLINED');
    expect(Object.keys(QUEUE_ROLE).sort()).toEqual([...open].sort());
  });

  it('is pinned to the API SLA policy table', () => {
    const src = readFileSync(path.resolve(__dirname, '../../../../packages/base/src/application/sla.ts'), 'utf8');
    const api = Object.fromEntries(
      // `hours: null` is a status with an owner queue but no SLA clock (INFO_REQUESTED).
      [...src.matchAll(/\[ApplicationStatus\.(\w+)\]: \{ hours: (?:\d+|null), owner: '[^']+', role: Role\.(\w+) \}/g)].map((m) => [m[1], m[2]]),
    );
    expect(Object.keys(api).length).toBe(10);
    expect(QUEUE_ROLE).toEqual(api);
  });
});

describe('queueTabs', () => {
  const statuses = (rows: ApplicationSummary[]) => rows.map((r) => r.status).sort();

  it.each<[Role, string[]]>([
    ['LOAN_OFFICER', ['INFO_REQUESTED', 'REFERRED', 'SUBMITTED']],
    ['APPROVER', ['APPROVED', 'PENDING_APPROVAL', 'PENDING_COMMITTEE']],
    ['LOAN_OPS', ['SIGNED']],
    ['LOAN_OPS_SUPERVISOR', ['PENDING_CHECKER']],
  ])('My queue for %s', (role, expected) => {
    expect(statuses(queueTabs(ALL, role).mine)).toEqual(expected);
  });

  it('partitions into open, closed and all', () => {
    const t = queueTabs(ALL, 'LOAN_OFFICER');
    expect(statuses(t.open)).toEqual(['APPROVED', 'INFO_REQUESTED', 'OFFER_ACCEPTED', 'OFFER_SENT', 'PENDING_APPROVAL', 'PENDING_CHECKER', 'PENDING_COMMITTEE', 'REFERRED', 'SIGNED', 'SUBMITTED']);
    expect(statuses(t.closed)).toEqual(['DECLINED', 'DISBURSED', 'OFFER_DECLINED', 'WITHDRAWN']);
    expect(t.all).toHaveLength(ALL.length);
    expect(t.open.length + t.closed.length).toBe(t.all.length);
  });

  it('Officer sees waiting cases: an INFO_REQUESTED case is in My queue; a WITHDRAWN case is in no My queue', () => {
    for (const role of ['LOAN_OFFICER', 'APPROVER', 'LOAN_OPS', 'LOAN_OPS_SUPERVISOR'] as Role[]) {
      expect(queueTabs([row('WITHDRAWN')], role).mine).toHaveLength(0);
    }
    expect(queueTabs([row('INFO_REQUESTED')], 'LOAN_OFFICER').mine).toHaveLength(1);
    expect(queueTabs([row('INFO_REQUESTED')], 'APPROVER').mine).toHaveLength(0);
  });

  it('treats an unknown status as closed', () => {
    const t = queueTabs([row('SOMETHING_NEW'), row('toString')], 'LOAN_OFFICER');
    expect(t.closed).toHaveLength(2);
    expect(t.open).toHaveLength(0);
  });
});

describe('credit committee queue', () => {
  it('Committee case in the approver queue', () => {
    const waiting = row('PENDING_COMMITTEE', 'ON_TRACK', { owner: 'Credit committee', slaMinutesLeft: 38 * 60 });
    const lists = queueTabs([waiting, row('REFERRED')], 'APPROVER');
    expect(lists.mine).toEqual([waiting]);
    expect(queueTabs([waiting], 'LOAN_OFFICER').mine).toEqual([]);
    expect(slaLabel(waiting.slaMinutesLeft, waiting.slaState)).toEqual({ text: '38h left', tone: 'ok' });
  });
});

describe('kpis', () => {
  it('counts breached including way past, due soon, way past and total', () => {
    const rows = [
      row('REFERRED', 'ON_TRACK'),
      row('REFERRED', 'DUE_SOON'),
      row('REFERRED', 'DUE_SOON'),
      row('REFERRED', 'BREACHED'),
      row('REFERRED', 'WAY_PAST'),
      row('DECLINED'),
    ];
    expect(kpis(rows)).toEqual({ breached: 2, dueSoon: 2, wayPast: 1, total: 6 });
  });

  it('is all zero for no rows', () => {
    expect(kpis([])).toEqual({ breached: 0, dueSoon: 0, wayPast: 0, total: 0 });
  });
});

describe('slaLabel', () => {
  it.each<[number | null, SlaState | null, string, string]>([
    [300, 'ON_TRACK', '5h left', 'ok'],
    [121, 'ON_TRACK', '2h left', 'ok'],
    [120, 'DUE_SOON', '2h left', 'warn'],
    [45, 'DUE_SOON', '45m left', 'warn'],
    [0, 'DUE_SOON', '0m left', 'warn'],
    [-30, 'BREACHED', '30m over', 'bad'],
    [-60, 'BREACHED', '1h over', 'bad'],
    [-61, 'BREACHED', '2h over', 'bad'],
    [-1200, 'WAY_PAST', '20h over', 'critical'],
    [null, null, '—', 'none'],
  ])('%s minutes, %s -> %s (%s)', (minutes, state, text, tone) => {
    expect(slaLabel(minutes, state)).toEqual({ text, tone });
  });
});

describe('parseTab', () => {
  it('defaults to mine when absent or invalid', () => {
    expect(parseTab(undefined)).toBe('mine');
    expect(parseTab('nope')).toBe('mine');
    expect(parseTab('')).toBe('mine');
  });
  it('accepts the four tabs, and the first of repeated values', () => {
    expect(['mine', 'open', 'closed', 'all'].map(parseTab)).toEqual(['mine', 'open', 'closed', 'all']);
    expect(parseTab(['closed', 'all'])).toBe('closed');
  });
});

describe('queueDescription', () => {
  it('has a description for every role', () => {
    for (const r of ['LOAN_OFFICER', 'APPROVER', 'LOAN_OPS', 'LOAN_OPS_SUPERVISOR'] as const) {
      expect(queueDescription(r).length).toBeGreaterThan(10);
    }
    expect(queueDescription('LOAN_OFFICER')).toContain('referred to you for a recommendation');
  });
});

describe('slaLabel with missing fields', () => {
  it('shows a dash, never NaN, when the API omits the SLA fields (undefined)', () => {
    expect(slaLabel(undefined as never, undefined as never)).toEqual({ text: '—', tone: 'none' });
    expect(slaLabel(NaN, 'BREACHED')).toEqual({ text: '—', tone: 'none' });
  });
});
