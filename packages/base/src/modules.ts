// ApplicationModule lives in its own file so feature modules can import it without a cycle through this barrel.
export { ApplicationModule } from './application/application.module';
export { DecisioningModule } from './decisioning/decisioning.module';
export { ReviewModule } from './review/review.module';
export { BookingModule } from './booking/booking.module';
export { DocumentsModule } from './documents/documents.module';
export { InformationRequestModule } from './information-request/information-request.module';
export { CollectionsModule } from './collections/collections.module';
export { IntakeModule } from './intake/intake.module';
export { ScreeningModule } from './screening/screening.module';
export { ComplianceModule } from './compliance/compliance.module';
export { PortalModule } from './portal/portal.module';
