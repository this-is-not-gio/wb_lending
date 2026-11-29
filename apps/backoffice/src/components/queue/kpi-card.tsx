import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';

type KpiTone = 'neutral' | 'warning' | 'danger';

const VALUE_CLASS: Record<KpiTone, string> = {
  neutral: 'text-foreground',
  warning: 'text-warning',
  danger: 'text-danger',
};

/** One SLA headline number with a one-line hint. */
export function KpiCard({ label, value, hint, tone = 'neutral' }: { label: string; value: number; hint: string; tone?: KpiTone }) {
  return (
    <Card className="py-4" data-slot="kpi-card">
      <CardContent className="space-y-1">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
        <p className={cn('font-mono text-3xl font-extrabold tabular-nums', VALUE_CLASS[tone])} data-testid="kpi-value">
          {value}
        </p>
        <p className="text-xs text-muted-foreground">{hint}</p>
      </CardContent>
    </Card>
  );
}
