import { describe, expect, it } from 'vitest';
import { bookingSubtitle, selectCase, waitingTime } from './booking-workspace';
import type { BookingWorkspace, WorkspaceRow } from './types';

const row = (id: string): WorkspaceRow => ({
  applicationId: id, reference: id, applicantName: id, productCode: 'PL', amount: 100, tenorMonths: 12, grade: 'A',
  enteredStageAt: '2026-11-29T00:00:00.000Z', slaMinutesLeft: 300, slaState: 'ON_TRACK', booking: null,
});
const ws = (ready: string[], waiting: string[]): BookingWorkspace => ({
  counts: { readyToBook: ready.length, waitingForChecker: waiting.length, exceptions: 0, disbursedToday: 0 },
  readyToBook: ready.map(row), waitingForChecker: waiting.map(row), exceptions: [], disbursed: [],
  reconciliation: { sentToCore: 0, accountsConfirmed: 0, openExceptions: 0, duplicateAccounts: 0 },
});

describe('selectCase', () => {
  it('defaults to the first ready row for loan ops', () => {
    expect(selectCase(ws(['r1', 'r2'], ['w1']), 'LOAN_OPS', undefined)).toMatchObject({ list: 'ready', row: { applicationId: 'r1' } });
  });
  it('defaults to the first waiting row for the supervisor', () => {
    expect(selectCase(ws(['r1'], ['w1']), 'LOAN_OPS_SUPERVISOR', undefined)).toMatchObject({ list: 'waiting', row: { applicationId: 'w1' } });
  });
  it('falls back to the other table when the default one is empty', () => {
    expect(selectCase(ws([], ['w1']), 'LOAN_OPS', undefined)?.row.applicationId).toBe('w1');
    expect(selectCase(ws(['r1'], []), 'LOAN_OPS_SUPERVISOR', undefined)?.row.applicationId).toBe('r1');
  });
  it('honours ?case= from either table and ignores unknown ids', () => {
    expect(selectCase(ws(['r1', 'r2'], ['w1']), 'LOAN_OPS', 'r2')?.row.applicationId).toBe('r2');
    expect(selectCase(ws(['r1'], ['w1']), 'LOAN_OPS', 'w1')?.list).toBe('waiting');
    expect(selectCase(ws(['r1'], []), 'LOAN_OPS', 'nope')?.row.applicationId).toBe('r1');
  });
  it('is null when nothing is listed', () => {
    expect(selectCase(ws([], []), 'LOAN_OPS', undefined)).toBeNull();
  });
});

describe('waitingTime', () => {
  const at = Date.parse('2026-11-29T12:00:00.000Z');
  it.each([
    ['2026-11-29T11:59:50.000Z', '<1m'],
    ['2026-11-29T11:48:00.000Z', '12m'],
    ['2026-11-29T08:55:00.000Z', '3h 5m'],
    ['2026-11-27T08:00:00.000Z', '2d 4h'],
    ['2026-11-29T13:00:00.000Z', '<1m'],
  ])('%s -> %s', (entered, text) => expect(waitingTime(entered, at)).toBe(text));
});

describe('bookingSubtitle', () => {
  it('differs by role', () => {
    expect(bookingSubtitle('LOAN_OPS')).toContain('ready to be created in core banking');
    expect(bookingSubtitle('LOAN_OPS_SUPERVISOR')).toContain('Check bookings submitted by loan operations');
  });
});
