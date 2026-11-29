import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/app/actions', () => ({ signInWithCredentials: vi.fn() }));

import { DEMO_STAFF } from '@/lib/config';
import { LOGO_PATHS } from '@/components/brand/logo';
import LoginPage from './page';

async function html(searchParams: { expired?: string } = {}) {
  return renderToStaticMarkup(await LoginPage({ searchParams: Promise.resolve(searchParams) }));
}

describe('LoginPage', () => {
  it('shows the logo, Lending Ops and the simulated label', async () => {
    const out = await html();
    expect(out).toContain(LOGO_PATHS[0]);
    expect(out).toContain('Lending Ops');
    expect(out).toContain('Simulated environment · synthetic data only');
  });

  it('renders the credentials form', async () => {
    const out = await html();
    expect(out).toContain('Email or employee ID');
    expect(out).toContain('type="password"');
    expect(out).toContain('Sign in</button>');
  });

  it('puts the form in a card and does not list demo accounts', async () => {
    const out = await html();
    expect(out).toContain('data-slot="card"');
    expect(out).not.toContain('Demo accounts');
    for (const s of DEMO_STAFF) expect(out).not.toContain(s.name);
  });

  it('shows the expired notice only with ?expired', async () => {
    expect(await html({ expired: '1' })).toContain('Your session timed out. Sign back in to pick up where you left off.');
    expect(await html()).not.toContain('Your session timed out');
  });
});
