import { ShieldAlert } from 'lucide-react';
import { screeningText } from '@/lib/screening';
import type { AmlEscalationView } from '@/lib/types';

const whenFormat: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' };

/** Read-only marker on a case that was escalated to Compliance. It carries no action: the PRD defines none. */
export function EscalationMarker({ escalation }: { escalation: AmlEscalationView | null | undefined }) {
  if (!escalation) return null;
  return (
    <div role="status" data-testid="escalation-marker" className="flex items-start gap-3 rounded-xl border border-warning/30 bg-warning-bg px-4 py-3 text-sm text-warning">
      <ShieldAlert className="mt-0.5 size-5 shrink-0" />
      <p>
        <strong className="font-semibold">Escalated to Compliance.</strong> Screening: {screeningText(escalation.screening)}
        {' · '}Reasons: {escalation.reasonCodes.join(', ')}
        {' · '}{new Date(escalation.escalatedAt).toLocaleString('en-PH', whenFormat)}. The decline stands; this case is read-only for Compliance.
      </p>
    </div>
  );
}
