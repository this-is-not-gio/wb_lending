'use client';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { buildApplicationSchema, toCreatePayload, type ApplicationFormValues } from '@/lib/application-schema';
import { formatCentavos } from '@/lib/money';
import { createApplication } from '../../actions';
import { Input, Label, ProblemAlert, Select, Textarea } from '@/components/legacy';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { ProblemDetails, Product } from '@/lib/types';
import { RequiredDocuments, type Uploads } from './required-documents';

export function NewApplicationForm({ applicants, products }: { applicants: { id: string; fullName: string }[]; products: Product[] }) {
  const router = useRouter();
  const schema = useMemo(() => buildApplicationSchema(products), [products]);
  const [problem, setProblem] = useState<ProblemDetails | null>(null);
  const [uploads, setUploads] = useState<Uploads>({});
  const { register, handleSubmit, watch, setValue, formState: { errors, isSubmitting } } = useForm<ApplicationFormValues>({
    resolver: zodResolver(schema),
    defaultValues: { applicantId: '', productId: '', amountPesos: '', tenorMonths: '', purpose: '', documentIds: [] },
  });
  const product = products.find((p) => p.id === watch('productId'));
  const required = product ? product.requiredDocuments ?? [] : null;
  const requiredTypes = (required ?? []).map((d) => d.type);
  const allUploaded = required !== null && requiredTypes.every((t) => uploads[t]);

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

  const onSubmit = async (values: ApplicationFormValues) => {
    setProblem(null);
    const res = await createApplication(toCreatePayload(values));
    if (res.ok) router.push(`/cases/${res.id}`);
    else setProblem(res.problem);
  };

  const err = (m?: string) => m && <p className="mt-1 text-xs text-red-600">{m}</p>;

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
      <div className="space-y-6">
        {problem && <ProblemAlert {...problem} />}
        <Card>
          <CardHeader>
            <CardTitle>Customer</CardTitle>
          </CardHeader>
          <CardContent>
            <Label htmlFor="applicantId">Applicant</Label>
            <Select id="applicantId" {...register('applicantId')}>
              <option value="">Select applicant…</option>
              {applicants.map((a) => <option key={a.id} value={a.id}>{a.fullName}</option>)}
            </Select>
            {err(errors.applicantId?.message)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Loan request</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <div>
              <Label htmlFor="productId">Product</Label>
              <Select id="productId" {...register('productId')}>
                <option value="">Select product…</option>
                {products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.code})</option>)}
              </Select>
              {product && (
                <p className="mt-1 text-xs text-slate-500">
                  {formatCentavos(product.minAmountCentavos)} – {formatCentavos(product.maxAmountCentavos)}, {product.minTenorMonths}–{product.maxTenorMonths} months
                </p>
              )}
              {err(errors.productId?.message)}
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <Label htmlFor="amountPesos">Amount (₱)</Label>
                <Input id="amountPesos" inputMode="decimal" placeholder="150000.00" {...register('amountPesos')} />
                {err(errors.amountPesos?.message)}
              </div>
              <div>
                <Label htmlFor="tenorMonths">Tenor (months)</Label>
                <Input id="tenorMonths" inputMode="numeric" placeholder="12" {...register('tenorMonths')} />
                {err(errors.tenorMonths?.message)}
              </div>
            </div>
            <div>
              <Label htmlFor="purpose">Purpose</Label>
              <Textarea id="purpose" rows={3} {...register('purpose')} />
              {err(errors.purpose?.message)}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="space-y-6">
        <RequiredDocuments required={required} uploads={uploads} onChange={setUploads} />
        <Card>
          <CardHeader>
            <CardTitle>Submit</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Submitting runs the checks and the automated decision. Most cases decide in under a minute.
            </p>
            <div className="flex flex-col gap-2">
              <Button type="submit" disabled={isSubmitting || !allUploaded}>
                {isSubmitting ? 'Submitting…' : 'Submit application'}
              </Button>
              <Button type="button" variant="ghost" onClick={() => router.push('/cases')}>Cancel</Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </form>
  );
}
