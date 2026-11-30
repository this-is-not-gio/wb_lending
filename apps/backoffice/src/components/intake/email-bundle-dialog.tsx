'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Mail } from 'lucide-react';
import { createEmailBundle } from '@/app/intake/actions';
import { RequiredDocuments, type Uploads } from '@/app/cases/new/required-documents';
import { Input, ProblemAlert, Select } from '@/components/legacy';
import { Button } from '@/components/ui/button';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogLabel, DialogTitle } from '@/components/ui/dialog';
import { isValidPesoString, pesosToCentavos } from '@/lib/money';
import type { ApplicantOption, EmailBundleBody, Product } from '@/lib/types';

const NEW = 'new';

/** Optional peso field: '' -> undefined; invalid -> null (reported). */
function pesos(input: string): number | undefined | null {
  if (!input.trim()) return undefined;
  return isValidPesoString(input) ? pesosToCentavos(input) : null;
}

/**
 * "Upload email bundle": one draft from an emailed bundle (customer, sender, subject, optional loan fields,
 * documents). Client checks are hints only; the API validates everything.
 */
export function EmailBundleDialog({ applicants, products }: { applicants: ApplicantOption[]; products: Product[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<{ detail?: string; errors?: string[] } | null>(null);
  const [customer, setCustomer] = useState(NEW);
  const [person, setPerson] = useState({ fullName: '', dateOfBirth: '', employer: '', income: '', obligations: '0' });
  const [mail, setMail] = useState({ sender: '', subject: '' });
  const [loan, setLoan] = useState({ productId: products[0]?.id ?? '', amount: '', tenorMonths: '', purpose: '' });
  const [uploads, setUploads] = useState<Uploads>({});
  const product = products.find((p) => p.id === loan.productId) ?? null;

  const submit = () =>
    start(async () => {
      setError(null);
      const amount = pesos(loan.amount);
      const income = pesos(person.income);
      const obligations = pesos(person.obligations);
      if (amount === null || income === null || obligations === null) {
        setError({ detail: 'Amounts must be pesos with up to 2 decimals.' });
        return;
      }
      const body: EmailBundleBody = {
        sender: mail.sender.trim(),
        subject: mail.subject.trim(),
        documentIds: Object.values(uploads).filter((d) => !!d).map((d) => d!.id),
        ...(customer === NEW
          ? {
              newApplicant: {
                fullName: person.fullName.trim(),
                dateOfBirth: person.dateOfBirth,
                ...(person.employer.trim() ? { employer: person.employer.trim() } : {}),
                declaredMonthlyIncome: income ?? 0,
                monthlyObligations: obligations ?? 0,
              },
            }
          : { applicantId: customer }),
        ...(loan.productId ? { productId: loan.productId } : {}),
        ...(amount !== undefined ? { amount } : {}),
        ...(/^\d+$/.test(loan.tenorMonths) ? { tenorMonths: Number(loan.tenorMonths) } : {}),
        ...(loan.purpose.trim() ? { purpose: loan.purpose.trim() } : {}),
      };
      const res = await createEmailBundle(body);
      if (res.ok) {
        setOpen(false);
        setUploads({});
        router.refresh();
      } else {
        setError({ detail: res.problem.detail ?? res.problem.title, errors: res.problem.errors });
      }
    });

  return (
    <>
      <Button type="button" variant="outline" onClick={() => setOpen(true)}>
        <Mail /> Upload email bundle
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader icon={<Mail />}>
            <DialogTitle>Upload email bundle</DialogTitle>
            <DialogDescription>Creates one draft from an emailed bundle. Review and submit it from the Drafts table.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            {error && <ProblemAlert detail={error.detail} errors={error.errors} />}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <DialogLabel htmlFor="bundle-sender">Sender email</DialogLabel>
                <Input id="bundle-sender" type="email" value={mail.sender} onChange={(e) => setMail({ ...mail, sender: e.target.value })} />
              </div>
              <div>
                <DialogLabel htmlFor="bundle-subject">Subject</DialogLabel>
                <Input id="bundle-subject" value={mail.subject} onChange={(e) => setMail({ ...mail, subject: e.target.value })} />
              </div>
            </div>
            <div>
              <DialogLabel htmlFor="bundle-customer">Customer</DialogLabel>
              <Select id="bundle-customer" value={customer} onChange={(e) => setCustomer(e.target.value)}>
                <option value={NEW}>New customer</option>
                {applicants.map((a) => (
                  <option key={a.id} value={a.id}>{a.fullName}</option>
                ))}
              </Select>
            </div>
            {customer === NEW && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <DialogLabel htmlFor="bundle-name">Full name</DialogLabel>
                  <Input id="bundle-name" value={person.fullName} onChange={(e) => setPerson({ ...person, fullName: e.target.value })} />
                </div>
                <div>
                  <DialogLabel htmlFor="bundle-dob">Date of birth</DialogLabel>
                  <Input id="bundle-dob" type="date" value={person.dateOfBirth} onChange={(e) => setPerson({ ...person, dateOfBirth: e.target.value })} />
                </div>
                <div>
                  <DialogLabel htmlFor="bundle-employer">Employer</DialogLabel>
                  <Input id="bundle-employer" value={person.employer} onChange={(e) => setPerson({ ...person, employer: e.target.value })} />
                </div>
                <div>
                  <DialogLabel htmlFor="bundle-income">Monthly income (₱)</DialogLabel>
                  <Input id="bundle-income" inputMode="decimal" value={person.income} onChange={(e) => setPerson({ ...person, income: e.target.value })} />
                </div>
                <div>
                  <DialogLabel htmlFor="bundle-obligations">Monthly obligations (₱)</DialogLabel>
                  <Input id="bundle-obligations" inputMode="decimal" value={person.obligations} onChange={(e) => setPerson({ ...person, obligations: e.target.value })} />
                </div>
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <DialogLabel htmlFor="bundle-product">Product (optional)</DialogLabel>
                <Select id="bundle-product" value={loan.productId} onChange={(e) => setLoan({ ...loan, productId: e.target.value })}>
                  <option value="">Not stated</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </Select>
              </div>
              <div>
                <DialogLabel htmlFor="bundle-amount">Amount (₱, optional)</DialogLabel>
                <Input id="bundle-amount" inputMode="decimal" value={loan.amount} onChange={(e) => setLoan({ ...loan, amount: e.target.value })} />
              </div>
              <div>
                <DialogLabel htmlFor="bundle-tenor">Tenor in months (optional)</DialogLabel>
                <Input id="bundle-tenor" inputMode="numeric" value={loan.tenorMonths} onChange={(e) => setLoan({ ...loan, tenorMonths: e.target.value })} />
              </div>
              <div>
                <DialogLabel htmlFor="bundle-purpose">Purpose (optional)</DialogLabel>
                <Input id="bundle-purpose" value={loan.purpose} onChange={(e) => setLoan({ ...loan, purpose: e.target.value })} />
              </div>
            </div>
            <RequiredDocuments required={(product ?? products[0])?.requiredDocuments ?? null} uploads={uploads} onChange={setUploads} />
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="button" disabled={pending || !mail.sender.trim() || !mail.subject.trim()} onClick={submit}>
              Create draft
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
