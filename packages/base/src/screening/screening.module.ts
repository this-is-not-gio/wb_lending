import { Module } from '@nestjs/common';
import { AdminCoreModule } from '../admin/admin-core.module';
import { ScreeningCoreModule } from './screening-core.module';
import { ScreeningReviewService } from './screening-review.service';
import { ScreeningController } from './screening.controller';

/** AML screening API: the simulator switch and the reviewer actions on a held case. */
@Module({
  imports: [AdminCoreModule, ScreeningCoreModule],
  controllers: [ScreeningController],
  providers: [ScreeningReviewService],
})
export class ScreeningModule {}
