import { RefreshCw } from 'lucide-react';
import { RestructureApprovals } from '@/components/restructuring/restructure-approvals';
import { PageHeader } from '@/components/typography';
import { getRestructures } from '@/lib/api';
import { withModuleOff } from '@/lib/module';

/** Restructuring approvals (LND-CLX-005): PROPOSED requests to decide and APPROVED ones awaiting a booking retry. The API enforces role, maker-checker and authority. */
export default withModuleOff(async function RestructuringPage() {
  const all = await getRestructures();
  const requests = all.filter((r) => r.status === 'PROPOSED' || r.status === 'APPROVED');
  return (
    <div className="space-y-6">
      <PageHeader
        icon={<RefreshCw />}
        title="Restructuring"
        description={`${requests.length} ${requests.length === 1 ? 'request' : 'requests'} waiting for a decision or a booking retry.`}
      />
      <RestructureApprovals requests={requests} />
    </div>
  );
});
