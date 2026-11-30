import { Module, OnModuleInit } from '@nestjs/common';
import { SERVICE_MODES, BUREAU_MODES } from '@wb-lending/contracts';
import { BookingModule } from '../booking/booking.module';
import { ESignSimulator } from '../portal/esign.simulator';
import { PortalModule } from '../portal/portal.module';
import { CoreBankingSimulator, DisbursementSimulator } from '../booking/simulators/simulators';
import { BureauSimulator } from '../decisioning/bureau.simulator';
import { DecisioningModule } from '../decisioning/decisioning.module';
import { AdminController, IntegrationStatusController } from './admin.controller';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { ScreeningCoreModule } from '../screening/screening-core.module';
import { ScreeningService } from '../screening/screening.service';
import { ScreeningSimulator } from '../screening/screening.simulator';
import { AWAITING_SCREENING_SQL } from '../screening/screening-checks';
import { AdminCoreModule } from './admin-core.module';
import { IntegrationRegistry } from './integration-registry';
import { TenantService } from './tenant.service';

/** Admin console API and the three simulated adapters it can switch. */
@Module({
  imports: [AdminCoreModule, DecisioningModule, BookingModule, ScreeningCoreModule, PortalModule],
  controllers: [AdminController, IntegrationStatusController],
  providers: [TenantService],
})
export class AdminModule implements OnModuleInit {
  constructor(
    private readonly registry: IntegrationRegistry,
    private readonly bureau: BureauSimulator,
    private readonly core: CoreBankingSimulator,
    private readonly payout: DisbursementSimulator,
    private readonly screener: ScreeningSimulator,
    private readonly screening: ScreeningService,
    @InjectDataSource() private readonly ds: DataSource,
    private readonly esign: ESignSimulator,
  ) {}

  onModuleInit(): void {
    this.registry.register({
      key: 'credit-bureau', category: 'Credit bureau', label: 'Simulated bureau', order: 1,
      fallback: 'Route to manual review',
      banner: 'Credit bureau unavailable. New applications are routed to manual review instead of being declined.',
      modesAllowed: BUREAU_MODES, getMode: () => this.bureau.getMode(), setMode: (m) => this.bureau.setMode(m as never),
    });
    this.registry.register({
      key: 'aml-screening', category: 'KYC / AML', label: 'Simulated screening', order: 1.5,
      fallback: 'Route to manual review',
      banner: 'AML screening unavailable. New applications are routed to manual review and are never auto-approved.',
      modesAllowed: SERVICE_MODES,
      getMode: () => this.screener.getMode(),
      setMode: (m) => {
        this.screener.setMode(m as never);
        this.screening.resetBreaker();
      },
      stats: async () => {
        const [{ n }] = await this.ds.query(`SELECT count(*)::int AS n FROM application a WHERE ${AWAITING_SCREENING_SQL}`);
        return { awaitingCount: n };
      },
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
    this.registry.register({
      key: 'e-sign', category: 'E-signature', label: 'Simulated e-sign service', order: 4,
      fallback: 'Borrowers cannot sign; booking waits until restored',
      banner: 'E-signature unavailable. Borrowers cannot sign their agreements until it is restored.',
      modesAllowed: SERVICE_MODES, getMode: () => this.esign.getMode(), setMode: (m) => this.esign.setMode(m as never),
    });
  }
}
