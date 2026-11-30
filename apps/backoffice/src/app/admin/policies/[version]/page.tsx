import { notFound } from 'next/navigation';
import { Scale } from 'lucide-react';
import { RuleSetEditor } from '@/components/admin/rule-set-editor';
import { ProblemAlert } from '@/components/legacy';
import { PageHeader } from '@/components/typography';
import { ApiError, getConfigRuleSet, getMe } from '@/lib/api';

export const dynamic = 'force-dynamic';

export default async function RuleSetPage({ params }: { params: Promise<{ version: string }> }) {
  const { version } = await params;
  const n = Number(version);
  if (!Number.isInteger(n) || n < 1) notFound();
  try {
    const [rule, me] = await Promise.all([getConfigRuleSet(n), getMe()]);
    // A new key remounts the editor with the stored values after every save, submit, approval or return.
    const key = `${rule.id}:${rule.status}:${rule.updatedAt}`;
    return (
      <div className="space-y-6">
        <PageHeader icon={<Scale />} title={`Rule set v${rule.version}`} description="Each rule with its type, condition and whether it is active." />
        <RuleSetEditor key={key} rule={rule} me={{ id: me.id, role: me.role }} />
      </div>
    );
  } catch (e) {
    if (e instanceof ApiError && e.problem.status === 404) notFound();
    if (e instanceof ApiError && e.problem.status === 403) {
      return <ProblemAlert title="Access denied" detail="Access denied. Your role cannot open policy configuration." />;
    }
    throw e;
  }
}
