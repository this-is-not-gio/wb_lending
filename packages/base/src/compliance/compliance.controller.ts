import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role, Roles } from '@wb-lending/core';
import { ComplianceService } from './compliance.service';

/** Read-only by design: the PRD defines no Compliance disposition on an escalation. */
@ApiTags('compliance')
@ApiBearerAuth()
@Controller('compliance')
export class ComplianceController {
  constructor(private readonly service: ComplianceService) {}

  @Get('aml-escalations')
  @Roles(Role.COMPLIANCE)
  list() {
    return this.service.listAmlEscalations();
  }
}
