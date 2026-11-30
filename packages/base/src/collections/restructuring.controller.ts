import { BadRequestException, Body, Controller, Get, Headers, Param, ParseUUIDPipe, Post, Query, Req, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser, Role, Roles } from '@wb-lending/core';
import { KEY_HEADER, requireKey, Res as HttpRes, send } from '../booking/booking.controller';
import { IdempotencyService } from '../booking/idempotency.service';
import {
  CreateRestructureBody, ProposeBody, RejectBody, RESTRUCTURE_MAX_TENOR, RESTRUCTURE_MIN_TENOR, RestructureStatus, validTenor,
} from './restructure-rules';
import { RestructuringService } from './restructuring.service';

/** An unknown or malformed id is a 404, as elsewhere. */
const uuid = new ParseUUIDPipe({ errorHttpStatusCode: 404 });

const STATUSES: RestructureStatus[] = ['REQUESTED', 'PROPOSED', 'APPROVED', 'BOOKED', 'REJECTED'];
const REASON_MAX = 500;

function parseReason(value: unknown, field = 'reason'): string {
  if (typeof value !== 'string' || value.trim().length === 0 || value.trim().length > REASON_MAX) {
    throw new BadRequestException(`${field} must be a non-empty string of at most ${REASON_MAX} characters`);
  }
  return value.trim();
}

/** 400 unless `tenorMonths` is an integer 1-36 and `holiday` a boolean. */
function parseTerms(body: unknown): ProposeBody {
  const b = (body ?? {}) as { tenorMonths?: unknown; holiday?: unknown };
  if (!validTenor(b.tenorMonths)) {
    throw new BadRequestException(`tenorMonths must be an integer from ${RESTRUCTURE_MIN_TENOR} to ${RESTRUCTURE_MAX_TENOR}`);
  }
  if (typeof b.holiday !== 'boolean') throw new BadRequestException('holiday must be true or false');
  return { tenorMonths: b.tenorMonths, holiday: b.holiday };
}

function parseCreate(body: unknown): CreateRestructureBody {
  return { reason: parseReason((body as { reason?: unknown } | null)?.reason), ...parseTerms(body) };
}

function parseReject(body: unknown): RejectBody {
  return { reason: parseReason((body as { reason?: unknown } | null)?.reason) };
}

type ReqLike = { originalUrl?: string; url?: string };
const urlOf = (req: ReqLike) => req.originalUrl ?? req.url ?? '';

@ApiTags('restructuring')
@ApiBearerAuth()
@Controller('collections')
export class RestructuringController {
  constructor(private readonly restructuring: RestructuringService, private readonly idempotency: IdempotencyService) {}

  @Get('restructures')
  @Roles(Role.COLLECTIONS, Role.APPROVER)
  list(@Query('status') status?: string) {
    if (status !== undefined && !STATUSES.includes(status as RestructureStatus)) {
      throw new BadRequestException(`status must be one of ${STATUSES.join(', ')}`);
    }
    return this.restructuring.list(status as RestructureStatus | undefined);
  }

  @Get('restructures/:id')
  @Roles(Role.COLLECTIONS, Role.APPROVER)
  get(@Param('id', uuid) id: string) {
    return this.restructuring.get(id);
  }

  @Post('accounts/:id/restructures')
  @Roles(Role.COLLECTIONS)
  create(@Param('id', uuid) id: string, @Body() body: unknown, @CurrentUser() user: AuthUser) {
    return this.restructuring.create(id, user, parseCreate(body));
  }

  @Post('restructures/:id/propose')
  @Roles(Role.COLLECTIONS)
  propose(@Param('id', uuid) id: string, @Body() body: unknown, @CurrentUser() user: AuthUser) {
    return this.restructuring.propose(id, user, parseTerms(body));
  }

  /**
   * Open to COLLECTIONS as well as APPROVER so that the proposer's own attempt reaches the service and is refused with
   * same-maker-checker; the service refuses every other non-approver (design D2, D7).
   */
  @Post('restructures/:id/approve')
  @Roles(Role.APPROVER, Role.COLLECTIONS)
  @ApiHeader(KEY_HEADER)
  approve(
    @Param('id', uuid) id: string,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthUser,
    @Req() req: ReqLike,
    @Res() res: HttpRes,
  ) {
    const k = requireKey(key);
    return this.idempotency.run(k, `restructure-approve:${id}`, user.id, null, urlOf(req), () => this.restructuring.approve(id, user)).then((r) => send(res, r));
  }

  @Post('restructures/:id/book')
  @Roles(Role.APPROVER)
  @ApiHeader(KEY_HEADER)
  book(
    @Param('id', uuid) id: string,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthUser,
    @Req() req: ReqLike,
    @Res() res: HttpRes,
  ) {
    const k = requireKey(key);
    return this.idempotency.run(k, `restructure-book:${id}`, user.id, null, urlOf(req), () => this.restructuring.book(id, user)).then((r) => send(res, r));
  }

  @Post('restructures/:id/reject')
  @Roles(Role.APPROVER)
  reject(@Param('id', uuid) id: string, @Body() body: unknown, @CurrentUser() user: AuthUser) {
    return this.restructuring.reject(id, user, parseReject(body));
  }
}

/** Stands in for the borrower app: open to every signed-in staff member, like the other simulators (design D7). */
@ApiTags('simulators')
@ApiBearerAuth()
@Controller('simulators/borrower')
export class BorrowerSimulatorController {
  constructor(private readonly restructuring: RestructuringService) {}

  @Post('restructure-requests')
  request(@Body() body: unknown, @CurrentUser() user: AuthUser) {
    const b = (body ?? {}) as { loanAccountId?: unknown; reason?: unknown };
    if (typeof b.loanAccountId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(b.loanAccountId)) {
      throw new BadRequestException('loanAccountId must be a loan account id');
    }
    return this.restructuring.simulateBorrowerRequest(b.loanAccountId, user, parseReason(b.reason));
  }
}
