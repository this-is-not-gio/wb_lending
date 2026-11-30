'use client';
import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { applyForLoan, uploadDocument } from '../../actions';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ProblemAlert } from '@/components/problem-alert';
import { isValidPesoString, pesosToCentavos } from '@/lib/money';
import type { ProblemDetails } from '@/lib/types';

const DOCUMENTS = [
  { type: 'GOVERNMENT_ID', label: 'Government ID' },
  { type: 'PAYSLIP', label: 'Payslip (latest month)' },
] as const;

const CONSENTS = [
  { key: 'creditCheck', label: 'I consent to a credit check.' },
  { key: 'dataProcessing', label: 'I consent to the processing of my personal data.' },
  { key: 'terms', label: 'I agree to the terms and conditions.' },
] as const;

type ConsentKey = (typeof CONSENTS)[number]['key'];

/** New application: pesos are typed, centavos are sent (string parsing, never float maths). The API enforces every rule. */
export function NewApplicationForm() {
  const router = useRouter();
  const [amount, setAmount] = useState('');
  const [tenor, setTenor] = useState('24');
  const [purpose, setPurpose] = useState('');
  const [files, setFiles] = useState<Partial<Record<string, File>>>({});
  const [consents, setConsents] = useState<Record<ConsentKey, boolean>>({ creditCheck: false, dataProcessing: false, terms: false });
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<ProblemDetails | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setProblem(null);
    setFieldError(null);
    if (!isValidPesoString(amount)) return setFieldError('Enter a peso amount with up to 2 decimals.');
    if (!/^\d+$/.test(tenor)) return setFieldError('Tenor must be a whole number of months.');
    if (purpose.trim().length < 3) return setFieldError('Describe the purpose of the loan.');
    setPending(true);
    try {
      const documentIds: string[] = [];
      for (const d of DOCUMENTS) {
        const file = files[d.type];
        if (!file) continue;
        const form = new FormData();
        form.set('type', d.type);
        form.set('file', file);
        const up = await uploadDocument(form);
        if (!up.ok) {
          setProblem(up.problem);
          setPending(false);
          return;
        }
        documentIds.push(up.document.id);
      }
      const res = await applyForLoan({
        amount: pesosToCentavos(amount),
        tenorMonths: Number(tenor),
        purpose: purpose.trim(),
        documentIds,
        consents,
      });
      if (!res.ok) {
        setProblem(res.problem);
        setPending(false);
        return;
      }
      router.push(`/applications/${res.id}`);
    } catch {
      setProblem({ status: 0, title: "We couldn't reach the server", detail: 'Give it a moment and try again.' });
      setPending(false);
    }
  }

  return (
    <Card>
      <CardContent>
        <form onSubmit={submit} className="space-y-5" aria-busy={pending}>
          {problem && <ProblemAlert problem={problem} />}
          {fieldError && <ProblemAlert problem={{ status: 0, detail: fieldError }} />}
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1.5 text-sm font-medium">
              Loan amount (₱)
              <Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="150,000.00" disabled={pending} />
            </label>
            <label className="space-y-1.5 text-sm font-medium">
              Tenor (months)
              <Input inputMode="numeric" value={tenor} onChange={(e) => setTenor(e.target.value)} disabled={pending} />
            </label>
          </div>
          <label className="block space-y-1.5 text-sm font-medium">
            Purpose
            <Input value={purpose} onChange={(e) => setPurpose(e.target.value)} placeholder="Home renovation" maxLength={200} disabled={pending} />
          </label>
          <fieldset className="space-y-3">
            <legend className="text-sm font-semibold">Documents</legend>
            {DOCUMENTS.map((d) => (
              <label key={d.type} className="block space-y-1.5 text-sm font-medium">
                {d.label}
                <Input
                  type="file"
                  accept="application/pdf,image/jpeg,image/png"
                  disabled={pending}
                  onChange={(e) => setFiles((f) => ({ ...f, [d.type]: e.target.files?.[0] }))}
                />
              </label>
            ))}
          </fieldset>
          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold">Consents</legend>
            {CONSENTS.map((c) => (
              <label key={c.key} className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  className="mt-0.5 size-4"
                  checked={consents[c.key]}
                  disabled={pending}
                  onChange={(e) => setConsents((s) => ({ ...s, [c.key]: e.target.checked }))}
                />
                <span>{c.label}</span>
              </label>
            ))}
          </fieldset>
          <Button type="submit" disabled={pending}>
            {pending && <Loader2 className="animate-spin" aria-hidden />}
            {pending ? 'Submitting…' : 'Submit application'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
