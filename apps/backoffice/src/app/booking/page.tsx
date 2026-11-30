import Link from 'next/link';
import { BookOpenCheck, Info } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getApplication, getBookingWorkspace, getMe } from '@/lib/api';
import { bookingSubtitle, selectCase } from '@/lib/booking-workspace';
import { BookingActions } from '@/components/booking/booking-actions';
import { hasBookingAction } from '@/lib/booking';
import { BookingTable } from '@/components/booking/booking-table';
import { ChecklistCard } from '@/components/booking/checklist-card';
import { WorkspaceForbidden } from '@/components/booking/workspace-forbidden';
import { CaseCard } from '@/components/case/case-card';
import { KpiCard } from '@/components/queue/kpi-card';
import { PageHeader } from '@/components/typography';
import { canAct, nextActorText } from '@/lib/next-action';

export default async function BookingPage({ searchParams }: { searchParams: Promise<{ case?: string | string[] }> }) {
  const { case: caseParam } = await searchParams;
  const [me, ws] = await Promise.all([getMe(), getBookingWorkspace()]);
  if (!ws) return <WorkspaceForbidden />;

  const selected = selectCase(ws, me.role, Array.isArray(caseParam) ? caseParam[0] : caseParam);
  const detail = selected ? await getApplication(selected.row.applicationId) : null;

  const openCase = detail ? (
    <Button asChild variant="outline">
      <Link href={`/cases/${detail.application.id}`}>Open case</Link>
    </Button>
  ) : null;

  return (
    <div className="space-y-6">
      <PageHeader icon={<BookOpenCheck />} title="Booking" description={bookingSubtitle(me.role)} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Ready to book" value={ws.counts.readyToBook} hint="Approved, waiting for loan ops" />
        <KpiCard label="Waiting for checker" value={ws.counts.waitingForChecker} hint="Prepared, waiting for the supervisor" />
        <KpiCard label="Exceptions" value={ws.counts.exceptions} hint="Confirm failed; retry needed" tone={ws.counts.exceptions ? 'danger' : 'neutral'} />
        <KpiCard label="Disbursed today" value={ws.counts.disbursedToday} hint="Loans released today (Manila time)" />
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_480px]">
        <div className="min-w-0 space-y-5">
          <BookingTable
            title="Ready to book"
            rows={ws.readyToBook}
            emptyText="Nothing ready to book"
            selectedId={selected?.row.applicationId ?? null}
          />
          <BookingTable
            title="Waiting for checker"
            rows={ws.waitingForChecker}
            emptyText="Nothing waiting for a check"
            selectedId={selected?.row.applicationId ?? null}
            showMaker
          />
        </div>

        <div className="min-w-0 space-y-5">
          {detail ? (
            <>
              <ChecklistCard
                checklist={detail.bookingChecklist}
                applicantName={detail.application.applicant.fullName}
                footer={
                  <div className="space-y-3">
                    {!canAct(me.role, detail.application.status) && (
                      <p className="text-sm text-muted-foreground">
                        No action for your role at this stage. {nextActorText(detail.application.status)}
                      </p>
                    )}
                    {detail.application.status === 'SIGNED' && (
                      <div role="note" data-testid="booking-callout" className="flex items-start gap-2 rounded-md border border-info/30 bg-info-bg px-3 py-2.5 text-sm text-info">
                        <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                        <p>Booking creates the loan account in core with the approved terms. A second user must approve before it runs.</p>
                      </div>
                    )}
                    <BookingActions
                      applicationId={detail.application.id}
                      role={me.role}
                      status={detail.application.status}
                      bookingRequest={detail.bookingRequest}
                      checklist={detail.bookingChecklist}
                      approvedTerms={detail.approvedTerms}
                      leading={openCase}
                    />
                    {!hasBookingAction(me.role, detail.application.status, detail.bookingRequest) && <div className="flex justify-end">{openCase}</div>}
                  </div>
                }
              />
            </>
          ) : (
            <CaseCard title="Case summary">
              <p className="py-6 text-center text-sm text-muted-foreground">Pick a case to book. Select a row to see its checklist.</p>
            </CaseCard>
          )}
        </div>
      </div>
    </div>
  );
}
