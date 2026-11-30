import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProblemDetailsFilter, RolesGuard } from '@wb-lending/core';
import {
  AdminModule, ApplicationModule, AuthModule, BookingModule, CollectionsModule, ComplianceModule, ConfigurationModule, DecisioningModule, DocumentsModule, ENTITIES, InformationRequestModule,
  IntakeModule, JwtAuthGuard, MIGRATIONS, ModuleGuard, PortalModule, ReviewModule, ScreeningModule,
} from '@wb-lending/base';
import { databaseUrl } from './config';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      useFactory: () => ({
        type: 'postgres',
        url: databaseUrl(),
        entities: ENTITIES,
        migrations: MIGRATIONS,
        synchronize: false,
      }),
    }),
    AuthModule,
    ApplicationModule,
    DecisioningModule,
    ReviewModule,
    BookingModule,
    DocumentsModule,
    InformationRequestModule,
    CollectionsModule,
    AdminModule,
    IntakeModule,
    ScreeningModule,
    ComplianceModule,
    PortalModule,
    ConfigurationModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    // After authentication, before RolesGuard: a disabled module is 404 for every role (tenant-settings design decision 2).
    { provide: APP_GUARD, useClass: ModuleGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_FILTER, useClass: ProblemDetailsFilter },
  ],
})
export class AppModule {}
