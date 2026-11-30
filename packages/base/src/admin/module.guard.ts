import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { ProblemException } from '@wb-lending/core';
import { moduleForPath } from './module-routes';
import { TenantModule } from './tenant-module.entity';

/**
 * Global guard, registered after JwtAuthGuard and before RolesGuard: a disabled module's routes answer 404 to every
 * signed-in role, including those RolesGuard would refuse. Unauthenticated requests never reach it (401 first).
 * One primary-key read per module request; flags are not cached.
 */
@Injectable()
export class ModuleGuard implements CanActivate {
  constructor(@InjectDataSource() private readonly ds: DataSource) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest();
    const key = moduleForPath(String(req.originalUrl ?? req.url ?? ''));
    if (!key) return true;
    const flag = await this.ds.getRepository(TenantModule).findOneBy({ key });
    if (flag && !flag.enabled) {
      throw new ProblemException(404, '/problems/module-disabled', 'This module is turned off.');
    }
    return true;
  }
}
