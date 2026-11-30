import { Role } from '@wb-lending/core';
import { ApplicationStatus } from './application.entity';
import { policyFor, SLA_POLICY, slaFor } from './sla';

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

  it('Info requested has no SLA: 3 days waiting shows no state and no overdue marker', () => {
    expect(slaFor('INFO_REQUESTED', hoursAgo(72), NOW)).toBeNull();
    // It still has an owner queue: it stays with the loan officers.
    expect(policyFor('INFO_REQUESTED')).toMatchObject({ owner: 'Loan officers', role: Role.LOAN_OFFICER });
  });

  it('Clock restarts when the borrower complies: back in REFERRED 1h ago is 1h elapsed of 8', () => {
    // The caller passes when the CURRENT status was entered (the INFO_REQUESTED -> REFERRED history row).
    const r = slaFor('REFERRED', hoursAgo(1), NOW)!;
    expect(r.state).toBe('ON_TRACK');
    expect(r.minutesLeft).toBe(7 * 60);
  });

  it('Withdrawn is closed: no SLA and no owner', () => {
    expect(slaFor('WITHDRAWN', hoursAgo(50), NOW)).toBeNull();
    expect(policyFor('WITHDRAWN')).toBeNull();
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

describe('committee SLA', () => {
  it('Committee SLA: entered 10h ago is due in 38h, owned by Credit committee', () => {
    const r = slaFor('PENDING_COMMITTEE', hoursAgo(10), NOW)!;
    expect(r.state).toBe('ON_TRACK');
    expect(r.minutesLeft).toBe(38 * 60);
    expect(SLA_POLICY[ApplicationStatus.PENDING_COMMITTEE]!.owner).toBe('Credit committee');
  });
});

describe('SLA_POLICY', () => {
  it('matches the documented table', () => {
    const table = Object.fromEntries(Object.entries(SLA_POLICY).map(([s, p]) => [s, p && [p.hours, p.owner, p.role]]));
    expect(table).toEqual({
      SUBMITTED: [1, 'Loan officers', Role.LOAN_OFFICER],
      REFERRED: [8, 'Loan officers', Role.LOAN_OFFICER],
      PENDING_APPROVAL: [4, 'Approvers', Role.APPROVER],
      PENDING_COMMITTEE: [48, 'Credit committee', Role.APPROVER],
      APPROVED: [24, 'Approvers', Role.APPROVER],
      OFFER_SENT: [null, 'Borrower', Role.BORROWER],
      OFFER_ACCEPTED: [null, 'Borrower', Role.BORROWER],
      SIGNED: [24, 'Loan operations', Role.LOAN_OPS],
      PENDING_CHECKER: [4, 'Ops supervisor', Role.LOAN_OPS_SUPERVISOR],
      INFO_REQUESTED: [null, 'Loan officers', Role.LOAN_OFFICER],
      DECLINED: null,
      DISBURSED: null,
      WITHDRAWN: null,
      OFFER_DECLINED: null,
    });
  });

  it('covers every ApplicationStatus', () => {
    expect(Object.keys(SLA_POLICY).sort()).toEqual(Object.values(ApplicationStatus).sort());
  });
});
