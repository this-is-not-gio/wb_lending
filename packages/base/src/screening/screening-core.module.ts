import { Module } from '@nestjs/common';
import { getDataSourceToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AdminCoreModule } from '../admin/admin-core.module';
import { Applicant } from '../catalog/applicant.entity';
import { CircuitBreaker } from './circuit-breaker';
import { SCREENING_BREAKER, ScreeningService } from './screening.service';
import { AML_SCREENING, ScreeningSimulator } from './screening.simulator';

/** Simulated AML screening and the resilient service around it. No controllers, so any module may import it. */
@Module({
  imports: [AdminCoreModule],
  providers: [
    {
      provide: ScreeningSimulator,
      inject: [getDataSourceToken()],
      useFactory: (ds: DataSource) =>
        new ScreeningSimulator(async (id) => (await ds.getRepository(Applicant).findOneByOrFail({ id })).sanctionsMatch),
    },
    // Tests swap this token to inject failures; the switch endpoint always drives the simulator.
    { provide: AML_SCREENING, useExisting: ScreeningSimulator },
    { provide: SCREENING_BREAKER, useFactory: () => new CircuitBreaker() },
    ScreeningService,
  ],
  exports: [ScreeningSimulator, ScreeningService],
})
export class ScreeningCoreModule {}
