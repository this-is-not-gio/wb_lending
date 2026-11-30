import Link from 'next/link';
import { Landmark } from 'lucide-react';
import { ProductRow } from '@/components/admin/product-row';
import { ProblemAlert } from '@/components/legacy';
import { PageHeader } from '@/components/typography';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableHeader, TableHead, TableRow } from '@/components/ui/table';
import { CaseCard } from '@/components/case/case-card';
import { ApiError, getConfigProducts, getMe } from '@/lib/api';
import { CAN_CONFIGURE } from '@/lib/config-form';

export const dynamic = 'force-dynamic';


/** Every loan product with its published version and any open draft. Configuration users and compliance can open it. */
export default async function ProductsPage() {
  try {
    const [products, me] = await Promise.all([getConfigProducts(), getMe()]);
    const canCreate = CAN_CONFIGURE.includes(me.role);
    return (
      <div className="space-y-6">
        <PageHeader
          icon={<Landmark />}
          title="Products"
          description="Loan products and their published versions. Changes go through a draft and a second person's approval."
          actions={canCreate ? <Button asChild><Link href="/admin/products/new">New product</Link></Button> : undefined}
        />
        {products.length === 0 ? (
          <div className="rounded-lg border bg-card px-4 py-12 text-center shadow-sm">
            <p className="font-semibold">No products yet</p>
            <p className="mt-1 text-sm text-muted-foreground">Create a product to start a draft.</p>
          </div>
        ) : (
          <CaseCard title="Loan products" flush className="gap-0 pb-0">
            <Table className="[&_td:first-child]:pl-6 [&_td:last-child]:pr-6 [&_th:first-child]:pl-6 [&_th:last-child]:pr-6">
              <TableHeader>
                <TableRow><TableHead>Product</TableHead><TableHead className="text-right">Amounts</TableHead><TableHead>Tenor</TableHead><TableHead className="text-right">Auto-approval limit</TableHead><TableHead>Published</TableHead><TableHead>Open draft</TableHead></TableRow>
              </TableHeader>
              <TableBody>
                {products.map((p) => (
                  <ProductRow key={p.code} product={p} />
                ))}
              </TableBody>
            </Table>
          </CaseCard>
        )}
      </div>
    );
  } catch (e) {
    if (e instanceof ApiError && e.problem.status === 403) {
      return <ProblemAlert title="Access denied" detail="Access denied. Your role cannot open product configuration." />;
    }
    throw e;
  }
}
