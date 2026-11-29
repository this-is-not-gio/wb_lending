import { FileText } from 'lucide-react';
import { SlaBadge } from '@/components/case/sla-badge';
import { StatusBadge } from '@/components/status-badge';
import { Mono } from '@/components/typography';
import { DecisionRecordSheet } from '@/components/case/decision-record-sheet';
import { formatCentavos } from '@/lib/money';
import type { ApplicationView, DecisionRecord, Product, SlaState } from '@/lib/types';

const createdFormat: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' };

/** Applicant name as the title; facts line; status badge and Decision record on the right. */
export function CaseHeader({
  application,
  product,
  decision,
  fullName,
  sla = null,
}: {
  application: ApplicationView;
  product: Product;
  decision: DecisionRecord | null;
  fullName: string;
  sla?: { slaMinutesLeft: number | null; slaState: SlaState | null } | null;
}) {
  const config = decision?.productConfigVersion ?? String(product.configVersion);
  return (
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div className="flex min-w-0 items-start gap-4">
        <span
          aria-hidden
          data-slot="case-icon"
          className="mt-1 grid size-[42px] flex-none place-items-center rounded-[12px] border border-hairline bg-secondary text-foreground"
        >
          <FileText className="size-5" strokeWidth={1.8} />
        </span>
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold tracking-[-0.02em]">{fullName}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
            <span><strong className="font-semibold text-foreground">{application.product.name}</strong> · {formatCentavos(application.amount)} over {application.tenorMonths} months</span>
            <span aria-hidden>·</span>
            <span>Created {new Date(application.createdAt).toLocaleString('en-PH', createdFormat)}</span>
            <span aria-hidden>·</span>
            <Mono>{application.reference}</Mono>
            <span aria-hidden>·</span>
            <span>Config {config}</span>
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <StatusBadge status={application.status} />
        {sla && <SlaBadge minutesLeft={sla.slaMinutesLeft} state={sla.slaState} />}
        <DecisionRecordSheet decision={decision} />
      </div>
    </header>
  );
}
