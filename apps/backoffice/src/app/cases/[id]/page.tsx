import Link from 'next/link';
import { getApplication, getMe, getSimulatorModes } from '@/lib/api';
import { formatCentavos } from '@/lib/money';
import { Card, Facts } from '@/components/legacy';
import { BreadcrumbTail } from '@/components/site-header/breadcrumbs';
import { StatusBadge } from '@/components/status-badge';
import { Mono, PageHeader } from '@/components/typography';
import { DecisionPanel } from './decision-panel';
import { ReviewPanel } from './review-panel';
import { BookingPanel } from './booking-panel';

const money = (v: unknown) => (typeof v === 'number' && Number.isSafeInteger(v) ? formatCentavos(v) : '—');
const text = (v: unknown) => {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (Array.isArray(v)) return v.length ? v.join(', ') : 'None';
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
};

export default async function CaseDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [{ application: a, applicant, product, history, decision, reviewActions, approvedTerms, bookingRequest, loanAccount, schedule, disbursement }, me, simulators] = await Promise.all([
    getApplication(id),
    getMe(),
    getSimulatorModes(),
  ]);
  const timeline = [...history].sort((x, y) => x.createdAt.localeCompare(y.createdAt));
  const ap = applicant as Record<string, unknown>;

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <BreadcrumbTail reference={a.reference} />
      <div>
        <Link href="/cases" className="text-sm text-muted-foreground hover:underline">← All cases</Link>
        <PageHeader
          className="mt-2 mb-0"
          title={
            <span className="flex items-center gap-3">
              <Mono>{a.reference}</Mono>
              <StatusBadge status={a.status} />
            </span>
          }
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Application">
            <Facts items={[
              ['Amount', formatCentavos(a.amount)],
              ['Tenor', `${a.tenorMonths} months`],
              ['Product', `${a.product.name} (${a.product.code})`],
              ['Purpose', a.purpose],
              ['Created', new Date(a.createdAt).toLocaleString('en-PH')],
              ['Status', <StatusBadge key="status" status={a.status} />],
            ]} />
          </Card>
          <DecisionPanel decision={decision} />
          <ReviewPanel
            applicationId={a.id}
            role={me.role}
            status={a.status}
            grade={decision?.grade ?? null}
            requested={{ amount: a.amount, tenorMonths: a.tenorMonths }}
            actions={reviewActions}
            approvedTerms={approvedTerms}
          />
          <BookingPanel
            applicationId={a.id}
            role={me.role}
            status={a.status}
            bookingRequest={bookingRequest}
            loanAccount={loanAccount}
            schedule={schedule}
            disbursement={disbursement}
            simulators={simulators}
          />
          <Card title="Applicant">
            <Facts items={[
              ['Full name', applicant.fullName],
              ['Date of birth', text(applicant.dateOfBirth)],
              ['Date of birth', text(ap.dateOfBirth)],
              ['Declared monthly income', money(ap.declaredMonthlyIncomeCentavos)],
              ['Verified monthly income', money(ap.verifiedMonthlyIncomeCentavos)],
              ['Monthly obligations', money(ap.monthlyObligationsCentavos)],
              ['Years as customer', text(ap.yearsAsCustomer)],
              ['Bureau file', text(ap.bureauFile)],
              ['Flags (simulated)', text([ap.sanctionsMatch && 'Sanctions match', ap.existingDefault && 'Existing default', ap.recentMissedPayment && 'Recent missed payment', ap.stableInflow && 'Stable inflow'].filter(Boolean).join(', ') || 'None')],
            ]} />
          </Card>
          <Card title="Product limits">
            <Facts items={[
              ['Amount range', `${formatCentavos(product.minAmountCentavos)} – ${formatCentavos(product.maxAmountCentavos)}`],
              ['Tenor range', `${product.minTenorMonths} – ${product.maxTenorMonths} months`],
              ['Auto-approve limit', formatCentavos(product.autoApproveLimitCentavos)],
              ['Config version', String(product.configVersion)],
            ]} />
          </Card>
        </div>

        <Card title="Activity history">
          {timeline.length === 0 ? (
            <p className="text-sm text-slate-500">No activity recorded.</p>
          ) : (
            <ol className="relative space-y-5 border-l border-slate-200 pl-5">
              {timeline.map((h, i) => (
                <li key={i} className="relative">
                  <span className="absolute -left-[25px] top-1 h-2.5 w-2.5 rounded-full bg-primary" />
                  <p className="text-sm font-medium">{h.action.replace(/_/g, ' ')}</p>
                  <p className="text-xs text-slate-600">
                    {h.actorName} · {h.actorRole.replace(/_/g, ' ')}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {h.fromStatus ?? '—'} → {h.toStatus ?? '—'}
                  </p>
                  <p className="text-xs text-slate-400">{new Date(h.createdAt).toLocaleString('en-PH')}</p>
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>
    </div>
  );
}
