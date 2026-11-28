import { Module } from '@nestjs/common';
import { ApplicationController } from './application/application.controller';
import { ApplicationService } from './application/application.service';
import { CatalogController } from './catalog/catalog.controller';
import { DecisioningModule } from './decisioning/decisioning.module';

@Module({
  imports: [DecisioningModule],
  controllers: [ApplicationController, CatalogController],
  providers: [ApplicationService],
  exports: [ApplicationService],
})
export class ApplicationModule {}

export { DecisioningModule } from './decisioning/decisioning.module';
export { ReviewModule } from './review/review.module';
export { BookingModule } from './booking/booking.module';
