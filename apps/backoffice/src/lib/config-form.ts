import { centavosToPesos, pesosToCentavos } from './money';
import type { ConfigStatus, ProblemDetails, ProductFieldsBody, ProductVersionView, RequiredDocument, RuleSetFieldsBody, RuleSetVersionView } from './types';

/** Document types a product can require, with the label the seeded product uses. */
export const DOCUMENT_CHOICES: RequiredDocument[] = [
  { type: 'GOVERNMENT_ID', label: 'Government ID' },
  { type: 'PAYSLIP', label: 'Payslip (latest month)' },
];

/** Product form values as typed: money in pesos, everything else as text. */
export interface ProductForm {
  name: string;
  coreProductRef: string;
  minAmount: string;
  maxAmount: string;
  autoApproveLimit: string;
  minTenorMonths: string;
  maxTenorMonths: string;
  declineBelow: string;
  approveFrom: string;
  ruleSetVersion: string;
  documents: string[];
}

export const EMPTY_PRODUCT_FORM: ProductForm = {
  name: '', coreProductRef: '', minAmount: '', maxAmount: '', autoApproveLimit: '', minTenorMonths: '', maxTenorMonths: '',
  declineBelow: '600', approveFrom: '700', ruleSetVersion: '', documents: ['GOVERNMENT_ID', 'PAYSLIP'],
};

export function formFromVersion(v: ProductVersionView): ProductForm {
  return {
    name: v.name,
    coreProductRef: v.coreProductRef,
    minAmount: centavosToPesos(v.minAmountCentavos),
    maxAmount: centavosToPesos(v.maxAmountCentavos),
    autoApproveLimit: centavosToPesos(v.autoApproveLimitCentavos),
    minTenorMonths: String(v.minTenorMonths),
    maxTenorMonths: String(v.maxTenorMonths),
    declineBelow: String(v.declineBelow),
    approveFrom: String(v.approveFrom),
    ruleSetVersion: String(v.ruleSetVersion),
    documents: v.requiredDocuments.map((d) => d.type),
  };
}

/** Form field name -> the API field it feeds (used to put server errors next to the right input). */
export const FIELD_OF: Record<string, keyof ProductForm | 'bands' | 'code'> = {
  name: 'name',
  coreProductRef: 'coreProductRef',
  minAmountCentavos: 'minAmount',
  maxAmountCentavos: 'maxAmount',
  autoApproveLimitCentavos: 'autoApproveLimit',
  minTenorMonths: 'minTenorMonths',
  maxTenorMonths: 'maxTenorMonths',
  bands: 'bands',
  declineBelow: 'declineBelow',
  approveFrom: 'approveFrom',
  ruleSetVersion: 'ruleSetVersion',
  requiredDocuments: 'documents',
  code: 'code',
};

const INT = /^\d+$/;

export type ParsedProduct = { ok: true; body: Required<ProductFieldsBody> } | { ok: false; errors: Record<string, string> };

/**
 * Typed form -> API body. Pesos become integer centavos by string arithmetic (never a float multiply); a value that is
 * not a plain amount or whole number is reported against its field and nothing is sent. The API validates again.
 */
export function parseProductForm(f: ProductForm): ParsedProduct {
  const errors: Record<string, string> = {};
  const peso = (key: keyof ProductForm, label: string): number => {
    try {
      return pesosToCentavos(String(f[key]));
    } catch {
      errors[key] = `${label} must be an amount in pesos with up to 2 decimals`;
      return 0;
    }
  };
  const whole = (key: keyof ProductForm, label: string): number => {
    const v = String(f[key]).trim();
    if (!INT.test(v)) {
      errors[key] = `${label} must be a whole number`;
      return 0;
    }
    return Number(v);
  };
  const body = {
    name: f.name.trim(),
    coreProductRef: f.coreProductRef.trim(),
    minAmountCentavos: peso('minAmount', 'Minimum amount'),
    maxAmountCentavos: peso('maxAmount', 'Maximum amount'),
    autoApproveLimitCentavos: peso('autoApproveLimit', 'Auto-approval limit'),
    minTenorMonths: whole('minTenorMonths', 'Minimum tenor'),
    maxTenorMonths: whole('maxTenorMonths', 'Maximum tenor'),
    declineBelow: whole('declineBelow', 'Decline below'),
    approveFrom: whole('approveFrom', 'Approve from'),
    ruleSetVersion: whole('ruleSetVersion', 'Rule set'),
    requiredDocuments: DOCUMENT_CHOICES.filter((d) => f.documents.includes(d.type)),
  };
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, body };
}

/** The first word of a server message names its field ("autoApproveLimitCentavos must ...", "bands: ...", "age range: ..."). */
export function fieldOfMessage(message: string): string {
  const first = /^[A-Za-z]+/.exec(message.trim())?.[0] ?? '';
  return first;
}

/** Group a 422's `errors` by the form field they name; unmatched ones go under `_`. */
export function serverFieldErrors(problem: ProblemDetails, fieldMap: Record<string, string> = FIELD_OF): Record<string, string> {
  const out: Record<string, string> = {};
  for (const message of problem.errors ?? []) {
    const key = fieldMap[fieldOfMessage(message)] ?? '_';
    out[key] = out[key] ? `${out[key]}; ${message}` : message;
  }
  if (!problem.errors?.length && problem.detail) out._ = problem.detail;
  return out;
}

export const RULE_SET_FIELD_OF: Record<string, string> = {
  age: 'age',
  minAge: 'age',
  maxAge: 'age',
  dtiCapBasisPoints: 'dtiCapBasisPoints',
  incomeMismatchPct: 'incomeMismatchPct',
  dtiProxyGrade: 'dtiProxyGrade',
  referrals: 'referrals',
};

export interface RuleSetForm {
  minAge: string;
  maxAge: string;
  dtiCapBasisPoints: string;
  incomeMismatchPct: string;
  dtiProxyGrade: string;
  referrals: RuleSetVersionView['referrals'];
}

export const formFromRuleSet = (r: RuleSetVersionView): RuleSetForm => ({
  minAge: String(r.minAge),
  maxAge: String(r.maxAge),
  dtiCapBasisPoints: String(r.dtiCapBasisPoints),
  incomeMismatchPct: String(r.incomeMismatchPct),
  dtiProxyGrade: r.dtiProxyGrade,
  referrals: { ...r.referrals },
});

export type ParsedRuleSet = { ok: true; body: Required<RuleSetFieldsBody> } | { ok: false; errors: Record<string, string> };

export function parseRuleSetForm(f: RuleSetForm): ParsedRuleSet {
  const errors: Record<string, string> = {};
  const whole = (key: 'minAge' | 'maxAge' | 'dtiCapBasisPoints' | 'incomeMismatchPct', label: string): number => {
    if (!INT.test(f[key].trim())) {
      errors[RULE_SET_FIELD_OF[key]] = `${label} must be a whole number`;
      return 0;
    }
    return Number(f[key].trim());
  };
  const body = {
    minAge: whole('minAge', 'Minimum age'),
    maxAge: whole('maxAge', 'Maximum age'),
    dtiCapBasisPoints: whole('dtiCapBasisPoints', 'DTI cap'),
    incomeMismatchPct: whole('incomeMismatchPct', 'Income mismatch'),
    dtiProxyGrade: f.dtiProxyGrade,
    referrals: { ...f.referrals },
  } as Required<RuleSetFieldsBody>;
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, body };
}

export interface Actor { id: string; role: string }

export const STATUS_LABEL: Record<ConfigStatus, string> = {
  DRAFT: 'Draft',
  IN_REVIEW: 'In review',
  PUBLISHED: 'Published',
  SUPERSEDED: 'Superseded',
  DISCARDED: 'Discarded',
};

/** Roles that may change configuration. The API enforces this; the UI only decides what to offer. */
export const CAN_CONFIGURE = ['TENANT_ADMIN', 'CREDIT_RISK'];

export const SELF_REVIEW_REASON = 'You submitted this change; a different user must approve it';

export interface ActionState { visible: boolean; disabledReason: string | null }

/**
 * What the action bar shows for one version. A button the API would refuse is disabled with the reason; the API
 * still answers 403/409 either way.
 */
export function actionStates(version: { status: ConfigStatus; author: { id: string } } | null, me: Actor): Record<'save' | 'discard' | 'submit' | 'approve' | 'return', ActionState> {
  const none: ActionState = { visible: false, disabledReason: null };
  const hidden = { save: none, discard: none, submit: none, approve: none, return: none };
  if (!version || !CAN_CONFIGURE.includes(me.role)) return hidden;
  const isAuthor = version.author.id === me.id;
  if (version.status === 'DRAFT') {
    const reason = isAuthor ? null : 'Only the author can change this draft';
    const on: ActionState = { visible: true, disabledReason: reason };
    return { ...hidden, save: on, discard: on, submit: on };
  }
  if (version.status === 'IN_REVIEW') {
    const reason = isAuthor ? SELF_REVIEW_REASON : null;
    const on: ActionState = { visible: true, disabledReason: reason };
    return { ...hidden, approve: on, return: on };
  }
  return hidden;
}
