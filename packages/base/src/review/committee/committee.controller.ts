import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser, Role, Roles } from '@wb-lending/core';
import { CommitteeVoteDto, RouteToCommitteeDto } from './committee.dto';
import { CommitteeService } from './committee.service';

const uuid = new ParseUUIDPipe({ errorHttpStatusCode: 404 });

/** Credit committee. Role, membership, maker-checker and quorum are enforced in the service, not here (ADR-0001 R3). */
@ApiTags('committee')
@ApiBearerAuth()
@Controller()
export class CommitteeController {
  constructor(private readonly committee: CommitteeService) {}

  @Post('applications/:id/committee')
  @HttpCode(200)
  @Roles(Role.APPROVER)
  route(@Param('id', uuid) id: string, @Body() dto: RouteToCommitteeDto, @CurrentUser() user: AuthUser) {
    return this.committee.route(id, dto, user);
  }

  @Post('applications/:id/committee/votes')
  @HttpCode(200)
  @Roles(Role.APPROVER)
  vote(@Param('id', uuid) id: string, @Body() dto: CommitteeVoteDto, @CurrentUser() user: AuthUser) {
    return this.committee.vote(id, dto, user);
  }

  @Get('committee')
  @Roles(Role.APPROVER)
  agenda(@CurrentUser() user: AuthUser) {
    return this.committee.agenda(user);
  }
}
