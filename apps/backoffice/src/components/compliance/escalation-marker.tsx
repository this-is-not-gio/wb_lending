import { ShieldAlert } from 'lucide-react';
import { reasonText, screeningText } from '@/lib/screening';
import type { AmlEscalationView } from '@/lib/types';

const whenFormat: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' };

/** Read-only marker on a case that was escalated to Compliance. It carries no action: the PRD defines none. */
export function EscalationMarker({ escalation }: { escalation: AmlEscalationView | null | undefined }) {
  if (!escalation) return null;
  return (
    <div role="status" data-testid="escalation-marker" className="flex items-start gap-3 rounded-xl border border-warning/30 bg-warning-bg px-4 py-3 text-sm text-warning">
      <ShieldAlert className="mt-0.5 size-5 shrink-0" />
      <div className="space-y-1">
        <p className="font-semibold">Escalated to Compliance</p>
        <p>
          This application was declined after a sanctions screening. Compliance has been notified for review.
          The decline stands, and no further action is needed from you.
        </p>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 pt-1 text-xs">
          <dt className="font-semibold">Screening</dt>
          <dd>{screeningText(escalation.screening)}</dd>
          <dt className="font-semibold">Reason</dt>
          <dd>{escalation.reasonCodes.map(reasonText).join(', ')}</dd>
          <dt className="font-semibold">Escalated</dt>
          <dd>{new Date(escalation.escalatedAt).toLocaleString('en-PH', whenFormat)}</dd>
        </dl>
      </div>
    </div>
  );
}
