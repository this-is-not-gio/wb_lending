'use server';
import { revalidatePath } from 'next/cache';
import { ApiError, apiFetch } from '@/lib/api';
import type { ConfigAction, ProblemDetails, ProductFieldsBody, ProductVersionView, RuleSetFieldsBody, RuleSetVersionView } from '@/lib/types';

/** Result of a configuration call: the stored version, or the API's refusal (field errors included). */
export type ConfigResult<T> = { ok: true; data: T } | { ok: false; problem: ProblemDetails };

async function call<T>(path: string, method: 'POST' | 'PATCH', body?: object): Promise<ConfigResult<T>> {
  try {
    const data = await apiFetch<T>(path, { method, ...(body ? { body: JSON.stringify(body) } : {}) });
    revalidatePath('/admin/products', 'layout');
    revalidatePath('/admin/policies', 'layout');
    return { ok: true, data };
  } catch (e) {
    if (e instanceof ApiError) return { ok: false, problem: e.problem };
    throw e;
  }
}

// The API enforces role, author-only edits, maker-checker and validation. These only forward the request.
export const createProductDraft = (code: string) =>
  call<ProductVersionView>(`/config/products/${encodeURIComponent(code)}/drafts`, 'POST');

export const createProduct = (code: string, fields: ProductFieldsBody) =>
  call<ProductVersionView>('/config/products', 'POST', { code, ...fields });

export const saveProductVersion = (id: string, fields: ProductFieldsBody) =>
  call<ProductVersionView>(`/config/product-versions/${encodeURIComponent(id)}`, 'PATCH', fields);

export const productVersionAction = (id: string, action: ConfigAction, note?: string) =>
  call<ProductVersionView>(`/config/product-versions/${encodeURIComponent(id)}/${action}`, 'POST', note ? { note } : {});

export const createRuleSetDraft = () => call<RuleSetVersionView>('/config/rule-sets/drafts', 'POST');

export const saveRuleSetVersion = (id: string, fields: RuleSetFieldsBody) =>
  call<RuleSetVersionView>(`/config/rule-set-versions/${encodeURIComponent(id)}`, 'PATCH', fields);

export const ruleSetVersionAction = (id: string, action: ConfigAction, note?: string) =>
  call<RuleSetVersionView>(`/config/rule-set-versions/${encodeURIComponent(id)}/${action}`, 'POST', note ? { note } : {});
