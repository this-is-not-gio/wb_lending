// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

vi.mock('./login-form', () => ({ LoginForm: () => <div>form</div> }));
vi.mock('@/lib/api', () => ({ listCustomers: async () => [] }));

import LoginPage from './page';

describe('sign-in page', () => {
  it('No header before sign-in', async () => {
    render(await LoginPage());
    expect(screen.queryByRole('banner')).toBeNull();
    expect(screen.queryByRole('combobox', { name: 'Search' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Toggle navigation' })).toBeNull();
  });
});
