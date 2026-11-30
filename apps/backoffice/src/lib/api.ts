import 'server-only';
import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { API_URL, SESSION_COOKIE } from './config';
import type { ConfigProductDetail, ConfigProductRow, RuleSetVersionView, AmlEscalationRow, Applicant, CaseScreening, DegradedService, ApplicantOption, ApplicationDetail, BookingWorkspace, CommitteeAgenda, ApplicationSummary, ApplicationView, CollectionAccountView, CollectionContact, CollectionsQueueRow, CollectionsSummary, ContactChannel, DraftDetail, DraftSummary, EmailBundleBody, IntakeBatch, AdminAuditRow, AdminUser, Me, TenantOverview, IntegrationCallRow, IntegrationsOverview, OfficerOption, ProblemDetails, Product, PromiseView, RecordPromiseBody, User, CreateRestructureBody, ProposeRestructureBody, RestructureStatus, RestructureView, RecoveryBody, WriteOffStatus, WriteOffView } from './types';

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

/** Server-only fetch. The token is read from the httpOnly cookie and never leaves the server. */
export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) redirect('/login');
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...init,
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json', ...init.headers, Authorization: `Bearer ${token}` },
    });
  } catch {
    throw new ApiError({ status: 503, title: 'API unavailable', detail: `Could not reach the lending API at ${API_URL}.` });
  }
  if (res.status === 401) redirect('/login?expired=1');
  if (!res.ok) throw new ApiError(await toProblem(res));
  return (await res.json()) as T;
}

/** Server-only multipart upload. Sends no Content-Type, so fetch writes the multipart boundary itself. */
export async function apiUpload<T>(path: string, body: FormData): Promise<T> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) redirect('/login');
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: 'POST',
      cache: 'no-store',
      headers: { Authorization: `Bearer ${token}` },
      body,
    });
  } catch {
    throw new ApiError({ status: 503, title: 'API unavailable', detail: `Could not reach the lending API at ${API_URL}.` });
  }
  if (res.status === 401) redirect('/login?expired=1');
  if (!res.ok) throw new ApiError(await toProblem(res));
  return (await res.json()) as T;
}

export async function demoLogin(userId: string): Promise<{ accessToken: string; user: User } | ProblemDetails> {
  try {
    const res = await fetch(`${API_URL}/auth/demo-login`, {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId }),
    });
    if (!res.ok) return toProblem(res);
    return (await res.json()) as { accessToken: string; user: User };
  } catch {
    return { status: 503, title: 'API unavailable', detail: `Could not reach the lending API at ${API_URL}.` };
  }
}

/** Customers (borrowers) offered on the shared sign-in page: id and full name only (public). */
export async function listCustomers(): Promise<{ id: string; fullName: string }[]> {
  try {
    const res = await fetch(`${API_URL}/portal/auth/applicants`, { cache: 'no-store' });
    return res.ok ? ((await res.json()) as { id: string; fullName: string }[]) : [];
  } catch {
    return [];
  }
}

export async function customerLogin(applicantId: string): Promise<{ accessToken: string } | ProblemDetails> {
  try {
    const res = await fetch(`${API_URL}/portal/auth/demo-login`, {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ applicantId }),
    });
    if (!res.ok) return toProblem(res);
    return (await res.json()) as { accessToken: string };
  } catch {
    return { status: 503, title: 'API unavailable', detail: `Could not reach the lending API at ${API_URL}.` };
  }
}

export const getMe = () => apiFetch<Me>('/auth/me');
export const listProducts = () => apiFetch<Product[]>('/products');
export const listApplicants = () => apiFetch<ApplicantOption[]>('/applicants');
export const listApplications = (status?: string) =>
  apiFetch<ApplicationSummary[]>(`/applications${status ? `?status=${encodeURIComponent(status)}` : ''}`);

/** Compliance only; the API refuses every other role. */
export const getAmlEscalations = () => apiFetch<AmlEscalationRow[]>('/compliance/aml-escalations');

export const getCommitteeAgenda = () => apiFetch<CommitteeAgenda>('/committee');

export const listDrafts = () => apiFetch<DraftSummary[]>('/applications/drafts');

/** Email and file intake (loan officers; the API enforces the role). */
export const listBatches = () => apiFetch<IntakeBatch[]>('/intake/batches');
export const uploadSpreadsheet = (body: FormData) => apiUpload<IntakeBatch & { drafts: DraftSummary[] }>('/intake/spreadsheets', body);
export const createEmailBundle = (body: EmailBundleBody) =>
  apiFetch<DraftDetail>('/intake/email-bundles', { method: 'POST', body: JSON.stringify(body) });

/** The officer's own draft, or notFound() (another officer's draft is a 404 too). */
export async function getDraft(id: string): Promise<DraftDetail> {
  try {
    return await apiFetch<DraftDetail>(`/applications/drafts/${encodeURIComponent(id)}`);
  } catch (e) {
    if (e instanceof ApiError && (e.problem.status === 404 || e.problem.status === 400)) notFound();
    throw e;
  }
}

export async function getApplication(id: string): Promise<ApplicationDetail> {
  try {
    return await apiFetch<ApplicationDetail>(`/applications/${encodeURIComponent(id)}`);
  } catch (e) {
    if (e instanceof ApiError && (e.problem.status === 404 || e.problem.status === 400)) notFound();
    throw e;
  }
}

/** The booking workspace, or null when the API refuses this role (403): the screens show a notice instead of crashing. */
export async function getBookingWorkspace(): Promise<BookingWorkspace | null> {
  try {
    return await apiFetch<BookingWorkspace>('/booking/workspace');
  } catch (e) {
    if (e instanceof ApiError && e.problem.status === 403) return null;
    throw e;
  }
}

/** Loan officers for the Reassign picker. Loan-officer-only on the API; any failure means an empty picker, never a broken page. */
export async function getLoanOfficers(): Promise<OfficerOption[]> {
  try {
    return await apiFetch<OfficerOption[]>('/staff?role=LOAN_OFFICER');
  } catch {
    return [];
  }
}

/** Admin console reads (tenant administrator only: any other role gets a 403 ApiError, which the page shows as a notice). */
export const getIntegrations = () => apiFetch<IntegrationsOverview>('/admin/integrations');

export const getIntegrationCalls = (service?: string, limit = 50) =>
  apiFetch<IntegrationCallRow[]>(`/admin/integration-calls?limit=${limit}${service ? `&service=${encodeURIComponent(service)}` : ''}`);

export const getTenant = () => apiFetch<TenantOverview>('/admin/tenant');
export const getAdminUsers = () => apiFetch<AdminUser[]>('/admin/users');

/** Product and policy configuration: tenant admin, credit risk and compliance read; the API refuses other roles. */
export const getConfigProducts = () => apiFetch<ConfigProductRow[]>('/config/products');
export const getConfigProduct = (code: string) => apiFetch<ConfigProductDetail>(`/config/products/${encodeURIComponent(code)}`);
export const getConfigRuleSets = () => apiFetch<RuleSetVersionView[]>('/config/rule-sets');
export const getConfigRuleSet = (version: number) => apiFetch<RuleSetVersionView>(`/config/rule-sets/${version}`);

export const getAdminAudit = (limit = 10) => apiFetch<AdminAuditRow[]>(`/admin/audit?limit=${limit}`);

/**
 * SLA for one case. `GET /applications/:id` does not carry the work-queue fields, so read them from the list
 * row (matched by id). Best effort: the badge is optional, so any failure means "no badge", never a broken page.
 */
export async function getCaseSla(id: string, reference: string): Promise<Pick<ApplicationSummary, 'slaMinutesLeft' | 'slaState'> | null> {
  try {
    const rows = await apiFetch<ApplicationSummary[]>(`/applications?q=${encodeURIComponent(reference)}&limit=5`);
    const row = rows.find((r) => r.id === id);
    return row ? { slaMinutesLeft: row.slaMinutesLeft ?? null, slaState: row.slaState ?? null } : null;
  } catch {
    return null;
  }
}

export function getCollectionsQueue(): Promise<CollectionsQueueRow[]> {
  return apiFetch<CollectionsQueueRow[]>('/collections/queue');
}

export function getCollectionsSummary(): Promise<CollectionsSummary> {
  return apiFetch<CollectionsSummary>('/collections/summary');
}

/** One loan's collection view, or notFound() for an unknown id. */
export async function getCollectionAccount(id: string): Promise<CollectionAccountView> {
  try {
    return await apiFetch<CollectionAccountView>(`/collections/accounts/${encodeURIComponent(id)}`);
  } catch (e) {
    if (e instanceof ApiError && e.problem.status === 404) notFound();
    throw e;
  }
}

export function recordCollectionPromise(id: string, body: RecordPromiseBody): Promise<PromiseView> {
  return apiFetch<PromiseView>(`/collections/accounts/${encodeURIComponent(id)}/promises`, { method: 'POST', body: JSON.stringify(body) });
}

export function logCollectionContact(id: string, body: { channel: ContactChannel; outcome: string; note?: string }): Promise<CollectionContact> {
  return apiFetch<CollectionContact>(`/collections/accounts/${encodeURIComponent(id)}/contacts`, { method: 'POST', body: JSON.stringify(body) });
}

export function getRestructures(status?: RestructureStatus): Promise<RestructureView[]> {
  return apiFetch<RestructureView[]>(`/collections/restructures${status ? `?status=${encodeURIComponent(status)}` : ''}`);
}

export function createCollectionRestructure(loanId: string, body: CreateRestructureBody): Promise<RestructureView> {
  return apiFetch<RestructureView>(`/collections/accounts/${encodeURIComponent(loanId)}/restructures`, { method: 'POST', body: JSON.stringify(body) });
}

export function proposeCollectionRestructure(id: string, body: ProposeRestructureBody): Promise<RestructureView> {
  return apiFetch<RestructureView>(`/collections/restructures/${encodeURIComponent(id)}/propose`, { method: 'POST', body: JSON.stringify(body) });
}

/** Approve and book, or retry the booking, or reject. Approve and book carry an Idempotency-Key. */
export function decideRestructure(id: string, action: 'approve' | 'book', key: string): Promise<RestructureView> {
  return apiFetch<RestructureView>(`/collections/restructures/${encodeURIComponent(id)}/${action}`, { method: 'POST', headers: { 'Idempotency-Key': key } });
}

export function rejectCollectionRestructure(id: string, reason: string): Promise<RestructureView> {
  return apiFetch<RestructureView>(`/collections/restructures/${encodeURIComponent(id)}/reject`, { method: 'POST', body: JSON.stringify({ reason }) });
}

export function getWriteOffs(status?: WriteOffStatus): Promise<WriteOffView[]> {
  return apiFetch<WriteOffView[]>(`/collections/write-offs${status ? `?status=${encodeURIComponent(status)}` : ''}`);
}

export function recommendCollectionWriteOff(loanId: string, reason: string): Promise<WriteOffView> {
  return apiFetch<WriteOffView>(`/collections/accounts/${encodeURIComponent(loanId)}/write-offs`, { method: 'POST', body: JSON.stringify({ reason }) });
}

export function approveCollectionWriteOff(id: string): Promise<WriteOffView> {
  return apiFetch<WriteOffView>(`/collections/write-offs/${encodeURIComponent(id)}/approve`, { method: 'POST' });
}

export function rejectCollectionWriteOff(id: string, reason: string): Promise<WriteOffView> {
  return apiFetch<WriteOffView>(`/collections/write-offs/${encodeURIComponent(id)}/reject`, { method: 'POST', body: JSON.stringify({ reason }) });
}

/** A recovery is money received: it carries an Idempotency-Key, and a repeat returns the original result. */
export function recordWriteOffRecovery(id: string, body: RecoveryBody, key: string): Promise<WriteOffView> {
  return apiFetch<WriteOffView>(`/collections/write-offs/${encodeURIComponent(id)}/recoveries`, {
    method: 'POST', headers: { 'Idempotency-Key': key }, body: JSON.stringify(body),
  });
}

/** AML screening checks and hold state of a case. Best effort: null means "show nothing", never a broken page. */
export async function getCaseScreening(id: string): Promise<CaseScreening | null> {
  try {
    return await apiFetch<CaseScreening>(`/applications/${encodeURIComponent(id)}/screening`);
  } catch {
    return null;
  }
}

/** Simulated services that are not Normal, for the banner on every page. Best effort: any failure shows no banner. */
export async function getDegradedServices(): Promise<DegradedService[]> {
  try {
    return await apiFetch<DegradedService[]>('/integrations/status');
  } catch {
    return [];
  }
}

/** Cases held until AML screening completes (referred, pending approval or committee). Best effort: [] on failure. */
export async function listAwaitingScreening(): Promise<ApplicationSummary[]> {
  try {
    return await apiFetch<ApplicationSummary[]>('/applications?awaiting=aml-screening');
  } catch {
    return [];
  }
}
