import Link from 'next/link';
import { Users } from 'lucide-react';
import { ApiError, getApplication, getCommitteeAgenda, getMe } from '@/lib/api';
import { CommitteePackCard } from '@/components/committee/committee-pack-card';
import { MinutesCard } from '@/components/committee/minutes-card';
import { VotesCard } from '@/components/committee/votes-card';
import { StatusBadge } from '@/components/status-badge';
import { GradeTile } from '@/components/queue/grade-tile';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { initials } from '@/lib/initials';
import { Mono, PageHeader } from '@/components/typography';
import { selectCase, votesText } from '@/lib/committee';
import { formatCentavos } from '@/lib/money';
import type { AgendaRow } from '@/lib/types';
import { cn } from '@/lib/utils';

const COLUMNS = ['Applicant', 'Request', 'Reason', 'Grade', 'Votes', 'Status'];
const SUBTITLE = 'Cases above individual authority. Members vote; the decision needs 2 approvals.';

export default async function CommitteePage({ searchParams }: { searchParams: Promise<{ case?: string | string[]; tab?: string | string[] }> }) {
  const { case: caseParam, tab: tabParam } = await searchParams;
  const requested = Array.isArray(caseParam) ? caseParam[0] : caseParam;
  const me = await getMe();

  let agenda;
  try {
    agenda = await getCommitteeAgenda();
  } catch (e) {
    // The API refuses everyone but approvers; the sidebar already hides this screen from them.
    if (e instanceof ApiError && e.problem.status === 403) {
      return (
        <div className="space-y-6">
          <PageHeader icon={<Users />} title="Credit committee" description={SUBTITLE} />
          <div className="rounded-lg border bg-card px-4 py-12 text-center shadow-sm">
            <p className="font-semibold">Not available for your role</p>
            <p className="mt-1 text-sm text-muted-foreground">Only approvers can open the credit committee.</p>
          </div>
        </div>
      );
    }
    throw e;
  }

  const selected = selectCase(agenda, requested);
  // The tab follows the URL; without one, it is the list that holds the selected case.
  const tabRaw = Array.isArray(tabParam) ? tabParam[0] : tabParam;
  const tab: AgendaTab = tabRaw === 'waiting' || tabRaw === 'resolved'
    ? tabRaw
    : selected && agenda.resolved.some((r) => r.applicationId === selected.applicationId) ? 'resolved' : 'waiting';
  const detail = selected ? await getApplication(selected.applicationId) : null;

  return (
    <div className="space-y-6">
      <PageHeader icon={<Users />} title="Credit committee" description={SUBTITLE} />

      {!selected || !detail ? (
        <div className="rounded-lg border bg-card px-4 py-12 text-center shadow-sm">
          <p className="font-semibold">No committee cases</p>
          <p className="mt-1 text-sm text-muted-foreground">Cases an approver routes to committee will appear here.</p>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,520px)]">
          <div className="min-w-0 space-y-3">
            <AgendaTabs active={tab} selectedId={selected.applicationId} counts={{ waiting: agenda.waiting.length, resolved: agenda.resolved.length }} />
            {agenda[tab].length === 0 ? (
              <div className="rounded-lg border bg-card px-4 py-12 text-center shadow-sm">
                <p className="font-semibold">Nothing here</p>
                <p className="mt-1 text-sm text-muted-foreground">No cases in this list right now.</p>
              </div>
            ) : (
              <ScrollArea className="rounded-lg border bg-card shadow-sm">
                <table className="min-w-full text-sm">
                  <thead className="bg-muted text-left text-xs uppercase tracking-wider text-muted-foreground">
                    <tr>
                      {COLUMNS.map((h) => (
                        <th key={h} className={cn('px-4 py-3 font-semibold', h === 'Request' && 'text-right')}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    <AgendaRows rows={agenda[tab]} selectedId={selected.applicationId} tab={tab} />
                  </tbody>
                </table>
                <ScrollBar orientation="horizontal" />
              </ScrollArea>
            )}
          </div>

          <div className="min-w-0 space-y-5">
            <CommitteePackCard detail={detail} />
            {detail.committee ? (
              <>
                <VotesCard applicationId={detail.application.id} committee={detail.committee} meId={me.id} status={detail.application.status} />
                <MinutesCard committee={detail.committee} />
              </>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}

type AgendaTab = 'waiting' | 'resolved';
const TAB_LABELS: Record<AgendaTab, string> = { waiting: 'Waiting for committee', resolved: 'Recently resolved' };

/** Segmented tabs, same look as the work queues: plain links with the count in a small mono pill. */
function AgendaTabs({ active, selectedId, counts }: { active: AgendaTab; selectedId: string; counts: Record<AgendaTab, number> }) {
  return (
    <nav aria-label="Agenda" className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-muted p-1">
      {(Object.keys(TAB_LABELS) as AgendaTab[]).map((t) => {
        const isActive = t === active;
        return (
          <Link
            key={t}
            href={`/committee?tab=${t}`}
            aria-current={isActive ? 'page' : undefined}
            className={cn(
              'flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50',
              isActive ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {TAB_LABELS[t]}
            <span className={cn('rounded-full px-2 py-0.5 font-mono text-xs tabular-nums', isActive ? 'bg-primary text-primary-foreground' : 'bg-background/70 text-muted-foreground')}>
              {counts[t]}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}

function AgendaRows({ rows, selectedId, tab }: { rows: AgendaRow[]; selectedId: string; tab: AgendaTab }) {
  return (
    <>
      {rows.map((r) => {
        const active = r.applicationId === selectedId;
        return (
          <tr key={r.applicationId} data-active={active || undefined} className={cn('hover:bg-muted/60', active && 'bg-muted/60')}>
            <td className="px-4 py-3">
              <div className="flex items-center gap-3">
                <Avatar className="size-8 rounded-md">
                  <AvatarFallback className="rounded-md bg-primary text-xs font-extrabold text-primary-foreground">{initials(r.applicantName)}</AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <Link href={`/committee?tab=${tab}&case=${r.applicationId}`} aria-current={active ? 'true' : undefined} className="font-semibold text-foreground hover:underline">
                    {r.applicantName}
                  </Link>
                  <div><Mono className="text-xs text-muted-foreground">{r.reference}</Mono></div>
                </div>
              </div>
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-right font-bold tabular-nums">
              {formatCentavos(r.amount)}
              <div className="text-xs font-normal text-muted-foreground">{r.tenorMonths} mo</div>
            </td>
            <td className="min-w-40 max-w-64 px-4 py-3 text-xs text-muted-foreground">{r.reasonText}</td>
            <td className="px-4 py-3"><GradeTile grade={r.grade} /></td>
            <td className="whitespace-nowrap px-4 py-3 tabular-nums">{votesText(r)}</td>
            <td className="px-4 py-3"><StatusBadge status={r.status} /></td>
          </tr>
        );
      })}
    </>
  );
}
