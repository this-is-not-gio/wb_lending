import { Module } from '@nestjs/common';
import { BookingModule } from '../booking/booking.module';
import { BusinessClock } from './business-clock';
import { ClockController, CollectionsController } from './collections.controller';
import { CollectionsService } from './collections.service';
import { BorrowerSimulatorController, RestructuringController } from './restructuring.controller';
import { RestructuringService } from './restructuring.service';

/** Collections (PRD flow F7): delinquency queue, summary, the business clock, promises and restructuring. */
@Module({
  imports: [BookingModule],
  controllers: [CollectionsController, ClockController, RestructuringController, BorrowerSimulatorController],
  providers: [CollectionsService, RestructuringService, BusinessClock],
  exports: [BusinessClock, CollectionsService, RestructuringService],
})
export class CollectionsModule {}
