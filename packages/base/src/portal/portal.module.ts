import { Module } from '@nestjs/common';
import { AdminCoreModule } from '../admin/admin-core.module';
import { ApplicationModule } from '../application/application.module';
import { BookingModule } from '../booking/booking.module';
import { DocumentsModule } from '../documents/documents.module';
import { ESIGN, ESignSimulator } from './esign.simulator';
import { OfferService } from './offer.service';
import { ESignSimulatorController, PortalAuthController, PortalController, StaffOfferController } from './portal.controller';
import { PortalAccessService } from './portal-access.service';
import { PortalService } from './portal.service';

/** Borrower self-service, offer acceptance and e-signing, plus the simulated e-sign service. */
@Module({
  imports: [ApplicationModule, AdminCoreModule, BookingModule, DocumentsModule],
  controllers: [PortalAuthController, PortalController, StaffOfferController, ESignSimulatorController],
  providers: [
    PortalAccessService,
    PortalService,
    OfferService,
    ESignSimulator,
    // Tests swap this token to inject failures; the switch endpoint always drives the simulator.
    { provide: ESIGN, useExisting: ESignSimulator },
  ],
  exports: [ESignSimulator],
})
export class PortalModule {}
