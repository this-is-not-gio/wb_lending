'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { recommend, takeApproverAction } from '../../actions';
import { Card, Facts, Input, Label, ProblemAlert, Select, Textarea } from '@/components/legacy';
import { Button } from '@/components/ui/button';
import { formatCentavos, isValidPesoString, pesosToCentavos } from '@/lib/money';
import { previewMonthlyPayment, REASON_LABELS, refusalMessage } from '@/lib/review';
import type { ApprovedTerms, ReviewAction, Role } from '@/lib/types';

interface Props {
  applicationId: string;
  role: Role;
  status: string;
  grade: string | null;
  requested: { amount: number; tenorMonths: number };
  actions: ReviewAction[];
  approvedTerms: ApprovedTerms | null;
}

const KIND_LABEL: Record<string, string> = { RECOMMENDATION: 'Recommendation', APPROVAL: 'Approver action' };

/** Role gating here is cosmetic: the API enforces roles, authority and maker-checker. */
export function ReviewPanel({ applicationId, role, status, grade, requested, actions, approvedTerms }: Props) {
  const showOfficerForm = role === 'LOAN_OFFICER' && status === 'REFERRED';
  const showApproverButtons = role === 'APPROVER' && status === 'PENDING_APPROVAL';
  if (!showOfficerForm && !showApproverButtons && actions.length === 0 && !approvedTerms) return null;

  return (
    <Card title="Review">
      <div className="space-y-5">
        {approvedTerms && (
          <Facts items={[
            ['Approved amount', formatCentavos(approvedTerms.amount)],
            ['Approved tenor', `${approvedTerms.tenorMonths} months`],
            ['Grade', approvedTerms.grade],
            ['Monthly payment', formatCentavos(approvedTerms.monthlyPaymentCentavos)],
          ]} />
        )}
        {actions.length > 0 && (
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Review trail</h3>
            <ol className="mt-1 space-y-2 text-sm">
              {actions.map((a) => (
                <li key={a.id}>
                  <span className="font-medium">{KIND_LABEL[a.kind] ?? a.kind}: {a.action.replace(/_/g, ' ')}</span>
                  {a.amountCentavos != null && a.tenorMonths != null && (
                    <span> · {formatCentavos(a.amountCentavos)} over {a.tenorMonths} months</span>
                  )}
                  <div className="text-xs text-slate-600">
                    {a.actorName ?? 'Unknown'} · {new Date(a.createdAt).toLocaleString('en-PH')}
                    {a.reasonCode && <> · {REASON_LABELS[a.reasonCode] ?? a.reasonCode}</>}
                  </div>
                  {a.note && <div className="text-xs text-slate-500">“{a.note}”</div>}
                </li>
              ))}
            </ol>
          </div>
        )}
        {showOfficerForm && <RecommendationForm applicationId={applicationId} grade={grade} requested={requested} />}
        {showApproverButtons && <ApproverButtons applicationId={applicationId} />}
      </div>
    </Card>
  );
}

function RecommendationForm({ applicationId, grade, requested }: { applicationId: string; grade: string | null; requested: Props['requested'] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [action, setAction] = useState('COUNTER_OFFER');
  const [reasonCode, setReasonCode] = useState('');
  const [note, setNote] = useState('');
  const [amountPesos, setAmountPesos] = useState('');
  const [tenor, setTenor] = useState(String(requested.tenorMonths));
  const [error, setError] = useState<string | null>(null);

  const counter = action === 'COUNTER_OFFER';
  const amountOk = isValidPesoString(amountPesos);
  const tenorOk = /^\d+$/.test(tenor);
  const preview =
    counter && amountOk && tenorOk ? previewMonthlyPayment(pesosToCentavos(amountPesos), Number(tenor), grade) : null;

  const submit = () =>
    start(async () => {
      setError(null);
      if (counter && (!amountOk || !tenorOk)) {
        setError('Enter a counter-offer amount in pesos and a whole number of months.');
        return;
      }
      const res = await recommend(applicationId, {
        action,
        reasonCode: reasonCode || undefined,
        note: note.trim() || undefined,
        ...(counter ? { amount: pesosToCentavos(amountPesos), tenorMonths: Number(tenor) } : {}),
      });
      if (res.ok) router.refresh();
      else setError(refusalMessage(res.problem));
    });

  return (
    <div className="space-y-4 border-t border-slate-200 pt-4">
      <h3 className="text-sm font-semibold">Recommend an outcome</h3>
      {error && <ProblemAlert detail={error} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="rec-action">Recommendation</Label>
          <Select id="rec-action" value={action} onChange={(e) => setAction(e.target.value)}>
            <option value="APPROVE">Approve as requested</option>
            <option value="COUNTER_OFFER">Counter-offer</option>
            <option value="DECLINE">Decline</option>
          </Select>
        </div>
        <div>
          <Label htmlFor="rec-reason">Reason</Label>
          <Select id="rec-reason" value={reasonCode} onChange={(e) => setReasonCode(e.target.value)}>
            <option value="">Select a reason…</option>
            {Object.entries(REASON_LABELS).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
          </Select>
        </div>
        {counter && (
          <>
            <div>
              <Label htmlFor="rec-amount">Counter-offer amount (₱)</Label>
              <Input id="rec-amount" inputMode="decimal" placeholder="120000.00" value={amountPesos} onChange={(e) => setAmountPesos(e.target.value)} />
              <p className="mt-1 text-xs text-slate-500">At most the requested {formatCentavos(requested.amount)}.</p>
            </div>
            <div>
              <Label htmlFor="rec-tenor">Tenor (months)</Label>
              <Input id="rec-tenor" inputMode="numeric" value={tenor} onChange={(e) => setTenor(e.target.value)} />
            </div>
          </>
        )}
      </div>
      {counter && (
        <p className="text-sm text-slate-700">
          Monthly payment preview: <span className="font-semibold tabular-nums">{preview == null ? '—' : formatCentavos(preview)}</span>
          {grade == null && <span className="text-xs text-slate-500"> (no grade, so no preview)</span>}
        </p>
      )}
      <div>
        <Label htmlFor="rec-note">Note {reasonCode === 'RR_OTHER' ? '(required)' : '(optional)'}</Label>
        <Textarea id="rec-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      <div className="flex justify-end">
        <Button type="button" onClick={submit} disabled={pending}>{pending ? 'Submitting…' : 'Submit recommendation'}</Button>
      </div>
    </div>
  );
}

function ApproverButtons({ applicationId }: { applicationId: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const run = (action: 'APPROVE' | 'DECLINE' | 'RETURN') =>
    start(async () => {
      setError(null);
      const res = await takeApproverAction(applicationId, { action, note: note.trim() || undefined });
      if (res.ok) router.refresh();
      else setError(refusalMessage(res.problem));
    });

  return (
    <div className="space-y-3 border-t border-slate-200 pt-4">
      <h3 className="text-sm font-semibold">Decision on the recommendation</h3>
      {error && <ProblemAlert detail={error} />}
      <div>
        <Label htmlFor="appr-note">Note (required to return)</Label>
        <Textarea id="appr-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" disabled={pending} onClick={() => run('RETURN')}>Return to officer</Button>
        <Button type="button" variant="outline" disabled={pending} onClick={() => run('DECLINE')}>Decline</Button>
        <Button type="button" disabled={pending} onClick={() => run('APPROVE')}>Approve</Button>
      </div>
    </div>
  );
}
