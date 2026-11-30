import { BadRequestException, Body, Controller, Get, Param, ParseUUIDPipe, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser, Role, Roles } from '@wb-lending/core';
import { AdminService } from '../admin/admin.service';
import { BusinessClock, CLOCK_REAL } from './business-clock';

export const CLOCK_KEY = 'clock';
export const CLOCK_INVALID = 'now must be an ISO 8601 date-time or null';
import { CollectionChannel } from './collection-activity.entity';
import { CollectionsService } from './collections.service';
import { CONTACT_OUTCOMES, NOTE_MAX_LENGTH } from './contact-rules';
import type { RecordPromiseBody } from './promise-rules';

/** An unknown or malformed loan id is a 404, as elsewhere. */
const uuid = new ParseUUIDPipe({ errorHttpStatusCode: 404 });

/** 400 unless the body is a valid `{ channel, outcome, note? }` (design D5). */
function parseContact(body: unknown): { channel: CollectionChannel; outcome: string; note?: string } {
  const b = (body ?? {}) as { channel?: unknown; outcome?: unknown; note?: unknown };
  const channels = Object.keys(CONTACT_OUTCOMES) as CollectionChannel[];
  if (typeof b.channel !== 'string' || !channels.includes(b.channel as CollectionChannel)) {
    throw new BadRequestException(`channel must be one of ${channels.join(', ')}`);
  }
  const channel = b.channel as CollectionChannel;
  if (typeof b.outcome !== 'string' || !CONTACT_OUTCOMES[channel].includes(b.outcome)) {
    throw new BadRequestException(`outcome for ${channel} must be one of ${CONTACT_OUTCOMES[channel].join(', ')}`);
  }
  if (b.note !== undefined && b.note !== null && (typeof b.note !== 'string' || b.note.length > NOTE_MAX_LENGTH)) {
    throw new BadRequestException(`note must be a string of at most ${NOTE_MAX_LENGTH} characters`);
  }
  return { channel, outcome: b.outcome, note: typeof b.note === 'string' ? b.note : undefined };
}

/** 400 unless the body is `{ amountCentavos: integer, payBy: real YYYY-MM-DD }` (design D6). Range rules are 422s in the service. */
function parsePromise(body: unknown): RecordPromiseBody {
  const b = (body ?? {}) as { amountCentavos?: unknown; payBy?: unknown };
  if (typeof b.amountCentavos !== 'number' || !Number.isSafeInteger(b.amountCentavos)) {
    throw new BadRequestException('amountCentavos must be an integer number of centavos');
  }
  const real = typeof b.payBy === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.payBy)
    && !Number.isNaN(Date.parse(`${b.payBy}T00:00:00Z`)) && new Date(`${b.payBy}T00:00:00Z`).toISOString().slice(0, 10) === b.payBy;
  if (!real) throw new BadRequestException('payBy must be a real date in YYYY-MM-DD format');
  return { amountCentavos: b.amountCentavos, payBy: b.payBy as string };
}

@ApiTags('collections')
@ApiBearerAuth()
@Controller('collections')
@Roles(Role.COLLECTIONS)
export class CollectionsController {
  constructor(private readonly collections: CollectionsService) {}

  @Get('queue')
  queue() {
    return this.collections.queue();
  }

  @Get('summary')
  summary() {
    return this.collections.summary();
  }

  @Get('accounts/:id')
  account(@Param('id', uuid) id: string) {
    return this.collections.account(id);
  }

  @Post('accounts/:id/contacts')
  logContact(@Param('id', uuid) id: string, @Body() body: unknown, @CurrentUser() user: AuthUser) {
    return this.collections.logContact(id, user.id, parseContact(body));
  }

  @Post('accounts/:id/promises')
  recordPromise(@Param('id', uuid) id: string, @Body() body: unknown, @CurrentUser() user: AuthUser) {
    return this.collections.recordPromise(id, user, parsePromise(body));
  }
}

/** Demo time control: tenant administrator only, audited like the other simulator switches (integrations-console 7.1). */
@ApiTags('simulators')
@ApiBearerAuth()
@Roles(Role.TENANT_ADMIN)
@Controller('simulators/clock')
export class ClockController {
  constructor(private readonly clock: BusinessClock, private readonly admin: AdminService) {}

  @Get()
  get() {
    return this.clock.state();
  }

  /** Body: `{ "now": "<ISO 8601 date-time>" }` to override, `{ "now": null }` to return to real time. */
  @Put()
  async set(@Body() body: { now?: unknown }, @CurrentUser() user: AuthUser) {
    if (!body || !('now' in body) || (body.now !== null && typeof body.now !== 'string')) {
      throw new BadRequestException(CLOCK_INVALID);
    }
    await this.admin.setMode(CLOCK_KEY, body.now === null ? CLOCK_REAL : body.now, user);
    return this.clock.state();
  }
}
