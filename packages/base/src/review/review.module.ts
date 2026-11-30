import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { ApplicationModule } from '../application/application.module';
import { DomainErrorFilter } from './domain-error.filter';
import { CommitteeController } from './committee/committee.controller';
import { CommitteeService } from './committee/committee.service';
import { ReviewController } from './review.controller';
import { ReviewService } from './review.service';

/** Referral review: officer recommendation, approver action, authority and maker-checker. */
@Module({
  imports: [ApplicationModule],
  controllers: [ReviewController, CommitteeController],
  providers: [ReviewService, CommitteeService, { provide: APP_FILTER, useClass: DomainErrorFilter }],
})
export class ReviewModule {}
