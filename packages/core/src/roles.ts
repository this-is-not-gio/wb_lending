import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';

export enum Role {
  LOAN_OFFICER = 'LOAN_OFFICER',
  APPROVER = 'APPROVER',
  LOAN_OPS = 'LOAN_OPS',
  LOAN_OPS_SUPERVISOR = 'LOAN_OPS_SUPERVISOR',
  /** Collections team (LND-CLX-004): works delinquent loans. No approval authority. */
  COLLECTIONS = 'COLLECTIONS',
  /** Non-human actor (e.g. "Decision engine"). Cannot sign in and is in no @Roles() list. */
  SYSTEM = 'SYSTEM',
}

/** Identity carried in the demo access token. */
export interface AuthUser {
  id: string;
  name: string;
  role: Role;
}

export const ROLES_KEY = 'roles';
export const IS_PUBLIC_KEY = 'isPublic';

/** Restrict a route to the given roles (enforced by RolesGuard). */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

/** Mark a route as reachable without a token. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUser => ctx.switchToHttp().getRequest().user,
);
