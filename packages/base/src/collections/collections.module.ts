import { Module, OnModuleInit } from '@nestjs/common';
import { AdminCoreModule } from '../admin/admin-core.module';
import { IntegrationRegistry } from '../admin/integration-registry';
import { BusinessClock, CLOCK_REAL } from './business-clock';
import { CLOCK_INVALID, CLOCK_KEY, ClockController, CollectionsController } from './collections.controller';
import { BookingModule } from '../booking/booking.module';
import { CollectionsService } from './collections.service';
import { BorrowerSimulatorController, RestructuringController } from './restructuring.controller';
import { RestructuringService } from './restructuring.service';
import { WriteOffController } from './write-off.controller';
import { WriteOffService } from './write-off.service';

/** Collections (PRD flow F7): delinquency queue, summary, the business clock, promises, restructuring and write-off. */
@Module({
  imports: [BookingModule, AdminCoreModule],
  controllers: [CollectionsController, ClockController, RestructuringController, BorrowerSimulatorController, WriteOffController],
  providers: [CollectionsService, RestructuringService, WriteOffService, BusinessClock],
  exports: [BusinessClock, CollectionsService, RestructuringService, WriteOffService],
})
export class CollectionsModule implements OnModuleInit {
  constructor(private readonly registry: IntegrationRegistry, private readonly clock: BusinessClock) {}

  /** Fifth console descriptor (integrations-console 7.1). Mode is the override ISO string, or `REAL`. */
  onModuleInit(): void {
    this.registry.register({
      key: CLOCK_KEY, category: 'Time', label: 'Simulated business clock', order: 5,
      fallback: 'Use real time',
      banner: 'Business clock overridden. Collections days past due follow the simulated date.',
      modesAllowed: [CLOCK_REAL], normalMode: CLOCK_REAL, invalidMessage: CLOCK_INVALID,
      accepts: (m) => m === CLOCK_REAL || BusinessClock.isValid(m),
      getMode: () => this.clock.mode(),
      setMode: (m) => this.clock.set(m === CLOCK_REAL ? null : m),
    });
  }
}
