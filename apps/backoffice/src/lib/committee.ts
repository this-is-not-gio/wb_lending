import type { AgendaRow, ApplicationDetail, CommitteeVoteType, ReviewAction } from './types';

export const VOTE_LABEL: Record<CommitteeVoteType, string> = {
  APPROVE: 'Approve',
  APPROVE_WITH_CONDITIONS: 'Approve with conditions',
  DECLINE: 'Decline',
};

/** Shown in the pack when the case has no score, which also means no grade (priced at grade E if approved). */
export const NO_SCORE_TEXT = 'No score: credit bureau unavailable';

/** The officer's live (latest) recommendation, or null. */
export function liveRecommendation(actions: ReviewAction[]): ReviewAction | null {
  const recs = actions.filter((a) => a.kind === 'RECOMMENDATION');
  return recs.length ? recs[recs.length - 1]! : null;
}

/** The terms the committee is voting on: the live recommendation's, else the requested ones. */
export function recommendedTerms(detail: Pick<ApplicationDetail, 'application' | 'reviewActions'>): { amount: number; tenorMonths: number } {
  const rec = liveRecommendation(detail.reviewActions);
  return {
    amount: rec?.amountCentavos ?? detail.application.amount,
    tenorMonths: rec?.tenorMonths ?? detail.application.tenorMonths,
  };
}

/** Score and grade as one line for the pack and agenda ("718 · B"), or the no-score text. */
export function scoreText(score: number | null, grade: string | null, short = false): string {
  if (score === null) return short ? 'No score' : NO_SCORE_TEXT;
  return grade ? `${score} · ${grade}` : String(score);
}

/** Votes so far as "y of quorum" approvals. */
export function votesText(row: Pick<AgendaRow, 'approvals' | 'quorum'>): string {
  return `${row.approvals} of ${row.quorum}`;
}

/** Selection rule for the screen: the `?case=` row if listed, else the oldest waiting case, else the newest resolved. */
export function selectCase(agenda: { waiting: AgendaRow[]; resolved: AgendaRow[] }, requested?: string): AgendaRow | null {
  const all = [...agenda.waiting, ...agenda.resolved];
  return all.find((r) => r.applicationId === requested) ?? agenda.waiting[0] ?? agenda.resolved[0] ?? null;
}
