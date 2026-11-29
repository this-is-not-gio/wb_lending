import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser, Role, Roles } from '@wb-lending/core';
import { ListStaffQuery, ReassignDto, SendInformationRequestDto, WithdrawDto } from './information-request.dto';
import { InformationRequestService } from './information-request.service';

const uuid = new ParseUUIDPipe({ errorHttpStatusCode: 404 });

/** Loan officers only. The role is checked here; every status and input rule is enforced in the service. */
@ApiTags('information-request')
@ApiBearerAuth()
@Controller('applications/:id')
export class InformationRequestController {
  constructor(private readonly service: InformationRequestService) {}

  @Post('information-requests')
  @Roles(Role.LOAN_OFFICER)
  send(@Param('id', uuid) id: string, @Body() dto: SendInformationRequestDto, @CurrentUser() user: AuthUser) {
    return this.service.send(id, dto, user);
  }

  @Post('information-requests/current/complete')
  @HttpCode(200)
  @Roles(Role.LOAN_OFFICER)
  complete(@Param('id', uuid) id: string, @CurrentUser() user: AuthUser) {
    return this.service.complete(id, user);
  }

  @Post('withdraw')
  @HttpCode(200)
  @Roles(Role.LOAN_OFFICER)
  withdraw(@Param('id', uuid) id: string, @Body() dto: WithdrawDto, @CurrentUser() user: AuthUser) {
    return this.service.withdraw(id, dto, user);
  }

  @Post('reassign')
  @HttpCode(200)
  @Roles(Role.LOAN_OFFICER)
  reassign(@Param('id', uuid) id: string, @Body() dto: ReassignDto, @CurrentUser() user: AuthUser) {
    return this.service.reassign(id, dto, user);
  }
}

/** The picker for Reassign. There was no staff listing before this change. */
@ApiTags('staff')
@ApiBearerAuth()
@Controller('staff')
export class StaffController {
  constructor(private readonly service: InformationRequestService) {}

  @Get()
  @Roles(Role.LOAN_OFFICER)
  list(@Query() _query: ListStaffQuery) {
    return this.service.loanOfficers();
  }
}
