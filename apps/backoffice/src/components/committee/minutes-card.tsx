import { CaseCard } from '@/components/case/case-card';
import type { CommitteeDetail } from '@/lib/types';

/** Generated minutes, shown once the committee has resolved the case. */
export function MinutesCard({ committee }: { committee: CommitteeDetail }) {
  const resolution = committee.resolution;
  if (!resolution) return null;
  return (
    <CaseCard title="Minutes" tag={resolution.outcome === 'APPROVED' ? 'Approved' : 'Declined'}>
      <pre className="font-sans text-sm leading-relaxed whitespace-pre-wrap" data-testid="minutes">{resolution.minutes}</pre>
    </CaseCard>
  );
}
