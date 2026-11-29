'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { buildApplicationSchema, toApplicantPayload, toCreatePayload, type ApplicationFormValues } from '@/lib/application-schema';
import { centavosToPesos, formatCentavos, isValidPesoString, pesosToCentavos } from '@/lib/money';
import { createApplicant, createApplication, saveDraft } from '../../actions';
import { Input, Label, ProblemAlert } from '@/components/legacy';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { ApplicantOption, DraftDetail, ProblemDetails, Product } from '@/lib/types';
import { RequiredDocuments, type Uploads } from './required-documents';

/** Radix Select cannot hold an empty value, so "New customer" is this sentinel in the UI and '' in the form. */
const NEW_CUSTOMER = '__new__';

/** Field label for this screen: small, bold, uppercase. */
const FieldLabel = (p: React.LabelHTMLAttributes<HTMLLabelElement>) => (
  <Label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-700" {...p} />
);

/** Consent captured on the customer's behalf (wording from the prototype). */
const CONSENTS = [
  { id: 'bureau', label: 'Credit bureau check' },
  { id: 'privacy', label: 'Data processing (Data Privacy Act)' },
  { id: 'terms', label: 'Terms and conditions v3.2' },
];

/** Prefill value for a peso input; blank (not a crash) when core sent no usable amount. */
const pesosOrBlank = (centavos?: number) =>
  typeof centavos === 'number' && Number.isSafeInteger(centavos) && centavos >= 0 ? centavosToPesos(centavos) : '';

/** Draft documents keyed by type, as the upload rows expect them. */
const uploadsFromDraft = (draft?: DraftDetail): Uploads =>
  Object.fromEntries((draft?.documents ?? []).map(({ label: _label, ...doc }) => [doc.type, doc]));

export function NewApplicationForm({
  applicants,
  products,
  draft,
}: {
  applicants: ApplicantOption[];
  products: Product[];
  /** A saved draft being resumed; its fields and documents are filled in and Submit sends it from the draft. */
  draft?: DraftDetail;
}) {
  const router = useRouter();
  const schema = useMemo(() => buildApplicationSchema(products), [products]);
  const [problem, setProblem] = useState<ProblemDetails | null>(null);
  const [uploads, setUploads] = useState<Uploads>(() => uploadsFromDraft(draft));
  const [saving, setSaving] = useState(false);
  const [consents, setConsents] = useState<Record<string, boolean>>({});
  const [consentError, setConsentError] = useState(false);
  const { register, control, handleSubmit, watch, setValue, getValues, trigger, formState: { errors, isSubmitting } } = useForm<ApplicationFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      applicantId: draft?.applicant.id ?? '',
      fullName: '',
      dateOfBirth: '',
      employer: '',
      incomePesos: '',
      obligationsPesos: '',
      productId: draft?.product?.id ?? '',
      amountPesos: pesosOrBlank(draft?.amount ?? undefined),
      tenorMonths: draft?.tenorMonths ? String(draft.tenorMonths) : '',
      purpose: draft?.purpose ?? '',
      documentIds: [],
    },
  });
  const applicantId = watch('applicantId');
  const customer = applicants.find((a) => a.id === applicantId);
  // A new customer is registered at submit. Keep the id so a retry after a failed submit does not register them twice.
  const registered = useRef<{ key: string; id: string } | null>(null);
  const product = products.find((p) => p.id === watch('productId'));
  const required = product ? product.requiredDocuments ?? [] : null;
  const requiredTypes = (required ?? []).map((d) => d.type);
  const allUploaded = required !== null && requiredTypes.every((t) => uploads[t]);

  // Picking an existing customer prefills their details from core; "New customer" clears them for typing.
  useEffect(() => {
    setValue('fullName', customer?.fullName ?? '');
    setValue('dateOfBirth', customer?.dateOfBirth ?? '');
    setValue('employer', customer?.employer ?? '');
    setValue('incomePesos', pesosOrBlank(customer?.declaredMonthlyIncomeCentavos));
    setValue('obligationsPesos', pesosOrBlank(customer?.monthlyObligationsCentavos));
  }, [customer, setValue]);

  // Changing product drops uploads whose type the new product does not need.
  useEffect(() => {
    if (!required) return;
    setUploads((prev) => {
      const kept = Object.fromEntries(Object.entries(prev).filter(([type, d]) => d && requiredTypes.includes(type)));
      return Object.keys(kept).length === Object.values(prev).filter(Boolean).length ? prev : kept;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product?.id]);

  // Keep the form's documentIds in step with the uploaded rows (required types only).
  useEffect(() => {
    const ids = requiredTypes.map((t) => uploads[t]?.id).filter((id): id is string => !!id);
    setValue('documentIds', ids, { shouldValidate: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uploads, product?.id, setValue]);

  const allConsented = CONSENTS.every((c) => consents[c.id]);

  // Like the prototype, all three consents are required before submitting; the message shows on the attempt.
  /** The customer's id: the chosen one, or a new customer registered now (once per set of details, so retries do not duplicate). */
  const ensureApplicant = async (values: ApplicationFormValues): Promise<string | null> => {
    if (values.applicantId) return values.applicantId;
    const payload = toApplicantPayload(values);
    const key = JSON.stringify(payload);
    if (registered.current?.key === key) return registered.current.id;
    const made = await createApplicant(payload);
    if (!made.ok) {
      setProblem(made.problem);
      return null;
    }
    registered.current = { key, id: made.id };
    return made.id;
  };

  // Like the prototype, all three consents are required before submitting; the message shows on the attempt.
  const onSubmit = async (values: ApplicationFormValues) => {
    if (!allConsented) return;
    setProblem(null);
    const id = await ensureApplicant(values);
    if (!id) return;
    const payload = { ...toCreatePayload(values), applicantId: id };
    const res = draft ? await createApplication(payload, draft.id) : await createApplication(payload);
    if (res.ok) router.push(`/cases/${res.id}`);
    else setProblem(res.problem);
  };

  // Save for later needs only the customer; whatever else parses is kept and the API checks it.
  const saveForLater = async () => {
    setProblem(null);
    if (!getValues('applicantId') && !(await trigger(['fullName', 'dateOfBirth', 'employer', 'incomePesos', 'obligationsPesos']))) return;
    setSaving(true);
    try {
      const values = getValues();
      const id = await ensureApplicant(values);
      if (!id) return;
      const amount = values.amountPesos.trim();
      const tenor = values.tenorMonths.trim();
      const res = await saveDraft(
        {
          applicantId: id,
          ...(values.productId ? { productId: values.productId } : {}),
          ...(amount && isValidPesoString(amount) ? { amount: pesosToCentavos(amount) } : {}),
          ...(/^\d+$/.test(tenor) && Number(tenor) > 0 ? { tenorMonths: Number(tenor) } : {}),
          ...(values.purpose.trim() ? { purpose: values.purpose.trim() } : {}),
          documentIds: Object.values(uploads).flatMap((d) => (d ? [d.id] : [])),
        },
        draft?.id,
      );
      if (res.ok) router.push('/cases');
      else setProblem(res.problem);
    } finally {
      setSaving(false);
    }
  };

  const err = (m?: string) => m && <p className="mt-1 text-xs text-red-600">{m}</p>;
  const hint = (t: string) => <p className="mt-1 text-xs text-slate-500">{t}</p>;

  return (
    <form
      onSubmit={(e) => {
        setConsentError(!allConsented);
        return handleSubmit(onSubmit)(e);
      }}
      noValidate className="grid gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,3fr)] lg:items-start">
      <div className="space-y-6">
        {problem && <ProblemAlert {...problem} />}
        <Card>
          <CardHeader className="gap-0 border-b">
            <CardTitle className="text-sm font-semibold">Customer</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <div>
              <FieldLabel htmlFor="applicantId">Existing customer (from core)</FieldLabel>
              <Controller
                control={control}
                name="applicantId"
                render={({ field }) => (
                  <Select value={field.value || NEW_CUSTOMER} onValueChange={(v) => field.onChange(v === NEW_CUSTOMER ? '' : v)}>
                    <SelectTrigger id="applicantId" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NEW_CUSTOMER}>New customer</SelectItem>
                      {applicants.map((a) => <SelectItem key={a.id} value={a.id}>{a.fullName}</SelectItem>)}
                    </SelectContent>
                  </Select>
                )}
              />
              {hint('Selecting a customer pre-fills their details from core banking.')}
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <FieldLabel htmlFor="fullName">Full name</FieldLabel>
                <Input id="fullName" readOnly={!!customer} {...register('fullName')} />
                {err(errors.fullName?.message)}
              </div>
              <div>
                <FieldLabel htmlFor="dateOfBirth">Date of birth</FieldLabel>
                <Input id="dateOfBirth" type="date" readOnly={!!customer} {...register('dateOfBirth')} />
                {err(errors.dateOfBirth?.message)}
              </div>
            </div>
            <div>
              <FieldLabel htmlFor="employer">Employer</FieldLabel>
              <Input id="employer" readOnly={!!customer} placeholder={customer ? '' : 'Optional'} {...register('employer')} />
              {err(errors.employer?.message)}
            </div>
            {customer && (
              <p className="text-xs text-slate-500" data-testid="core-line">
                Customer for {customer.yearsAsCustomer} {customer.yearsAsCustomer === 1 ? 'year' : 'years'}. Details come from core banking.
              </p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="gap-0 border-b">
            <CardTitle className="text-sm font-semibold">Loan request</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <FieldLabel htmlFor="productId">Product</FieldLabel>
                <Controller
                  control={control}
                  name="productId"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger id="productId" className="w-full" aria-invalid={!!errors.productId}>
                        <SelectValue placeholder="Select product…" />
                      </SelectTrigger>
                      <SelectContent>
                        {products.map((p) => <SelectItem key={p.id} value={p.id}>{p.name} ({p.code})</SelectItem>)}
                      </SelectContent>
                    </Select>
                  )}
                />
                {err(errors.productId?.message)}
              </div>
              <div>
                <FieldLabel htmlFor="purpose">Purpose</FieldLabel>
                <Input id="purpose" {...register('purpose')} />
                {err(errors.purpose?.message)}
              </div>
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <FieldLabel htmlFor="amountPesos">Amount (₱)</FieldLabel>
                <Input id="amountPesos" inputMode="decimal" placeholder="150000.00" {...register('amountPesos')} />
                {product && hint(`${formatCentavos(product.minAmountCentavos)} to ${formatCentavos(product.maxAmountCentavos)}`)}
                {err(errors.amountPesos?.message)}
              </div>
              <div>
                <FieldLabel htmlFor="tenorMonths">Tenor (months)</FieldLabel>
                <Input id="tenorMonths" inputMode="numeric" placeholder="12" {...register('tenorMonths')} />
                {product && hint(`${product.minTenorMonths} to ${product.maxTenorMonths} months`)}
                {err(errors.tenorMonths?.message)}
              </div>
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <FieldLabel htmlFor="incomePesos">Declared monthly income (₱)</FieldLabel>
                <Input id="incomePesos" inputMode="decimal" readOnly={!!customer} {...register('incomePesos')} />
                {err(errors.incomePesos?.message)}
              </div>
              <div>
                <FieldLabel htmlFor="obligationsPesos">Monthly obligations (₱)</FieldLabel>
                <Input id="obligationsPesos" inputMode="decimal" readOnly={!!customer} {...register('obligationsPesos')} />
                {err(errors.obligationsPesos?.message)}
              </div>
            </div>
          </CardContent>
        </Card>
        <RequiredDocuments required={required} uploads={uploads} onChange={setUploads} />
      </div>

      <div className="space-y-6">
        <Card>
          <CardHeader className="gap-0 border-b">
            <CardTitle className="text-sm font-semibold">Consent</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1">
            <p className="mb-1 text-sm text-muted-foreground">Captured on the customer’s behalf; signed consent form uploaded.</p>
            {CONSENTS.map((c) => (
              <div key={c.id} className="flex items-start gap-2 py-1.5 text-[13px]">
                <input
                  type="checkbox"
                  id={`consent-${c.id}`}
                  className="mt-[3px] accent-primary"
                  checked={!!consents[c.id]}
                  onChange={(e) => {
                    setConsents((prev) => ({ ...prev, [c.id]: e.target.checked }));
                    setConsentError(false);
                  }}
                />
                <label htmlFor={`consent-${c.id}`}>{c.label}</label>
              </div>
            ))}
            {consentError && <p role="alert" className="text-xs font-semibold text-red-700">All three consents are required before submitting.</p>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="gap-0 border-b">
            <CardTitle className="text-sm font-semibold">Submit</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Submitting runs the checks and the automated decision. Most cases decide in under a minute.
            </p>
            <div className="flex flex-row flex-wrap items-center gap-2">
              <Button type="submit" disabled={isSubmitting || saving || !allUploaded}>
                {isSubmitting ? 'Submitting…' : 'Submit application'}
              </Button>
              <Button type="button" variant="outline" disabled={isSubmitting || saving} onClick={() => void saveForLater()}>
                {saving ? 'Saving…' : 'Save for later'}
              </Button>
              <Button type="button" variant="ghost" onClick={() => router.push('/cases')}>Cancel</Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </form>
  );
}
