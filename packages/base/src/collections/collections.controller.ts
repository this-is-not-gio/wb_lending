import { BadRequestException, Body, Controller, Get, Param, ParseUUIDPipe, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser, Role, Roles } from '@wb-lending/core';
import { BusinessClock, InvalidClockValueError } from './business-clock';
import { CollectionChannel } from './collection-activity.entity';
import { CollectionsService } from './collections.service';
import { CONTACT_OUTCOMES, NOTE_MAX_LENGTH } from './contact-rules';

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
}

/** Demo time control: open to every signed-in staff member, like the other simulator switches. */
@ApiTags('simulators')
@ApiBearerAuth()
@Controller('simulators/clock')
export class ClockController {
  constructor(private readonly clock: BusinessClock) {}

  @Get()
  get() {
    return this.clock.state();
  }

  /** Body: `{ "now": "<ISO 8601 date-time>" }` to override, `{ "now": null }` to return to real time. */
  @Put()
  set(@Body() body: { now?: unknown }) {
    if (!body || !('now' in body) || (body.now !== null && typeof body.now !== 'string')) {
      throw new BadRequestException('now must be an ISO 8601 date-time or null');
    }
    try {
      this.clock.set(body.now as string | null);
    } catch (e) {
      if (e instanceof InvalidClockValueError) throw new BadRequestException(e.message);
      throw e;
    }
    return this.clock.state();
  }
}
