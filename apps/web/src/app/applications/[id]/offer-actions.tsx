'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { acceptOffer, declineOffer } from '../../actions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ProblemAlert } from '@/components/problem-alert';
import { formatCentavos } from '@/lib/money';
import type { OfferTerms, ProblemDetails } from '@/lib/types';

/** The open offer: its terms, with Accept and Decline. The API owns every rule; this only calls it. */
export function OfferCard({ applicationId, offer, canRespond }: { applicationId: string; offer: OfferTerms; canRespond: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState('');
  const [problem, setProblem] = useState<ProblemDetails | null>(null);

  const rows: [string, string][] = [
    ['Loan amount', formatCentavos(offer.principalCentavos)],
    ['Term', `${offer.tenorMonths} months`],
    ['Monthly rate', `${(offer.monthlyRateBps / 100).toFixed(2)}%`],
    ['Processing fee', formatCentavos(offer.processingFeeCentavos)],
    ['Monthly payment', formatCentavos(offer.installmentCentavos)],
    ['Total interest', formatCentavos(offer.totalInterestCentavos)],
    ['Total to repay', formatCentavos(offer.totalRepayableCentavos)],
  ];

  async function act(call: () => ReturnType<typeof acceptOffer>) {
    setProblem(null);
    setPending(true);
    try {
      const res = await call();
      if (!res.ok) setProblem(res.problem);
      else router.refresh();
    } catch {
      setProblem({ status: 0, title: "We couldn't reach the server", detail: 'Give it a moment and try again.' });
    }
    setPending(false);
  }

  return (
    <div className="space-y-4" data-testid="offer-card">
      <dl className="divide-y divide-border rounded-md border text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 px-3 py-2">
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="font-semibold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      {problem && <ProblemAlert problem={problem} />}
      {canRespond && !declining && (
        <div className="flex flex-wrap gap-2">
          <Button type="button" disabled={pending} onClick={() => act(() => acceptOffer(applicationId))}>Accept offer</Button>
          <Button type="button" variant="outline" disabled={pending} onClick={() => setDeclining(true)}>Decline offer</Button>
        </div>
      )}
      {canRespond && declining && (
        <div className="space-y-2">
          <label className="block space-y-1.5 text-sm font-medium">
            Reason (optional)
            <Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} disabled={pending} />
          </label>
          <div className="flex gap-2">
            <Button type="button" variant="destructive" disabled={pending} onClick={() => act(() => declineOffer(applicationId, reason.trim()))}>
              Confirm decline
            </Button>
            <Button type="button" variant="ghost" disabled={pending} onClick={() => setDeclining(false)}>Keep offer</Button>
          </div>
        </div>
      )}
    </div>
  );
}
