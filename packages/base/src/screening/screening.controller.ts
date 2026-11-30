import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiTags } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsString, Length } from 'class-validator';
import { SERVICE_MODES, ServiceMode } from '@wb-lending/contracts';
import { AuthUser, CurrentUser, Role, Roles } from '@wb-lending/core';
import { AdminService } from '../admin/admin.service';
import { ScreeningReviewService } from './screening-review.service';

export class SetScreeningModeDto {
  @ApiProperty({ enum: SERVICE_MODES })
  @IsIn(SERVICE_MODES)
  mode: ServiceMode;
}

export class ManualClearanceDto {
  @ApiProperty({ minLength: 10, maxLength: 500, description: 'What was checked by hand and against which list' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(10, 500)
  note: string;
}

@ApiTags('aml-screening')
@ApiBearerAuth()
@Controller()
export class ScreeningController {
  constructor(private readonly admin: AdminService, private readonly review: ScreeningReviewService) {}

  /** Demo tool, tenant administrator only; audited (design decision 7). */
  @Roles(Role.TENANT_ADMIN)
  @Get('simulators/aml-screening')
  getMode() {
    return this.admin.getMode('aml-screening');
  }

  @Roles(Role.TENANT_ADMIN)
  @Put('simulators/aml-screening')
  setMode(@Body() dto: SetScreeningModeDto, @CurrentUser() user: AuthUser) {
    return this.admin.setMode('aml-screening', dto.mode, user);
  }

  /** Screening checks and hold state of a case. Visible to all case staff. */
  @Get('applications/:id/screening')
  checks(@Param('id', new ParseUUIDPipe({ errorHttpStatusCode: 404 })) id: string) {
    return this.review.checks(id);
  }

  /** Re-run AML screening on a held case (design 10). */
  @Roles(Role.LOAN_OFFICER, Role.APPROVER)
  @Post('applications/:id/screening')
  rescreen(@Param('id', new ParseUUIDPipe({ errorHttpStatusCode: 404 })) id: string, @CurrentUser() user: AuthUser) {
    return this.review.rescreen(id, user);
  }

  /** Record a manual AML clearance while screening is unavailable (design 10). */
  @Roles(Role.LOAN_OFFICER, Role.APPROVER)
  @Post('applications/:id/screening/manual-clearance')
  manualClearance(
    @Param('id', new ParseUUIDPipe({ errorHttpStatusCode: 404 })) id: string,
    @Body() dto: ManualClearanceDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.review.manualClearance(id, dto.note, user);
  }
}
