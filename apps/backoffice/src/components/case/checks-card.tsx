import { CaseCard } from '@/components/case/case-card';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { checkRows, type CheckTone } from '@/lib/checks';
import type { DecisionRecord } from '@/lib/types';
import { cn } from '@/lib/utils';

const TONE: Record<CheckTone, string> = {
  ok: 'bg-success-bg text-success',
  warn: 'bg-warning-bg text-warning',
  bad: 'bg-danger-bg text-danger',
  neutral: 'bg-secondary text-secondary-foreground',
};

export function ChecksCard({ decision }: { decision: DecisionRecord | null }) {
  const rows = checkRows(decision);
  if (rows.length === 0) return null;
  return (
    <CaseCard title="Checks">
      <Table aria-label="Checks">
        <TableHeader>
          <TableRow className="hover:bg-transparent"><TableHead>Check</TableHead><TableHead>Provider</TableHead><TableHead className="text-right">Result</TableHead></TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.check}>
              <TableCell className="font-medium">{r.check}</TableCell>
              <TableCell className="text-muted-foreground">{r.provider}</TableCell>
              <TableCell className="text-right">
                <Badge variant="outline" data-tone={r.tone} className={cn('border-transparent font-semibold', TONE[r.tone])}>{r.result}</Badge>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </CaseCard>
  );
}
