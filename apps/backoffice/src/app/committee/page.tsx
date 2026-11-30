import Link from 'next/link';
import { Users } from 'lucide-react';
import { ApiError, getApplication, getCommitteeAgenda, getMe } from '@/lib/api';
import { CommitteePackCard } from '@/components/committee/committee-pack-card';
import { MinutesCard } from '@/components/committee/minutes-card';
import { VotesCard } from '@/components/committee/votes-card';
import { StatusBadge } from '@/components/status-badge';
import { Mono, PageHeader } from '@/components/typography';
import { scoreText, selectCase, votesText } from '@/lib/committee';
import { formatCentavos } from '@/lib/money';
import type { AgendaRow } from '@/lib/types';
import { cn } from '@/lib/utils';

const COLUMNS = ['Applicant', 'Request', 'Score', 'Votes', 'Status'];
const SUBTITLE = 'Cases above individual authority. Members vote; the decision needs 2 approvals.';

export default async function CommitteePage({ searchParams }: { searchParams: Promise<{ case?: string | string[] }> }) {
  const { case: caseParam } = await searchParams;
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
            <div className="overflow-x-auto rounded-lg border bg-card shadow-sm">
              <table className="min-w-full text-sm">
                <thead className="bg-muted text-left text-xs uppercase tracking-wider text-muted-foreground">
                  <tr>
                    {COLUMNS.map((h) => (
                      <th key={h} className={cn('px-4 py-3 font-semibold', h === 'Request' && 'text-right')}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y">
                  <AgendaRows rows={agenda.waiting} selectedId={selected.applicationId} heading="Waiting for committee" />
                  <AgendaRows rows={agenda.resolved} selectedId={selected.applicationId} heading="Recently resolved" />
                </tbody>
              </table>
            </div>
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

function AgendaRows({ rows, selectedId, heading }: { rows: AgendaRow[]; selectedId: string; heading: string }) {
  if (rows.length === 0) return null;
  return (
    <>
      <tr className="bg-muted/50">
        <td colSpan={COLUMNS.length} className="px-4 py-2 text-xs font-bold tracking-wide text-muted-foreground uppercase">{heading}</td>
      </tr>
      {rows.map((r) => {
        const active = r.applicationId === selectedId;
        return (
          <tr key={r.applicationId} data-active={active || undefined} className={cn('hover:bg-muted/40', active && 'bg-muted/60')}>
            <td className="px-4 py-3">
              <Link href={`/committee?case=${r.applicationId}`} aria-current={active ? 'true' : undefined} className="font-medium hover:underline">
                {r.applicantName}
              </Link>
              <div className="text-xs text-muted-foreground"><Mono>{r.reference}</Mono></div>
            </td>
            <td className="px-4 py-3 text-right tabular-nums">
              {formatCentavos(r.amount)}
              <div className="text-xs text-muted-foreground">{r.tenorMonths} months</div>
            </td>
            <td className="px-4 py-3 tabular-nums">{scoreText(r.score, r.grade, true)}</td>
            <td className="px-4 py-3 tabular-nums">{votesText(r)}</td>
            <td className="px-4 py-3"><StatusBadge status={r.status} /></td>
          </tr>
        );
      })}
    </>
  );
}
