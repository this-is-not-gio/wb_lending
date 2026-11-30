// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { ProblemDetails } from '@/lib/types';

let resolveSignIn: (p: ProblemDetails | void) => void = () => {};
const credentialSignIn = vi.fn((_i: string, _p: string) => new Promise<ProblemDetails | void>((r) => (resolveSignIn = r)));
const customerSignIn = vi.fn((_id: string) => new Promise<ProblemDetails | void>((r) => (resolveSignIn = r)));
const demoSignIn = vi.fn((_id: string) => new Promise<ProblemDetails | void>((r) => (resolveSignIn = r)));
vi.mock('@/app/actions', () => ({
  signInWithCredentials: (i: string, p: string) => credentialSignIn(i, p),
  signIn: (id: string) => demoSignIn(id),
  signInCustomer: (id: string) => customerSignIn(id),
}));

import { DEMO_STAFF } from '@/lib/config';
import { DEMO_PASSWORD } from '@/lib/credentials';
import { LoginForm } from './login-form';

beforeAll(() => {
  // Radix Select needs these browser APIs, which jsdom lacks.
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Element.prototype.scrollIntoView ??= () => {};
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.setPointerCapture ??= () => {};
  Element.prototype.releasePointerCapture ??= () => {};
});

afterEach(() => {
  cleanup();
  credentialSignIn.mockClear();
  demoSignIn.mockClear();
  customerSignIn.mockClear();
});

const identifier = () => screen.getByLabelText('Email or employee ID') as HTMLInputElement;
const password = () => screen.getByLabelText('Password') as HTMLInputElement;
const signInButton = () => screen.getByRole('button', { name: /^Sign in$|^Signing you in…$/ }) as HTMLButtonElement;
const employeeButton = () => screen.getByRole('button', { name: 'Sign in as employee' });
// The page opens on the customer select; the typed-credentials form is one click away.
const openCredentials = async () => {
  render(<LoginForm />);
  await userEvent.click(screen.getByRole('button', { name: 'Use email or employee ID' }));
};

describe('LoginForm', () => {
  it('opens on the customer select, with no email or password fields', () => {
    render(<LoginForm customers={[{ id: 'c1', fullName: 'Maria Santos' }]} />);
    expect(screen.getByRole('combobox', { name: 'Customer account' })).toBeTruthy();
    expect(screen.queryByLabelText('Email or employee ID')).toBeNull();
    expect(screen.queryByLabelText('Password')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Sign in as customer' })).toBeNull();
    expect(signInButton().disabled).toBe(true);
  });

  it('has labelled identifier and password fields and a submit button', async () => {
    await openCredentials();
    const container = document.body;
    expect(container.querySelector('[data-slot="card"]')).toBeTruthy();
    expect(identifier().autocomplete).toBe('username');
    expect(password().type).toBe('password');
    expect(signInButton().getAttribute('type')).toBe('submit');
  });

  it('submits the typed credentials with Enter', async () => {
    await openCredentials();
    await userEvent.type(identifier(), 'WB-1001');
    await userEvent.type(password(), `${DEMO_PASSWORD}{Enter}`);
    expect(credentialSignIn).toHaveBeenCalledWith('WB-1001', DEMO_PASSWORD);
  });

  it('swaps the fields for a demo account select, and Sign in uses the chosen account', async () => {
    render(<LoginForm />);
    await userEvent.click(employeeButton());
    expect(screen.queryByLabelText('Email or employee ID')).toBeNull();
    expect(screen.queryByLabelText('Password')).toBeNull();
    expect(signInButton().disabled).toBe(true); // nothing chosen yet

    await userEvent.click(screen.getByRole('combobox', { name: 'Demo account' }));
    for (const s of DEMO_STAFF) expect(await screen.findByRole('option', { name: new RegExp(s.name) })).toBeTruthy();
    const option = screen.getByRole('option', { name: new RegExp(DEMO_STAFF[1]!.name) });
    expect(option.textContent).toContain('RA'); // avatar initials
    expect(option.textContent).toContain('Approver'); // role subtext
    await userEvent.click(option);
    expect(demoSignIn).not.toHaveBeenCalled(); // choosing alone does not sign in

    await waitFor(() => expect(signInButton().disabled).toBe(false));
    await userEvent.click(signInButton());
    expect(demoSignIn).toHaveBeenCalledWith(DEMO_STAFF[1]!.id);
    expect(credentialSignIn).not.toHaveBeenCalled();
  });

  it('lists every employee (eight) and Leo can be chosen', async () => {
    render(<LoginForm />);
    await userEvent.click(employeeButton());
    await userEvent.click(screen.getByRole('combobox', { name: 'Demo account' }));
    expect(await screen.findAllByRole('option')).toHaveLength(8);
    const leo = DEMO_STAFF.find((s) => s.name === 'Leo Santiago')!;
    await userEvent.click(screen.getByRole('option', { name: /Leo Santiago/ }));
    await waitFor(() => expect(signInButton().disabled).toBe(false));
    await userEvent.click(signInButton());
    expect(demoSignIn).toHaveBeenCalledWith(leo.id);
  });

  it('goes back to the email or employee ID fields', async () => {
    render(<LoginForm />);
    await userEvent.click(employeeButton());
    await userEvent.click(screen.getByRole('button', { name: 'Use email or employee ID' }));
    expect(identifier()).toBeTruthy();
  });

  it('shows Signing you in… and disables the form while pending', async () => {
    await openCredentials();
    await userEvent.type(identifier(), 'WB-1001');
    await userEvent.type(password(), `${DEMO_PASSWORD}{Enter}`);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Signing you in…' })).toBeTruthy());
    expect(signInButton().disabled).toBe(true);
    expect(identifier().disabled).toBe(true);
    await act(async () => resolveSignIn());
  });

  it('does not show an error when sign-in succeeds and Next rejects with a redirect', async () => {
    credentialSignIn.mockRejectedValueOnce(Object.assign(new Error('NEXT_REDIRECT'), { digest: 'NEXT_REDIRECT;push;/cases;307;' }));
    await openCredentials();
    await userEvent.type(identifier(), 'WB-1001');
    await userEvent.type(password(), `${DEMO_PASSWORD}{Enter}`);
    await waitFor(() => expect(credentialSignIn).toHaveBeenCalled());
    expect(screen.queryByRole('alert')).toBeNull();
    expect(signInButton().disabled).toBe(true); // stays pending while the page changes
  });

  it('shows a generic alert when the call fails for another reason', async () => {
    credentialSignIn.mockRejectedValueOnce(new Error('boom'));
    await openCredentials();
    await userEvent.type(identifier(), 'WB-1001');
    await userEvent.type(password(), `${DEMO_PASSWORD}{Enter}`);
    expect((await screen.findByRole('alert')).textContent).toContain("We couldn't reach the server");
    await waitFor(() => expect(identifier().disabled).toBe(false));
  });

  it('shows a danger alert with the problem and re-enables the form', async () => {
    await openCredentials();
    await userEvent.type(identifier(), 'WB-1001');
    await userEvent.type(password(), `x{Enter}`);
    await act(async () =>
      resolveSignIn({ status: 401, title: "That didn't match", detail: 'Check your email or employee ID and password, then try again.' }),
    );
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain("That didn't match");
    expect(alert.textContent).toContain('Check your email');
    expect(alert.className).toContain('text-danger');
    await waitFor(() => expect(identifier().disabled).toBe(false));
  });

  describe('customers on the same page', () => {
    const CUSTOMERS = [
      { id: 'c-maria', fullName: 'Maria Santos' },
      { id: 'c-joel', fullName: 'Joel Reyes' },
    ];

    it('offers employee sign-in beside the default customer select', () => {
      render(<LoginForm customers={CUSTOMERS} />);
      expect(screen.getByRole('combobox', { name: 'Customer account' })).toBeTruthy();
      expect(employeeButton()).toBeTruthy();
    });

    it('customer mode uses the same select with the customers as options, and Sign in uses the chosen customer', async () => {
      render(<LoginForm customers={CUSTOMERS} />);
      expect(screen.queryByLabelText('Password')).toBeNull();
      expect(signInButton().disabled).toBe(true);
      await userEvent.click(screen.getByRole('combobox', { name: 'Customer account' }));
      expect(await screen.findAllByRole('option')).toHaveLength(2);
      expect(screen.getByRole('option', { name: /Maria Santos/ }).textContent).toContain('Customer');
      // No employee appears in the customer list.
      expect(screen.queryByRole('option', { name: /Marco Bautista/ })).toBeNull();
      await userEvent.click(screen.getByRole('option', { name: /Maria Santos/ }));
      await waitFor(() => expect(signInButton().disabled).toBe(false));
      await userEvent.click(signInButton());
      expect(customerSignIn).toHaveBeenCalledWith('c-maria');
      expect(demoSignIn).not.toHaveBeenCalled();
      expect(credentialSignIn).not.toHaveBeenCalled();
    });

    it('switching audience swaps the options and clears the choice', async () => {
      render(<LoginForm customers={CUSTOMERS} />);
      await userEvent.click(screen.getByRole('combobox', { name: 'Customer account' }));
      await userEvent.click(await screen.findByRole('option', { name: /Joel Reyes/ }));
      await waitFor(() => expect(signInButton().disabled).toBe(false));
      await userEvent.click(employeeButton());
      expect(signInButton().disabled).toBe(true); // the customer choice was cleared
      await userEvent.click(screen.getByRole('combobox', { name: 'Demo account' }));
      expect(await screen.findAllByRole('option')).toHaveLength(8);
      expect(screen.queryByRole('option', { name: /Joel Reyes/ })).toBeNull();
    });

    it('reaches the email or employee ID fields from the customer select', async () => {
      render(<LoginForm customers={CUSTOMERS} />);
      await userEvent.click(screen.getByRole('button', { name: 'Use email or employee ID' }));
      expect(identifier()).toBeTruthy();
    });
  });
});
