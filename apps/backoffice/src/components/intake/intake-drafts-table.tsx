import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatCentavos } from '@/lib/money';
import type { DraftSummary } from '@/lib/types';

export const EMPTY_DRAFTS = 'No drafts yet. Upload a spreadsheet or email bundle to start.';

/** The officer's drafts with where each came from and what is still missing. */
export function IntakeDraftsTable({ drafts }: { drafts: DraftSummary[] }) {
  return (
    <Card>
      <CardHeader className="gap-0 border-b">
        <CardTitle className="text-sm font-semibold">Drafts</CardTitle>
      </CardHeader>
      <CardContent>
        {drafts.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">{EMPTY_DRAFTS}</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Applicant</TableHead>
                <TableHead>Product</TableHead>
                <TableHead>Amount / tenor</TableHead>
                <TableHead>Source</TableHead>
                <TableHead>Extraction</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {drafts.map((d) => (
                <TableRow key={d.id} data-testid="intake-draft-row">
                  <TableCell className="font-medium">{d.applicant.fullName}</TableCell>
                  <TableCell>{d.product?.name ?? '—'}</TableCell>
                  <TableCell>
                    {d.amount !== null ? formatCentavos(d.amount) : '—'}
                    {d.tenorMonths !== null && ` · ${d.tenorMonths} mo`}
                  </TableCell>
                  <TableCell>{d.source}</TableCell>
                  <TableCell>
                    {d.flags.length === 0 ? (
                      <Badge className="bg-success-bg text-success">Complete</Badge>
                    ) : (
                      <div className="flex max-w-xs flex-wrap gap-1">
                        {d.flags.map((f) => (
                          <Badge key={f} className="bg-warning-bg text-warning whitespace-normal">
                            {f}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button asChild variant="outline" size="sm">
                      <Link href={`/cases/new?draft=${d.id}`}>Review and submit</Link>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
