import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/app/actions', () => ({ signInWithCredentials: vi.fn(), signIn: vi.fn(), signInCustomer: vi.fn() }));
vi.mock('@/lib/api', () => ({ listCustomers: async () => [{ id: 'c1', fullName: 'Maria Santos' }] }));

import { DEMO_STAFF } from '@/lib/config';
import { LOGO_PATHS } from '@/components/brand/logo';
import LoginPage from './page';

async function html() {
  return renderToStaticMarkup(await LoginPage());
}

describe('LoginPage', () => {
  it('shows the logo, Lending Ops and the simulated label', async () => {
    const out = await html();
    expect(out).toContain(LOGO_PATHS[0]);
    expect(out).toContain('Lending Ops');
    expect(out).toContain('Simulated environment · synthetic data only');
  });

  it('opens on the customer select, not the credentials form', async () => {
    const out = await html();
    expect(out).toContain('Customer account');
    expect(out).not.toContain('type="password"');
    expect(out).toContain('Sign in</button>');
    expect(out).toContain('Sign in as employee');
    expect(out).not.toContain('Use email or employee ID');
  });

  it('puts the form in a card and does not list demo accounts', async () => {
    const out = await html();
    expect(out).toContain('data-slot="card"');
    expect(out).not.toContain('Demo accounts');
    for (const s of DEMO_STAFF) expect(out).not.toContain(s.name);
  });

  it('shows no callout above the form', async () => {
    expect(await html()).not.toContain('role="status"');
  });
});
