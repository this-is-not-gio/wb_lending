import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser, Role, Roles } from '@wb-lending/core';
import { CreateApplicationDto, ListApplicationsQuery, SaveDraftDto } from './application.dto';
import { ApplicationService } from './application.service';

@ApiTags('applications')
@ApiBearerAuth()
@Controller('applications')
export class ApplicationController {
  constructor(private readonly service: ApplicationService) {}

  @Post()
  @Roles(Role.LOAN_OFFICER)
  create(@Body() dto: CreateApplicationDto, @CurrentUser() user: AuthUser) {
    return this.service.create(dto, user);
  }

  // Draft routes are declared before ':id' so 'drafts' is never read as an id.
  @Post('drafts')
  @Roles(Role.LOAN_OFFICER)
  saveDraft(@Body() dto: SaveDraftDto, @CurrentUser() user: AuthUser) {
    return this.service.saveDraft(dto, user);
  }

  @Get('drafts')
  @Roles(Role.LOAN_OFFICER)
  listDrafts(@CurrentUser() user: AuthUser) {
    return this.service.listDrafts(user);
  }

  @Get('drafts/:id')
  @Roles(Role.LOAN_OFFICER)
  getDraft(@Param('id', new ParseUUIDPipe({ errorHttpStatusCode: 404 })) id: string, @CurrentUser() user: AuthUser) {
    return this.service.getDraft(id, user);
  }

  @Put('drafts/:id')
  @Roles(Role.LOAN_OFFICER)
  replaceDraft(
    @Param('id', new ParseUUIDPipe({ errorHttpStatusCode: 404 })) id: string,
    @Body() dto: SaveDraftDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.saveDraft(dto, user, id);
  }

  @Post('drafts/:id/submit')
  @Roles(Role.LOAN_OFFICER)
  submitDraft(
    @Param('id', new ParseUUIDPipe({ errorHttpStatusCode: 404 })) id: string,
    @Body() dto: CreateApplicationDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.create(dto, user, undefined, id);
  }

  /** Visible to all four staff roles. */
  @Get()
  list(@Query() query: ListApplicationsQuery) {
    return this.service.list(query);
  }

  @Get(':id')
  get(@Param('id', new ParseUUIDPipe({ errorHttpStatusCode: 404 })) id: string, @CurrentUser() user: AuthUser) {
    return this.service.get(id, user);
  }
}
