// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }), usePathname: () => '/cases' }));

import { HeaderSearch, type SearchHit } from './header-search';

const hit = (n: number, name = `Person ${n}`): SearchHit => ({
  id: `id-${n}`,
  reference: `APP-0000${n}`,
  applicantName: name,
  productName: 'Personal Loan',
});

let respond: (q: string) => SearchHit[];
let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  push.mockClear();
  respond = () => [];
  fetchMock = vi.fn(async (url: string) => {
    const q = new URL(url, 'http://x').searchParams.get('q') ?? '';
    return new Response(JSON.stringify(respond(q)), { status: 200 });
  });
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const input = () => screen.getByRole('combobox', { name: 'Search' }) as HTMLInputElement;

describe('HeaderSearch', () => {
  it('Match by applicant name', async () => {
    respond = () => [hit(1, 'Maria Santos')];
    const user = userEvent.setup();
    render(<HeaderSearch />);
    await user.type(input(), 'mari');
    expect(await screen.findByText('Maria Santos')).toBeTruthy();
    expect(screen.getByText('Personal Loan')).toBeTruthy();
    expect(screen.getByText('APP-00001')).toBeTruthy();
    expect(input().getAttribute('aria-expanded')).toBe('true');
  });

  it('Match by reference', async () => {
    respond = (q) => (q === '000123' ? [{ ...hit(1), reference: 'LN-000123' }] : []);
    const user = userEvent.setup();
    render(<HeaderSearch />);
    await user.type(input(), '000123');
    expect(await screen.findByText('LN-000123')).toBeTruthy();
  });

  it('Debounces to one request and sends the trimmed query', async () => {
    const user = userEvent.setup();
    render(<HeaderSearch />);
    await user.type(input(), '  abc ');
    await screen.findByText('No matches');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/search?q=abc');
  });

  it('Open a result', async () => {
    respond = () => [hit(1)];
    const user = userEvent.setup();
    render(<HeaderSearch />);
    await user.type(input(), 'per');
    await user.click(await screen.findByRole('option', { name: /Person 1/ }));
    expect(push).toHaveBeenCalledWith('/cases/id-1');
    expect(input().value).toBe('');
    expect(screen.queryByRole('option')).toBeNull();
  });

  it('No matches', async () => {
    const user = userEvent.setup();
    render(<HeaderSearch />);
    await user.type(input(), 'zzzz');
    expect(await screen.findByText('No matches')).toBeTruthy();
  });

  it('Result cap (UI shows exactly 5)', async () => {
    respond = () => [1, 2, 3, 4, 5, 6, 7].map((n) => hit(n));
    const user = userEvent.setup();
    render(<HeaderSearch />);
    await user.type(input(), 'per');
    await screen.findAllByRole('option');
    expect(screen.getAllByRole('option')).toHaveLength(5);
    expect(screen.getAllByRole('option')[0].textContent).toContain('Person 1');
  });

  it('Dismiss with Escape keeps the text', async () => {
    respond = () => [hit(1)];
    const user = userEvent.setup();
    render(<HeaderSearch />);
    await user.type(input(), 'per');
    await screen.findByRole('option');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('option')).toBeNull();
    expect(input().value).toBe('per');
  });

  it('Dismiss by clicking elsewhere', async () => {
    respond = () => [hit(1)];
    const user = userEvent.setup();
    render(<HeaderSearch />);
    await user.type(input(), 'per');
    await screen.findByRole('option');
    fireEvent.mouseDown(document.body);
    await waitFor(() => expect(screen.queryByRole('option')).toBeNull());
  });

  it('Keyboard selection', async () => {
    respond = () => [hit(1), hit(2)];
    const user = userEvent.setup();
    render(<HeaderSearch />);
    await user.type(input(), 'per');
    await screen.findAllByRole('option');
    await user.keyboard('{ArrowDown}');
    expect(input().getAttribute('aria-activedescendant')).toBe(screen.getAllByRole('option')[0].id);
    await user.keyboard('{Enter}');
    expect(push).toHaveBeenCalledWith('/cases/id-1');
  });

  it('Empty or whitespace-only query shows no dropdown and makes no request', async () => {
    const user = userEvent.setup();
    render(<HeaderSearch />);
    await user.type(input(), '   ');
    await new Promise((r) => setTimeout(r, 350));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(input().getAttribute('aria-expanded')).toBe('false');
  });

  it('Outdated responses are discarded', async () => {
    let releaseFirst!: () => void;
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
      const q = new URL(url, 'http://x').searchParams.get('q');
      if (q === 'a') {
        await new Promise<void>((resolve) => (releaseFirst = resolve));
        if (init?.signal?.aborted) throw new DOMException('aborted', 'AbortError');
        return new Response(JSON.stringify([hit(9, 'Stale Result')]), { status: 200 });
      }
      return new Response(JSON.stringify([hit(1, 'Fresh Result')]), { status: 200 });
    });
    const user = userEvent.setup();
    render(<HeaderSearch />);
    await user.type(input(), 'a');
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1), { timeout: 1000 });
    await user.type(input(), 'b');
    expect(await screen.findByText('Fresh Result')).toBeTruthy();
    releaseFirst();
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByText('Stale Result')).toBeNull();
  });
});
