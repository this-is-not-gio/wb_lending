import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { TenantCard as Tenant } from '@/lib/types';

const LANGUAGE: Record<string, string> = { en: 'English', fil: 'Filipino' };

/** Read-only tenant facts (configuration, not data). */
export function TenantCard({ tenant }: { tenant: Tenant }) {
  const rows: [string, string][] = [
    ['Region', tenant.region],
    ['Currency', tenant.currency],
    ['Languages', tenant.languages.map((l) => LANGUAGE[l] ?? l).join(', ')],
    ['Holiday calendar', tenant.holidayCalendar],
  ];
  return (
    <Card>
      <CardHeader>
        <CardTitle>{tenant.name}</CardTitle>
        <p className="text-sm text-muted-foreground">Simulated single-tenant. These settings are read-only.</p>
      </CardHeader>
      <CardContent>
        <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-[10rem_1fr]">
          {rows.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="font-semibold text-muted-foreground">{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}
