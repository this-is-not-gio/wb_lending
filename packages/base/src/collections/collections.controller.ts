import { BadRequestException, Body, Controller, Get, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role, Roles } from '@wb-lending/core';
import { BusinessClock, InvalidClockValueError } from './business-clock';
import { CollectionsService } from './collections.service';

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
