'use server';
import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import {
  ApiError, apiFetch, apiUpload, createCollectionRestructure, customerLogin, decideRestructure, demoLogin, logCollectionContact, proposeCollectionRestructure,
  recordCollectionPromise, rejectCollectionRestructure, approveCollectionWriteOff, recommendCollectionWriteOff, recordWriteOffRecovery,
  rejectCollectionWriteOff,
} from '@/lib/api';
import { PORTAL_SESSION_COOKIE, PORTAL_URL, SESSION_COOKIE } from '@/lib/config';
import { findStaffByCredentials } from '@/lib/credentials';
import { homePath } from '@/lib/home';
import type { ApplicationView, ContactChannel, CreateRestructureBody, ProblemDetails, ProposeRestructureBody, RecordPromiseBody, RecoveryBody, UploadedDocument } from '@/lib/types';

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
  redirect(homePath(result.user.role));
}

/** Customer sign-in from the shared page: sign in as the chosen borrower, then continue in the borrower portal. */
export async function signInCustomer(applicantId: string): Promise<ProblemDetails | void> {
  const result = await customerLogin(applicantId);
  if (!('accessToken' in result)) return result;
  (await cookies()).set(PORTAL_SESSION_COOKIE, result.accessToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 8,
  });
  redirect(`${PORTAL_URL}/applications`);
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

export type CreateApplicantResult = { ok: true; id: string } | { ok: false; problem: ProblemDetails };

/** Registers a walk-in customer (POST /applicants). The API checks the role and every field. */
export async function createApplicant(payload: {
  fullName: string;
  dateOfBirth: string;
  employer?: string;
  declaredMonthlyIncome: number;
  monthlyObligations: number;
}): Promise<CreateApplicantResult> {
  try {
    const a = await apiFetch<{ id: string }>('/applicants', { method: 'POST', body: JSON.stringify(payload) });
    return { ok: true, id: a.id };
  } catch (e) {
    if (e instanceof ApiError) return { ok: false, problem: e.problem };
    throw e;
  }
}

/** With `draftId` this submits that saved draft (same checks as a new application, the draft is removed). */
export async function createApplication(payload: {
  applicantId: string;
  productId: string;
  amount: number;
  tenorMonths: number;
  purpose: string;
  documentIds: string[];
}, draftId?: string): Promise<CreateResult> {
  if (!Number.isSafeInteger(payload.amount)) {
    return { ok: false, problem: { status: 400, title: 'Invalid amount', detail: 'Amount must be integer centavos.' } };
  }
  try {
    const path = draftId ? `/applications/drafts/${encodeURIComponent(draftId)}/submit` : '/applications';
    const app = await apiFetch<ApplicationView>(path, { method: 'POST', body: JSON.stringify(payload) });
    return { ok: true, id: app.id };
  } catch (e) {
    if (e instanceof ApiError) return { ok: false, problem: e.problem };
    throw e; // redirect() signals must propagate
  }
}

/** Saves (or, with `draftId`, replaces) a partly filled application. Only the customer is required. */
export async function saveDraft(
  payload: {
    applicantId: string;
    productId?: string;
    amount?: number;
    tenorMonths?: number;
    purpose?: string;
    documentIds?: string[];
  },
  draftId?: string,
): Promise<CreateResult> {
  try {
    const d = await apiFetch<{ id: string }>(draftId ? `/applications/drafts/${encodeURIComponent(draftId)}` : '/applications/drafts', {
      method: draftId ? 'PUT' : 'POST',
      body: JSON.stringify(payload),
    });
    return { ok: true, id: d.id };
  } catch (e) {
    if (e instanceof ApiError) return { ok: false, problem: e.problem };
    throw e;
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

/** Sends a real information request (REFERRED to INFO_REQUESTED). Items and message are optional; the API needs at least one. */
export async function sendInformationRequest(
  id: string,
  body: { items: { label: string }[]; message?: string },
): Promise<ReviewResult> {
  return reviewCall(`/applications/${encodeURIComponent(id)}/information-requests`, body);
}

/** "Borrower has complied" is a staff-recorded simulation: no note, and nothing checks what arrived. */
export async function completeInformationRequest(id: string): Promise<ReviewResult> {
  return reviewCall(`/applications/${encodeURIComponent(id)}/information-requests/current/complete`, {});
}

export async function withdrawApplication(id: string, body: { note?: string }): Promise<ReviewResult> {
  return reviewCall(`/applications/${encodeURIComponent(id)}/withdraw`, body);
}

/** Informational assignment only: it never locks the case. */
export async function reassignApplication(id: string, officerId: string): Promise<ReviewResult> {
  return reviewCall(`/applications/${encodeURIComponent(id)}/reassign`, { officerId });
}

export async function takeApproverAction(
  id: string,
  body: { action: 'APPROVE' | 'DECLINE' | 'RETURN'; note?: string },
): Promise<ReviewResult> {
  return reviewCall(`/applications/${encodeURIComponent(id)}/approval`, body);
}

/** An approver sends the approved offer to the borrower (APPROVED to OFFER_SENT). */
export async function sendOffer(id: string): Promise<ReviewResult> {
  return reviewCall(`/applications/${encodeURIComponent(id)}/offer/send`, {});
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

/** Tenant administrator only (the API refuses every other role). Writes an audit row, then switches the adapter. */
export async function setAdapterMode(
  key: string,
  mode: string,
): Promise<ReviewResult> {
  try {
    // The business clock takes `{ now }` (null = real time); the service switches take `{ mode }`.
    const body = key === 'clock' ? { now: mode === 'REAL' ? null : mode } : { mode };
    await apiFetch(`/simulators/${encodeURIComponent(key)}`, { method: 'PUT', body: JSON.stringify(body) });
    revalidatePath('/admin/integrations');
    return { ok: true };
  } catch (e) {
    if (e instanceof ApiError) return { ok: false, problem: e.problem };
    throw e;
  }
}

/** Tenant administrator only. Turns an optional module on or off; the API audits it and enforces the flag. */
export async function setModule(key: string, enabled: boolean): Promise<ReviewResult> {
  try {
    await apiFetch(`/admin/tenant/modules/${encodeURIComponent(key)}`, { method: 'PUT', body: JSON.stringify({ enabled }) });
    revalidatePath('/admin', 'layout');
    revalidatePath('/collections', 'layout');
    revalidatePath('/intake');
    return { ok: true };
  } catch (e) {
    if (e instanceof ApiError) return { ok: false, problem: e.problem };
    throw e;
  }
}

export type RecordPromiseResult = { ok: true } | { ok: false; problem: ProblemDetails };

/** Records a promise to pay. The API enforces the role, amount, date and one-open rules; a refusal is shown inline. */
export async function recordPromise(loanId: string, body: RecordPromiseBody): Promise<RecordPromiseResult> {
  try {
    await recordCollectionPromise(loanId, body);
    revalidatePath(`/collections/${loanId}`);
    revalidatePath('/collections');
    return { ok: true };
  } catch (e) {
    if (e instanceof ApiError) return { ok: false, problem: e.problem };
    throw e;
  }
}

export type LogContactResult = { ok: true } | { ok: false; problem: ProblemDetails };

/** Logs a collection contact. The API enforces the role, hours, daily limit and delinquency; a refusal is shown inline. */
export async function logContact(
  loanId: string,
  body: { channel: ContactChannel; outcome: string; note?: string },
): Promise<LogContactResult> {
  try {
    await logCollectionContact(loanId, body);
    revalidatePath(`/collections/${loanId}`);
    revalidatePath('/collections');
    return { ok: true };
  } catch (e) {
    if (e instanceof ApiError) return { ok: false, problem: e.problem };
    throw e;
  }
}

export type RestructureResult = { ok: true } | { ok: false; problem: ProblemDetails };

/** Runs a restructuring call. The API enforces role, maker-checker, authority and idempotency; a refusal is shown inline. */
async function restructureCall(call: () => Promise<unknown>): Promise<RestructureResult> {
  try {
    await call();
    return { ok: true };
  } catch (e) {
    if (e instanceof ApiError) return { ok: false, problem: e.problem };
    throw e;
  } finally {
    // Also after a refusal: a failed booking leaves the request APPROVED, so every screen must re-read it.
    revalidatePath('/collections/[loanId]', 'page');
    revalidatePath('/collections/restructures');
    revalidatePath('/restructuring');
  }
}

/** Collector: proposes terms on a REQUESTED request. */
export async function proposeRestructure(requestId: string, body: ProposeRestructureBody): Promise<RestructureResult> {
  return restructureCall(() => proposeCollectionRestructure(requestId, body));
}

/** Collector: starts a request of their own on a loan, created directly as PROPOSED. */
export async function createRestructure(loanId: string, body: CreateRestructureBody): Promise<RestructureResult> {
  return restructureCall(() => createCollectionRestructure(loanId, body));
}

/** Approver: approves and books. `key` is one Idempotency-Key per click. */
export async function approveRestructure(requestId: string, key: string): Promise<RestructureResult> {
  return restructureCall(() => decideRestructure(requestId, 'approve', key));
}

/** Approver: retries the booking of an APPROVED request (always a new click, so a new key). */
export async function retryRestructureBooking(requestId: string, key: string): Promise<RestructureResult> {
  return restructureCall(() => decideRestructure(requestId, 'book', key));
}

export async function rejectRestructure(requestId: string, reason: string): Promise<RestructureResult> {
  return restructureCall(() => rejectCollectionRestructure(requestId, reason));
}

export type WriteOffResult = { ok: true } | { ok: false; problem: ProblemDetails };

/** Runs a write-off call. The API enforces role, eligibility, maker-checker, authority and idempotency; refusals show inline. */
async function writeOffCall(call: () => Promise<unknown>): Promise<WriteOffResult> {
  try {
    await call();
    return { ok: true };
  } catch (e) {
    if (e instanceof ApiError) return { ok: false, problem: e.problem };
    throw e;
  } finally {
    revalidatePath('/collections', 'page');
    revalidatePath('/collections/[loanId]', 'page');
    revalidatePath('/collections/write-offs');
    revalidatePath('/write-offs');
  }
}

/** Collector: recommends a write-off on a loan at 120+ DPD. */
export async function recommendWriteOff(loanId: string, reason: string): Promise<WriteOffResult> {
  return writeOffCall(() => recommendCollectionWriteOff(loanId, reason));
}

/** Approver: writes the loan off (no external call, so no key; a double click is a 409). */
export async function approveWriteOff(id: string): Promise<WriteOffResult> {
  return writeOffCall(() => approveCollectionWriteOff(id));
}

export async function rejectWriteOff(id: string, reason: string): Promise<WriteOffResult> {
  return writeOffCall(() => rejectCollectionWriteOff(id, reason));
}

/** Collector: records money recovered. `key` is one Idempotency-Key per submit. */
export async function recordRecovery(id: string, body: RecoveryBody, key: string): Promise<WriteOffResult> {
  return writeOffCall(() => recordWriteOffRecovery(id, body, key));
}

/** Re-runs AML screening on a held case. The API enforces role, status and the hold; refusals come back inline. */
export async function rescreenCase(id: string): Promise<ReviewResult> {
  return reviewCall(`/applications/${encodeURIComponent(id)}/screening`, {});
}

/** Records a manual AML clearance (note required) while screening is unavailable. */
export async function recordManualClearance(id: string, note: string): Promise<ReviewResult> {
  return reviewCall(`/applications/${encodeURIComponent(id)}/screening/manual-clearance`, { note });
}
