import { Check, X } from 'lucide-react';
import { CaseCard } from '@/components/case/case-card';
import { cn } from '@/lib/utils';
import type { BookingChecklist } from '@/lib/types';

/** One row per checklist item: pass/fail icon, label and the detail naming what is missing. The API computes it. */
export function ChecklistCard({ checklist }: { checklist: BookingChecklist }) {
  const failed = checklist.items.filter((i) => !i.passed).length;
  return (
    <CaseCard title="Pre-booking checklist" tag={failed === 0 ? 'All checks passed' : `${failed} to fix`}>
      <ul className="divide-y divide-hairline">
        {checklist.items.map((item) => (
          <li key={item.code} data-testid="checklist-item" data-passed={item.passed} className="flex items-start gap-3 py-2.5 first:pt-0 last:pb-0">
            <span
              aria-hidden="true"
              className={cn(
                'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full',
                item.passed ? 'bg-success-bg text-success' : 'bg-danger-bg text-danger',
              )}
            >
              {item.passed ? <Check className="size-3.5" /> : <X className="size-3.5" />}
            </span>
            <div className="min-w-0 text-sm">
              <p className="font-semibold">
                {item.label}
                <span className="sr-only">{item.passed ? ' (passed)' : ' (not passed)'}</span>
              </p>
              <p className="text-muted-foreground">{item.detail}</p>
            </div>
          </li>
        ))}
      </ul>
    </CaseCard>
  );
}
