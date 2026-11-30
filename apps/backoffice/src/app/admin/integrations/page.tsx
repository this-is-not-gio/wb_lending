import { IntegrationsView } from '@/components/admin/integrations-view';
import { ProblemAlert } from '@/components/legacy';
import { ApiError, getAdminAudit, getIntegrationCalls, getIntegrations } from '@/lib/api';

export const dynamic = 'force-dynamic';

export default async function IntegrationsPage() {
  try {
    const [overview, calls, audit] = await Promise.all([getIntegrations(), getIntegrationCalls(undefined, 200), getAdminAudit(10)]);
    return <IntegrationsView overview={overview} calls={calls} audit={audit} />;
  } catch (e) {
    if (e instanceof ApiError && e.problem.status === 403) {
      return <ProblemAlert title="Access denied" detail="Access denied. Only the tenant administrator can open Configuration." />;
    }
    throw e;
  }
}
