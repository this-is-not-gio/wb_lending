import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AgendaRow, ApplicationDetail, CommitteeDetail, CommitteeMember, ReviewAction } from '@/lib/types';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
vi.mock('./actions', () => ({ castVote: vi.fn(), routeToCommittee: vi.fn() }));

const state: {
  me: { id: string; name: string; role: string };
  agenda: { waiting: AgendaRow[]; resolved: AgendaRow[] } | 'FORBIDDEN';
  detail: ApplicationDetail;
} = {} as never;

vi.mock('@/lib/api', () => {
  class ApiError extends Error {
    constructor(public problem: { status: number }) {
      super('refused');
    }
  }
  return {
    ApiError,
    getMe: async () => state.me,
    getCommitteeAgenda: async () => {
      if (state.agenda === 'FORBIDDEN') throw new ApiError({ status: 403 });
      return state.agenda;
    },
    getApplication: async () => state.detail,
  };
});

import CommitteePage from './page';

const JOSE = { id: 'jose', name: 'Jose Santos', role: 'APPROVER' };
const member = (id: string, name: string, over: Partial<CommitteeMember> = {}): CommitteeMember => ({
  id, name, vote: null, conditions: null, note: null, votedAt: null, ...over,
});
const MEMBERS = () => [member('rina', 'Rina Aquino'), member('jose', 'Jose Santos'), member('maria', 'Maria Villareal')];

const row = (over: Partial<AgendaRow> = {}): AgendaRow => ({
  applicationId: 'app1', reference: 'APP-00007', applicantName: 'Nina Castillo', amount: 10000000, tenorMonths: 24,
  score: null, grade: null, approvals: 0, voted: 0, quorum: 2, memberCount: 3, status: 'PENDING_COMMITTEE',
  routedAt: '2026-11-29T01:00:00.000Z', myVote: null, reason: 'NO_GRADE', reasonText: 'no score or grade', ...over,
});

const recommendation: ReviewAction = {
  id: 1, kind: 'RECOMMENDATION', action: 'APPROVE', actorId: 'paolo', actorName: 'Paolo Tan', reasonCode: 'RR_OTHER',
  note: 'Known customer; bureau unavailable', amountCentavos: 10000000, tenorMonths: 24, createdAt: '2026-11-29T00:30:00.000Z',
};

function detail(committee: Partial<CommitteeDetail> = {}, status = 'PENDING_COMMITTEE'): ApplicationDetail {
  return {
    application: {
      id: 'app1', reference: 'APP-00007', status, amount: 10000000, tenorMonths: 24, purpose: 'Equipment purchase', createdById: 'paolo',
      createdAt: '2026-11-29T00:00:00.000Z', applicant: { id: 'a', fullName: 'Nina Castillo' }, product: { id: 'p', code: 'PL', name: 'Personal loan' },
    },
    documents: [], bookingChecklist: { items: [], readyToPrepare: true }, assignedOfficer: null, openInformationRequest: null,
    applicant: { id: 'a', fullName: 'Nina Castillo', dateOfBirth: '1994-05-20' },
    product: {
      id: 'p', code: 'PL', name: 'Personal loan', minAmountCentavos: 2000000, maxAmountCentavos: 50000000, minTenorMonths: 6,
      maxTenorMonths: 36, autoApproveLimitCentavos: 30000000, configVersion: 'v6', requiredDocuments: [],
    },
    decision: {
      id: 'DR-APP-00007-01', outcome: 'REFER', score: null, grade: null, probabilityOfDefaultBp: null, ruleSetVersion: 'v1',
      scorecardVersion: 's1', productConfigVersion: 'v6', ruleResults: [], reasons: [{ code: 'REF_BUREAU_UNAVAILABLE', staff: 'Credit bureau unavailable.', borrower: 'b' }],
      triggers: ['REF_BUREAU_UNAVAILABLE'], dtiBasisPoints: null, inputSnapshot: { bureau: { status: 'UNAVAILABLE' } } as never, createdAt: '2026-11-29T00:00:00.000Z',
    },
    approvedTerms: null,
    committee: {
      routedBy: { id: 'rina', name: 'Rina Aquino' }, routedAt: '2026-11-29T01:00:00.000Z', reason: 'NO_GRADE',
      note: 'No bureau score; needs committee', quorum: 2, memberCount: 3, members: MEMBERS(), approvals: 0, resolution: null, ...committee,
    },
    reviewActions: [recommendation], bookingRequest: null, loanAccount: null, schedule: [], disbursement: null, history: [],
  };
}

async function render(search: { case?: string } = {}) {
  return renderToStaticMarkup(await CommitteePage({ searchParams: Promise.resolve(search) }));
}

beforeEach(() => {
  state.me = JOSE;
  state.agenda = { waiting: [row()], resolved: [] };
  state.detail = detail();
});

describe('Credit committee screen', () => {
  it('Member votes from the screen: pack, 0 of 3 voted and the three vote actions', async () => {
    const html = await render();
    expect(html).toContain('Credit committee');
    expect(html).toContain('Cases above individual authority. Members vote; the decision needs 2 approvals.');
    // Agenda row
    expect(html).toContain('Nina Castillo');
    expect(html).toContain('0 of 2');
    expect(html).toContain('No score');
    // Pack: request, repayment priced at grade E, no score text, trigger, recommendation, routing note
    expect(html).toContain('₱100,000.00 over 24 months');
    expect(html).toContain('(at grade E)');
    expect(html).toContain('No score: credit bureau unavailable');
    expect(html).toContain('Credit bureau unavailable.');
    expect(html).toContain('Known customer; bureau unavailable');
    expect(html).toMatch(/<a[^>]*href="\/cases\/app1"[^>]*>Open case<\/a>/);
    expect(html).toMatch(/data-testid="pack-recommended-terms"[^>]*>.*₱100,000.00.*over.*24.*months/);
    expect(html).toContain('No bureau score; needs committee');
    // Votes card
    expect(html).toContain('0 of 3 voted · 0 approvals · quorum 2');
    expect(html).toMatch(/>Approve<\/button>/);
    expect(html).toMatch(/>Approve with conditions<\/button>/);
    expect(html).toMatch(/>Decline<\/button>/);
    expect(html).not.toContain('data-testid="minutes"');
  });

  it('Agenda shows a case routed above the committee threshold with its reason', async () => {
    state.agenda = {
      waiting: [row({ applicantName: 'Carmen Lagman', amount: 450000000, reason: 'ABOVE_COMMITTEE_THRESHOLD', reasonText: 'above committee threshold' })],
      resolved: [],
    };
    const html = await render();
    expect(html).toContain('Carmen Lagman');
    expect(html).toContain('>Reason<');
    expect(html).toContain('above committee threshold');
  });

  it('Voted member sees no actions', async () => {
    state.detail = detail({
      approvals: 1,
      members: [
        member('rina', 'Rina Aquino'),
        member('jose', 'Jose Santos', { vote: 'APPROVE_WITH_CONDITIONS', conditions: 'Re-pull bureau report before release', votedAt: '2026-11-29T02:00:00.000Z' }),
        member('maria', 'Maria Villareal'),
      ],
    });
    const html = await render();
    expect(html).toContain('1 of 3 voted · 1 approval · quorum 2');
    expect(html).toContain('Re-pull bureau report before release');
    expect(html).not.toMatch(/>Approve<\/button>/);
    expect(html).not.toMatch(/>Decline<\/button>/);
    expect(html).not.toMatch(/>Approve with conditions<\/button>/);
  });

  it('A staff member outside the committee sees no vote actions', async () => {
    state.me = { id: 'someone-else', name: 'Other Approver', role: 'APPROVER' };
    const html = await render();
    expect(html).toContain('0 of 3 voted');
    expect(html).not.toMatch(/>Approve<\/button>/);
  });

  it('Minutes shown after resolution', async () => {
    state.agenda = { waiting: [], resolved: [row({ status: 'APPROVED', approvals: 2, voted: 2 })] };
    state.detail = detail(
      {
        approvals: 2,
        members: [
          member('jose', 'Jose Santos', { vote: 'APPROVE_WITH_CONDITIONS', conditions: 'c', votedAt: '2026-11-29T02:00:00.000Z' }),
          member('maria', 'Maria Villareal', { vote: 'APPROVE', votedAt: '2026-11-29T03:00:00.000Z' }),
          member('rina', 'Rina Aquino'),
        ],
        resolution: { outcome: 'APPROVED', conditions: 'Jose Santos: c', minutes: 'Credit committee minutes - APP-00007\nResolution: Approved with 2 approvals', decidedAt: '2026-11-29T03:00:00.000Z' },
      },
      'APPROVED',
    );
    const html = await render();
    expect(html).toContain('Recently resolved');
    expect(html).toContain('data-testid="minutes"');
    expect(html).toContain('Resolution: Approved with 2 approvals');
    expect(html).not.toMatch(/>Approve<\/button>/);
  });

  it('shows work-queue style tabs with counts, following the selected case', async () => {
    state.agenda = { waiting: [row()], resolved: [row({ applicationId: 'app2', applicantName: 'Done Person', status: 'APPROVED' })] };
    state.detail = detail();
    const html = await render();
    expect(html).toMatch(/aria-current="page"[^>]*>Waiting for committee<span[^>]*>1</);
    expect(html).toContain('Nina Castillo');
    expect(html).not.toContain('Done Person');
    const resolved = await render({ case: 'app2' });
    expect(resolved).toMatch(/aria-current="page"[^>]*>Recently resolved<span[^>]*>1</);
    expect(resolved).toContain('Done Person');
  });

  it('Nothing on the agenda', async () => {
    state.agenda = { waiting: [], resolved: [] };
    const html = await render();
    expect(html).toContain('No committee cases');
    expect(html).not.toContain('Committee pack');
  });

  it('selects the case named in the URL', async () => {
    state.agenda = { waiting: [row(), row({ applicationId: 'app2', applicantName: 'Other Person', reference: 'APP-00008' })], resolved: [] };
    state.detail = detail();
    const html = await render({ case: 'app2' });
    expect(html).toMatch(/data-active="true"[^>]*>(?:(?!<tr).)*Other Person/s);
  });

  it('says so when the API refuses the role', async () => {
    state.agenda = 'FORBIDDEN';
    const html = await render();
    expect(html).toContain('Not available for your role');
  });
});
