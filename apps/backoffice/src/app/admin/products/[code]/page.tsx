import { notFound } from 'next/navigation';
import { Landmark } from 'lucide-react';
import { ProductEditor } from '@/components/admin/product-editor';
import { ProblemAlert } from '@/components/legacy';
import { PageHeader } from '@/components/typography';
import { ApiError, getConfigProduct, getConfigRuleSets, getMe } from '@/lib/api';

export const dynamic = 'force-dynamic';

export default async function ProductPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  try {
    const [detail, me, ruleSets] = await Promise.all([getConfigProduct(decodeURIComponent(code)), getMe(), getConfigRuleSets()]);
    const published = ruleSets.filter((r) => r.status === 'PUBLISHED');
    const shown = detail.draft ?? detail.published ?? detail.versions[0];
    // A new key remounts the editor with the stored values after every save, submit, approval or return.
    const key = `${shown.id}:${shown.status}:${shown.updatedAt}`;
    return (
      <div className="space-y-6">
        <PageHeader icon={<Landmark />} title={detail.name} description={`Product ${detail.code}`} />
        <ProductEditor key={key} detail={detail} me={{ id: me.id, role: me.role }} ruleSets={published} />
      </div>
    );
  } catch (e) {
    if (e instanceof ApiError && e.problem.status === 404) notFound();
    if (e instanceof ApiError && e.problem.status === 403) {
      return <ProblemAlert title="Access denied" detail="Access denied. Your role cannot open product configuration." />;
    }
    throw e;
  }
}
