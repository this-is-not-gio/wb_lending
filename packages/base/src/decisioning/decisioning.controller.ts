import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsIn } from 'class-validator';
import { BUREAU_MODES, BureauMode } from '@wb-lending/contracts';
import { AuthUser, CurrentUser, Role, Roles } from '@wb-lending/core';
import { AdminService } from '../admin/admin.service';
import { DecisioningService } from './decisioning.service';

export class SetBureauModeDto {
  @ApiProperty({ enum: BUREAU_MODES })
  @IsIn(BUREAU_MODES)
  mode: BureauMode;
}

@ApiTags('decisioning')
@ApiBearerAuth()
@Controller()
export class DecisioningController {
  constructor(private readonly decisioning: DecisioningService, private readonly admin: AdminService) {}

  /** Run (or safely re-run) the automated decision. 201 when a record was created, 200 when it already existed. */
  @Post('applications/:id/decision')
  @Roles(Role.LOAN_OFFICER)
  async retry(
    @Param('id', new ParseUUIDPipe({ errorHttpStatusCode: 404 })) id: string,
    @Res({ passthrough: true }) res: { status(code: number): unknown },
  ) {
    const { record, created } = await this.decisioning.decide(id);
    res.status(created ? 201 : 200);
    return record;
  }

  /** Demo tool, tenant administrator only; audited (design decision 7). */
  @Roles(Role.TENANT_ADMIN)
  @Get('simulators/credit-bureau')
  getBureau() {
    return this.admin.getMode('credit-bureau');
  }

  @Roles(Role.TENANT_ADMIN)
  @Put('simulators/credit-bureau')
  setBureau(@Body() dto: SetBureauModeDto, @CurrentUser() user: AuthUser) {
    return this.admin.setMode('credit-bureau', dto.mode, user);
  }
}
