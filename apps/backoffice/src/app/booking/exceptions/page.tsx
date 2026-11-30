import Link from 'next/link';
import { TriangleAlert } from 'lucide-react';
import { getBookingWorkspace, getMe } from '@/lib/api';
import { RetryButton } from '@/components/booking/booking-actions';
import { WorkspaceForbidden } from '@/components/booking/workspace-forbidden';
import { CaseCard, KeyValues } from '@/components/case/case-card';
import { Mono, PageHeader } from '@/components/typography';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

const whenFormat: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' };

export default async function BookingExceptionsPage() {
  const [me, ws] = await Promise.all([getMe(), getBookingWorkspace()]);
  if (!ws) return <WorkspaceForbidden />;
  const r = ws.reconciliation;

  return (
    <div className="space-y-6">
      <PageHeader
        icon={<TriangleAlert />}
        title="Booking exceptions"
        description="Bookings where core banking or the payout failed. Retry once the service is back; finished steps are never repeated."
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <CaseCard title="Failed bookings" tag={`${ws.exceptions.length}`} flush>
          {ws.exceptions.length === 0 ? (
            <p className="px-6 py-10 text-center text-sm text-muted-foreground">No exceptions. Every booking reconciled with core.</p>
          ) : (
            <Table aria-label="Failed bookings">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-6">Applicant</TableHead>
                  <TableHead>Error</TableHead>
                  <TableHead>Failed at</TableHead>
                  <TableHead className="pr-6 text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {ws.exceptions.map((e) => (
                  <TableRow key={e.applicationId}>
                    <TableCell className="pl-6">
                      <div className="font-semibold">{e.applicantName}</div>
                      <Mono className="text-xs text-muted-foreground">{e.reference}</Mono>
                    </TableCell>
                    <TableCell className="max-w-72 whitespace-normal text-danger">{e.booking?.lastError ?? '—'}</TableCell>
                    <TableCell className="whitespace-nowrap text-muted-foreground">
                      {new Date(e.enteredStageAt).toLocaleString('en-PH', whenFormat)}
                    </TableCell>
                    <TableCell className="pr-6">
                      <div className="flex items-start justify-end gap-2">
                        <Button asChild variant="outline" size="sm">
                          <Link href={`/cases/${e.applicationId}`}>Open case</Link>
                        </Button>
                        {me.role === 'LOAN_OPS_SUPERVISOR' && <RetryButton applicationId={e.applicationId} />}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CaseCard>

        <CaseCard title="Reconciliation">
          <KeyValues
            single
            items={[
              ['Bookings sent to core', r.sentToCore],
              ['Accounts confirmed', r.accountsConfirmed],
              ['Open exceptions', r.openExceptions],
              ['Duplicate accounts', r.duplicateAccounts],
            ]}
          />
        </CaseCard>
      </div>
    </div>
  );
}
