import { Module } from '@nestjs/common';
import { AdminService } from './admin.service';
import { CallRecorder } from './call-recorder';
import { IntegrationRegistry } from './integration-registry';

/** Registry, audit-backed switching and the call recorder. No dependency on the adapters, so any module may import it. */
@Module({
  providers: [IntegrationRegistry, CallRecorder, AdminService],
  exports: [IntegrationRegistry, CallRecorder, AdminService],
})
export class AdminCoreModule {}
