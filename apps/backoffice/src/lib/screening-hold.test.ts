import { describe, expect, it } from 'vitest';
import { screeningHold } from './screening-hold';
import type { CaseScreening, ScreeningCheck } from './types';

const check = (over: Partial<ScreeningCheck>): ScreeningCheck => ({
  id: 1, stage: 'DECISION', status: 'OK', match: false, kind: null, note: null, actorId: null, actorName: null, at: '2026-11-30T00:00:00Z', ...over,
});
const screening = (hold: CaseScreening['hold'], latest: ScreeningCheck | null): CaseScreening => ({ hold, latest, checks: latest ? [latest] : [] });

describe('screeningHold', () => {
  it('Held case: banner and both actions for officers and approvers', () => {
    const s = screening('AWAITING_SCREENING', check({ status: 'UNAVAILABLE', match: null, kind: 'OUTAGE' }));
    const v = screeningHold(s, 'LOAN_OFFICER', 'REFERRED')!;
    expect(v.headline).toBe('Approval is on hold until AML screening completes');
    expect(v).toMatchObject({ tone: 'warn', canRescreen: true, canClear: true });
    expect(v.approveBlocked).toMatch(/on hold/);
    expect(screeningHold(s, 'APPROVER', 'PENDING_APPROVAL')!.canClear).toBe(true);
    expect(screeningHold(s, 'LOAN_OPS', 'REFERRED')).toMatchObject({ canRescreen: false, canClear: false });
  });

  it('Sanctions match blocks approval with no clearance', () => {
    const v = screeningHold(screening('SANCTIONS_MATCH', check({ stage: 'RESCREEN', match: true })), 'APPROVER', 'PENDING_APPROVAL')!;
    expect(v).toMatchObject({ tone: 'danger', headline: 'Sanctions match: approval blocked', canClear: false });
  });

  it('Manual clearance recorded', () => {
    const v = screeningHold(
      screening('NONE', check({ stage: 'MANUAL_CLEARANCE', actorName: 'Paolo Tan', note: 'Checked OFAC and UN lists' })),
      'APPROVER',
      'PENDING_APPROVAL',
    )!;
    expect(v).toMatchObject({ headline: 'Manually cleared by Paolo Tan', detail: 'Checked OFAC and UN lists', approveBlocked: null });
  });

  it('Nothing to show for a clear screen, a closed case or no checks', () => {
    expect(screeningHold(screening('NONE', check({})), 'APPROVER', 'PENDING_APPROVAL')).toBeNull();
    expect(screeningHold(screening('AWAITING_SCREENING', check({ status: 'UNAVAILABLE' })), 'APPROVER', 'DECLINED')).toBeNull();
    expect(screeningHold(screening('NONE', null), 'APPROVER', 'REFERRED')).toBeNull();
    expect(screeningHold(null, 'APPROVER', 'REFERRED')).toBeNull();
  });
});
