import { Badge } from '@/components/ui/badge';
import { statusMeta, type StatusTone } from '@/lib/status';
import { cn } from '@/lib/utils';

const TONE_CLASS: Record<StatusTone, string> = {
  neutral: 'border-transparent bg-secondary text-secondary-foreground',
  info: 'border-transparent bg-info-bg text-info',
  warning: 'border-transparent bg-warning-bg text-warning',
  success: 'border-transparent bg-success-bg text-success',
  danger: 'border-transparent bg-danger-bg text-danger',
  dark: 'border-transparent bg-primary text-primary-foreground',
};

/** Plain-English, colour-toned status badge. Unknown statuses show the raw value in neutral. */
export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const { label, tone } = statusMeta(status);
  return (
    <Badge variant="outline" data-tone={tone} className={cn('font-semibold', TONE_CLASS[tone], className)}>
      {label}
    </Badge>
  );
}
