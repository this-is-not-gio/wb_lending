import { bureauFileLabel } from './checks';
import { formatBasisPoints } from './decision';
import { formatCentavos } from './money';
import type { Applicant, ApplicationView, DecisionRecord } from './types';

function ageOn(dateOfBirth: string, on: Date): number | null {
  const dob = new Date(dateOfBirth);
  if (Number.isNaN(dob.getTime())) return null;
  let age = on.getFullYear() - dob.getFullYear();
  const beforeBirthday = on.getMonth() < dob.getMonth() || (on.getMonth() === dob.getMonth() && on.getDate() < dob.getDate());
  if (beforeBirthday) age -= 1;
  return age;
}

/** Draft credit memo from the case data. The officer edits it and fills in "Recommendation:" themselves. */
export function buildCreditMemo({ application, applicant, decision }: {
  application: ApplicationView;
  applicant: Applicant;
  decision: DecisionRecord | null;
}): string {
  const snap = decision?.inputSnapshot;
  const age = ageOn(snap?.applicant.dateOfBirth ?? applicant.dateOfBirth, snap ? new Date(snap.decisionDate) : new Date());
  const lines: string[] = [
    'Generated from case data; edit before sending with your recommendation.',
    '',
    `Applicant: ${applicant.fullName}${age === null ? '' : `, ${age}`}.`,
    `Request: ${application.product.name} ${formatCentavos(application.amount)} over ${application.tenorMonths} months.`,
  ];
  if (snap) {
    lines.push(`Bureau: ${bureauFileLabel(snap.bureau)}.`);
    const years = snap.applicant.yearsAsCustomer;
    lines.push(`Relationship: customer for ${years} year${years === 1 ? '' : 's'}, verified monthly income ${formatCentavos(snap.applicant.verifiedMonthlyIncomeCentavos)}.`);
  }
  if (decision) {
    lines.push(decision.score === null
      ? 'Score: not scored.'
      : `Score: ${decision.score}${decision.grade ? ` (${decision.grade})` : ''}, PD ${formatBasisPoints(decision.probabilityOfDefaultBp)}.`);
    const factors: string[] = [];
    if (snap?.applicant.stableInflow) factors.push('Stable inflows to the bank account');
    if (snap) factors.push(`Customer for ${snap.applicant.yearsAsCustomer} years`);
    if (decision.dtiBasisPoints !== null) factors.push(`Debt-to-income ${formatBasisPoints(decision.dtiBasisPoints)}`);
    if (factors.length) lines.push(`Key factors: ${factors.join('; ')}.`);
    if (decision.reasons.length) lines.push(`Referral: ${decision.reasons.map((r) => r.staff.replace(/\.$/, '')).join('; ')}.`);
  }
  lines.push('Recommendation: ');
  return lines.join('\n');
}
