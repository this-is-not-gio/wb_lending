import { CaseCard, KeyValues } from '@/components/case/case-card';
import { bureauEffect, bureauFileLabel } from '@/lib/checks';
import type { DecisionRecord } from '@/lib/types';
import { cn } from '@/lib/utils';

export function BureauCard({ decision }: { decision: DecisionRecord | null }) {
  const bureau = decision?.inputSnapshot.bureau;
  return (
    <CaseCard title="Credit bureau" tag="Simulated">
      {bureau ? (
        <KeyValues single items={[
          ['Provider', 'Simulated credit bureau'],
          ['File', <span key="f" className={cn(bureau.status === 'UNAVAILABLE' && 'text-danger')}>{bureauFileLabel(bureau)}</span>],
          ['Outcome effect', bureauEffect(bureau)],
        ]} />
      ) : (
        <p className="text-sm text-muted-foreground">No bureau result yet.</p>
      )}
    </CaseCard>
  );
}
