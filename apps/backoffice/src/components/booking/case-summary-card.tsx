import Link from 'next/link';
import { CaseCard, FieldGrid } from '@/components/case/case-card';
import { GradeTile } from '@/components/case/grade-tile';
import { Mono } from '@/components/typography';
import { Button } from '@/components/ui/button';
import { formatCentavos } from '@/lib/money';
import type { ApplicationDetail } from '@/lib/types';

/** The selected case at a glance: reference, applicant, product, the amount and tenor being booked, grade and decision. */
export function CaseSummaryCard({ detail }: { detail: ApplicationDetail }) {
  const { application: a, product, decision, approvedTerms, bookingRequest } = detail;
  // Once prepared, the frozen booking terms are the approved terms.
  const amount = approvedTerms?.amount ?? bookingRequest?.amount ?? a.amount;
  const tenor = approvedTerms?.tenorMonths ?? bookingRequest?.tenorMonths ?? a.tenorMonths;
  const grade = approvedTerms?.grade ?? bookingRequest?.grade ?? decision?.grade ?? null;
  return (
    <CaseCard
      title="Case summary"
      tag={<Mono>{a.reference}</Mono>}
    >
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="truncate text-lg font-extrabold tracking-tight">{a.applicant.fullName}</p>
            <p className="text-sm text-muted-foreground">{product.name}</p>
          </div>
          <GradeTile grade={grade} />
        </div>
        <FieldGrid
          items={[
            ['Approved amount', formatCentavos(amount)],
            ['Tenor', `${tenor} months`],
            ['Decision', decision ? decision.outcome : '—'],
            ['Score', decision?.score ?? '—'],
          ]}
        />
        <div className="flex justify-end">
          <Button asChild variant="outline" size="sm">
            <Link href={`/cases/${a.id}`}>Open case</Link>
          </Button>
        </div>
      </div>
    </CaseCard>
  );
}
