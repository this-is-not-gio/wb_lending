import { FileX2 } from 'lucide-react';
import { WriteOffApprovals } from '@/components/write-off/write-off-approvals';
import { PageHeader } from '@/components/typography';
import { getWriteOffs } from '@/lib/api';
import { withModuleOff } from '@/lib/module';

/** Write-off approvals (LND-CLX-008): RECOMMENDED requests to decide. The API enforces role, maker-checker and authority. */
export default withModuleOff(async function WriteOffsApprovalPage() {
  const requests = await getWriteOffs('RECOMMENDED');
  return (
    <div className="space-y-6">
      <PageHeader
        icon={<FileX2 />}
        title="Write-offs"
        description={`${requests.length} ${requests.length === 1 ? 'recommendation' : 'recommendations'} waiting for a decision.`}
      />
      <WriteOffApprovals requests={requests} />
    </div>
  );
});
