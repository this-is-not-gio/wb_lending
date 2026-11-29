import { CaseCard, KeyValues } from '@/components/case/case-card';
import { formatRecordValue } from '@/lib/decision';
import { formatCentavos } from '@/lib/money';
import type { Applicant, DecisionRecord } from '@/lib/types';

const yn = (v: unknown) => (v ? 'Yes' : 'No');
const peso = (v: unknown) => (typeof v === 'number' && Number.isSafeInteger(v) ? formatCentavos(v) : '—');

/** Reads the decision's input snapshot (what the engine saw); falls back to the applicant when there is no decision. */
export function RelationshipCard({ decision, applicant }: { decision: DecisionRecord | null; applicant: Applicant }) {
  const snapshot = decision?.inputSnapshot.applicant as unknown as Record<string, unknown> | undefined;
  const fallback = applicant as Record<string, unknown>;
  const get = (snapshotKey: string, applicantKey: string) => (snapshot ? snapshot[snapshotKey] : fallback[applicantKey]);
  const years = get('yearsAsCustomer', 'yearsAsCustomer');
  return (
    <CaseCard title="Relationship" tag="Simulated core banking">
      <KeyValues single items={[
        ['Customer since', typeof years === 'number' ? `${years} years` : formatRecordValue('years', years)],
        ['Verified monthly income', peso(get('verifiedMonthlyIncomeCentavos', 'verifiedMonthlyIncomeCentavos'))],
        ['Declared monthly income', peso(get('declaredMonthlyIncomeCentavos', 'declaredMonthlyIncomeCentavos'))],
        ['Monthly obligations', peso(get('existingMonthlyObligationsCentavos', 'monthlyObligationsCentavos'))],
        ['Stable inflow', yn(get('stableInflow', 'stableInflow'))],
        ['Recent missed payment', yn(get('recentMissedPayment', 'recentMissedPayment'))],
      ]} />
    </CaseCard>
  );
}
