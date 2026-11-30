import { BadRequestException, Body, Controller, Get, Param, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AnySignedIn, AuthUser, CurrentUser, Role, Roles } from '@wb-lending/core';
import { AdminAudit } from './admin.entities';
import { IntegrationRegistry } from './integration-registry';
import { TenantService } from './tenant.service';

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;

function parseLimit(raw: string | undefined): number {
  if (raw === undefined) return DEFAULT_LIMIT;
  const n = Number(raw);
  if (!/^\d+$/.test(raw) || n < 1 || n > MAX_LIMIT) {
    throw new BadRequestException(`limit must be an integer from 1 to ${MAX_LIMIT}.`);
  }
  return n;
}

/** Read-only console endpoints. Tenant administrator only (design decisions 1 and 8). */
@ApiTags('admin')
@ApiBearerAuth()
@Roles(Role.TENANT_ADMIN)
@Controller('admin')
export class AdminController {
  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly registry: IntegrationRegistry,
    private readonly tenant: TenantService,
  ) {}

  @Get('integrations')
  async integrations() {
    const last: { service: string; operation: string; outcome: string; at: Date }[] = await this.ds.query(
      `SELECT DISTINCT ON (service) service, operation, outcome, created_at AS at
         FROM integration_call ORDER BY service, created_at DESC, id DESC`,
    );
    const byService = new Map(last.map((r) => [r.service, r]));
    return {
      providerModes: [
        { mode: 'SIMULATED', available: true },
        { mode: 'SANDBOX', available: false },
        { mode: 'LIVE', available: false },
      ],
      adapters: await Promise.all(this.registry.list().map(async (a) => {
        const mode = a.getMode();
        const l = byService.get(a.key);
        return {
          ...(a.stats ? await a.stats() : {}),
          key: a.key,
          category: a.category,
          provider: a.label,
          providerMode: 'SIMULATED',
          mode,
          status: mode === (a.normalMode ?? 'NORMAL') ? 'HEALTHY' : a.normalMode ? 'OVERRIDDEN' : mode,
          modesAllowed: a.modesAllowed,
          normalMode: a.normalMode ?? 'NORMAL',
          fallback: a.fallback,
          banner: a.banner,
          lastCall: l ? { outcome: l.outcome, operation: l.operation, at: l.at } : null,
        };
      })),
    };
  }

  @Get('integration-calls')
  async calls(@Query('service') service?: string, @Query('limit') limit?: string) {
    const n = parseLimit(limit);
    if (service !== undefined && !this.registry.keys().includes(service)) {
      throw new BadRequestException(`service must be one of ${this.registry.keys().join(', ')}.`);
    }
    const params: unknown[] = [n];
    if (service !== undefined) params.push(service);
    const rows: {
      id: string; at: Date; service: string; operation: string; outcome: string;
      latency_ms: number; application_id: string | null; reference: string | null;
    }[] = await this.ds.query(
      `SELECT c.id, c.created_at AS at, c.service, c.operation, c.outcome, c.latency_ms, c.application_id, a.reference
         FROM integration_call c LEFT JOIN application a ON a.id = c.application_id
        ${service !== undefined ? 'WHERE c.service = $2' : ''}
        ORDER BY c.created_at DESC, c.id DESC LIMIT $1`,
      params,
    );
    return rows.map((r) => ({
      id: Number(r.id),
      at: r.at,
      service: r.service,
      operation: r.operation,
      outcome: r.outcome,
      latencyMs: r.latency_ms,
      applicationId: r.application_id,
      applicationRef: r.reference,
    }));
  }

  @Get('audit')
  async audit(@Query('limit') limit?: string) {
    const rows = await this.ds
      .getRepository(AdminAudit)
      .find({ order: { createdAt: 'DESC', id: 'DESC' }, take: parseLimit(limit) });
    return rows.map((r) => ({
      id: Number(r.id),
      at: r.createdAt,
      actor: { id: r.actorId, name: r.actorName, role: r.actorRole },
      action: r.action,
      target: r.target,
      from: r.fromValue,
      to: r.toValue,
    }));
  }

  @Get('tenant')
  tenantCard() {
    return this.tenant.getTenant();
  }

  @Put('tenant/modules/:key')
  setModule(@Param('key') key: string, @Body() body: { enabled?: unknown } | undefined, @CurrentUser() user: AuthUser) {
    return this.tenant.setModule(key, body?.enabled, user);
  }

  @Get('users')
  users() {
    return this.tenant.listUsers();
  }
}

/** Degraded services, for the banner every staff member sees (screening-simulator design 13). Modes and banners only. */
@ApiTags('admin')
@ApiBearerAuth()
@Controller('integrations')
export class IntegrationStatusController {
  constructor(private readonly registry: IntegrationRegistry) {}

  @AnySignedIn()
  @Get('status')
  status() {
    return this.registry
      .list()
      .filter((a) => a.getMode() !== (a.normalMode ?? 'NORMAL'))
      .map((a) => ({ key: a.key, label: a.category, mode: a.getMode(), banner: a.banner }));
  }
}
