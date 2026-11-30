import 'server-only';
import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { API_URL, SESSION_COOKIE } from './config';
import type { Agreement, ApplicantOption, ApplicationDetail, ApplicationListItem, PortalUser, ProblemDetails } from './types';

export class ApiError extends Error {
  constructor(public problem: ProblemDetails) {
    super(problem.detail ?? problem.title ?? `API error ${problem.status}`);
  }
}

async function toProblem(res: Response): Promise<ProblemDetails> {
  try {
    const body = (await res.json()) as Partial<ProblemDetails>;
    return { ...body, status: res.status, errors: Array.isArray(body.errors) ? body.errors : undefined };
  } catch {
    return { status: res.status, title: res.statusText || 'Request failed' };
  }
}

const unavailable = (): ApiError =>
  new ApiError({ status: 503, title: 'API unavailable', detail: `Could not reach the lending API at ${API_URL}.` });

async function token(): Promise<string> {
  const t = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!t) redirect('/login');
  return t;
}

/** Server-only fetch. The token is read from the httpOnly cookie and never leaves the server. */
export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const t = await token();
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...init,
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json', ...init.headers, Authorization: `Bearer ${t}` },
    });
  } catch {
    throw unavailable();
  }
  if (res.status === 401) redirect('/login?expired=1');
  if (!res.ok) throw new ApiError(await toProblem(res));
  return (await res.json()) as T;
}

/** Server-only multipart upload (no Content-Type, so fetch writes the boundary). */
export async function apiUpload<T>(path: string, body: FormData): Promise<T> {
  const t = await token();
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, { method: 'POST', cache: 'no-store', headers: { Authorization: `Bearer ${t}` }, body });
  } catch {
    throw unavailable();
  }
  if (res.status === 401) redirect('/login?expired=1');
  if (!res.ok) throw new ApiError(await toProblem(res));
  return (await res.json()) as T;
}

export async function listApplicants(): Promise<ApplicantOption[]> {
  try {
    const res = await fetch(`${API_URL}/portal/auth/applicants`, { cache: 'no-store' });
    return res.ok ? ((await res.json()) as ApplicantOption[]) : [];
  } catch {
    return [];
  }
}

export async function demoLogin(applicantId: string): Promise<{ accessToken: string; user: PortalUser } | ProblemDetails> {
  try {
    const res = await fetch(`${API_URL}/portal/auth/demo-login`, {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ applicantId }),
    });
    if (!res.ok) return toProblem(res);
    return (await res.json()) as { accessToken: string; user: PortalUser };
  } catch {
    return { status: 503, title: 'API unavailable', detail: `Could not reach the lending API at ${API_URL}.` };
  }
}

export const getMe = () => apiFetch<PortalUser>('/auth/me');
export const listApplications = () => apiFetch<ApplicationListItem[]>('/portal/applications');

export async function getApplication(id: string): Promise<ApplicationDetail> {
  try {
    return await apiFetch<ApplicationDetail>(`/portal/applications/${encodeURIComponent(id)}`);
  } catch (e) {
    if (e instanceof ApiError && (e.problem.status === 404 || e.problem.status === 400)) notFound();
    throw e;
  }
}

/** The agreement, only once the offer is accepted; null before that. */
export async function getAgreement(id: string): Promise<Agreement | null> {
  try {
    return await apiFetch<Agreement>(`/portal/applications/${encodeURIComponent(id)}/agreement`);
  } catch (e) {
    if (e instanceof ApiError && e.problem.status === 409) return null;
    throw e;
  }
}
