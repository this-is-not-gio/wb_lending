import { redirect } from 'next/navigation';
import { Landmark } from 'lucide-react';
import { NewProductForm } from '@/components/admin/new-product-form';
import { PageHeader } from '@/components/typography';
import { getConfigRuleSets, getMe } from '@/lib/api';
import { CAN_CONFIGURE } from '@/lib/config-form';

export const dynamic = 'force-dynamic';

export default async function NewProductPage() {
  const [me, ruleSets] = await Promise.all([getMe(), getConfigRuleSets()]);
  // Cosmetic: the API refuses the create for any other role.
  if (!CAN_CONFIGURE.includes(me.role)) redirect('/admin/products');
  return (
    <div className="space-y-6">
      <PageHeader icon={<Landmark />} title="New product" description="Saved as draft v1. It is offered for applications only after a different user approves it." />
      <NewProductForm ruleSets={ruleSets.filter((r) => r.status === 'PUBLISHED')} />
    </div>
  );
}
