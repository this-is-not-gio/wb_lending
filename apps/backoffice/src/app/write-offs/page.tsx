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
        description={`Write-off recommendations from collections for you to approve or reject. A decision must fit your authority limit, and you cannot decide a recommendation you made. ${requests.length} ${requests.length === 1 ? 'recommendation' : 'recommendations'} waiting.`}
      />
      <WriteOffApprovals requests={requests} />
    </div>
  );
});
