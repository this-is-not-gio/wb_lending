import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role, Roles } from '@wb-lending/core';
import { BookingService } from './booking.service';

/** Booking workspace lists. Roles are enforced here, not in the UI (booking-workspace design D4). */
@ApiTags('booking')
@ApiBearerAuth()
@Controller('booking')
export class BookingWorkspaceController {
  constructor(private readonly booking: BookingService) {}

  @Get('workspace')
  @Roles(Role.LOAN_OPS, Role.LOAN_OPS_SUPERVISOR)
  workspace() {
    return this.booking.workspace();
  }
}
