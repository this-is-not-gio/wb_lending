import { redirect } from 'next/navigation';
import { FilePlus2 } from 'lucide-react';
import { getDraft, getMe, listApplicants, listProducts } from '@/lib/api';
import { PageHeader } from '@/components/typography';
import { NewApplicationForm } from './form';

export default async function NewApplicationPage({ searchParams }: { searchParams: Promise<{ draft?: string }> }) {
  const { draft: draftId } = await searchParams;
  const me = await getMe();
  if (me.role !== 'LOAN_OFFICER') redirect('/cases'); // cosmetic; the API returns 403 regardless
  const [applicants, products] = await Promise.all([listApplicants(), listProducts()]);
  const draft = draftId ? await getDraft(draftId) : undefined;
  return (
    <div className="space-y-6">
      <div className="flex items-start gap-3.5">
        <span
          aria-hidden
          data-slot="case-icon"
          className="mt-1 grid size-[42px] flex-none place-items-center rounded-[12px] border border-hairline bg-secondary text-foreground"
        >
          <FilePlus2 className="size-5" strokeWidth={1.8} />
        </span>
        <PageHeader
          title="New assisted application"
          description="For walk-in customers. Uses the same configured form, rules and decision pipeline as the WhiteBank apps."
          className="mb-0"
        />
      </div>
      <NewApplicationForm applicants={applicants} products={products} draft={draft} />
    </div>
  );
}
