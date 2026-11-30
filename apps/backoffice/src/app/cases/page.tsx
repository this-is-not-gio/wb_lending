import Link from 'next/link';
import { FolderOpen } from 'lucide-react';
import { getMe, listApplications, listAwaitingScreening, listDrafts } from '@/lib/api';
import { DraftsList } from './drafts-list';
import { kpis, parseTab, queueDescription, queueTabs } from '@/lib/queues';
import { KpiCard } from '@/components/queue/kpi-card';
import { QueueRow } from '@/components/queue/queue-row';
import { QueueTabs } from '@/components/queue/queue-tabs';
import { PageHeader } from '@/components/typography';
import { Button } from '@/components/ui/button';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';

const COLUMNS = ['Applicant', 'Product', 'Amount', 'Status', 'Reason', 'Grade', 'SLA', 'Owner'];

export default async function CasesPage({ searchParams }: { searchParams: Promise<{ tab?: string | string[]; awaiting?: string | string[] }> }) {
  const { tab: tabParam, awaiting: awaitingParam } = await searchParams;
  const awaitingFilter = awaitingParam === 'aml-screening';
  const tab = parseTab(tabParam);
  // One unfiltered call, so the tab counts and KPI cards always agree.
  const [me, apps, awaiting] = await Promise.all([getMe(), listApplications(), listAwaitingScreening()]);
  // Drafts are private to the officer who saved them; only a loan officer has any.
  const drafts = me.role === 'LOAN_OFFICER' ? await listDrafts() : [];
  const lists = queueTabs(apps, me.role);
  const k = kpis(apps);
  // The "Awaiting AML screening" chip replaces the tab's rows with the held cases (screening-simulator design 14).
  const rows = awaitingFilter ? awaiting : lists[tab];

  return (
    <div className="space-y-6">
      <PageHeader
        icon={<FolderOpen />}
        title="Work queues"
        description={queueDescription(me.role)}
        actions={
          me.role === 'LOAN_OFFICER' ? (
            <Button asChild>
              <Link href="/cases/new">New application</Link>
            </Button>
          ) : undefined
        }
      />

      <DraftsList drafts={drafts} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Breached SLA" value={k.breached} hint="Overdue in their current stage" tone="danger" />
        <KpiCard label="Due within 2 hours" value={k.dueSoon} hint="Needs action soon" tone="warning" />
        <KpiCard label="Way past SLA" value={k.wayPast} hint="Overdue by more than the stage target" tone="danger" />
        <KpiCard label="Total applications" value={k.total} hint="Across every status" />
      </div>

      <div className="space-y-3">
        <QueueTabs
          active={tab}
          counts={{ mine: lists.mine.length, open: lists.open.length, closed: lists.closed.length, all: lists.all.length }}
        />

        {(awaiting.length > 0 || awaitingFilter) && (
          <div className="flex flex-wrap items-center gap-2 text-sm" data-testid="awaiting-screening-filter">
            <Button asChild size="sm" variant={awaitingFilter ? 'default' : 'outline'}>
              <Link href={awaitingFilter ? '/cases' : '/cases?awaiting=aml-screening'}>Awaiting AML screening ({awaiting.length})</Link>
            </Button>
            {awaitingFilter && <span className="text-muted-foreground">Held until AML screening completes. Re-run screening on each case once the service is back.</span>}
          </div>
        )}

        {rows.length === 0 ? (
          <div className="rounded-lg border bg-card px-4 py-12 text-center shadow-sm">
            <p className="font-semibold">Queue is clear</p>
            <p className="mt-1 text-sm text-muted-foreground">Nothing here right now.</p>
          </div>
        ) : (
          <ScrollArea className="rounded-lg border bg-card shadow-sm">
            <table className="min-w-full text-sm">
              <thead className="bg-muted text-left text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  {COLUMNS.map((h) => (
                    <th key={h} className={`px-4 py-3 font-semibold ${h === 'Amount' ? 'text-right' : ''}`}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((a) => (
                  <QueueRow key={a.id} app={a} />
                ))}
              </tbody>
            </table>
            <ScrollBar orientation="horizontal" />
          </ScrollArea>
        )}
      </div>
    </div>
  );
}
