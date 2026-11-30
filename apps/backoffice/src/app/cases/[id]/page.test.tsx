import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ApplicationDetail, DecisionRecord, HistoryEntry, Role } from '@/lib/types';

const state: { detail: ApplicationDetail; role: Role; sla: { slaMinutesLeft: number | null; slaState: 'ON_TRACK' | 'DUE_SOON' | 'BREACHED' | 'WAY_PAST' | null } | null } = { detail: undefined as never, role: 'LOAN_OFFICER', sla: null };

vi.mock('@/lib/api', () => ({
  getApplication: async () => state.detail,
  getCaseSla: async () => state.sla,
  getMe: async () => ({ id: 'u1', name: 'Test User', role: state.role }),
  getLoanOfficers: async () => [{ id: 'o1', name: 'Paolo Tan' }, { id: 'o2', name: 'Joel Reyes' }],
  getCaseScreening: async () => (state as { screening?: unknown }).screening ?? null,
}));
vi.mock('@/app/actions', () => ({
  recommend: vi.fn(), takeApproverAction: vi.fn(), prepareBooking: vi.fn(), checkBooking: vi.fn(),
  sendInformationRequest: vi.fn(), completeInformationRequest: vi.fn(), withdrawApplication: vi.fn(), reassignApplication: vi.fn(),
  rescreenCase: vi.fn(), recordManualClearance: vi.fn(),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }), usePathname: () => '/cases/x' }));
vi.mock('next/link', () => ({ default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }));

import { TooltipProvider } from '@/components/ui/tooltip';
import CaseDetailPage from './page';

const T = (n: number) => `2026-11-2${n}T0${n}:00:00.000Z`;
const hist = (action: string, from: string | null, to: string, n: number): HistoryEntry => ({
  actorId: 'a', actorName: n === 1 ? 'System' : `Actor ${n}`, actorRole: 'LOAN_OFFICER', action, fromStatus: from, toStatus: to, createdAt: T(n),
});

const baseApplicant = {
  dateOfBirth: '1990-01-01', yearsAsCustomer: 6, declaredMonthlyIncomeCentavos: 8000000, verifiedMonthlyIncomeCentavos: 8000000,
  existingMonthlyObligationsCentavos: 500000, sanctionsMatch: false, existingDefault: false, stableInflow: true, recentMissedPayment: false,
};
const rule = (id: string, type: 'KNOCKOUT' | 'REFERRAL', passed: boolean, value: number | boolean | string | null, threshold: string) =>
  ({ id, type, passed, value, threshold, reasonCode: id.toUpperCase() });

function decision(over: Partial<DecisionRecord> & { applicant?: object; bureau?: object }): DecisionRecord {
  const { applicant, bureau, ...rest } = over;
  return {
    id: 'DR-X-01', outcome: 'APPROVE', score: 746, grade: 'A', probabilityOfDefaultBp: 60, ruleSetVersion: 'v4', scorecardVersion: 'PL-Score 3.2',
    productConfigVersion: 'v6', ruleResults: [], reasons: [], triggers: [], dtiBasisPoints: 1900, createdAt: T(1),
    inputSnapshot: {
      decisionDate: '2026-11-21', application: { amountCentavos: 15000000, tenorMonths: 24 },
      applicant: { ...baseApplicant, ...applicant }, bureau: { status: 'OK', fileType: 'FULL', ...bureau },
      product: { code: 'PL', configVersion: 'v6', autoApproveLimitCentavos: 30000000 },
    } as never,
    ...rest,
  } as DecisionRecord;
}

function detail(over: { name: string; status: string; amount: number; tenor: number; decision: DecisionRecord | null; history: HistoryEntry[]; documents?: ApplicationDetail['documents'] }): ApplicationDetail {
  return {
    application: {
      id: 'app1', reference: 'LN-0001', status: over.status, amount: over.amount, tenorMonths: over.tenor, purpose: 'x', createdById: 'u', createdAt: T(1),
      applicant: { id: 'p', fullName: over.name }, product: { id: 'pr', code: 'PL', name: 'Personal loan' },
    },
    applicant: { id: 'p', fullName: over.name, dateOfBirth: '1990-01-01' },
    product: { id: 'pr', code: 'PL', name: 'Personal loan', minAmountCentavos: 2000000, maxAmountCentavos: 50000000, minTenorMonths: 6, maxTenorMonths: 36, autoApproveLimitCentavos: 30000000, configVersion: 'v6', requiredDocuments: [] },
    bookingChecklist: { items: [], readyToPrepare: true },
    decision: over.decision, approvedTerms: null, committee: null, reviewActions: [], bookingRequest: null, loanAccount: null, schedule: [], disbursement: null, history: over.history, documents: over.documents ?? [],
    assignedOfficer: null, openInformationRequest: null,
  };
}

async function render(d: ApplicationDetail, role: Role = 'LOAN_OFFICER') {
  state.detail = d;
  state.role = role;
  const page = await CaseDetailPage({ params: Promise.resolve({ id: 'app1' }) });
  return renderToStaticMarkup(<TooltipProvider>{page}</TooltipProvider>);
}
const stageState = (html: string, stage: string) => new RegExp(`data-stage="${stage}" data-state="(\\w+)"`).exec(html)?.[1];

const maria = () => detail({
  name: 'Maria Santos', status: 'APPROVED', amount: 15000000, tenor: 24,
  decision: decision({
    ruleResults: [rule('age', 'KNOCKOUT', true, 34, '21-65'), rule('dti', 'REFERRAL', true, 1900, '<= 4000 bps'), rule('mismatch', 'REFERRAL', true, 0, 'within 15%')],
  }),
  history: [hist('Application submitted', null, 'SUBMITTED', 1), hist('Automated decision: APPROVE', 'SUBMITTED', 'APPROVED', 2)],
});
const joel = () => detail({
  name: 'Joel Reyes', status: 'REFERRED', amount: 20000000, tenor: 36,
  decision: decision({
    id: 'DR-J-01', outcome: 'REFER', score: 612, grade: 'C', probabilityOfDefaultBp: 320, triggers: ['REF_THIN_FILE'],
    reasons: [{ code: 'REF_THIN_FILE', staff: 'Thin bureau file.', borrower: 'b' }], bureau: { fileType: 'THIN' },
    ruleResults: [rule('thin', 'REFERRAL', false, 'THIN', 'FULL file'), rule('age', 'KNOCKOUT', true, 40, '21-65'), rule('sanctions', 'KNOCKOUT', true, false, 'no match'), rule('mismatch', 'REFERRAL', true, 0, 'within 15%')],
  }),
  history: [hist('Application submitted', null, 'SUBMITTED', 1), hist('Automated decision: REFER', 'SUBMITTED', 'REFERRED', 2)],
});
const sanctions = () => detail({
  name: 'Carlos Dela Cruz', status: 'DECLINED', amount: 10000000, tenor: 12,
  decision: decision({
    outcome: 'DECLINE', score: null, grade: null, probabilityOfDefaultBp: null, dtiBasisPoints: null,
    reasons: [{ code: 'KO_SANCTIONS', staff: 'Sanctions or watchlist match.', borrower: 'b' }], applicant: { sanctionsMatch: true },
    ruleResults: [rule('sanctions', 'KNOCKOUT', false, true, 'no match')],
  }),
  history: [hist('Application submitted', null, 'SUBMITTED', 1), hist('Automated decision: DECLINE', 'SUBMITTED', 'DECLINED', 2)],
});
const outage = () => detail({
  name: 'Bureau Outage', status: 'REFERRED', amount: 10000000, tenor: 12,
  decision: decision({
    outcome: 'REFER', score: null, grade: null, probabilityOfDefaultBp: null, triggers: ['BUREAU_UNAVAILABLE'],
    reasons: [{ code: 'BUREAU_UNAVAILABLE', staff: 'Credit bureau unavailable: routed to manual review.', borrower: 'b' }], bureau: { status: 'UNAVAILABLE', fileType: undefined },
    ruleResults: [rule('age', 'KNOCKOUT', true, 40, '21-65')],
  }),
  history: [hist('Application submitted', null, 'SUBMITTED', 1), hist('Automated decision: REFER', 'SUBMITTED', 'REFERRED', 2)],
});
/** Joel after the officer sent a request for "Proof of income" (no message). */
const infoRequested = () => {
  const d = joel();
  d.application.status = 'INFO_REQUESTED';
  d.history = [...d.history, hist('Information requested', 'REFERRED', 'INFO_REQUESTED', 3)];
  d.openInformationRequest = {
    id: 'ir1', items: [{ label: 'Proof of income' }], message: null, requestedBy: { id: 'o1', name: 'Paolo Tan' }, requestedAt: '2026-11-23T03:00:00.000Z',
  };
  return d;
};
/** Joel after the officer withdrew the application. */
const withdrawn = () => {
  const d = joel();
  d.application.status = 'WITHDRAWN';
  d.history = [...d.history, hist('Application withdrawn', 'REFERRED', 'WITHDRAWN', 3)];
  return d;
};
const submitted = () => detail({
  name: 'New Applicant', status: 'SUBMITTED', amount: 10000000, tenor: 12, decision: null, history: [hist('Application submitted', null, 'SUBMITTED', 1)],
});

beforeEach(() => { state.role = 'LOAN_OFFICER'; state.sla = null; });

describe('case page: header', () => {
  it('shows an SLA badge beside the status, toned by state', async () => {
    state.sla = { slaMinutesLeft: 300, slaState: 'ON_TRACK' };
    const ok = await render(maria());
    expect(ok).toContain('data-slot="sla-badge"');
    expect(ok).toContain('5h left');
    state.sla = { slaMinutesLeft: -120, slaState: 'BREACHED' };
    const bad = await render(maria());
    expect(bad).toContain('2h over');
    expect(bad).toContain('data-tone="bad"');
  });

  it('signed case: the signature certificate card shows; an unsigned one shows none', async () => {
    const signed = { ...maria(), signatureCertificate: { envelopeId: 'SIM-ENV-00001', signerName: 'Maria Santos', signedAt: T(2), documentHash: 'b'.repeat(64), termsVersion: '2026-11', channel: 'PORTAL' } };
    const html = await render(signed, 'LOAN_OPS');
    expect(html).toContain('Signature certificate');
    expect(html).toContain('SIM-ENV-00001');
    expect(await render(maria(), 'LOAN_OPS')).not.toContain('Signature certificate');
  });
  it('shows no SLA badge when the case has no SLA or the lookup failed', async () => {
    expect(await render(maria())).not.toContain('sla-badge');
    state.sla = { slaMinutesLeft: null, slaState: null };
    expect(await render(maria())).not.toContain('sla-badge');
  });

  it('shows name, product, amount over tenor, reference and config', async () => {
    const html = await render(maria());
    expect(html).toContain('<h1');
    expect(html).toContain('Maria Santos');
    expect(html).toContain('Personal loan');
    expect(html).toContain('₱150,000.00 over 24 months');
    expect(html).toContain('LN-0001');
    expect(html).toContain('Config v6');
    expect(html).toContain('Decision record');
  });
  it('shows No decision yet and disables Decision record when there is no decision', async () => {
    const html = await render(submitted());
    expect(html).toContain('No decision yet');
    expect(html).toMatch(/<button(?=[^>]*\bdisabled)(?=[^>]*aria-label="Decision record")/);
    expect(html).not.toContain('role="status"');
  });
});

describe('case page: stage tracker', () => {
  it('referred: Submitted and Decision done, Review current', async () => {
    const html = await render(joel());
    expect(stageState(html, 'Submitted')).toBe('done');
    expect(stageState(html, 'Decision')).toBe('done');
    expect(stageState(html, 'Review')).toBe('current');
  });
  it('auto-approved: Review and Approval skipped, Booking current', async () => {
    const html = await render(maria());
    expect(stageState(html, 'Review')).toBe('skipped');
    expect(stageState(html, 'Approval')).toBe('skipped');
    expect(stageState(html, 'Booking')).toBe('current');
  });
  it('referred then approved: Review and Approval done', async () => {
    const d = maria();
    d.history = [hist('Application submitted', null, 'SUBMITTED', 1), hist('r', 'SUBMITTED', 'REFERRED', 2), hist('rec', 'REFERRED', 'PENDING_APPROVAL', 3), hist('a', 'PENDING_APPROVAL', 'APPROVED', 4)];
    const html = await render(d);
    expect(stageState(html, 'Review')).toBe('done');
    expect(stageState(html, 'Approval')).toBe('done');
    expect(stageState(html, 'Booking')).toBe('current');
  });
  it('declined: stops after Decision with a Declined marker', async () => {
    const html = await render(sanctions());
    expect(stageState(html, 'Decision')).toBe('done');
    expect(stageState(html, 'Declined')).toBe('stop');
    expect(html).not.toContain('data-stage="Review"');
  });
});

describe('case page: evidence cards', () => {
  it('Maria: auto-approved banner, score 746, all rules passed chip, no Triggers line', async () => {
    const html = await render(maria());
    expect(html).toContain('Auto-approved');
    expect(html).toContain('Score 746 (A) in the auto-approve band');
    expect(html).toContain('+ All policy rules passed');
    expect(html).not.toContain('Triggers');
  });
  it('Joel: referred banner with reasons, 612 / C, thin bureau, triggers and Checks marks Thin', async () => {
    const html = await render(joel());
    expect(html).toContain('Referred to human review');
    expect(html).toContain('Thin bureau file.');
    expect(html).toContain('>612<');
    expect(html).toContain('aria-label="Grade C"');
    expect(html).toContain('REF_THIN_FILE');
    expect(html).toMatch(/data-tone="warn"[^>]*>Thin</);
    expect(html).toContain('Thin file: referral trigger');
    expect(html).toContain('Bands from rule set v4: decline below 600 · refer 600–699 · approve 700+');
  });
  it('sanctions: Auto-declined, Not scored because of a knockout, Checks marks Match', async () => {
    const html = await render(sanctions());
    expect(html).toContain('Auto-declined');
    expect(html).toContain('Not scored');
    expect(html).toContain('A knockout rule ended the pipeline.');
    expect(html).toMatch(/data-tone="bad"[^>]*>Match</);
    expect(html).toContain('data-icon="failed-knockout"');
  });
  it('bureau outage: Not scored because the bureau was unavailable; bureau card and Checks say Unavailable', async () => {
    const html = await render(outage());
    expect(html).toContain('Not scored');
    expect(html).toContain('Credit bureau unavailable.');
    expect(html).toMatch(/data-tone="bad"[^>]*>Unavailable</);
    expect(html).toContain('text-danger">Unavailable<');
  });
  it('rule results show icon, label and the applicant value only', async () => {
    const html = await render(joel());
    expect(html).toContain('data-icon="failed-referral"');
    expect(html).toContain('data-icon="passed"');
    expect(html).toContain('Bureau file');
    expect(html).toContain('THIN');
    expect(html).not.toContain('FULL file');
    expect(html).not.toContain('Referral trigger');
    expect(html).not.toContain('Knockout');
    expect(html).toContain('Rule set v4');
  });
});

describe('case page: loan request', () => {
  it('shows the amount, tenor and an estimated monthly payment above the next action', async () => {
    const html = await render(joel(), 'LOAN_OFFICER');
    expect(html).toContain('Loan request');
    expect(html).toContain('Est. per month');
    expect(html).toContain('36 months');
    expect(html.indexOf('Loan request')).toBeLessThan(html.indexOf('Next action'));
  });
});

describe('case page: activity', () => {
  it('lists activity newest first', async () => {
    const html = await render(maria());
    const newest = html.indexOf('Actor 2');
    const oldest = html.indexOf('submitted the application');
    expect(newest).toBeGreaterThan(-1);
    expect(newest).toBeLessThan(oldest);
  });
});

describe('case page: next action by role', () => {
  it('officer on referred sees the Request information, Recommend decision and Credit memo buttons', async () => {
    const html = await render(joel(), 'LOAN_OFFICER');
    expect(html).toContain('Request information');
    expect(html).toContain('Recommend decision');
    expect(html).toContain('aria-label="Credit memo"');
  });
  it('approver on referred sees no action', async () => {
    const html = await render(joel(), 'APPROVER');
    expect(html).toContain('No action for your role at this stage.');
    expect(html).toMatch(/A loan officer acts next/);
  });

  it('Officer on a referred case: Request information and Recommend decision, with Withdraw and Reassign in the footer', async () => {
    const html = await render(joel(), 'LOAN_OFFICER');
    expect(html).toContain('Request information');
    expect(html).toContain('Recommend decision');
    expect(html).toContain('data-slot="card-footer"');
    expect(html).toContain('>Withdraw<');
    expect(html).toContain('>Reassign<');
    expect(html).toContain('Not assigned to an officer yet');
    expect(html).not.toContain('Borrower has complied');
  });

  it('Sent callout and compliance trigger: items, then Borrower has complied, with the footer', async () => {
    const html = await render(infoRequested(), 'LOAN_OFFICER');
    expect(html).toContain('Information request sent');
    expect(html).toContain('Proof of income');
    expect(html).toContain('by Paolo Tan');
    expect(html.indexOf('Information request sent')).toBeLessThan(html.indexOf('Borrower has complied'));
    expect(html).toContain('>Withdraw<');
    expect(html).toContain('>Reassign<');
    // The recommendation actions are not offered while the case waits on the borrower.
    expect(html).not.toContain('Recommend decision');
    expect(html).not.toContain('No action for your role');
  });

  it('shows the assigned officer in the footer', async () => {
    const d = joel();
    d.assignedOfficer = { id: 'o2', name: 'Joel Reyes' };
    const html = await render(d, 'LOAN_OFFICER');
    expect(html).toMatch(/Assigned to <span[^>]*>Joel Reyes<\/span>/);
  });

  it.each(['APPROVER', 'LOAN_OPS', 'LOAN_OPS_SUPERVISOR'] as Role[])('Other roles see no officer footer on an info-requested case (%s)', async (role) => {
    const html = await render(infoRequested(), role);
    expect(html).toContain('No action for your role at this stage.');
    expect(html).toMatch(/A loan officer acts next/);
    for (const text of ['Borrower has complied', '>Withdraw<', '>Reassign<', 'Information request sent']) expect(html).not.toContain(text);
    expect(html).not.toContain('data-slot="card-footer"');
  });

  it('Withdrawn: the card says the case is closed, with no controls and the stage tracker stops after Review', async () => {
    const html = await render(withdrawn(), 'LOAN_OFFICER');
    expect(html).toContain('This case is closed.');
    for (const text of ['Borrower has complied', '>Withdraw<', '>Reassign<', 'Recommend decision']) expect(html).not.toContain(text);
    expect(stageState(html, 'Review')).toBe('done');
    expect(stageState(html, 'Withdrawn')).toBe('stop');
    expect(html).toContain('Withdrawn');
  });

  it('an info-requested case stays in the Review stage and shows its status label', async () => {
    const html = await render(infoRequested(), 'LOAN_OFFICER');
    expect(stageState(html, 'Review')).toBe('current');
    expect(html).toContain('Info requested');
  });
});

describe('case page: documents card', () => {
  const doc = (id: string, type: string, label: string, fileName: string, sizeBytes: number) => ({
    id, type, label, fileName, sizeBytes, contentType: 'application/pdf', uploadedBy: { id: 'u', name: 'Paolo Tan' }, uploadedAt: T(1),
  });

  it('Documents listed: each document shows its label, file, size and a download link', async () => {
    const d = maria();
    d.documents = [doc('d1', 'GOVERNMENT_ID', 'Government ID', 'id.pdf', 2048), doc('d2', 'PAYSLIP', 'Latest payslip', 'payslip.pdf', 3 * 1024 * 1024)];
    const html = await render(d);
    expect(html.match(/data-testid="case-document"/g)).toHaveLength(2);
    expect(html).toContain('Government ID');
    expect(html).toContain('id.pdf');
    expect(html).toContain('2 KB');
    expect(html).toContain('href="/api/documents/d1"');
    expect(html).toContain('href="/api/documents/d2"');
  });

  it('Documents empty state: a case without documents says none were captured and has no Phase 2 label', async () => {
    const html = await render(maria());
    expect(html).toContain('No documents were captured for this case.');
    expect(html).not.toContain('Phase 2');
  });
});

describe('Screening hold on the case page', () => {
  const held = {
    hold: 'AWAITING_SCREENING',
    latest: { id: 1, stage: 'DECISION', status: 'UNAVAILABLE', match: null, kind: 'OUTAGE', note: null, actorId: null, actorName: null, at: T(1) },
    checks: [],
  };
  afterEach(() => {
    (state as { screening?: unknown }).screening = undefined;
  });

  it('Held case: banner and both actions for the officer', async () => {
    (state as { screening?: unknown }).screening = held;
    const html = await render(detail({ name: 'Maria Santos', status: 'REFERRED', amount: 15000000, tenor: 24, decision: decision({ outcome: "REFER" }), history: [] }));
    expect(html).toContain('Approval is on hold until AML screening completes');
    expect(html).toContain('Re-run screening');
    expect(html).toContain('Record manual clearance');
  });

  it('Manual clearance recorded', async () => {
    (state as { screening?: unknown }).screening = {
      hold: 'NONE',
      latest: { ...held.latest, stage: 'MANUAL_CLEARANCE', status: 'OK', match: false, actorName: 'Paolo Tan', note: 'Checked OFAC and UN lists' },
      checks: [],
    };
    const html = await render(detail({ name: 'Maria Santos', status: 'PENDING_APPROVAL', amount: 15000000, tenor: 24, decision: decision({ outcome: "REFER" }), history: [] }), 'APPROVER');
    expect(html).toContain('Manually cleared by Paolo Tan');
    expect(html).toContain('Checked OFAC and UN lists');
    expect(html).not.toContain('Re-run screening');
  });

  it('No hold, no card', async () => {
    const html = await render(maria());
    expect(html).not.toContain('data-testid="screening-hold"');
  });
});
