import { Staff } from './staff/staff.entity';
import { Product } from './catalog/product.entity';
import { Applicant } from './catalog/applicant.entity';
import { Application } from './application/application.entity';
import { ActivityHistory } from './application/activity-history.entity';
import { Foundation1764300000000 } from './migrations/1764300000000-Foundation';

export { Staff, Product, Applicant, Application, ActivityHistory };
export * from './application/application.entity';
export * from './application/transition';
export * from './application/application.service';
export * from './application/application.dto';
export * from './auth/auth';
export * from './modules';
export * from './seed/seed';

/** Later changes append their entities and migrations here. */
export const ENTITIES = [Staff, Product, Applicant, Application, ActivityHistory];
export const MIGRATIONS = [Foundation1764300000000];
