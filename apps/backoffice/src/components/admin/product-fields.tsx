'use client';
import type { ReactNode } from 'react';
import { Input, Label, Select } from '@/components/legacy';
import { Switch } from '@/components/ui/switch';
import { DOCUMENT_CHOICES, type ProductForm } from '@/lib/config-form';
import type { RuleSetVersionView } from '@/lib/types';

export type ProductSection = 'overview' | 'amounts' | 'policy' | 'documents';

/** A labelled input with the server's (or the form's) error shown right under it. */
export function Field({ id, label, hint, error, children }: { id: string; label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && !error && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-1 text-xs font-medium text-danger" data-testid={`error-${id}`}>
          {error}
        </p>
      )}
    </div>
  );
}

interface Props {
  section: ProductSection;
  form: ProductForm;
  onChange: (patch: Partial<ProductForm>) => void;
  errors: Record<string, string>;
  disabled: boolean;
  /** Published rule sets a product version may adopt. */
  ruleSets: RuleSetVersionView[];
}

/** The editable fields of one product version, grouped as the detail tabs. Money is typed in pesos and sent as centavos. */
export function ProductFieldInputs({ section, form, onChange, errors, disabled, ruleSets }: Props) {
  const text = (key: keyof ProductForm, id: string, label: string, opts: { hint?: string; inputMode?: 'numeric' | 'decimal'; maxLength?: number } = {}) => (
    <Field id={id} label={label} hint={opts.hint} error={errors[key]}>
      <Input
        id={id}
        value={String(form[key])}
        disabled={disabled}
        inputMode={opts.inputMode}
        maxLength={opts.maxLength}
        aria-invalid={errors[key] ? true : undefined}
        aria-describedby={errors[key] ? `${id}-error` : undefined}
        onChange={(e) => onChange({ [key]: e.target.value })}
      />
    </Field>
  );

  if (section === 'overview') {
    return (
      <div className="grid gap-4 sm:grid-cols-2">
        {text('name', 'pf-name', 'Product name', { maxLength: 80 })}
        {text('coreProductRef', 'pf-core', 'Core-banking product reference', { hint: 'The product code in the core-banking system.', maxLength: 40 })}
      </div>
    );
  }
  if (section === 'amounts') {
    return (
      <div className="grid gap-4 sm:grid-cols-2">
        {text('minAmount', 'pf-min-amount', 'Minimum amount (₱)', { inputMode: 'decimal' })}
        {text('maxAmount', 'pf-max-amount', 'Maximum amount (₱)', { inputMode: 'decimal' })}
        {text('minTenorMonths', 'pf-min-tenor', 'Minimum tenor (months)', { inputMode: 'numeric' })}
        {text('maxTenorMonths', 'pf-max-tenor', 'Maximum tenor (months)', { inputMode: 'numeric' })}
        {text('autoApproveLimit', 'pf-auto-limit', 'Auto-approval limit (₱)', { hint: 'Amounts above this are referred to an approver.', inputMode: 'decimal' })}
      </div>
    );
  }
  if (section === 'policy') {
    return (
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          {text('declineBelow', 'pf-decline', 'Decline below score', { hint: 'Scores range 450 to 820.', inputMode: 'numeric' })}
          {text('approveFrom', 'pf-approve', 'Approve from score', { hint: 'Scores between the two bands are referred (grey zone).', inputMode: 'numeric' })}
        </div>
        {errors.bands && (
          <p role="alert" className="text-xs font-medium text-danger" data-testid="error-bands">{errors.bands}</p>
        )}
        <Field id="pf-rule-set" label="Rule set" hint="Only published rule sets can be used." error={errors.ruleSetVersion}>
          <Select
            id="pf-rule-set"
            value={form.ruleSetVersion}
            disabled={disabled}
            onChange={(e) => onChange({ ruleSetVersion: e.target.value })}
          >
            {!ruleSets.some((r) => String(r.version) === form.ruleSetVersion) && <option value={form.ruleSetVersion}>{form.ruleSetVersion ? `v${form.ruleSetVersion}` : 'Choose a rule set'}</option>}
            {ruleSets.map((r) => (
              <option key={r.version} value={String(r.version)}>{`v${r.version} (DTI cap ${r.dtiCapBasisPoints / 100}%, ages ${r.minAge}–${r.maxAge})`}</option>
            ))}
          </Select>
        </Field>
      </div>
    );
  }
  return (
    <fieldset disabled={disabled}>
      <legend className="sr-only">Documents an application must include</legend>
      <ul className="divide-y">
        {DOCUMENT_CHOICES.map((d) => (
          <li key={d.type} className="flex items-center justify-between gap-4 py-3" data-testid="document-row">
            <div>
              <p className="font-semibold">{d.label}</p>
              <p className="text-sm text-muted-foreground">Required with every application for this product.</p>
            </div>
            <Switch
              aria-label={d.label}
              checked={form.documents.includes(d.type)}
              disabled={disabled}
              onCheckedChange={(on) => onChange({ documents: on ? [...form.documents, d.type] : form.documents.filter((t) => t !== d.type) })}
            />
          </li>
        ))}
      </ul>
      {errors.documents && <p role="alert" className="mt-2 text-xs font-medium text-danger">{errors.documents}</p>}
    </fieldset>
  );
}
