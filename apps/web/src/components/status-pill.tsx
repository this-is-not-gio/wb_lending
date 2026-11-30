import { cn } from '@/lib/utils';

const TONE: Record<string, string> = {
  'Offer ready': 'bg-success-bg text-success',
  'Sign your agreement': 'bg-warning-bg text-warning',
  'Action needed': 'bg-warning-bg text-warning',
  'Signed, preparing your loan': 'bg-info-bg text-info',
  Disbursed: 'bg-primary text-primary-foreground',
  'Not approved': 'bg-danger-bg text-danger',
  'Offer declined': 'bg-secondary text-secondary-foreground',
  Withdrawn: 'bg-secondary text-secondary-foreground',
};

/** The borrower status label as a pill. The label comes from the API; the portal never sees the internal status. */
export function StatusPill({ label, className }: { label: string; className?: string }) {
  return (
    <span
      data-slot="status-pill"
      className={cn('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold', TONE[label] ?? 'bg-info-bg text-info', className)}
    >
      {label}
    </span>
  );
}
