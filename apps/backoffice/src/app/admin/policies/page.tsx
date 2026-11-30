import Link from 'next/link';
import { Scale } from 'lucide-react';
import { ConfigStatusBadge } from '@/components/admin/config-status-badge';
import { NewRuleSetDraft } from '@/components/admin/new-rule-set-draft';
import { ProblemAlert } from '@/components/legacy';
import { PageHeader } from '@/components/typography';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ApiError, getConfigRuleSets, getMe } from '@/lib/api';
import { CAN_CONFIGURE } from '@/lib/config-form';

export const dynamic = 'force-dynamic';

const WHEN: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Manila' };

/** Credit-policy rule-set versions and the products using each. A rule set changes nothing until a product version adopts it. */
export default async function PoliciesPage() {
  try {
    const [rules, me] = await Promise.all([getConfigRuleSets(), getMe()]);
    const open = rules.some((r) => r.status === 'DRAFT' || r.status === 'IN_REVIEW');
    return (
      <div className="space-y-6">
        <PageHeader
          icon={<Scale />}
          title="Policies"
          description="Credit-policy rule sets. A published rule set changes nothing until a product version adopts it."
          actions={CAN_CONFIGURE.includes(me.role) && !open ? <NewRuleSetDraft /> : undefined}
        />
        <div className="rounded-lg border bg-card shadow-sm">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Version</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Author</TableHead>
                <TableHead>Reviewer</TableHead>
                <TableHead>Published</TableHead>
                <TableHead>Used by products</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rules.map((r) => (
                <TableRow key={r.id} data-testid="rule-set-row">
                  <TableCell><Link href={`/admin/policies/${r.version}`} className="font-semibold hover:underline">v{r.version}</Link></TableCell>
                  <TableCell><ConfigStatusBadge status={r.status} /></TableCell>
                  <TableCell>{r.author.name}</TableCell>
                  <TableCell>{r.reviewer?.name ?? '—'}</TableCell>
                  <TableCell>{r.publishedAt ? new Date(r.publishedAt).toLocaleDateString('en-PH', WHEN) : '—'}</TableCell>
                  <TableCell>{r.usedBy.length ? r.usedBy.join(', ') : '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>
    );
  } catch (e) {
    if (e instanceof ApiError && e.problem.status === 403) {
      return <ProblemAlert title="Access denied" detail="Access denied. Your role cannot open policy configuration." />;
    }
    throw e;
  }
}
