import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ANY_SIGNED_IN_KEY, AuthUser, IS_PUBLIC_KEY, Role, ROLES_KEY } from './roles';

/**
 * Allows the request only if the signed-in user's role is listed in @Roles().
 * Routes without @Roles() are open to any signed-in staff user, except for TENANT_ADMIN, CREDIT_RISK and BORROWER, which are
 * deny-by-default: they reach only routes whose @Roles() names them, or that carry @AnySignedIn().
 * COMPLIANCE is read-only: it reaches a route that names it, carries @AnySignedIn(), or has no
 * @Roles() and is a GET. Every other non-GET route (including routes added later) is refused.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const targets = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets)) return true;
    const roles = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, targets);
    const request = ctx.switchToHttp().getRequest();
    const user: AuthUser | undefined = request.user;
    if (user?.role === Role.COMPLIANCE) {
      if (this.reflector.getAllAndOverride<boolean>(ANY_SIGNED_IN_KEY, targets)) return true;
      if (roles && roles.length > 0) {
        if (roles.includes(Role.COMPLIANCE)) return true;
      } else if (String(request.method ?? '').toUpperCase() === 'GET') {
        return true;
      }
      throw new ForbiddenException('Your role is not permitted to perform this action.');
    }
    if (user?.role === Role.TENANT_ADMIN || user?.role === Role.CREDIT_RISK || user?.role === Role.BORROWER) {
      if (this.reflector.getAllAndOverride<boolean>(ANY_SIGNED_IN_KEY, targets)) return true;
      if (!roles || !roles.includes(user.role)) {
        throw new ForbiddenException('Your role is not permitted to perform this action.');
      }
      return true;
    }
    if (!roles || roles.length === 0) return true;
    if (!user || !roles.includes(user.role)) {
      throw new ForbiddenException('Your role is not permitted to perform this action.');
    }
    return true;
  }
}
