import { Module, OnModuleInit } from '@nestjs/common';
import { SERVICE_MODES, BUREAU_MODES } from '@wb-lending/contracts';
import { BookingModule } from '../booking/booking.module';
import { CoreBankingSimulator, DisbursementSimulator } from '../booking/simulators/simulators';
import { BureauSimulator } from '../decisioning/bureau.simulator';
import { DecisioningModule } from '../decisioning/decisioning.module';
import { AdminController } from './admin.controller';
import { AdminCoreModule } from './admin-core.module';
import { IntegrationRegistry } from './integration-registry';
import { TenantService } from './tenant.service';

/** Admin console API and the three simulated adapters it can switch. */
@Module({
  imports: [AdminCoreModule, DecisioningModule, BookingModule],
  controllers: [AdminController],
  providers: [TenantService],
})
export class AdminModule implements OnModuleInit {
  constructor(
    private readonly registry: IntegrationRegistry,
    private readonly bureau: BureauSimulator,
    private readonly core: CoreBankingSimulator,
    private readonly payout: DisbursementSimulator,
  ) {}

  onModuleInit(): void {
    this.registry.register({
      key: 'credit-bureau', category: 'Credit bureau', label: 'Simulated bureau', order: 1,
      fallback: 'Route to manual review',
      banner: 'Credit bureau unavailable. New applications are routed to manual review instead of being declined.',
      modesAllowed: BUREAU_MODES, getMode: () => this.bureau.getMode(), setMode: (m) => this.bureau.setMode(m as never),
    });
    this.registry.register({
      key: 'core-banking', category: 'Core banking', label: 'Simulated core', order: 2,
      fallback: 'Queue and retry (idempotent)',
      banner: 'Core banking unavailable. Booking confirmations fail as retryable and can be retried with the same key once restored.',
      modesAllowed: SERVICE_MODES, getMode: () => this.core.getMode(), setMode: (m) => this.core.setMode(m as never),
    });
    this.registry.register({
      key: 'disbursement', category: 'Disbursement', label: 'Simulated payout rail', order: 3,
      fallback: 'Queue and retry (idempotent)',
      banner: 'Disbursement unavailable. Booking confirmations fail as retryable and can be retried with the same key once restored.',
      modesAllowed: SERVICE_MODES, getMode: () => this.payout.getMode(), setMode: (m) => this.payout.setMode(m as never),
    });
  }
}
