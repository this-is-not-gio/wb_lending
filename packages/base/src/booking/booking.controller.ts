import { BadRequestException, Body, Controller, Get, Headers, Param, ParseUUIDPipe, Post, Put, Req, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser, Role, Roles, UnprocessableProblem } from '@wb-lending/core';
import { CheckBookingDto, SetServiceModeDto } from './booking.dto';
import { BookingService } from './booking.service';
import { IdempotencyService, IdempotentResult } from './idempotency.service';
import { CoreBankingSimulator, DisbursementSimulator, isServiceMode } from './simulators/simulators';

const uuid = new ParseUUIDPipe({ errorHttpStatusCode: 404 });
export const KEY_HEADER = { name: 'Idempotency-Key', required: true, description: 'Unique per user action; a repeat returns the original response.' };

export interface Res {
  status(code: number): Res;
  type(t: string): Res;
  send(body: unknown): unknown;
}

export function send(res: Res, r: IdempotentResult) {
  return res
    .status(r.status)
    .type(r.status >= 400 ? 'application/problem+json' : 'application/json')
    .send(r.body);
}

export function requireKey(key: string | undefined): string {
  const k = key?.trim();
  if (!k || k.length > 200) throw new BadRequestException('An Idempotency-Key header (1-200 characters) is required.');
  return k;
}

@ApiTags('booking')
@ApiBearerAuth()
@Controller('applications/:id/booking')
export class BookingController {
  constructor(private readonly booking: BookingService, private readonly idempotency: IdempotencyService) {}

  @Post()
  @Roles(Role.LOAN_OPS)
  @ApiHeader(KEY_HEADER)
  prepare(
    @Param('id', uuid) id: string,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthUser,
    @Req() req: { originalUrl?: string; url?: string },
    @Res() res: Res,
  ) {
    const k = requireKey(key);
    return this.idempotency
      .run(k, `prepare:${id}`, user.id, null, req.originalUrl ?? req.url ?? '', () => this.booking.prepare(id, user))
      .then((r) => send(res, r));
  }

  /** Maker-checker is enforced in the service, not here (ADR-0001 R3). */
  @Post('check')
  @Roles(Role.LOAN_OPS_SUPERVISOR)
  @ApiHeader(KEY_HEADER)
  check(
    @Param('id', uuid) id: string,
    @Body() dto: CheckBookingDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthUser,
    @Req() req: { originalUrl?: string; url?: string },
    @Res() res: Res,
  ) {
    const k = requireKey(key);
    return this.idempotency
      .run(k, `check:${id}`, user.id, { action: dto.action, note: dto.note?.trim() || null }, req.originalUrl ?? req.url ?? '', () =>
        this.booking.check(id, dto, user),
      )
      .then((r) => send(res, r));
  }
}

function setMode(sim: CoreBankingSimulator | DisbursementSimulator, dto: SetServiceModeDto) {
  if (!isServiceMode(dto.mode)) {
    throw new UnprocessableProblem('Unknown simulator mode.', [`mode must be one of NORMAL, OUTAGE, TIMEOUT; got ${dto.mode}`]);
  }
  sim.setMode(dto.mode);
  return { mode: sim.getMode() };
}

/** Demo tools: open to every signed-in staff member, like the bureau switch (design D8). */
@ApiTags('simulators')
@ApiBearerAuth()
@Controller('simulators')
export class SimulatorController {
  constructor(private readonly core: CoreBankingSimulator, private readonly payout: DisbursementSimulator) {}

  @Get('core-banking')
  getCore() {
    return { mode: this.core.getMode() };
  }

  @Put('core-banking')
  setCore(@Body() dto: SetServiceModeDto) {
    return setMode(this.core, dto);
  }

  @Get('disbursement')
  getDisbursement() {
    return { mode: this.payout.getMode() };
  }

  @Put('disbursement')
  setDisbursement(@Body() dto: SetServiceModeDto) {
    return setMode(this.payout, dto);
  }
}
