import { redirect } from 'next/navigation';
import { Upload } from 'lucide-react';
import { getMe, listApplicants, listBatches, listDrafts, listProducts } from '@/lib/api';
import { BatchBanner } from '@/components/intake/batch-banner';
import { EmailBundleDialog } from '@/components/intake/email-bundle-dialog';
import { IntakeDraftsTable } from '@/components/intake/intake-drafts-table';
import { UploadSpreadsheet } from '@/components/intake/upload-spreadsheet';
import { withModuleOff } from '@/lib/module';
import { PageHeader } from '@/components/typography';

/** Email and file intake (PRD F4): partner spreadsheets and email bundles become drafts to review and submit. */
export default withModuleOff(async function IntakePage() {
  const me = await getMe();
  if (me.role !== 'LOAN_OFFICER') redirect('/cases'); // cosmetic; the API returns 403 regardless
  const [batches, drafts, applicants, products] = await Promise.all([listBatches(), listDrafts(), listApplicants(), listProducts()]);
  return (
    <div className="space-y-6">
      <PageHeader
        icon={<Upload />}
        title="Email and file intake"
        description="Partner spreadsheets and emailed bundles become drafts. Review each draft and submit it into the standard pipeline."
        actions={
          <>
            <EmailBundleDialog applicants={applicants} products={products} />
            <UploadSpreadsheet />
          </>
        }
      />
      <BatchBanner batch={batches[0] ?? null} />
      <IntakeDraftsTable drafts={drafts} />
    </div>
  );
});
