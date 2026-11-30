import { Building2 } from 'lucide-react';
import { ModulesCard } from '@/components/admin/modules-card';
import { TenantCard } from '@/components/admin/tenant-card';
import { ProblemAlert } from '@/components/legacy';
import { PageHeader } from '@/components/typography';
import { ApiError, getTenant } from '@/lib/api';

export const dynamic = 'force-dynamic';

export default async function TenantPage() {
  try {
    const { tenant, modules } = await getTenant();
    return (
      <div className="space-y-6">
        <PageHeader icon={<Building2 />} title="Tenant settings" description="The tenant and its optional modules." />
        <TenantCard tenant={tenant} />
        <ModulesCard modules={modules} />
      </div>
    );
  } catch (e) {
    if (e instanceof ApiError && e.problem.status === 403) {
      return <ProblemAlert title="Access denied" detail="Access denied. Only the tenant administrator can open Configuration." />;
    }
    throw e;
  }
}
