import { describe, expect, it } from 'vitest';
import { liveRecommendation, NO_SCORE_TEXT, recommendedTerms, scoreText, selectCase, votesText } from './committee';
import type { AgendaRow, ReviewAction } from './types';

const rec = (id: number, kind: ReviewAction['kind'], amount: number | null, tenor: number | null): ReviewAction => ({
  id, kind, action: 'APPROVE', actorId: 'u', actorName: 'U', reasonCode: null, note: null, amountCentavos: amount, tenorMonths: tenor, createdAt: 'x',
});
const row = (id: string): AgendaRow => ({
  applicationId: id, reference: id, applicantName: id, amount: 1, tenorMonths: 1, score: null, grade: null, approvals: 0, voted: 0,
  quorum: 2, memberCount: 3, status: 'PENDING_COMMITTEE', routedAt: 'x', myVote: null, reason: 'NO_GRADE', reasonText: 'no score or grade',
});

describe('committee helpers', () => {
  it('takes the latest recommendation as the live one', () => {
    const actions = [rec(1, 'RECOMMENDATION', 100, 6), rec(2, 'APPROVAL', null, null), rec(3, 'RECOMMENDATION', 200, 12)];
    expect(liveRecommendation(actions)?.id).toBe(3);
    expect(liveRecommendation([])).toBeNull();
  });

  it('uses the recommended terms, falling back to the requested ones', () => {
    const application = { amount: 500, tenorMonths: 36 } as never;
    expect(recommendedTerms({ application, reviewActions: [rec(1, 'RECOMMENDATION', 200, 12)] })).toEqual({ amount: 200, tenorMonths: 12 });
    expect(recommendedTerms({ application, reviewActions: [] })).toEqual({ amount: 500, tenorMonths: 36 });
  });

  it('shows the score and grade, or the no-score text', () => {
    expect(scoreText(718, 'B')).toBe('718 · B');
    expect(scoreText(null, null)).toBe(NO_SCORE_TEXT);
    expect(scoreText(null, null, true)).toBe('No score');
  });

  it('shows votes as y of quorum', () => {
    expect(votesText({ approvals: 1, quorum: 2 })).toBe('1 of 2');
  });

  it('selects the requested case, else the first waiting, else the first resolved', () => {
    const agenda = { waiting: [row('w1'), row('w2')], resolved: [row('r1')] };
    expect(selectCase(agenda, 'r1')?.applicationId).toBe('r1');
    expect(selectCase(agenda, 'nope')?.applicationId).toBe('w1');
    expect(selectCase(agenda)?.applicationId).toBe('w1');
    expect(selectCase({ waiting: [], resolved: [row('r1')] })?.applicationId).toBe('r1');
    expect(selectCase({ waiting: [], resolved: [] })).toBeNull();
  });
});
