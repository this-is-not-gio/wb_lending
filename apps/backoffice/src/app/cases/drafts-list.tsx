import Link from 'next/link';
import { formatCentavos } from '@/lib/money';
import { Button } from '@/components/ui/button';
import type { DraftSummary } from '@/lib/types';

/** The officer's saved drafts, shown above the cases; renders nothing when there are none. */
export function DraftsList({ drafts }: { drafts: DraftSummary[] }) {
  if (drafts.length === 0) return null;
  return (
    <section aria-label="My drafts" className="rounded-lg border border-slate-200 bg-white shadow-sm">
      <h2 className="border-b border-slate-200 px-4 py-3 text-sm font-semibold">My drafts</h2>
      <ul className="divide-y divide-slate-100 text-sm">
        {drafts.map((d) => (
          <li key={d.id} className="flex items-center justify-between gap-4 px-4 py-3">
            <div className="min-w-0">
              <p className="font-medium">{d.applicant.fullName}</p>
              <p className="text-xs text-slate-500">
                {d.product?.name ?? 'No product yet'}
                {d.amount !== null && ` · ${formatCentavos(d.amount)}`} · {d.source}
                {d.flags.length > 0 && ` · ${d.flags.length} to check`} · saved {new Date(d.updatedAt).toLocaleString('en-PH')}
              </p>
            </div>
            <Button asChild variant="outline" size="sm">
              <Link href={`/cases/new?draft=${d.id}`}>Resume</Link>
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
