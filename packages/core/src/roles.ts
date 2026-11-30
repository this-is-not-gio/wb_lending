import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';

export enum Role {
  LOAN_OFFICER = 'LOAN_OFFICER',
  APPROVER = 'APPROVER',
  LOAN_OPS = 'LOAN_OPS',
  LOAN_OPS_SUPERVISOR = 'LOAN_OPS_SUPERVISOR',
  /** Collections team (LND-CLX-004): works delinquent loans. No approval authority. */
  COLLECTIONS = 'COLLECTIONS',
  /** Configures simulated integrations. Deny-by-default: reaches only routes that name it (see RolesGuard). */
  TENANT_ADMIN = 'TENANT_ADMIN',
  /** Read-only (PRD �4): reads every screen and the Compliance section; refused on any route that does not name it (see RolesGuard). */
  COMPLIANCE = 'COMPLIANCE',
  /** Configures loan products and policy rule sets (maker-checker with TENANT_ADMIN). Deny-by-default like TENANT_ADMIN: reaches only routes that name it (see RolesGuard). No approval authority. */
  CREDIT_RISK = 'CREDIT_RISK',
  /** Self-service borrower (portal). Deny-by-default like TENANT_ADMIN: reaches only routes that name it (see RolesGuard). */
  BORROWER = 'BORROWER',
  /** Non-human actor (e.g. "Decision engine"). Cannot sign in and is in no @Roles() list. */
  SYSTEM = 'SYSTEM',
}

/** Identity carried in the demo access token. */
export interface AuthUser {
  id: string;
  name: string;
  role: Role;
}

/** `GET /auth/me`: the token identity plus the optional modules currently enabled. */
export interface MeUser extends AuthUser {
  enabledModules: string[];
}

export const ROLES_KEY = 'roles';
export const IS_PUBLIC_KEY = 'isPublic';
export const ANY_SIGNED_IN_KEY = 'anySignedIn';

/** Restrict a route to the given roles (enforced by RolesGuard). */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

/** Mark a route as reachable without a token. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/** Mark a route as open to every signed-in role, including TENANT_ADMIN (e.g. GET /auth/me). */
export const AnySignedIn = () => SetMetadata(ANY_SIGNED_IN_KEY, true);

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUser => ctx.switchToHttp().getRequest().user,
);
