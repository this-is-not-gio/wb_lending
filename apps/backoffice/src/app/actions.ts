'use server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { ApiError, apiFetch, apiUpload, demoLogin } from '@/lib/api';
import { SESSION_COOKIE } from '@/lib/config';
import { findStaffByCredentials } from '@/lib/credentials';
import type { ApplicationView, ProblemDetails, UploadedDocument } from '@/lib/types';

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

/** Form sign-in: check the simulated credentials, then reuse the demo-login flow with the matched staff id. */
export async function signInWithCredentials(identifier: string, password: string): Promise<ProblemDetails | void> {
  const staff = findStaffByCredentials(identifier, password);
  if (!staff) {
    return {
      status: 401,
      title: "That didn't match",
      detail: 'Check your email or employee ID and password, then try again.',
    };
  }
  return signIn(staff.id);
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
  documentIds: string[];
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

export type UploadResult = { ok: true; document: UploadedDocument } | { ok: false; problem: ProblemDetails };

/** Forwards one file (`file`) and its document `type` to POST /documents. The API checks type, size and role. */
export async function uploadDocument(formData: FormData): Promise<UploadResult> {
  try {
    const document = await apiUpload<UploadedDocument>('/documents', formData);
    return { ok: true, document };
  } catch (e) {
    if (e instanceof ApiError) return { ok: false, problem: e.problem };
    throw e;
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

/** Booking calls carry an Idempotency-Key; the API replays the original response for a repeated key. */
async function bookingCall(path: string, key: string, body?: object): Promise<ReviewResult> {
  try {
    await apiFetch(path, {
      method: 'POST',
      headers: { 'Idempotency-Key': key },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return { ok: true };
  } catch (e) {
    if (e instanceof ApiError) return { ok: false, problem: e.problem };
    throw e;
  }
}

export async function prepareBooking(id: string, key: string): Promise<ReviewResult> {
  return bookingCall(`/applications/${encodeURIComponent(id)}/booking`, key);
}

export async function checkBooking(
  id: string,
  body: { action: 'CONFIRM' | 'REJECT'; note?: string },
  key: string,
): Promise<ReviewResult> {
  return bookingCall(`/applications/${encodeURIComponent(id)}/booking/check`, key, body);
}

export async function setSimulatorMode(
  service: 'core-banking' | 'disbursement',
  mode: 'NORMAL' | 'OUTAGE' | 'TIMEOUT',
): Promise<ReviewResult> {
  try {
    await apiFetch(`/simulators/${service}`, { method: 'PUT', body: JSON.stringify({ mode }) });
    return { ok: true };
  } catch (e) {
    if (e instanceof ApiError) return { ok: false, problem: e.problem };
    throw e;
  }
}
