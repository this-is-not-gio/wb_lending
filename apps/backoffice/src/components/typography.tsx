import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Page title block: Manrope 800, tight tracking, optional description and actions. */
export function PageHeader({
  title,
  description,
  actions,
  icon,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  /** Optional icon shown in a tile beside the title. */
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('mb-6 flex flex-wrap items-start justify-between gap-3', className)}>
      <div className="flex items-start gap-3">
        {icon && (
          <div
            aria-hidden="true"
            className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground [&_svg]:size-5"
          >
            {icon}
          </div>
        )}
        <div>
          <h1 className="text-2xl font-extrabold tracking-[-0.02em]">{title}</h1>
          {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
        </div>
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

/** References, loan account numbers and codes render in the monospace face. */
export function Mono({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn('font-mono tabular-nums', className)}>{children}</span>;
}
