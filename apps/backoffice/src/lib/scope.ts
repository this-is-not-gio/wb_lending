import { formatCentavos } from './money';

/** "A–C" for a run of consecutive letters, otherwise "A, C". */
function gradeLabel(grades: string[]): string {
  const g = [...grades].sort();
  if (g.length === 1) return g[0];
  const consecutive = g.every((x, i) => i === 0 || x.charCodeAt(0) === g[i - 1].charCodeAt(0) + 1);
  return consecutive ? `${g[0]}–${g[g.length - 1]}` : g.join(', ');
}

/** The Scope cell of the users table: an approver's authority and grades, "—" for everyone else. Money stays integer centavos until here. */
export function scopeText(approvalLimitCentavos: number | null, allowedGrades: string[]): string {
  if (approvalLimitCentavos === null) return '—';
  const amount = formatCentavos(approvalLimitCentavos).replace(/\.00$/, '');
  return allowedGrades.length ? `Authority ${amount} · grades ${gradeLabel(allowedGrades)}` : `Authority ${amount}`;
}
