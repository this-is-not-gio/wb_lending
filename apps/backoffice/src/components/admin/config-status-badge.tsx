import { Badge } from '@/components/ui/badge';
import { STATUS_LABEL } from '@/lib/config-form';
import type { ConfigStatus } from '@/lib/types';
import { cn } from '@/lib/utils';

const TONE: Record<ConfigStatus, string> = {
  DRAFT: 'border-transparent bg-warning-bg text-warning',
  IN_REVIEW: 'border-transparent bg-info-bg text-info',
  PUBLISHED: 'border-transparent bg-success-bg text-success',
  SUPERSEDED: 'border-transparent bg-secondary text-secondary-foreground',
  DISCARDED: 'border-transparent bg-secondary text-secondary-foreground',
};

/** A configuration version's status, e.g. "In review v7" when a version number is given. */
export function ConfigStatusBadge({ status, version, className }: { status: ConfigStatus; version?: number; className?: string }) {
  return (
    <Badge variant="outline" data-status={status} className={cn('font-semibold', TONE[status], className)}>
      {STATUS_LABEL[status]}
      {version !== undefined ? ` v${version}` : ''}
    </Badge>
  );
}
