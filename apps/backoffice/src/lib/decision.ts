import { formatCentavos } from './money';
import type { DecisionRecord, RuleResult } from './types';

/** Basis points to a percent string using integer maths only: 2950 -> "29.50%", 60 -> "0.60%". */
export function formatBasisPoints(bp: number | null | undefined): string {
  if (bp === null || bp === undefined || !Number.isSafeInteger(bp)) return '—';
  const sign = bp < 0 ? '-' : '';
  const abs = Math.abs(bp);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}%`;
}

/** Probability of default arrives as integer basis points (PD % x 100). */
export const formatProbabilityOfDefault = formatBasisPoints;

const RULE_LABELS: Record<string, string> = {
  age: 'Age',
  sanctions: 'Sanctions / watchlist',
  default: 'Existing default',
  dti: 'Debt-to-income',
  mismatch: 'Verified vs declared income',
  thin: 'Bureau file',
  limit: 'Amount vs auto-approve limit',
  screening: 'AML screening',
};

export const ruleLabel = (id: string) => RULE_LABELS[id] ?? id;

/** Rule value shown to staff: centavo values as pesos, DTI as a percent, flags as Yes/No. */
export function formatRuleValue(rule: Pick<RuleResult, 'id' | 'value'>): string {
  const { id, value } = rule;
  if (value === null || value === undefined) return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'number') {
    if (id === 'dti') return formatBasisPoints(value);
    if (id === 'mismatch' || id === 'limit') return formatCentavos(value);
    return String(value);
  }
  return value;
}

/** Thresholds embed raw centavos (e.g. "<= 30000000"); show them as pesos. */
export function formatRuleThreshold(rule: Pick<RuleResult, 'id' | 'threshold'>): string {
  const { id, threshold } = rule;
  if (id === 'dti') {
    const m = /^<=\s*(\d+) bps$/.exec(threshold);
    return m ? `≤ ${formatBasisPoints(Number(m[1]))}` : threshold;
  }
  if (id === 'limit') {
    const m = /^<=\s*(\d+)$/.exec(threshold);
    return m ? `≤ ${formatCentavos(Number(m[1]))}` : threshold;
  }
  return threshold;
}

/** Decision bands and score clamp. A test pins these to the engine config (PL_BANDS, PL_SCORE_3_2). */
export const SCORE_MIN = 450;
export const SCORE_MAX = 820;
export const DECLINE_BELOW = 600;
export const APPROVE_FROM = 700;

/** Position of a score along the 450-820 scale as a whole percent (0..100), integer maths. */
export function scorePosition(score: number): number {
  const clamped = Math.min(SCORE_MAX, Math.max(SCORE_MIN, score));
  return Math.round(((clamped - SCORE_MIN) * 100) / (SCORE_MAX - SCORE_MIN));
}

/** Why a record carries no score: a failed knockout ended the pipeline, otherwise the bureau was unavailable. */
export function notScoredReason(decision: Pick<DecisionRecord, 'ruleResults'>): string {
  const knockout = decision.ruleResults.some((r) => r.type === 'KNOCKOUT' && !r.passed);
  return knockout ? 'A knockout rule ended the pipeline.' : 'Credit bureau unavailable.';
}

/** Value shown in the decision record sheet. Money keys (…Centavos) show pesos with the raw centavos in brackets. */
export function formatRecordValue(key: string, value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'number' && /Centavos$/.test(key) && Number.isSafeInteger(value)) {
    return `${formatCentavos(value)} [${value}]`;
  }
  if (Array.isArray(value)) return value.length ? value.join(', ') : 'None';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}
