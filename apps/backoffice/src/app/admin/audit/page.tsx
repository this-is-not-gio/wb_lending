import { History } from 'lucide-react';
import { ProblemAlert } from '@/components/legacy';
import { CaseCard } from '@/components/case/case-card';
import { PageHeader } from '@/components/typography';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ApiError, getAdminAudit } from '@/lib/api';

export const dynamic = 'force-dynamic';

const WHEN: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Manila' };
const MODE: Record<string, string> = { NORMAL: 'Normal', OUTAGE: 'Outage', TIMEOUT: 'Timeout', REAL: 'Real time', ON: 'On', OFF: 'Off' };
const show = (v: string | null) => (v === null ? '—' : (MODE[v] ?? v));

/** Every configuration change, newest first (the API orders them). */
export default async function AuditPage() {
  try {
    const rows = await getAdminAudit(100);
    return (
      <div className="space-y-6">
        <PageHeader icon={<History />} title="Audit log" description="Configuration changes made by the tenant administrator." />
        {rows.length === 0 ? (
          <div className="rounded-lg border bg-card px-4 py-12 text-center shadow-sm">
            <p className="text-sm text-muted-foreground">No configuration changes yet.</p>
          </div>
        ) : (
          <CaseCard title="Configuration changes" flush className="gap-0 pb-0">
            <Table className="[&_td:first-child]:pl-6 [&_td:last-child]:pr-6 [&_th:first-child]:pl-6 [&_th:last-child]:pr-6">
              <TableHeader>
                <TableRow>
                  <TableHead>Time</TableHead>
                  <TableHead>Person</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>Target</TableHead>
                  <TableHead>Change</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.id} data-testid="audit-row">
                    <TableCell>{new Date(r.at).toLocaleString('en-PH', WHEN)}</TableCell>
                    <TableCell>{r.actor.name}</TableCell>
                    <TableCell className="font-mono text-xs">{r.action}</TableCell>
                    <TableCell>{r.target}</TableCell>
                    <TableCell>{`${show(r.from)} → ${show(r.to)}`}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CaseCard>
        )}
      </div>
    );
  } catch (e) {
    if (e instanceof ApiError && e.problem.status === 403) {
      return <ProblemAlert title="Access denied" detail="Access denied. Only the tenant administrator can open Configuration." />;
    }
    throw e;
  }
}
