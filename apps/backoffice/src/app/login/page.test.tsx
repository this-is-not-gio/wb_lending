import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/app/actions', () => ({ signIn: vi.fn() }));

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

  it('lists one card per seeded staff member with initials, name, role and blurb', async () => {
    const out = await html();
    expect(out.match(/<button/g)).toHaveLength(DEMO_STAFF.length);
    for (const s of DEMO_STAFF) {
      expect(out).toContain(s.name);
      expect(out).toContain(s.blurb);
    }
    expect(out).toContain('>PT<');
    expect(out).toContain('Loan Officer');
  });

  it("shows the approver's limit and grades", async () => {
    const out = await html();
    expect(out).toContain('₱1,000,000');
    expect(out).toContain('A–C');
  });

  it('shows the expired notice only with ?expired', async () => {
    expect(await html({ expired: '1' })).toContain('Your session ended. Choose a persona to sign in again.');
    expect(await html()).not.toContain('Your session ended');
  });
});
