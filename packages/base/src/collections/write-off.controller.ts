import { BadRequestException, Body, Controller, Get, Headers, Param, ParseUUIDPipe, Post, Query, Req, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser, Role, Roles } from '@wb-lending/core';
import { KEY_HEADER, requireKey, Res as HttpRes, send } from '../booking/booking.controller';
import { IdempotencyService } from '../booking/idempotency.service';
import { BusinessClock } from './business-clock';
import { RecoveryBody, WRITE_OFF_STATUSES, WriteOffStatus } from './write-off-rules';
import { WriteOffService } from './write-off.service';

/** An unknown or malformed id is a 404, as elsewhere. */
const uuid = new ParseUUIDPipe({ errorHttpStatusCode: 404 });
const TEXT_MAX = 500;

function parseReason(body: unknown): string {
  const value = (body as { reason?: unknown } | null)?.reason;
  if (typeof value !== 'string' || value.trim().length === 0 || value.trim().length > TEXT_MAX) {
    throw new BadRequestException(`reason must be a non-empty string of at most ${TEXT_MAX} characters`);
  }
  return value.trim();
}

const isDate = (s: unknown): s is string =>
  typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;

/** 400 unless the amount is a positive integer (centavos) and `receivedOn` a real date on or before the business date. */
export function parseRecovery(body: unknown, businessDate: string): RecoveryBody {
  const b = (body ?? {}) as { amountCentavos?: unknown; receivedOn?: unknown; note?: unknown };
  if (typeof b.amountCentavos !== 'number' || !Number.isSafeInteger(b.amountCentavos) || b.amountCentavos <= 0) {
    throw new BadRequestException('amountCentavos must be a positive integer (centavos)');
  }
  if (!isDate(b.receivedOn) || b.receivedOn > businessDate) {
    throw new BadRequestException(`receivedOn must be a date (YYYY-MM-DD) on or before ${businessDate}`);
  }
  if (b.note !== undefined && b.note !== null && (typeof b.note !== 'string' || b.note.length > TEXT_MAX)) {
    throw new BadRequestException(`note must be a string of at most ${TEXT_MAX} characters`);
  }
  const note = typeof b.note === 'string' && b.note.trim() ? b.note.trim() : null;
  return { amountCentavos: b.amountCentavos, receivedOn: b.receivedOn, note };
}

type ReqLike = { originalUrl?: string; url?: string };

@ApiTags('write-off')
@ApiBearerAuth()
@Controller('collections')
export class WriteOffController {
  constructor(
    private readonly writeOffs: WriteOffService,
    private readonly idempotency: IdempotencyService,
    private readonly clock: BusinessClock,
  ) {}

  @Get('write-offs')
  @Roles(Role.COLLECTIONS, Role.APPROVER)
  list(@Query('status') status?: string) {
    if (status !== undefined && !WRITE_OFF_STATUSES.includes(status as WriteOffStatus)) {
      throw new BadRequestException(`status must be one of ${WRITE_OFF_STATUSES.join(', ')}`);
    }
    return this.writeOffs.list(status as WriteOffStatus | undefined);
  }

  @Get('write-offs/:id')
  @Roles(Role.COLLECTIONS, Role.APPROVER)
  get(@Param('id', uuid) id: string) {
    return this.writeOffs.get(id);
  }

  @Post('accounts/:id/write-offs')
  @Roles(Role.COLLECTIONS)
  recommend(@Param('id', uuid) id: string, @Body() body: unknown, @CurrentUser() user: AuthUser) {
    return this.writeOffs.recommend(id, user, { reason: parseReason(body) });
  }

  /**
   * Open to COLLECTIONS as well as APPROVER so that the recommender's own attempt reaches the service and is refused with
   * same-maker-checker; the service refuses every other non-approver (design D4). 200 on success.
   */
  @Post('write-offs/:id/approve')
  @Roles(Role.APPROVER, Role.COLLECTIONS)
  approve(@Param('id', uuid) id: string, @CurrentUser() user: AuthUser, @Res() res: HttpRes) {
    return this.writeOffs.approve(id, user).then((v) => res.status(200).type('application/json').send(v));
  }

  @Post('write-offs/:id/reject')
  @Roles(Role.APPROVER)
  reject(@Param('id', uuid) id: string, @Body() body: unknown, @CurrentUser() user: AuthUser, @Res() res: HttpRes) {
    return this.writeOffs.reject(id, user, { reason: parseReason(body) }).then((v) => res.status(200).type('application/json').send(v));
  }

  /** Money received, like repayment posting: an Idempotency-Key is required and a repeat returns the original (D6). */
  @Post('write-offs/:id/recoveries')
  @Roles(Role.COLLECTIONS)
  @ApiHeader(KEY_HEADER)
  recordRecovery(
    @Param('id', uuid) id: string,
    @Body() body: unknown,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthUser,
    @Req() req: ReqLike,
    @Res() res: HttpRes,
  ) {
    const k = requireKey(key);
    const input = parseRecovery(body, this.clock.businessDate());
    return this.idempotency
      .run(k, `write-off-recovery:${id}`, user.id, input, req.originalUrl ?? req.url ?? '', () => this.writeOffs.recordRecovery(id, user, input))
      .then((r) => send(res, r.status === 200 ? { ...r, status: 201 } : r));
  }
}
