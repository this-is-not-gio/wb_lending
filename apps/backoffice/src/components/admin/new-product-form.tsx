'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { createProduct } from '@/app/admin/config-actions';
import { Field, ProductFieldInputs, type ProductSection } from '@/components/admin/product-fields';
import { Input, ProblemAlert } from '@/components/legacy';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EMPTY_PRODUCT_FORM, parseProductForm, serverFieldErrors, type ProductForm } from '@/lib/config-form';
import type { ProblemDetails, RuleSetVersionView } from '@/lib/types';

const SECTIONS: { section: ProductSection; title: string; description: string }[] = [
  { section: 'overview', title: 'Overview', description: 'How the product is named and referenced in core banking.' },
  { section: 'amounts', title: 'Amounts and limits', description: 'Loan size, tenor and the amount an officer may approve without referral.' },
  { section: 'policy', title: 'Decision policy', description: 'Score bands and the rule set used to decide applications.' },
  { section: 'documents', title: 'Documents', description: 'What an application for this product must include.' },
];

/** New product: it is saved as draft v1 and is not offered for applications until a second user publishes it. */
export function NewProductForm({ ruleSets }: { ruleSets: RuleSetVersionView[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [code, setCode] = useState('');
  const [form, setForm] = useState<ProductForm>({ ...EMPTY_PRODUCT_FORM, ruleSetVersion: String(ruleSets[0]?.version ?? '') });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<ProblemDetails | null>(null);

  const submit = () => {
    setProblem(null);
    const parsed = parseProductForm(form);
    if (!parsed.ok) return setErrors(parsed.errors);
    setErrors({});
    start(async () => {
      const res = await createProduct(code.trim(), parsed.body);
      if (res.ok) return router.push(`/admin/products/${encodeURIComponent(res.data.productCode)}`);
      // A 409 on create is the duplicate code: show it on the code field. Everything else is matched by field name.
      const fieldErrors = res.problem.status === 409 ? { code: res.problem.detail ?? 'That code is already in use' } : serverFieldErrors(res.problem);
      setErrors(fieldErrors);
      setProblem(Object.keys(fieldErrors).every((k) => k === '_') ? res.problem : null);
    });
  };

  return (
    <form
      className="space-y-6"
      data-testid="new-product-form"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      {problem && <ProblemAlert title={problem.title ?? 'Could not create the product'} detail={problem.detail} errors={problem.errors} />}
      <Card>
        <CardHeader><CardTitle>Product code</CardTitle></CardHeader>
        <CardContent>
          <div className="max-w-xs">
            <Field id="np-code" label="Code" hint="2 to 10 capital letters or digits, for example SL. It cannot be changed later." error={errors.code}>
              <Input id="np-code" value={code} maxLength={10} disabled={pending} onChange={(e) => setCode(e.target.value.toUpperCase())} aria-invalid={errors.code ? true : undefined} />
            </Field>
          </div>
        </CardContent>
      </Card>
      {SECTIONS.map(({ section, title, description }) => (
        <Card key={section}>
          <CardHeader>
            <CardTitle>{title}</CardTitle>
            <p className="text-sm text-muted-foreground">{description}</p>
          </CardHeader>
          <CardContent>
            <ProductFieldInputs
              section={section}
              form={form}
              onChange={(patch) => setForm((f) => ({ ...f, ...patch }))}
              errors={errors}
              disabled={pending}
              ruleSets={ruleSets}
            />
          </CardContent>
        </Card>
      ))}
      <div className="flex justify-end">
        <Button type="submit" disabled={pending}>{pending ? 'Creating…' : 'Create draft'}</Button>
      </div>
    </form>
  );
}
