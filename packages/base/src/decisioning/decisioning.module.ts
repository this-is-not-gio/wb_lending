import { Module } from '@nestjs/common';
import { getDataSourceToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AdminCoreModule } from '../admin/admin-core.module';
import { ScreeningCoreModule } from '../screening/screening-core.module';
import { Applicant } from '../catalog/applicant.entity';
import { BureauSimulator, CREDIT_BUREAU } from './bureau.simulator';
import { DecisioningController } from './decisioning.controller';
import { DecisioningService } from './decisioning.service';

/** Automated decisioning plus the simulated credit bureau. */
@Module({
  imports: [AdminCoreModule, ScreeningCoreModule],
  controllers: [DecisioningController],
  providers: [
    {
      provide: BureauSimulator,
      inject: [getDataSourceToken()],
      useFactory: (ds: DataSource) =>
        new BureauSimulator(async (id) => (await ds.getRepository(Applicant).findOneByOrFail({ id })).bureauFile),
    },
    // Tests swap this token to inject failures; the switch endpoint always drives the simulator.
    { provide: CREDIT_BUREAU, useExisting: BureauSimulator },
    DecisioningService,
  ],
  exports: [DecisioningService, BureauSimulator],
})
export class DecisioningModule {}
