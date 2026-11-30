import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AuthUser } from '@wb-lending/core';
import { AdminAudit } from './admin.entities';
import { IntegrationRegistry } from './integration-registry';

export const SIMULATOR_MODE_SET = 'SIMULATOR_MODE_SET';

@Injectable()
export class AdminService {
  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly registry: IntegrationRegistry,
  ) {}

  getMode(key: string): { mode: string } {
    const adapter = this.registry.get(key);
    if (!adapter) throw new NotFoundException(`Unknown adapter ${key}.`);
    return { mode: adapter.getMode() };
  }

  /**
   * Validates, audits, then switches. The audit row is written first: if it fails the mode does not change,
   * so no switch is ever unrecorded (R7). Setting the mode the adapter already has writes nothing.
   */
  async setMode(key: string, mode: unknown, actor: AuthUser): Promise<{ mode: string }> {
    const adapter = this.registry.get(key);
    if (!adapter) throw new NotFoundException(`Unknown adapter ${key}.`);
    const ok = typeof mode === 'string' && (adapter.accepts ? adapter.accepts(mode) : adapter.modesAllowed.includes(mode));
    if (!ok) {
      throw new BadRequestException(adapter.invalidMessage ?? `mode must be one of ${adapter.modesAllowed.join(', ')}.`);
    }
    const from = adapter.getMode();
    if (from === mode) return { mode: from };
    await this.ds.getRepository(AdminAudit).insert({
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: SIMULATOR_MODE_SET,
      target: key,
      fromValue: from,
      toValue: mode,
    });
    adapter.setMode(mode);
    return { mode: adapter.getMode() };
  }
}
