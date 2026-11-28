'use server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { ApiError, apiFetch, demoLogin } from '@/lib/api';
import { SESSION_COOKIE } from '@/lib/config';
import type { ApplicationView, ProblemDetails } from '@/lib/types';

export async function signIn(userId: string): Promise<ProblemDetails | void> {
  const result = await demoLogin(userId);
  if (!('accessToken' in result)) return result;
  (await cookies()).set(SESSION_COOKIE, result.accessToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 8,
  });
  redirect('/cases');
}

export async function signOut() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect('/login');
}

export type CreateResult = { ok: true; id: string } | { ok: false; problem: ProblemDetails };

export async function createApplication(payload: {
  applicantId: string;
  productId: string;
  amount: number;
  tenorMonths: number;
  purpose: string;
}): Promise<CreateResult> {
  if (!Number.isSafeInteger(payload.amount)) {
    return { ok: false, problem: { status: 400, title: 'Invalid amount', detail: 'Amount must be integer centavos.' } };
  }
  try {
    const app = await apiFetch<ApplicationView>('/applications', { method: 'POST', body: JSON.stringify(payload) });
    return { ok: true, id: app.id };
  } catch (e) {
    if (e instanceof ApiError) return { ok: false, problem: e.problem };
    throw e; // redirect() signals must propagate
  }
}

type ReviewResult = { ok: true } | { ok: false; problem: ProblemDetails };

async function reviewCall(path: string, body: object): Promise<ReviewResult> {
  try {
    await apiFetch(path, { method: 'POST', body: JSON.stringify(body) });
    return { ok: true };
  } catch (e) {
    if (e instanceof ApiError) return { ok: false, problem: e.problem };
    throw e;
  }
}

/** The API enforces role, authority and maker-checker; refusals come back as problem-details. */
export async function recommend(
  id: string,
  body: { action: string; reasonCode?: string; note?: string; amount?: number; tenorMonths?: number },
): Promise<ReviewResult> {
  return reviewCall(`/applications/${encodeURIComponent(id)}/recommendation`, body);
}

export async function takeApproverAction(
  id: string,
  body: { action: 'APPROVE' | 'DECLINE' | 'RETURN'; note?: string },
): Promise<ReviewResult> {
  return reviewCall(`/applications/${encodeURIComponent(id)}/approval`, body);
}
