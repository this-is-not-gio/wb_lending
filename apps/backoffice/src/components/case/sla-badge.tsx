import { Clock } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { slaLabel, type SlaTone } from '@/lib/queues';
import type { SlaState } from '@/lib/types';
import { cn } from '@/lib/utils';

const TONE_CLASS: Record<SlaTone, string> = {
  ok: 'border-transparent bg-success-bg text-success',
  warn: 'border-transparent bg-warning-bg text-warning',
  bad: 'border-transparent bg-danger-bg text-danger',
  critical: 'border-transparent bg-danger-bg font-extrabold text-danger',
  none: '',
};

/** "5h left" / "2h over" chip beside the status badge, toned like the queue's SLA column. Closed cases show nothing. */
export function SlaBadge({ minutesLeft, state }: { minutesLeft: number | null; state: SlaState | null }) {
  const { text, tone } = slaLabel(minutesLeft, state);
  if (tone === 'none') return null;
  return (
    <Badge variant="outline" data-tone={tone} data-slot="sla-badge" className={cn('font-semibold tabular-nums', TONE_CLASS[tone])}>
      <Clock aria-hidden /> {text}
    </Badge>
  );
}
