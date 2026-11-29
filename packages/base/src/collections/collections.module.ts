import { Module } from '@nestjs/common';
import { BusinessClock } from './business-clock';
import { ClockController, CollectionsController } from './collections.controller';
import { CollectionsService } from './collections.service';

/** Collections (PRD flow F7): delinquency queue, summary and the business clock. */
@Module({
  controllers: [CollectionsController, ClockController],
  providers: [CollectionsService, BusinessClock],
  exports: [BusinessClock, CollectionsService],
})
export class CollectionsModule {}
