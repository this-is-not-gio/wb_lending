import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AuthUser } from '@wb-lending/core';
import { AdminAudit } from './admin.entities';
import { MODULE_KEYS } from './module-routes';
import { TenantModule } from './tenant-module.entity';
import { MODULE_INFO, TENANT } from './tenant.config';

export const MODULE_SET = 'MODULE_SET';

@Injectable()
export class TenantService {
  constructor(@InjectDataSource() private readonly ds: DataSource) {}

  async getTenant() {
    const rows = await this.ds.getRepository(TenantModule).find();
    const byKey = new Map(rows.map((r) => [r.key, r]));
    return {
      tenant: { ...TENANT, languages: [...TENANT.languages] },
      modules: MODULE_KEYS.map((key) => ({
        key,
        label: MODULE_INFO[key].label,
        description: MODULE_INFO[key].description,
        enabled: byKey.get(key)?.enabled ?? true,
        updatedAt: byKey.get(key)?.updatedAt ?? null,
      })),
    };
  }

  /** Audit row, then flag update, in one transaction so they cannot disagree. Same state writes nothing. */
  async setModule(key: string, enabled: unknown, actor: AuthUser) {
    if (!(MODULE_KEYS as readonly string[]).includes(key)) throw new NotFoundException(`Unknown module ${key}.`);
    if (typeof enabled !== 'boolean') throw new BadRequestException('enabled must be true or false.');
    await this.ds.transaction(async (m) => {
      const flag = await m.getRepository(TenantModule).findOne({ where: { key }, lock: { mode: 'pessimistic_write' } });
      if (!flag || flag.enabled === enabled) return;
      await m.getRepository(AdminAudit).insert({
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        action: MODULE_SET,
        target: key,
        fromValue: flag.enabled ? 'ON' : 'OFF',
        toValue: enabled ? 'ON' : 'OFF',
      });
      await m.getRepository(TenantModule).update({ key }, { enabled, updatedAt: new Date() });
    });
    return (await this.getTenant()).modules.find((x) => x.key === key)!;
  }

  async enabledModules(): Promise<string[]> {
    const rows = await this.ds.getRepository(TenantModule).find({ where: { enabled: true }, order: { key: 'ASC' } });
    return rows.map((r) => r.key);
  }

  async listUsers() {
    const rows: { id: string; name: string; role: string; limit: string | null; grades: string[] | null }[] = await this.ds.query(
      `SELECT id, name, role, approval_limit_centavos AS "limit", allowed_grades AS grades
         FROM staff WHERE role <> 'SYSTEM' ORDER BY name`,
    );
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      role: r.role,
      approvalLimitCentavos: r.limit === null ? null : Number(r.limit),
      allowedGrades: r.grades ?? [],
    }));
  }
}
