import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AuthUser } from '@wb-lending/core';
import { Application } from '../application/application.entity';

/** The one place that decides whether a borrower may touch an application (design D2). 404, never 403: no existence leak. */
@Injectable()
export class PortalAccessService {
  constructor(@InjectDataSource() private readonly ds: DataSource) {}

  async loadOwned(applicationId: string, user: AuthUser): Promise<Application> {
    const app = await this.ds.getRepository(Application).findOne({ where: { id: applicationId, applicantId: user.id } });
    if (!app) throw new NotFoundException(`Application ${applicationId} was not found.`);
    return app;
  }
}
