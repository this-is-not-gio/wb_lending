import { gradeTone, type GradeTone } from '@/lib/grade';
import { cn } from '@/lib/utils';

const TONE_CLASS: Record<GradeTone, string> = {
  success: 'bg-success-bg text-success',
  info: 'bg-info-bg text-info',
  warning: 'bg-warning-bg text-warning',
  orange: 'bg-warning text-white',
  danger: 'bg-danger text-white',
  none: '',
};

/** Small square tile with the letter grade, green at A to red at E. A dash when there is no grade. */
export function GradeTile({ grade }: { grade: string | null }) {
  if (!grade) return <span className="text-muted-foreground">—</span>;
  const tone = gradeTone(grade);
  return (
    <span
      data-tone={tone}
      aria-label={`Grade ${grade}`}
      className={cn('inline-flex size-7 items-center justify-center rounded-md text-sm font-extrabold', TONE_CLASS[tone])}
    >
      {grade}
    </span>
  );
}
