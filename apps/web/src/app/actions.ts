'use server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { ApiError, apiFetch, apiUpload, demoLogin } from '@/lib/api';
import { PERSONAL_LOAN_ID, SESSION_COOKIE } from '@/lib/config';
import type { ApplicationDetail, ProblemDetails, Result, UploadedDocument } from '@/lib/types';

async function run<T extends object>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, ...(await fn()) };
  } catch (e) {
    if (e instanceof ApiError) return { ok: false, problem: e.problem };
    throw e; // includes Next's redirect
  }
}

/** Sign in as the chosen seeded applicant (demo access, simulated). Returns a problem, or redirects on success. */
export async function signIn(applicantId: string): Promise<ProblemDetails | void> {
  const result = await demoLogin(applicantId);
  if ('status' in result) return result;
  (await cookies()).set(SESSION_COOKIE, result.accessToken, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 8 * 3600 });
  redirect('/applications');
}

export async function signOut(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
  redirect('/login');
}

export async function uploadDocument(form: FormData): Promise<Result<{ document: UploadedDocument }>> {
  return run(async () => ({ document: await apiUpload<UploadedDocument>('/portal/documents', form) }));
}

export interface ApplyInput {
  /** Integer centavos: the form converts pesos by string parsing, never by float multiplication. */
  amount: number;
  tenorMonths: number;
  purpose: string;
  documentIds: string[];
  consents: { creditCheck: boolean; dataProcessing: boolean; terms: boolean };
}

export async function applyForLoan(input: ApplyInput): Promise<Result<{ id: string }>> {
  return run(async () => {
    const created = await apiFetch<ApplicationDetail>('/portal/applications', {
      method: 'POST',
      body: JSON.stringify({ productId: PERSONAL_LOAN_ID, ...input }),
    });
    return { id: created.id };
  });
}

export async function respondToRequest(id: string, body: { documentIds: string[]; note: string }): Promise<Result> {
  return run(async () => {
    await apiFetch(`/portal/applications/${encodeURIComponent(id)}/info-response`, {
      method: 'POST',
      body: JSON.stringify({ documentIds: body.documentIds, note: body.note || undefined }),
    });
    return {};
  });
}

export async function acceptOffer(id: string): Promise<Result> {
  return run(async () => {
    await apiFetch(`/portal/applications/${encodeURIComponent(id)}/offer/accept`, { method: 'POST', body: '{}' });
    return {};
  });
}

export async function declineOffer(id: string, reason: string): Promise<Result> {
  return run(async () => {
    await apiFetch(`/portal/applications/${encodeURIComponent(id)}/offer/decline`, {
      method: 'POST',
      body: JSON.stringify({ reason: reason || undefined }),
    });
    return {};
  });
}

/** `key` is the Idempotency-Key the form keeps until signing succeeds, so a retry after an outage reuses it. */
export async function signAgreement(id: string, key: string, acknowledgeDisclosure: boolean): Promise<Result> {
  return run(async () => {
    await apiFetch(`/portal/applications/${encodeURIComponent(id)}/sign`, {
      method: 'POST',
      headers: { 'Idempotency-Key': key },
      body: JSON.stringify({ acknowledgeDisclosure }),
    });
    return {};
  });
}
