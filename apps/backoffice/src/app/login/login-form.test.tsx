// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { ProblemDetails } from '@/lib/types';

let resolveSignIn: (p: ProblemDetails | void) => void = () => {};
const customerSignIn = vi.fn((_id: string) => new Promise<ProblemDetails | void>((r) => (resolveSignIn = r)));
const demoSignIn = vi.fn((_id: string) => new Promise<ProblemDetails | void>((r) => (resolveSignIn = r)));
vi.mock('@/app/actions', () => ({
  signIn: (id: string) => demoSignIn(id),
  signInCustomer: (id: string) => customerSignIn(id),
}));

import { DEMO_STAFF } from '@/lib/config';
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
  demoSignIn.mockClear();
  customerSignIn.mockClear();
});

const CUSTOMERS = [
  { id: 'c-maria', fullName: 'Maria Santos' },
  { id: 'c-joel', fullName: 'Joel Reyes' },
];
const signInButton = () => screen.getByRole('button', { name: /^Sign in$|^Signing you in…$/ }) as HTMLButtonElement;
const employeeButton = () => screen.getByRole('button', { name: 'Sign in as employee' });
const customerButton = () => screen.getByRole('button', { name: 'Sign in as customer' });
const customerSelect = () => screen.getByRole('combobox', { name: 'Customer account' }) as HTMLButtonElement;
const renderForm = () => render(<LoginForm customers={CUSTOMERS} />);

describe('LoginForm', () => {
  it('opens on the customer select with no email or password fields and no email-or-ID link', () => {
    const { container } = renderForm();
    expect(container.querySelector('[data-slot="card"]')).toBeTruthy();
    expect(customerSelect()).toBeTruthy();
    expect(screen.queryByLabelText('Email or employee ID')).toBeNull();
    expect(screen.queryByLabelText('Password')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Use email or employee ID' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Sign in as customer' })).toBeNull();
    expect(employeeButton()).toBeTruthy();
    expect(signInButton().disabled).toBe(true);
  });

  it('the empty state uses the same row layout as an option (avatar, title, subtitle)', async () => {
    renderForm();
    const trigger = customerSelect();
    expect(trigger.textContent).toContain('Choose a customer');
    expect(trigger.textContent).toContain('Who you want to be today');
    expect(trigger.querySelector('[data-slot="avatar"]')).toBeTruthy();
    await userEvent.click(trigger);
    const option = await screen.findByRole('option', { name: /Maria Santos/ });
    expect(option.querySelector('[data-slot="avatar"]')).toBeTruthy();
  });

  it('customers: same select, customers as options, Sign in uses the chosen customer', async () => {
    renderForm();
    await userEvent.click(customerSelect());
    expect(await screen.findAllByRole('option')).toHaveLength(2);
    expect(screen.getByRole('option', { name: /Maria Santos/ }).textContent).toContain('Customer');
    expect(screen.queryByRole('option', { name: /Marco Bautista/ })).toBeNull();
    await userEvent.click(screen.getByRole('option', { name: /Maria Santos/ }));
    expect(customerSignIn).not.toHaveBeenCalled(); // choosing alone does not sign in
    await waitFor(() => expect(signInButton().disabled).toBe(false));
    await userEvent.click(signInButton());
    expect(customerSignIn).toHaveBeenCalledWith('c-maria');
    expect(demoSignIn).not.toHaveBeenCalled();
  });

  it('employees: the same select lists every employee with initials and role, and Sign in uses the chosen one', async () => {
    renderForm();
    await userEvent.click(employeeButton());
    const select = screen.getByRole('combobox', { name: 'Demo account' });
    expect(select.textContent).toContain('Choose an employee');
    await userEvent.click(select);
    expect(await screen.findAllByRole('option')).toHaveLength(DEMO_STAFF.length);
    const option = screen.getByRole('option', { name: new RegExp(DEMO_STAFF[1]!.name) });
    expect(option.textContent).toContain('RA');
    expect(option.textContent).toContain('Approver');
    await userEvent.click(option);
    await waitFor(() => expect(signInButton().disabled).toBe(false));
    await userEvent.click(signInButton());
    expect(demoSignIn).toHaveBeenCalledWith(DEMO_STAFF[1]!.id);
    expect(customerSignIn).not.toHaveBeenCalled();
  });

  it('switching audience swaps the options, clears the choice and offers the way back', async () => {
    renderForm();
    await userEvent.click(customerSelect());
    await userEvent.click(await screen.findByRole('option', { name: /Joel Reyes/ }));
    await waitFor(() => expect(signInButton().disabled).toBe(false));
    await userEvent.click(employeeButton());
    expect(signInButton().disabled).toBe(true);
    await userEvent.click(screen.getByRole('combobox', { name: 'Demo account' }));
    expect(screen.queryByRole('option', { name: /Joel Reyes/ })).toBeNull();
    await userEvent.keyboard('{Escape}');
    await userEvent.click(customerButton());
    expect(customerSelect()).toBeTruthy();
  });

  async function chooseMariaAndSignIn() {
    renderForm();
    await userEvent.click(customerSelect());
    await userEvent.click(await screen.findByRole('option', { name: /Maria Santos/ }));
    await waitFor(() => expect(signInButton().disabled).toBe(false));
    await userEvent.click(signInButton());
  }

  it('shows Signing you in… and disables the form while pending', async () => {
    await chooseMariaAndSignIn();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Signing you in…' })).toBeTruthy());
    expect(signInButton().disabled).toBe(true);
    expect(customerSelect().disabled).toBe(true);
    await act(async () => resolveSignIn());
  });

  it('does not show an error when sign-in succeeds and Next rejects with a redirect', async () => {
    customerSignIn.mockRejectedValueOnce(Object.assign(new Error('NEXT_REDIRECT'), { digest: 'NEXT_REDIRECT;push;/applications;307;' }));
    await chooseMariaAndSignIn();
    await waitFor(() => expect(customerSignIn).toHaveBeenCalled());
    expect(screen.queryByRole('alert')).toBeNull();
    expect(signInButton().disabled).toBe(true);
  });

  it('shows a generic alert when the call fails for another reason', async () => {
    customerSignIn.mockRejectedValueOnce(new Error('boom'));
    await chooseMariaAndSignIn();
    expect((await screen.findByRole('alert')).textContent).toContain("We couldn't reach the server");
    await waitFor(() => expect(customerSelect().disabled).toBe(false));
  });

  it('shows a danger alert with the problem and re-enables the form', async () => {
    await chooseMariaAndSignIn();
    await act(async () => resolveSignIn({ status: 401, title: "That didn't match", detail: 'Try again.' }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain("That didn't match");
    expect(alert.className).toContain('text-danger');
    await waitFor(() => expect(customerSelect().disabled).toBe(false));
  });
});
