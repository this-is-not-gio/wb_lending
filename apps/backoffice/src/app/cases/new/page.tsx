import { redirect } from 'next/navigation';
import { getMe, listApplicants, listProducts } from '@/lib/api';
import { Card } from '@/components/legacy';
import { NewApplicationForm } from './form';

export default async function NewApplicationPage() {
  const me = await getMe();
  if (me.role !== 'LOAN_OFFICER') redirect('/cases'); // cosmetic; the API returns 403 regardless
  const [applicants, products] = await Promise.all([listApplicants(), listProducts()]);
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-xl font-semibold">New application</h1>
      <Card>
        <NewApplicationForm
          applicants={applicants.map((a) => ({ id: a.id, fullName: a.fullName }))}
          products={products}
        />
      </Card>
    </div>
  );
}
