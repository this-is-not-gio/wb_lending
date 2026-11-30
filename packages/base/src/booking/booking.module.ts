import { Module } from '@nestjs/common';
import { AdminCoreModule } from '../admin/admin-core.module';
import { ScreeningCoreModule } from '../screening/screening-core.module';
import { ApplicationModule } from '../application/application.module';
import { BookingController, SimulatorController } from './booking.controller';
import { BookingWorkspaceController } from './booking-workspace.controller';
import { BookingService } from './booking.service';
import { IdempotencyService } from './idempotency.service';
import { CORE_BANKING, CoreBankingSimulator, DISBURSEMENT, DisbursementSimulator } from './simulators/simulators';

/** Booking: maker-checker, idempotency, simulated core banking and disbursement, safe retry. */
@Module({
  imports: [ApplicationModule, AdminCoreModule, ScreeningCoreModule],
  controllers: [BookingController, BookingWorkspaceController, SimulatorController],
  providers: [
    BookingService,
    IdempotencyService,
    CoreBankingSimulator,
    DisbursementSimulator,
    // Tests swap these tokens to inject failures; the switch endpoints always drive the simulators.
    { provide: CORE_BANKING, useExisting: CoreBankingSimulator },
    { provide: DISBURSEMENT, useExisting: DisbursementSimulator },
  ],
  // Collections books restructures through the same core banking simulator and idempotency store.
  exports: [IdempotencyService, CORE_BANKING, CoreBankingSimulator, DisbursementSimulator],
})
export class BookingModule {}
