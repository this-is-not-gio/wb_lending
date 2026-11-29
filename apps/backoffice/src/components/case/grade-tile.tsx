import { cn } from '@/lib/utils';

const TONE: Record<string, string> = {
  A: 'bg-success-bg text-success',
  B: 'bg-success-bg text-success',
  C: 'bg-warning-bg text-warning',
  D: 'bg-danger-bg text-danger',
  E: 'bg-danger-bg text-danger',
};

/** Small square showing the risk grade; green for A/B through red for D/E. */
export function GradeTile({ grade, className }: { grade: string | null; className?: string }) {
  return (
    <span
      aria-label={grade ? `Grade ${grade}` : 'No grade'}
      className={cn(
        'inline-flex size-12 items-center justify-center rounded-lg text-2xl font-extrabold',
        grade ? (TONE[grade] ?? 'bg-secondary text-secondary-foreground') : 'bg-secondary text-muted-foreground',
        className,
      )}
    >
      {grade ?? '—'}
    </span>
  );
}
