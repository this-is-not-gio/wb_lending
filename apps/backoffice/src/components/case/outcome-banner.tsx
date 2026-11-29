import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';
import { caseBanner, type BannerTone } from '@/lib/case-banner';
import type { DecisionRecord } from '@/lib/types';
import { cn } from '@/lib/utils';

const TONE: Record<BannerTone, { box: string; Icon: typeof CheckCircle2 }> = {
  ok: { box: 'border-success/30 bg-success-bg text-success', Icon: CheckCircle2 },
  warn: { box: 'border-warning/30 bg-warning-bg text-warning', Icon: AlertTriangle },
  danger: { box: 'border-danger/30 bg-danger-bg text-danger', Icon: XCircle },
};

export function OutcomeBanner({ decision }: { decision: DecisionRecord | null }) {
  const banner = caseBanner(decision);
  if (!banner) return null;
  const { box, Icon } = TONE[banner.tone];
  return (
    <div role="status" data-tone={banner.tone} className={cn('flex items-start gap-3 rounded-xl border px-4 py-3 text-sm', box)}>
      <Icon className="mt-0.5 size-5 shrink-0" />
      <p>
        <strong className="font-semibold">{banner.headline}.</strong> {banner.detail}
      </p>
    </div>
  );
}
