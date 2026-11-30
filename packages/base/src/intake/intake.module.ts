import { Module } from '@nestjs/common';
import { ApplicationModule } from '../application/application.module';
import { IntakeController } from './intake.controller';
import { IntakeService } from './intake.service';

@Module({ imports: [ApplicationModule], controllers: [IntakeController], providers: [IntakeService] })
export class IntakeModule {}
