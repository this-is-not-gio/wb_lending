import Link from 'next/link';
import { Landmark } from 'lucide-react';
import { ConfigStatusBadge } from '@/components/admin/config-status-badge';
import { ProblemAlert } from '@/components/legacy';
import { PageHeader } from '@/components/typography';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ApiError, getConfigProducts, getMe } from '@/lib/api';
import { CAN_CONFIGURE } from '@/lib/config-form';
import { formatCentavos } from '@/lib/money';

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
        <div className="rounded-lg border bg-card shadow-sm">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Product</TableHead>
                <TableHead>Core product</TableHead>
                <TableHead>Amounts</TableHead>
                <TableHead>Tenor</TableHead>
                <TableHead>Auto-approval limit</TableHead>
                <TableHead>Rule set</TableHead>
                <TableHead>Published</TableHead>
                <TableHead>Open draft</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {products.map((p) => {
                const v = p.published;
                return (
                  <TableRow key={p.code} data-testid="product-row">
                    <TableCell>
                      <Link href={`/admin/products/${encodeURIComponent(p.code)}`} className="font-semibold hover:underline">{p.name}</Link>
                      <span className="ml-2 font-mono text-xs text-muted-foreground">{p.code}</span>
                    </TableCell>
                    <TableCell className="font-mono text-xs">{(v ?? p.draft)?.coreProductRef}</TableCell>
                    <TableCell>{v ? `${formatCentavos(v.minAmountCentavos)} – ${formatCentavos(v.maxAmountCentavos)}` : '—'}</TableCell>
                    <TableCell>{v ? `${v.minTenorMonths}–${v.maxTenorMonths} months` : '—'}</TableCell>
                    <TableCell>{v ? formatCentavos(v.autoApproveLimitCentavos) : '—'}</TableCell>
                    <TableCell>{v ? `v${v.ruleSetVersion}` : '—'}</TableCell>
                    <TableCell>{v ? <ConfigStatusBadge status="PUBLISHED" version={v.version} /> : <span className="text-muted-foreground">Not published</span>}</TableCell>
                    <TableCell>{p.draft ? <ConfigStatusBadge status={p.draft.status} version={p.draft.version} /> : '—'}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </div>
    );
  } catch (e) {
    if (e instanceof ApiError && e.problem.status === 403) {
      return <ProblemAlert title="Access denied" detail="Access denied. Your role cannot open product configuration." />;
    }
    throw e;
  }
}
