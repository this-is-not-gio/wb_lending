import type { DecisionRecord } from './types';

export type BannerTone = 'ok' | 'warn' | 'danger';
export interface CaseBanner { tone: BannerTone; headline: string; detail: string }

const join = (d: DecisionRecord) => d.reasons.map((r) => r.staff).join(' ');

/** Outcome banner text from the decision record; null when there is no decision yet. */
export function caseBanner(decision: DecisionRecord | null): CaseBanner | null {
  if (!decision) return null;
  switch (decision.outcome) {
    case 'APPROVE':
      return {
        tone: 'ok',
        headline: 'Auto-approved',
        detail: `Score ${decision.score ?? '—'} (${decision.grade ?? '—'}) in the auto-approve band; all policy rules passed.`,
      };
    case 'REFER':
      return { tone: 'warn', headline: 'Referred to human review', detail: join(decision) };
    case 'DECLINE':
      return {
        tone: 'danger',
        headline: 'Auto-declined',
        detail: `${join(decision)} The borrower sees plain-language reasons without scores.`.trim(),
      };
  }
}
