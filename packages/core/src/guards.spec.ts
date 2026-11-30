import 'reflect-metadata';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from './guards';
import { ANY_SIGNED_IN_KEY, Role, ROLES_KEY } from './roles';

function run(role: Role, meta: { roles?: Role[]; anySignedIn?: boolean; method?: string }) {
  const handler = () => undefined;
  class Ctl {}
  if (meta.roles) Reflect.defineMetadata(ROLES_KEY, meta.roles, handler);
  if (meta.anySignedIn) Reflect.defineMetadata(ANY_SIGNED_IN_KEY, true, handler);
  const ctx = {
    getHandler: () => handler,
    getClass: () => Ctl,
    switchToHttp: () => ({ getRequest: () => ({ method: meta.method ?? 'GET', user: { id: 'u', name: 'U', role } }) }),
  } as unknown as ExecutionContext;
  return new RolesGuard(new Reflector()).canActivate(ctx);
}

describe('RolesGuard and TENANT_ADMIN', () => {
  it('Unlisted route refused for the tenant administrator', () => {
    expect(() => run(Role.TENANT_ADMIN, {})).toThrow(ForbiddenException);
    expect(() => run(Role.TENANT_ADMIN, { roles: [Role.LOAN_OFFICER] })).toThrow(ForbiddenException);
  });

  it('Listed route allowed for the tenant administrator', () => {
    expect(run(Role.TENANT_ADMIN, { roles: [Role.TENANT_ADMIN] })).toBe(true);
  });

  it('@AnySignedIn() allows the tenant administrator', () => {
    expect(run(Role.TENANT_ADMIN, { anySignedIn: true })).toBe(true);
  });

  it('Other roles keep their access', () => {
    expect(run(Role.LOAN_OFFICER, {})).toBe(true);
    expect(run(Role.LOAN_OFFICER, { roles: [Role.LOAN_OFFICER] })).toBe(true);
    expect(() => run(Role.LOAN_OFFICER, { roles: [Role.TENANT_ADMIN] })).toThrow(ForbiddenException);
  });
});

describe('RolesGuard and COMPLIANCE', () => {
  it('Role-less GET is open to Compliance', () => {
    expect(run(Role.COMPLIANCE, { method: 'GET' })).toBe(true);
  });

  it('Routes that name Compliance, or @AnySignedIn, are open', () => {
    expect(run(Role.COMPLIANCE, { roles: [Role.COMPLIANCE], method: 'POST' })).toBe(true);
    expect(run(Role.COMPLIANCE, { anySignedIn: true, method: 'POST' })).toBe(true);
  });

  it('Routes that list other roles are refused even for GET', () => {
    expect(() => run(Role.COMPLIANCE, { roles: [Role.LOAN_OFFICER], method: 'GET' })).toThrow(ForbiddenException);
  });

  it('Routes added later stay closed', () => {
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      expect(() => run(Role.COMPLIANCE, { method })).toThrow(ForbiddenException);
      expect(run(Role.LOAN_OFFICER, { method })).toBe(true);
    }
  });
});

describe('RolesGuard and BORROWER', () => {
  it('refuses a borrower on a route with no @Roles()', () => {
    expect(() => run(Role.BORROWER, {})).toThrow(ForbiddenException);
  });

  it('refuses a borrower on a staff @Roles() route', () => {
    expect(() => run(Role.BORROWER, { roles: [Role.LOAN_OFFICER] })).toThrow(ForbiddenException);
    expect(() => run(Role.BORROWER, { roles: [Role.TENANT_ADMIN] })).toThrow(ForbiddenException);
  });

  it('allows a borrower on @Roles(BORROWER) and @AnySignedIn()', () => {
    expect(run(Role.BORROWER, { roles: [Role.BORROWER] })).toBe(true);
    expect(run(Role.BORROWER, { anySignedIn: true })).toBe(true);
  });

  it('refuses staff on a portal @Roles(BORROWER) route', () => {
    expect(() => run(Role.LOAN_OFFICER, { roles: [Role.BORROWER] })).toThrow(ForbiddenException);
  });
});

describe('RolesGuard and CREDIT_RISK', () => {
  it('refuses credit risk on a route with no @Roles() or another role list', () => {
    expect(() => run(Role.CREDIT_RISK, {})).toThrow(ForbiddenException);
    expect(() => run(Role.CREDIT_RISK, { roles: [Role.LOAN_OFFICER] })).toThrow(ForbiddenException);
  });

  it('allows credit risk on a route that names it and on @AnySignedIn()', () => {
    expect(run(Role.CREDIT_RISK, { roles: [Role.TENANT_ADMIN, Role.CREDIT_RISK] })).toBe(true);
    expect(run(Role.CREDIT_RISK, { anySignedIn: true })).toBe(true);
  });
});
