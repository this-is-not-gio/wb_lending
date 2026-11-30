import type { BureauSnapshot, DecisionInputSnapshot, DecisionRecord } from './types';

export type CheckTone = 'ok' | 'warn' | 'bad' | 'neutral';
export interface CheckRow { check: string; provider: string; result: string; tone: CheckTone }

const FILE_LABEL = { FULL: 'Full', THIN: 'Thin', NONE: 'None' } as const;

export function bureauFileLabel(bureau: BureauSnapshot): string {
  return bureau.status === 'UNAVAILABLE' ? 'Unavailable' : FILE_LABEL[bureau.fileType];
}

export function bureauEffect(bureau: BureauSnapshot): string {
  if (bureau.status === 'UNAVAILABLE') return 'Unavailable: routed to manual review';
  if (bureau.fileType === 'FULL') return 'Full file: no trigger';
  return `${bureau.fileType === 'THIN' ? 'Thin file' : 'No bureau hit'}: referral trigger`;
}

/** Sanctions row from the screening result; an old snapshot without one falls back to the applicant flag. */
export function sanctionsCheck(snapshot: Pick<DecisionInputSnapshot, 'applicant' | 'screening'>): { result: string; tone: CheckTone } {
  const s = snapshot.screening;
  if (s?.status === 'UNAVAILABLE') return { result: 'Unavailable', tone: 'bad' };
  const match = s ? s.match : snapshot.applicant.sanctionsMatch;
  return match ? { result: 'Match', tone: 'bad' } : { result: 'Clear', tone: 'ok' };
}

/** Checks table rows from the stored input snapshot and rule results; empty when there is no decision. */
export function checkRows(decision: DecisionRecord | null): CheckRow[] {
  if (!decision) return [];
  const { applicant, bureau } = decision.inputSnapshot;
  const sanctions = sanctionsCheck(decision.inputSnapshot);
  const mismatch = decision.ruleResults.find((r) => r.id === 'mismatch');
  const bureauTone: CheckTone = bureau.status === 'UNAVAILABLE' ? 'bad' : bureau.fileType === 'FULL' ? 'ok' : 'warn';
  return [
    { check: 'Sanctions screening', provider: 'Simulated AML', ...sanctions },
    { check: 'Existing default', provider: 'Simulated core banking', result: applicant.existingDefault ? 'Default found' : 'None', tone: applicant.existingDefault ? 'bad' : 'ok' },
    { check: 'Credit bureau file', provider: 'Simulated credit bureau', result: bureauFileLabel(bureau), tone: bureauTone },
    mismatch
      ? { check: 'Income verification', provider: 'Simulated core banking', result: mismatch.passed ? 'Within 15%' : 'Mismatch', tone: mismatch.passed ? 'ok' : 'warn' }
      : { check: 'Income verification', provider: 'Simulated core banking', result: 'Not evaluated', tone: 'neutral' },
  ];
}
