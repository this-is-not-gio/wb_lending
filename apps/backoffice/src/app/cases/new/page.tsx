import { redirect } from 'next/navigation';
import { getMe, listApplicants, listProducts } from '@/lib/api';
import { PageHeader } from '@/components/typography';
import { NewApplicationForm } from './form';

export default async function NewApplicationPage() {
  const me = await getMe();
  if (me.role !== 'LOAN_OFFICER') redirect('/cases'); // cosmetic; the API returns 403 regardless
  const [applicants, products] = await Promise.all([listApplicants(), listProducts()]);
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader title="New application" className="mb-0" />
      <NewApplicationForm
        applicants={applicants.map((a) => ({ id: a.id, fullName: a.fullName }))}
        products={products}
      />
    </div>
  );
}
