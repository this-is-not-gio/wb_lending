import { cookies } from 'next/headers';
import { API_URL, SESSION_COOKIE } from '@/lib/config';
import type { ApplicationView } from '@/lib/types';

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

/** Proxies header search to GET /applications?q=&limit=5 with the httpOnly-cookie token. */
export async function searchApplications(request: Request): Promise<Response> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return json({ status: 401, title: 'Unauthorized' }, 401);

  const q = new URL(request.url).searchParams.get('q')?.trim() ?? '';
  if (!q) return json([]);

  let res: Response;
  try {
    res = await fetch(`${API_URL}/applications?q=${encodeURIComponent(q)}&limit=5`, {
      cache: 'no-store',
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    return json({ status: 503, title: 'API unavailable' }, 503);
  }
  if (!res.ok) return json({ status: res.status, title: res.statusText || 'Search failed' }, res.status);

  const apps = (await res.json()) as ApplicationView[];
  return json(
    apps.map((a) => ({ id: a.id, reference: a.reference, applicantName: a.applicant.fullName, productName: a.product.name })),
  );
}
