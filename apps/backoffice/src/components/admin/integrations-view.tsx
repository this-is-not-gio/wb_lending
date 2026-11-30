'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Plug, TriangleAlert } from 'lucide-react';
import { setAdapterMode } from '@/app/actions';
import { PageHeader } from '@/components/typography';
import { CaseCard } from '@/components/case/case-card';
import { ProblemAlert } from '@/components/legacy';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { refusalMessage } from '@/lib/review';
import type { AdapterStatus, AdminAuditRow, CallOutcome, IntegrationAdapter, IntegrationCallRow, IntegrationsOverview } from '@/lib/types';

const WHEN: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Manila' };
const when = (iso: string) => new Date(iso).toLocaleString('en-PH', WHEN);

const MODE_LABEL: Record<string, string> = { NORMAL: 'Normal', OUTAGE: 'Outage', TIMEOUT: 'Timeout', REAL: 'Real time' };
const modeLabel = (m: string) => MODE_LABEL[m] ?? when(m);
const STATUS_LABEL: Record<AdapterStatus, string> = { HEALTHY: 'Healthy', OUTAGE: 'Outage', TIMEOUT: 'Timeout', OVERRIDDEN: 'Overridden' };
const STATUS_TONE: Record<AdapterStatus, string> = {
  HEALTHY: 'bg-success-bg text-success',
  OUTAGE: 'bg-danger-bg text-danger',
  TIMEOUT: 'bg-warning-bg text-warning',
  OVERRIDDEN: 'bg-warning-bg text-warning',
};
const OUTCOME_TONE: Record<CallOutcome, string> = {
  OK: 'text-success',
  OUTAGE: 'text-danger font-semibold',
  TIMEOUT: 'text-danger font-semibold',
  ERROR: 'text-danger font-semibold',
};
const PROVIDER_MODE_LABEL = { SIMULATED: 'Simulated', SANDBOX: 'Sandbox', LIVE: 'Live' } as const;
const NOT_AVAILABLE = 'Not available in this environment';

export function IntegrationsView({ overview, calls, audit }: { overview: IntegrationsOverview; calls: IntegrationCallRow[]; audit: AdminAuditRow[] }) {
  const { adapters, providerModes } = overview;
  const down = adapters.filter((a) => a.mode !== a.normalMode);
  const [service, setService] = useState('all');
  const shown = service === 'all' ? calls : calls.filter((c) => c.service === service);
  const label = (key: string) => adapters.find((a) => a.key === key)?.category ?? key;

  return (
    <div className="space-y-5">
      <PageHeader
        icon={<Plug />}
        title="Integrations"
        description="Every external service is a simulator. Switch one to stage a fallback; each change is recorded."
        className="mb-0"
      />

      {down.length > 0 && (
        <div className="space-y-2" data-testid="outage-banners">
          {down.map((a) => (
            <div key={a.key} role="status" className="flex items-start gap-2 rounded-md border border-warning/30 bg-warning-bg p-3 text-sm text-warning">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              <p>{a.banner}</p>
            </div>
          ))}
        </div>
      )}

      <Tabs defaultValue="providers">
        <TabsList className="rounded-lg border-0 bg-muted p-1">
          {[
            { value: 'providers', label: 'Providers', count: adapters.length },
            { value: 'calls', label: 'Call log', count: calls.length },
          ].map((t) => (
            <TabsTrigger
              key={t.value}
              value={t.value}
              className="group mb-0 flex items-center gap-2 rounded-md border-0 px-3 py-1.5 data-[state=active]:bg-background data-[state=active]:shadow-sm"
            >
              {t.label}
              <span className="rounded-full bg-background/70 px-2 py-0.5 font-mono text-xs tabular-nums text-muted-foreground group-data-[state=active]:bg-primary group-data-[state=active]:text-primary-foreground">
                {t.count}
              </span>
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="providers" className="space-y-5">
          <CaseCard title="Providers" flush className="gap-0 pb-0">
            <ProviderTable adapters={adapters} />
            <div className="flex flex-wrap items-center gap-2 px-6 pb-5 pt-4 text-xs text-muted-foreground">
              <span className="font-semibold">Provider mode</span>
              {providerModes.map((p) => (
                <Button
                  key={p.mode}
                  type="button"
                  size="sm"
                  variant={p.available ? 'secondary' : 'outline'}
                  disabled={!p.available}
                  title={p.available ? undefined : NOT_AVAILABLE}
                >
                  {PROVIDER_MODE_LABEL[p.mode]}
                </Button>
              ))}
              <span>{NOT_AVAILABLE}: Sandbox and Live.</span>
            </div>
          </CaseCard>

          <CaseCard title="Configuration activity">
            {audit.length === 0 ? (
              <p className="text-sm text-muted-foreground">No configuration changes yet.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {audit.map((r) => (
                  <li key={r.id} className="flex flex-wrap justify-between gap-2">
                    <span>{r.actor.name} set {label(r.target)} mode {r.from ?? '—'} → {r.to ?? '—'}</span>
                    <span className="text-xs text-muted-foreground">{when(r.at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </CaseCard>
        </TabsContent>

        <TabsContent value="calls">
          <CaseCard
            title="Call log"
            flush
            className="gap-0 pb-0"
            tag={
              <Select value={service} onValueChange={setService}>
                <SelectTrigger aria-label="Filter by service" className="w-44"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All services</SelectItem>
                  {adapters.map((a) => <SelectItem key={a.key} value={a.key}>{a.category}</SelectItem>)}
                </SelectContent>
              </Select>
            }
          >
            {shown.length === 0 ? (
              <p className="px-6 pb-5 text-sm text-muted-foreground">No calls yet.</p>
            ) : (
              <Table className="[&_td:first-child]:pl-6 [&_td:last-child]:pr-6 [&_th:first-child]:pl-6 [&_th:last-child]:pr-6">
                <TableHeader>
                  <TableRow>
                    <TableHead>Time</TableHead><TableHead>Service</TableHead><TableHead>Operation</TableHead>
                    <TableHead>Case</TableHead><TableHead>Outcome</TableHead><TableHead className="text-right">Latency</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {shown.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell>{when(c.at)}</TableCell>
                      <TableCell>{label(c.service)}</TableCell>
                      <TableCell>{c.operation}</TableCell>
                      <TableCell>{c.applicationRef ?? '—'}</TableCell>
                      <TableCell data-testid="call-outcome" className={OUTCOME_TONE[c.outcome]}>{c.outcome}</TableCell>
                      <TableCell className="text-right">{c.latencyMs} ms</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CaseCard>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function ProviderTable({ adapters }: { adapters: IntegrationAdapter[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const change = (key: string, mode: string) =>
    start(async () => {
      setError(null);
      const res = await setAdapterMode(key, mode);
      if (res.ok) router.refresh();
      else setError(refusalMessage(res.problem)); // the select is driven by the stored mode, so it falls back by itself
    });

  return (
    <div className="space-y-3">
      {error && <div className="px-6"><ProblemAlert detail={error} /></div>}
      <Table className="[&_td:first-child]:pl-6 [&_td:last-child]:pr-6 [&_th:first-child]:pl-6 [&_th:last-child]:pr-6">
        <TableHeader>
          <TableRow>
            <TableHead>Category</TableHead><TableHead>Provider</TableHead><TableHead>Mode</TableHead><TableHead>Status</TableHead>
            <TableHead>Last call</TableHead><TableHead>If unavailable</TableHead><TableHead>Simulate</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {adapters.map((a) => (
            <TableRow key={a.key}>
              <TableCell className="font-semibold">{a.category}</TableCell>
              <TableCell>{a.provider}</TableCell>
              <TableCell><Badge variant="secondary">Simulated</Badge></TableCell>
              <TableCell>
                <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_TONE[a.status]}`}>{STATUS_LABEL[a.status]}</span>
              </TableCell>
              <TableCell className="text-xs text-muted-foreground">{a.lastCall ? `${a.lastCall.outcome} · ${a.lastCall.operation} · ${when(a.lastCall.at)}` : '—'}</TableCell>
              <TableCell>{a.fallback}</TableCell>
              <TableCell>
                <div className="flex items-center gap-2">
                  {a.modesAllowed.length > 1 ? (
                    <Select value={a.mode} disabled={pending} onValueChange={(v) => change(a.key, v)}>
                      <SelectTrigger aria-label={`${a.category} mode`} className="w-32"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {a.modesAllowed.map((m) => <SelectItem key={m} value={m}>{modeLabel(m)}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  ) : (
                    <span className="text-sm">{modeLabel(a.mode)}</span>
                  )}
                  {a.mode !== a.normalMode && (
                    <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => change(a.key, a.normalMode)}>Restore</Button>
                  )}
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
