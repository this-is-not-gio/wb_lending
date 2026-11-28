import { Module } from '@nestjs/common';
import { CatalogController } from '../catalog/catalog.controller';
import { DecisioningModule } from '../decisioning/decisioning.module';
import { ApplicationController } from './application.controller';
import { ApplicationService } from './application.service';

@Module({
  imports: [DecisioningModule],
  controllers: [ApplicationController, CatalogController],
  providers: [ApplicationService],
  exports: [ApplicationService],
})
export class ApplicationModule {}
