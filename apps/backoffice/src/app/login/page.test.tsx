import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/app/actions', () => ({ signInWithCredentials: vi.fn() }));

import { DEMO_STAFF } from '@/lib/config';
import { DEMO_PASSWORD } from '@/lib/credentials';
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

  it('lists the demo accounts and the shared demo password', async () => {
    const out = await html();
    for (const s of DEMO_STAFF) {
      expect(out).toContain(s.name);
      expect(out).toContain(s.employeeId);
    }
    expect(out).toContain(DEMO_PASSWORD);
    expect(out).toContain('₱1,000,000');
  });

  it('shows the expired notice only with ?expired', async () => {
    expect(await html({ expired: '1' })).toContain('Your session ended. Sign in again to continue.');
    expect(await html()).not.toContain('Your session ended');
  });
});
