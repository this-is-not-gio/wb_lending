'use client';
import { useState } from 'react';
import { AlertTriangle, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { DegradedService } from '@/lib/types';

const MODE_LABEL: Record<string, string> = { OUTAGE: 'Outage', TIMEOUT: 'Timeout' };

/**
 * One banner for every simulated service that is not Normal (screening-simulator design 13). With several outages
 * the banner says how many there are and the user steps through them with the arrows.
 */
export function DegradedServicesBanner({ services }: { services: DegradedService[] }) {
  const [index, setIndex] = useState(0);
  if (services.length === 0) return null;
  const i = Math.min(index, services.length - 1);
  const current = services[i];
  const many = services.length > 1;
  const go = (step: number) => setIndex((i + step + services.length) % services.length);

  return (
    <div className="px-4 pt-4 md:px-6 lg:px-8" data-testid="degraded-services">
      <div
        role="alert"
        aria-live="polite"
        className="flex items-start gap-3 rounded-xl border border-warning/30 bg-warning-bg px-4 py-3 text-sm text-warning"
      >
        <AlertTriangle className="mt-0.5 size-5 shrink-0" />
        <div className="min-w-0 flex-1 space-y-1">
          <p className="font-semibold">
            {many ? `${services.length} services degraded` : 'Service degraded'}
            <span className="font-normal"> · {current.label} ({MODE_LABEL[current.mode] ?? current.mode})</span>
          </p>
          <p data-testid="degraded-service-message">{current.banner}</p>
        </div>
        {many && (
          <div className="flex shrink-0 items-center gap-1">
            <Button type="button" variant="ghost" size="icon" className="size-7" aria-label="Previous outage" onClick={() => go(-1)}>
              <ChevronLeft />
            </Button>
            <span className="tabular-nums text-xs" data-testid="degraded-service-position">
              {i + 1} of {services.length}
            </span>
            <Button type="button" variant="ghost" size="icon" className="size-7" aria-label="Next outage" onClick={() => go(1)}>
              <ChevronRight />
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
