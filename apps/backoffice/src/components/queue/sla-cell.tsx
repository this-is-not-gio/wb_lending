import { slaLabel, type SlaTone } from '@/lib/queues';
import type { SlaState } from '@/lib/types';
import { Mono } from '@/components/typography';
import { cn } from '@/lib/utils';

const TONE_CLASS: Record<SlaTone, string> = {
  ok: 'text-success',
  warn: 'text-warning',
  bad: 'text-danger',
  critical: 'text-danger font-extrabold',
  none: 'text-muted-foreground',
};

/** "5h left" green, "45m left" amber, "2h over" red, "20h over" red and bold; a dash for closed cases. */
export function SlaCell({ minutesLeft, state }: { minutesLeft: number | null; state: SlaState | null }) {
  const { text, tone } = slaLabel(minutesLeft, state);
  return (
    <Mono className={cn('text-xs font-semibold', TONE_CLASS[tone])}>
      <span data-tone={tone}>{text}</span>
    </Mono>
  );
}
