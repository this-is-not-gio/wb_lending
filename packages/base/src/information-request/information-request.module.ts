import { Module } from '@nestjs/common';
import { ApplicationModule } from '../application/application.module';
import { InformationRequestController, StaffController } from './information-request.controller';
import { InformationRequestService } from './information-request.service';

/** Information requests on referred cases: send, borrower complied, withdraw and reassign. */
@Module({
  imports: [ApplicationModule],
  controllers: [InformationRequestController, StaffController],
  providers: [InformationRequestService],
})
export class InformationRequestModule {}
