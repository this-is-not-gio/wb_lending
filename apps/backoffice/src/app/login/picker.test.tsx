// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ProblemDetails } from '@/lib/types';

let resolveSignIn: (p: ProblemDetails | void) => void = () => {};
const signIn = vi.fn((_id: string) => new Promise<ProblemDetails | void>((r) => (resolveSignIn = r)));
vi.mock('@/app/actions', () => ({ signIn: (id: string) => signIn(id) }));

import { DEMO_STAFF } from '@/lib/config';
import { LoginPicker } from './picker';

afterEach(() => {
  cleanup();
  signIn.mockClear();
});

const cards = () => screen.getAllByRole('button') as HTMLButtonElement[];

describe('LoginPicker', () => {
  it('renders each persona as a real button', () => {
    render(<LoginPicker />);
    expect(cards()).toHaveLength(DEMO_STAFF.length);
    for (const c of cards()) expect(c.tagName).toBe('BUTTON');
  });

  it('starts sign-in from the keyboard with Enter', async () => {
    render(<LoginPicker />);
    await userEvent.tab();
    expect(document.activeElement).toBe(cards()[0]);
    await userEvent.keyboard('{Enter}');
    expect(signIn).toHaveBeenCalledWith(DEMO_STAFF[0]!.id);
  });

  it('shows Signing in… on the selected card and disables the others', async () => {
    render(<LoginPicker />);
    await userEvent.click(screen.getByRole('button', { name: /Rina Aquino/ }));
    await waitFor(() => expect(screen.getByText('Signing in…')).toBeTruthy());
    const [selected, others] = [
      cards().find((c) => c.textContent?.includes('Rina Aquino'))!,
      cards().filter((c) => !c.textContent?.includes('Rina Aquino')),
    ];
    expect(selected.textContent).toContain('Signing in…');
    expect(others.every((c) => c.disabled)).toBe(true);
    expect(selected.closest('[aria-busy]')?.getAttribute('aria-busy')).toBe('true');
    resolveSignIn();
  });

  it('shows a danger alert with the problem and re-enables the cards', async () => {
    render(<LoginPicker />);
    await userEvent.click(cards()[0]!);
    await act(async () => resolveSignIn({ status: 503, title: 'Sign-in failed', detail: 'API unreachable' }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Sign-in failed');
    expect(alert.textContent).toContain('API unreachable');
    expect(alert.className).toContain('text-danger');
    await waitFor(() => expect(cards().every((c) => !c.disabled)).toBe(true));
  });
});
