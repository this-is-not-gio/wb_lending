import { Role } from '@wb-lending/core';
import { ApplicationStatus } from './application.entity';
import { SLA_POLICY, slaFor } from './sla';

const NOW = new Date('2026-12-01T12:00:00.000Z');
const minutesAgo = (m: number) => new Date(NOW.getTime() - m * 60_000);
const hoursAgo = (h: number) => minutesAgo(h * 60);

describe('slaFor', () => {
  it('on track: REFERRED 3h ago is due in 5h', () => {
    const r = slaFor('REFERRED', hoursAgo(3), NOW)!;
    expect(r.state).toBe('ON_TRACK');
    expect(r.minutesLeft).toBe(300);
    expect(r.dueAt).toEqual(new Date(NOW.getTime() + 5 * 3_600_000));
  });

  it('due soon boundary: 121 minutes left is on track, 120 is due soon', () => {
    // PENDING_APPROVAL target is 4h = 240 minutes
    expect(slaFor('PENDING_APPROVAL', minutesAgo(240 - 121), NOW)!.state).toBe('ON_TRACK');
    const r = slaFor('PENDING_APPROVAL', minutesAgo(240 - 120), NOW)!;
    expect(r.state).toBe('DUE_SOON');
    expect(r.minutesLeft).toBe(120);
  });

  it('exactly due is still due soon (0 minutes left)', () => {
    const r = slaFor('REFERRED', hoursAgo(8), NOW)!;
    expect(r.state).toBe('DUE_SOON');
    expect(r.minutesLeft).toBe(0);
  });

  it('breached: REFERRED 9h ago is 60 minutes overdue', () => {
    const r = slaFor('REFERRED', hoursAgo(9), NOW)!;
    expect(r.state).toBe('BREACHED');
    expect(r.minutesLeft).toBe(-60);
  });

  it('way past: more than 2x the target, with exactly 2x still breached', () => {
    expect(slaFor('REFERRED', hoursAgo(16), NOW)!.state).toBe('BREACHED');
    expect(slaFor('REFERRED', minutesAgo(16 * 60 + 1), NOW)!.state).toBe('WAY_PAST');
    expect(slaFor('REFERRED', hoursAgo(20), NOW)!.state).toBe('WAY_PAST');
  });

  it('rounds minutes left toward less time (floor)', () => {
    const r = slaFor('REFERRED', new Date(hoursAgo(3).getTime() - 30_000), NOW)!;
    expect(r.minutesLeft).toBe(299); // 299.5 minutes left
    const over = slaFor('REFERRED', new Date(hoursAgo(9).getTime() - 30_000), NOW)!;
    expect(over.minutesLeft).toBe(-61); // 60.5 minutes over reads as -61
  });

  it('closed statuses have no SLA', () => {
    expect(slaFor('DECLINED', hoursAgo(50), NOW)).toBeNull();
    expect(slaFor('DISBURSED', hoursAgo(50), NOW)).toBeNull();
  });

  it('an unknown status is treated as closed', () => {
    expect(slaFor('SOMETHING_NEW', hoursAgo(50), NOW)).toBeNull();
    expect(slaFor('toString', hoursAgo(50), NOW)).toBeNull();
  });

  it('the clock restarts on a new status: REFERRED 10h then PENDING_APPROVAL 1h ago', () => {
    // The caller passes the entry time of the CURRENT status, so the earlier 10h is irrelevant.
    const r = slaFor('PENDING_APPROVAL', hoursAgo(1), NOW)!;
    expect(r.state).toBe('ON_TRACK');
    expect(r.minutesLeft).toBe(180);
  });
});

describe('SLA_POLICY', () => {
  it('matches the documented table', () => {
    const table = Object.fromEntries(Object.entries(SLA_POLICY).map(([s, p]) => [s, p && [p.hours, p.owner, p.role]]));
    expect(table).toEqual({
      SUBMITTED: [1, 'Loan officers', Role.LOAN_OFFICER],
      REFERRED: [8, 'Loan officers', Role.LOAN_OFFICER],
      PENDING_APPROVAL: [4, 'Approvers', Role.APPROVER],
      APPROVED: [24, 'Loan operations', Role.LOAN_OPS],
      PENDING_CHECKER: [4, 'Ops supervisor', Role.LOAN_OPS_SUPERVISOR],
      DECLINED: null,
      DISBURSED: null,
    });
  });

  it('covers every ApplicationStatus', () => {
    expect(Object.keys(SLA_POLICY).sort()).toEqual(Object.values(ApplicationStatus).sort());
  });
});
