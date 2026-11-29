// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ProblemDetails } from '@/lib/types';

let resolveSignIn: (p: ProblemDetails | void) => void = () => {};
const signIn = vi.fn((_i: string, _p: string) => new Promise<ProblemDetails | void>((r) => (resolveSignIn = r)));
vi.mock('@/app/actions', () => ({ signInWithCredentials: (i: string, p: string) => signIn(i, p) }));

import { DEMO_STAFF } from '@/lib/config';
import { DEMO_PASSWORD } from '@/lib/credentials';
import { LoginForm } from './login-form';

afterEach(() => {
  cleanup();
  signIn.mockClear();
});

const identifier = () => screen.getByLabelText('Email or employee ID') as HTMLInputElement;
const password = () => screen.getByLabelText('Password') as HTMLInputElement;

describe('LoginForm', () => {
  it('has labelled identifier and password fields and a submit button', () => {
    render(<LoginForm />);
    expect(identifier().autocomplete).toBe('username');
    expect(password().type).toBe('password');
    expect(screen.getByRole('button', { name: 'Sign in' }).getAttribute('type')).toBe('submit');
  });

  it('submits the typed credentials with Enter', async () => {
    render(<LoginForm />);
    await userEvent.type(identifier(), 'WB-1001');
    await userEvent.type(password(), `${DEMO_PASSWORD}{Enter}`);
    expect(signIn).toHaveBeenCalledWith('WB-1001', DEMO_PASSWORD);
  });

  it('fills the form from a demo account', async () => {
    render(<LoginForm />);
    await userEvent.click(screen.getByRole('button', { name: new RegExp(DEMO_STAFF[1]!.name) }));
    expect(identifier().value).toBe(DEMO_STAFF[1]!.employeeId);
    expect(password().value).toBe(DEMO_PASSWORD);
  });

  it('shows Signing in… and disables the form while pending', async () => {
    render(<LoginForm />);
    await userEvent.type(identifier(), 'WB-1001');
    await userEvent.type(password(), `${DEMO_PASSWORD}{Enter}`);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Signing in…' })).toBeTruthy());
    expect((screen.getByRole('button', { name: 'Signing in…' }) as HTMLButtonElement).disabled).toBe(true);
    expect(identifier().disabled).toBe(true);
    await act(async () => resolveSignIn());
  });

  it('shows a danger alert with the problem and re-enables the form', async () => {
    render(<LoginForm />);
    await userEvent.type(identifier(), 'WB-1001');
    await userEvent.type(password(), `x{Enter}`);
    await act(async () => resolveSignIn({ status: 401, title: 'Sign-in failed', detail: 'Check your email or employee ID and password.' }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Sign-in failed');
    expect(alert.textContent).toContain('Check your email');
    expect(alert.className).toContain('text-danger');
    await waitFor(() => expect(identifier().disabled).toBe(false));
  });
});
