import { formatCentavos } from './money';
import type { RuleResult } from './types';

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
