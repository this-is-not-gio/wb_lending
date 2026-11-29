import { beforeEach, describe, expect, it, vi } from 'vitest';

let token: string | undefined;
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: (name: string) => (token && name === 'wb_session' ? { value: token } : undefined) }),
}));

import { searchApplications } from './handler';

const req = (q: string) => new Request(`http://localhost/api/search?q=${encodeURIComponent(q)}`);

beforeEach(() => {
  token = undefined;
  vi.restoreAllMocks();
});

describe('GET /api/search', () => {
  it('Rejects a request without a session cookie with 401', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const res = await searchApplications(req('maria'));
    expect(res.status).toBe(401);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('Proxies with the cookie token and returns the trimmed projection', async () => {
    token = 'jwt-123';
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify([
          {
            id: 'a1',
            reference: 'APP-00001',
            status: 'SUBMITTED',
            amount: 1500000,
            purpose: 'secret purpose',
            applicant: { id: 'p1', fullName: 'Maria Santos' },
            product: { id: 'x', code: 'PL', name: 'Personal Loan' },
          },
        ]),
        { status: 200 },
      ),
    );
    const res = await searchApplications(req(' maria '));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([
      { id: 'a1', reference: 'APP-00001', applicantName: 'Maria Santos', productName: 'Personal Loan' },
    ]);
    const [url, init] = fetchSpy.mock.calls[0];
    expect(String(url)).toMatch(/\/applications\?q=maria&limit=5$/);
    expect((init!.headers as Record<string, string>).Authorization).toBe('Bearer jwt-123');
  });

  it('Passes upstream errors through', async () => {
    token = 'jwt-123';
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 401 }));
    expect((await searchApplications(req('x'))).status).toBe(401);
  });
});
