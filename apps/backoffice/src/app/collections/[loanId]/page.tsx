import { Bot, CalendarClock, FileX2, HandCoins, MessageSquare, Phone, PhoneCall, ShieldAlert } from 'lucide-react';
import { BreadcrumbTail } from '@/components/site-header/breadcrumbs';
import { getCollectionAccount } from '@/lib/api';
import { blockedMessage } from '@/lib/collections';
import { formatCentavos } from '@/lib/money';
import { PageHeader } from '@/components/typography';
import { Badge } from '@/components/ui/badge';
import type * as React from 'react';
import { CaseCard } from '@/components/case/case-card';
import { ActionDialog } from '@/components/collections/action-dialog';
import { LogContactForm } from '@/components/collections/log-contact-form';
import { ProposeRestructureForm } from '@/components/collections/propose-restructure-form';
import { RecordPromiseForm } from '@/components/collections/record-promise-form';
import { RestructurePanel } from '@/components/collections/restructure-panel';
import { RecommendWriteOffForm } from '@/components/write-off/recommend-write-off-form';
import { WriteOffPanel } from '@/components/write-off/write-off-panel';
import { canRecommendWriteOff } from '@/lib/write-off';

const MANILA = new Intl.DateTimeFormat('en-PH', { timeZone: 'Asia/Manila', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

const PAY_BY = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Manila', day: 'numeric', month: 'short' });

const hhmm = (t: string) => {
  const h = Number(t.slice(0, 2));
  return `${h % 12 === 0 ? 12 : h % 12}:${t.slice(3, 5)} ${h < 12 ? 'AM' : 'PM'}`;
};

/** One delinquent loan: summary, schedule, contact history and the Log contact form (LND-CLX-004/007). The API enforces the rules. */
export default async function CollectionAccountPage({ params }: { params: Promise<{ loanId: string }> }) {
  const { loanId } = await params;
  const v = await getCollectionAccount(loanId);
  const rules = v.contactRules;
  const reason = blockedMessage(rules);
  // Cosmetic: the API refuses a request on a current loan or while another is active.
  const restructureStatus = v.restructure?.status;
  const canPropose = v.dpd > 0 && (!restructureStatus || ['REQUESTED', 'REJECTED', 'BOOKED'].includes(restructureStatus));

  // A recorded promise is part of the contact trail: merge it into the history, newest first.
  const timeline = [
    ...v.history.map((h) => ({ id: h.id, at: h.occurredAt, summary: h.summary, automated: h.automated, actor: h.actorName, kind: h.channel as 'CALL' | 'SMS' | 'PROMISE' })),
    ...v.promises.map((p) => ({
      id: `promise-${p.id}`, at: p.recordedAt, summary: `Promise to pay ${formatCentavos(p.amountCentavos)} by ${PAY_BY.format(new Date(`${p.payBy}T00:00:00+08:00`))}`,
      automated: false, actor: p.recordedByName, kind: 'PROMISE' as const,
    })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  const openPromise = v.promises[0]?.status === 'OPEN' ? v.promises[0] : null;

  return (
    <div className="space-y-6">
      <BreadcrumbTail reference={v.borrowerName} />
      <PageHeader
        icon={<PhoneCall />}
        title={v.borrowerName}
        actions={
          <Badge data-testid="dpd-badge" variant={v.dpd >= 90 ? 'destructive' : v.dpd > 0 ? 'outline' : 'secondary'} className="px-3 py-1 text-sm">
            {v.dpd === 0 ? 'Current' : `${v.dpd} ${v.dpd === 1 ? 'day' : 'days'} past due`}
          </Badge>
        }
        description={<>{v.dpd} days past due{v.bucket ? ` (${v.bucket} bucket)` : ''} on account <span className="font-mono">{v.accountNumber}</span>. Review the loan and contact history, then log a contact, record a promise to pay, or start a restructure or write-off.</>}
      />

      <CaseCard title="Loan" tag="Read live from core banking">
        <dl className="flex flex-wrap items-start justify-between gap-x-8 gap-y-4 text-sm" data-testid="loan-summary">
          {([
            ['Principal', formatCentavos(v.principalCentavos)],
            ['Outstanding', formatCentavos(v.outstandingPrincipalCentavos)],
            ['Overdue', formatCentavos(v.overdueCentavos)],
            ['Bucket', v.bucket ? `${v.bucket.replace('-', '–')} days` : '—'],
            ['Phone', <span key="p" className="font-mono">{v.maskedPhone}</span>],
          ] as [string, React.ReactNode][]).map(([k, val]) => (
            <div key={k} className="min-w-0">
              <dt className="text-xs font-bold tracking-wide text-muted-foreground uppercase">{k}</dt>
              <dd className="mt-1 text-base font-semibold tabular-nums">{val}</dd>
            </div>
          ))}
        </dl>
      </CaseCard>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <CaseCard
            title="Contact history"
            tag={`${timeline.length}`}
            footer={openPromise && (
              <div role="note" data-testid="promise-callout" className="flex w-full items-start gap-2 rounded-md border border-info/30 bg-info-bg px-3 py-2.5 text-sm text-info">
                <HandCoins aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                <p>
                  <span className="font-semibold">Promise to pay {formatCentavos(openPromise.amountCentavos)}</span> by{' '}
                  <span className="font-semibold">{PAY_BY.format(new Date(`${openPromise.payBy}T00:00:00+08:00`))}</span>. A missed promise escalates the case automatically.
                </p>
              </div>
            )}
          >
            {timeline.length === 0 ? (
              <p className="text-sm text-muted-foreground">No contacts yet.</p>
            ) : (
              <ol className="relative space-y-5 before:absolute before:bottom-2 before:left-[15px] before:top-2 before:w-px before:bg-border" data-testid="history">
                {timeline.map((h) => {
                  const Icon = h.automated ? Bot : h.kind === 'PROMISE' ? HandCoins : h.kind === 'SMS' ? MessageSquare : Phone;
                  return (
                    <li key={h.id} className="relative flex gap-3">
                      <span className="relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full border bg-card text-muted-foreground">
                        <Icon aria-hidden="true" className="size-4" />
                      </span>
                      <div className="min-w-0 flex-1 pt-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold">{h.summary}</span>
                          {h.automated && <Badge variant="secondary">Automated</Badge>}
                        </div>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {MANILA.format(new Date(h.at))}{h.actor ? ` · ${h.actor}` : ''}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </CaseCard>
          {v.restructure && (
            <CaseCard title="Restructuring">
              <div data-slot="restructure-panel" className="space-y-4">
                <RestructurePanel restructure={v.restructure} />
                {canPropose && (
                  <ActionDialog label="Propose new terms" title="Propose new terms" icon={<CalendarClock />} description="Offer a new repayment plan. An approver decides it.">
                    <ProposeRestructureForm
                      loanId={v.loanAccountId}
                      outstandingCentavos={v.outstandingPrincipalCentavos}
                      requestId={v.restructure?.status === 'REQUESTED' ? v.restructure.id : undefined}
                    />
                  </ActionDialog>
                )}
              </div>
            </CaseCard>
          )}

          <CaseCard title="Write-off">
            <div data-slot="write-off-panel" className="space-y-4">
              {v.writeOff ? <WriteOffPanel writeOff={v.writeOff} /> : (
                <p className="text-sm text-muted-foreground">{v.dpd} days past due. Recommend write-off for approval by authority level.</p>
              )}
              {/* Cosmetic: the API enforces 120+ DPD, one live request and the role. */}
              {canRecommendWriteOff(v.dpd, v.writeOff?.status) && (
                <ActionDialog label="Recommend write-off" title="Recommend write-off" variant="destructive" icon={<FileX2 />} description="Send this loan for write-off approval. The approver's authority limit applies.">
                  <RecommendWriteOffForm loanId={v.loanAccountId} />
                </ActionDialog>
              )}
            </div>
          </CaseCard>
        </div>

        <div className="space-y-6">
          <CaseCard title="Contact">
            <div data-slot="contact-actions" className="space-y-4">
              {!rules.allowedNow && (
                <div role="alert" data-testid="contact-blocked-callout" className="flex items-start gap-2 rounded-md border border-danger/30 bg-danger-bg px-3 py-2.5 text-sm text-danger">
                  <ShieldAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                  <p>
                    <span className="font-semibold">Contact not possible now.</span> {reason ?? 'This contact is outside the fair collection policy.'} Calls and SMS reminders are disabled until the policy allows it.
                  </p>
                </div>
              )}
              <div className="flex flex-row flex-wrap items-center gap-2">
                <ActionDialog label="Log call" title="Log call" variant="default" icon={<Phone />} description="Record the outcome of a call to the borrower." disabled={!rules.allowedNow}>
                  <LogContactForm loanId={v.loanAccountId} rules={rules} fixedChannel="CALL" />
                </ActionDialog>
                <ActionDialog label="Record promise to pay" title="Record promise to pay" icon={<HandCoins />} description="Capture the amount and date the borrower commits to pay." disabled={v.promises[0]?.status === 'OPEN'}>
                  <RecordPromiseForm loanId={v.loanAccountId} />
                </ActionDialog>
                <ActionDialog label="Send SMS reminder" title="Send SMS reminder" icon={<MessageSquare />} description="Log an SMS reminder sent to the borrower." disabled={!rules.allowedNow}>
                  <LogContactForm loanId={v.loanAccountId} rules={rules} fixedChannel="SMS" />
                </ActionDialog>
              </div>
            </div>
          </CaseCard>
          <CaseCard title="Fair collection policy">
            <ul data-slot="contact-rules" className="list-disc space-y-1.5 pl-5 text-sm marker:text-muted-foreground">
              <li>Contact window: {hhmm(rules.window.start)}–{hhmm(rules.window.end)} Manila</li>
              <li>Today: {rules.contactsToday} of {rules.dailyLimit} contacts</li>
              {reason ? <li className="font-semibold text-danger" role="status">{reason}</li> : <li className="text-muted-foreground">A contact is allowed now.</li>}
            </ul>
          </CaseCard>
        </div>
      </div>
    </div>
  );
}
