import { cookies } from 'next/headers';
import { API_URL, SESSION_COOKIE } from '@/lib/config';

const problem = (status: number, title: string) =>
  Response.json({ status, title }, { status, headers: { 'Cache-Control': 'no-store' } });

/** Streams GET /documents/:id/content with the httpOnly-cookie token (the browser has no bearer token). */
export async function downloadDocument(_request: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return problem(401, 'Unauthorized');
  const { id } = await ctx.params;

  let res: Response;
  try {
    res = await fetch(`${API_URL}/documents/${encodeURIComponent(id)}/content`, {
      cache: 'no-store',
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    return problem(503, 'API unavailable');
  }
  if (!res.ok) return problem(res.status, res.statusText || 'Download failed');

  const headers = new Headers({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  for (const name of ['content-type', 'content-disposition', 'content-length']) {
    const v = res.headers.get(name);
    if (v) headers.set(name, v);
  }
  return new Response(res.body, { status: 200, headers });
}
