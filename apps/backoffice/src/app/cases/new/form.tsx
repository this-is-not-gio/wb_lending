'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { buildApplicationSchema, toCreatePayload, type ApplicationFormValues } from '@/lib/application-schema';
import { formatCentavos } from '@/lib/money';
import { createApplication } from '../../actions';
import { Input, Label, ProblemAlert, Select, Textarea } from '@/components/legacy';
import { Button } from '@/components/ui/button';
import type { ProblemDetails, Product } from '@/lib/types';

export function NewApplicationForm({ applicants, products }: { applicants: { id: string; fullName: string }[]; products: Product[] }) {
  const router = useRouter();
  const schema = useMemo(() => buildApplicationSchema(products), [products]);
  const [problem, setProblem] = useState<ProblemDetails | null>(null);
  const { register, handleSubmit, watch, formState: { errors, isSubmitting } } = useForm<ApplicationFormValues>({
    resolver: zodResolver(schema),
    defaultValues: { applicantId: '', productId: '', amountPesos: '', tenorMonths: '', purpose: '' },
  });
  const product = products.find((p) => p.id === watch('productId'));

  const onSubmit = async (values: ApplicationFormValues) => {
    setProblem(null);
    const res = await createApplication(toCreatePayload(values));
    if (res.ok) router.push(`/cases/${res.id}`);
    else setProblem(res.problem);
  };

  const err = (m?: string) => m && <p className="mt-1 text-xs text-red-600">{m}</p>;

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
      {problem && <ProblemAlert {...problem} />}
      <div>
        <Label htmlFor="applicantId">Applicant</Label>
        <Select id="applicantId" {...register('applicantId')}>
          <option value="">Select applicant…</option>
          {applicants.map((a) => <option key={a.id} value={a.id}>{a.fullName}</option>)}
        </Select>
        {err(errors.applicantId?.message)}
      </div>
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
      <div className="flex justify-end gap-3">
        <Button type="button" variant="ghost" onClick={() => router.push('/cases')}>Cancel</Button>
        <Button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Submitting…' : 'Submit application'}</Button>
      </div>
    </form>
  );
}
