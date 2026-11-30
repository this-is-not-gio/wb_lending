import { describe, expect, it } from 'vitest';
import { bureauEffect, checkRows } from './checks';
import type { DecisionRecord } from './types';

function rec(over: { applicant?: object; bureau?: object; screening?: object; mismatchPassed?: boolean | null }): DecisionRecord {
  return {
    ruleResults: over.mismatchPassed == null ? [] : [{ id: 'mismatch', type: 'REFERRAL', passed: over.mismatchPassed, value: 0, threshold: '', reasonCode: '' }],
    inputSnapshot: {
      applicant: { sanctionsMatch: false, existingDefault: false, ...over.applicant },
      bureau: over.bureau ?? { status: 'OK', fileType: 'FULL' },
      ...(over.screening ? { screening: over.screening } : {}),
    },
  } as unknown as DecisionRecord;
}
const result = (r: DecisionRecord, check: string) => checkRows(r).find((x) => x.check === check)!;

describe('checkRows', () => {
  it('Maria: everything ok', () => {
    const rows = checkRows(rec({ mismatchPassed: true }));
    expect(rows.map((r) => r.tone)).toEqual(['ok', 'ok', 'ok', 'ok']);
    expect(rows.map((r) => r.result)).toEqual(['Clear', 'None', 'Full', 'Within 15%']);
  });
  it('Joel: thin file warns', () => {
    const r = result(rec({ bureau: { status: 'OK', fileType: 'THIN' }, mismatchPassed: true }), 'Credit bureau file');
    expect(r).toMatchObject({ result: 'Thin', tone: 'warn' });
  });
  it('sanctions case: Match is bad', () => {
    expect(result(rec({ applicant: { sanctionsMatch: true } }), 'Sanctions screening')).toMatchObject({ result: 'Match', tone: 'bad' });
  });
  it('bureau outage: Unavailable is bad', () => {
    expect(result(rec({ bureau: { status: 'UNAVAILABLE' } }), 'Credit bureau file')).toMatchObject({ result: 'Unavailable', tone: 'bad' });
  });
  it('income mismatch warns', () => {
    expect(result(rec({ mismatchPassed: false }), 'Income verification')).toMatchObject({ result: 'Mismatch', tone: 'warn' });
  });
  it('existing default is bad', () => {
    expect(result(rec({ applicant: { existingDefault: true } }), 'Existing default')).toMatchObject({ result: 'Default found', tone: 'bad' });
  });
  it('unevaluated income check is neutral; no decision gives no rows', () => {
    expect(result(rec({}), 'Income verification')).toMatchObject({ result: 'Not evaluated', tone: 'neutral' });
    expect(checkRows(null)).toEqual([]);
  });
});

describe('bureauEffect', () => {
  it('describes the effect', () => {
    expect(bureauEffect({ status: 'OK', fileType: 'THIN' })).toBe('Thin file: referral trigger');
    expect(bureauEffect({ status: 'OK', fileType: 'FULL' })).toBe('Full file: no trigger');
    expect(bureauEffect({ status: 'UNAVAILABLE' })).toMatch(/manual review/);
  });
});

describe('sanctions screening row', () => {
  it('Screening outage: Unavailable is bad', () => {
    const r = rec({ applicant: { sanctionsMatch: null }, screening: { status: 'UNAVAILABLE', kind: 'OUTAGE' } });
    expect(result(r, 'Sanctions screening')).toMatchObject({ result: 'Unavailable', tone: 'bad' });
  });
  it('Screening result wins over the applicant flag', () => {
    expect(result(rec({ screening: { status: 'OK', match: true } }), 'Sanctions screening')).toMatchObject({ result: 'Match', tone: 'bad' });
    expect(result(rec({ screening: { status: 'OK', match: false } }), 'Sanctions screening')).toMatchObject({ result: 'Clear', tone: 'ok' });
  });
});
