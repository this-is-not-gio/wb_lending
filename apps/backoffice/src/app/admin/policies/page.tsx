import { Scale } from 'lucide-react';
import { RuleSetRow } from '@/components/admin/rule-set-row';
import { NewRuleSetDraft } from '@/components/admin/new-rule-set-draft';
import { ProblemAlert } from '@/components/legacy';
import { PageHeader } from '@/components/typography';
import { Table, TableBody, TableHeader, TableHead, TableRow } from '@/components/ui/table';
import { CaseCard } from '@/components/case/case-card';
import { ApiError, getConfigRuleSets, getMe } from '@/lib/api';
import { CAN_CONFIGURE } from '@/lib/config-form';

export const dynamic = 'force-dynamic';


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
        {rules.length === 0 ? (
          <div className="rounded-lg border bg-card px-4 py-12 text-center shadow-sm">
            <p className="font-semibold">No rule sets yet</p>
          </div>
        ) : (
          <CaseCard title="Credit-policy rule sets" flush className="gap-0 pb-0">
            <Table className="[&_td:first-child]:pl-6 [&_td:last-child]:pr-6 [&_th:first-child]:pl-6 [&_th:last-child]:pr-6">
              <TableHeader>
                <TableRow><TableHead>Rule set</TableHead><TableHead>Status</TableHead><TableHead>Author</TableHead><TableHead>Published</TableHead><TableHead>Used by products</TableHead></TableRow>
              </TableHeader>
              <TableBody>
                {rules.map((r) => (
                  <RuleSetRow key={r.id} rule={r} />
                ))}
              </TableBody>
            </Table>
          </CaseCard>
        )}
      </div>
    );
  } catch (e) {
    if (e instanceof ApiError && e.problem.status === 403) {
      return <ProblemAlert title="Access denied" detail="Access denied. Your role cannot open policy configuration." />;
    }
    throw e;
  }
}
