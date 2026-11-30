'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { FileText, MessageSquareMore, Send } from 'lucide-react';
import { recommend, sendInformationRequest } from '@/app/actions';
import { Input, ProblemAlert, Textarea } from '@/components/legacy';
import { Button } from '@/components/ui/button';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogLabel, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { APPROVE_FROM, DECLINE_BELOW } from '@/lib/decision';
import { formatCentavos, isValidPesoString, pesosToCentavos } from '@/lib/money';
import { COMMITTEE_NOTE, goesToCommittee, previewMonthlyPayment, REASON_LABELS, refusalMessage } from '@/lib/review';

type Requested = { amount: number; tenorMonths: number };
type Which = 'info' | 'recommend' | 'memo' | null;

const ACTION_LABEL: Record<string, string> = { APPROVE: 'Approve as requested', DECLINE: 'Decline' };

/** The engine's lean from the score bands (UX hint only): approve band, decline band, none in the refer band. */
function suggestedAction(score: number | null): 'APPROVE' | 'DECLINE' | null {
  if (score === null) return null;
  if (score >= APPROVE_FROM) return 'APPROVE';
  if (score < DECLINE_BELOW) return 'DECLINE';
  return null;
}

/** Always offered after the case's own needed documents. */
const OTHER_ITEM = 'Other document';

/** Officer's buttons at the review step. Each opens a modal; the recommendation form inside is the former inline form, unchanged. */
export function OfficerActions({ applicationId, grade, score, requested, creditMemo, documentOptions = [] }: {
  applicationId: string;
  grade: string | null;
  score: number | null;
  requested: Requested;
  creditMemo: string;
  /** Labels of the product's needed documents that are not on file yet: what the officer can ask for. */
  documentOptions?: string[];
}) {
  const [open, setOpen] = useState<Which>(null);
  const close = (o: boolean) => { if (!o) setOpen(null); };
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">This referral needs your review. Ask the borrower for more, or recommend a decision.</p>
      <div className="flex items-center gap-2">
        <Button type="button" variant="outline" className="flex-1" onClick={() => setOpen('info')}>
          <MessageSquareMore /> Request information
        </Button>
        <Button type="button" className="flex-1" onClick={() => setOpen('recommend')}>
          <Send /> Recommend decision
        </Button>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button type="button" variant="outline" size="icon" aria-label="Credit memo" onClick={() => setOpen('memo')}>
              <FileText />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Credit memo</TooltipContent>
        </Tooltip>
      </div>

      <Dialog open={open === 'info'} onOpenChange={close}>
        <DialogContent><RequestInfoForm applicationId={applicationId} options={[...documentOptions, OTHER_ITEM]} onDone={() => setOpen(null)} /></DialogContent>
      </Dialog>
      <Dialog open={open === 'recommend'} onOpenChange={close}>
        <DialogContent>
          <RecommendationForm applicationId={applicationId} grade={grade} score={score} requested={requested} onDone={() => setOpen(null)} />
        </DialogContent>
      </Dialog>
      <Dialog open={open === 'memo'} onOpenChange={close}><DialogContent><CreditMemo initial={creditMemo} /></DialogContent></Dialog>
    </div>
  );
}

/** Sends a real request. Nothing is required of the officer except at least one item or a message; no item is marked required. */
function RequestInfoForm({ applicationId, options, onDone }: { applicationId: string; options: string[]; onDone: () => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState<string[]>([]);
  const [message, setMessage] = useState('');
  const [allowUpload, setAllowUpload] = useState(true);
  const toggle = (item: string) => setItems((cur) => (cur.includes(item) ? cur.filter((i) => i !== item) : [...cur, item]));
  // UX only: the API enforces "at least one item or a message".
  const canSend = items.length > 0 || message.trim().length > 0;
  const send = () =>
    start(async () => {
      setError(null);
      const res = await sendInformationRequest(applicationId, {
        items: items.map((label) => ({ label })),
        message: message.trim() || undefined,
      });
      if (res.ok) {
        onDone();
        router.refresh();
      } else setError(refusalMessage(res.problem));
    });
  return (
    <>
      <DialogHeader icon={<MessageSquareMore />}>
        <DialogTitle>Request information</DialogTitle>
        <DialogDescription>Ask the borrower for details, or for files to add to their application.</DialogDescription>
      </DialogHeader>
      <DialogBody>
      {error && <ProblemAlert detail={error} />}
      <fieldset className="space-y-2">
        <legend className="mb-1.5 text-xs font-semibold tracking-wide uppercase">What do you need? (optional)</legend>
        {options.map((item) => (
          <label key={item} className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="size-4 accent-primary" checked={items.includes(item)} onChange={() => toggle(item)} />
            {item}
          </label>
        ))}
      </fieldset>
      <div>
        <DialogLabel htmlFor="info-message">Message to the borrower (optional)</DialogLabel>
        <Textarea id="info-message" rows={3} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Explain what is missing and why." />
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" className="size-4 accent-primary" checked={allowUpload} onChange={(e) => setAllowUpload(e.target.checked)} />
        Let the borrower upload files for this request
      </label>
      </DialogBody>
      <DialogFooter>
        <p className="mr-auto text-xs text-muted-foreground">Pick at least one item or write a message.</p>
        <Button type="button" disabled={!canSend || pending} onClick={send}>{pending ? 'Sending…' : 'Send request'}</Button>
      </DialogFooter>
    </>
  );
}

function CreditMemo({ initial }: { initial: string }) {
  const [text, setText] = useState(initial);
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  return (
    <>
      <DialogHeader icon={<FileText />}>
        <DialogTitle>Credit memo</DialogTitle>
        <DialogDescription>Drafted from the case data. Edit it, then add your recommendation at the end.</DialogDescription>
      </DialogHeader>
      <DialogBody>
      <Textarea aria-label="Credit memo text" rows={12} value={text} onChange={(e) => { setText(e.target.value); setCopied(false); }} />
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={copy}>{copied ? 'Copied' : 'Copy'}</Button>
      </DialogFooter>
    </>
  );
}

function RecommendationForm({ applicationId, grade, score, requested, onDone }: { applicationId: string; grade: string | null; score: number | null; requested: Requested; onDone: () => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [action, setAction] = useState('COUNTER_OFFER');
  const [reasonCode, setReasonCode] = useState('');
  const [note, setNote] = useState('');
  const [amountPesos, setAmountPesos] = useState('');
  const [tenor, setTenor] = useState(String(requested.tenorMonths));
  const [error, setError] = useState<string | null>(null);

  const counter = action === 'COUNTER_OFFER';
  const suggested = suggestedAction(score);
  const differs = suggested !== null && action !== suggested;
  const amountOk = isValidPesoString(amountPesos);
  const tenorOk = /^\d+$/.test(tenor);
  const recommendedAmount = counter ? (amountOk ? pesosToCentavos(amountPesos) : null) : requested.amount;
  const toCommittee = goesToCommittee(action, recommendedAmount);
  const preview =
    counter && amountOk && tenorOk ? previewMonthlyPayment(pesosToCentavos(amountPesos), Number(tenor), grade) : null;

  const submit = () =>
    start(async () => {
      setError(null);
      if (!reasonCode) {
        setError('Choose a reason code for your recommendation.');
        return;
      }
      if (reasonCode === 'RR_OTHER' && !note.trim()) {
        setError('Please add a rationale. It is required when the reason is "Other".');
        return;
      }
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
      if (res.ok) {
        onDone();
        router.refresh();
      } else setError(refusalMessage(res.problem));
    });

  return (
    <>
      <DialogHeader icon={<Send />}>
        <DialogTitle>Recommend a decision</DialogTitle>
        <DialogDescription>Your recommendation goes to an approver, who makes the final decision.</DialogDescription>
      </DialogHeader>
      <DialogBody>
        {error && <ProblemAlert detail={error} />}
        <div>
          <DialogLabel htmlFor="rec-action">Recommendation</DialogLabel>
          <Select value={action} onValueChange={setAction}>
            <SelectTrigger id="rec-action" className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="APPROVE">Approve as requested</SelectItem>
              <SelectItem value="COUNTER_OFFER">Counter-offer</SelectItem>
              <SelectItem value="DECLINE">Decline</SelectItem>
            </SelectContent>
          </Select>
          {suggested && (
            <p className="mt-1 text-xs text-muted-foreground">Engine suggestion from the score band: {ACTION_LABEL[suggested]}.</p>
          )}
        </div>
        <fieldset className="grid grid-cols-2 gap-4">
          <legend className="sr-only">Amount and tenor</legend>
          <div>
            <DialogLabel htmlFor="rec-amount">Amount (₱)</DialogLabel>
            <Input
              id="rec-amount"
              inputMode="decimal"
              placeholder="120000.00"
              disabled={!counter}
              value={counter ? amountPesos : (requested.amount / 100).toFixed(2)}
              onChange={(e) => setAmountPesos(e.target.value)}
            />
            <p className="mt-1 text-xs text-muted-foreground">
              {counter ? `At most the requested ${formatCentavos(requested.amount)}.` : 'As requested.'}
            </p>
          </div>
          <div>
            <DialogLabel htmlFor="rec-tenor">Tenor (months)</DialogLabel>
            <Input id="rec-tenor" inputMode="numeric" disabled={!counter} value={counter ? tenor : String(requested.tenorMonths)} onChange={(e) => setTenor(e.target.value)} />
          </div>
        </fieldset>
        {toCommittee && <p className="text-sm font-medium" data-testid="committee-note">{COMMITTEE_NOTE}</p>}
        {counter && (
          <p className="text-sm">
            Monthly payment preview: <span className="font-semibold tabular-nums">{preview == null ? '—' : formatCentavos(preview)}</span>
            {grade == null && <span className="text-xs text-muted-foreground"> (no grade, so no preview)</span>}
          </p>
        )}
        <div>
          <DialogLabel htmlFor="rec-reason">Reason code {differs ? '(required: differs from the engine suggestion)' : '(required)'}</DialogLabel>
          <Select value={reasonCode} onValueChange={setReasonCode}>
            <SelectTrigger id="rec-reason" className="w-full"><SelectValue placeholder="Select a reason…" /></SelectTrigger>
            <SelectContent>
              {Object.entries(REASON_LABELS).map(([code, label]) => <SelectItem key={code} value={code}>{label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div>
          <DialogLabel htmlFor="rec-note">Rationale {reasonCode === 'RR_OTHER' ? '(required)' : '(optional)'}</DialogLabel>
          <Textarea id="rec-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant={action === 'DECLINE' ? 'destructive' : 'default'} onClick={submit} disabled={pending}>{pending ? 'Submitting…' : toCommittee ? 'Send recommendation to committee' : 'Submit recommendation'}</Button>
      </DialogFooter>
    </>
  );
}
