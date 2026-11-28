import { Staff } from './staff/staff.entity';
import { Product } from './catalog/product.entity';
import { Applicant } from './catalog/applicant.entity';
import { Application } from './application/application.entity';
import { ActivityHistory } from './application/activity-history.entity';
import { DecisionRecord } from './decisioning/decision-record.entity';
import { Foundation1764300000000 } from './migrations/1764300000000-Foundation';
import { Decisioning1764400000000 } from './migrations/1764400000000-Decisioning';

export { Staff, Product, Applicant, Application, ActivityHistory, DecisionRecord };
export * from './decisioning/decisioning.service';
export * from './decisioning/bureau.simulator';
export * from './decisioning/decision-record.entity';
export * from './decisioning/engine/decide';
export * from './decisioning/engine/types';
export * from './application/application.entity';
export * from './application/transition';
export * from './application/application.service';
export * from './application/application.dto';
export * from './auth/auth';
export * from './modules';
export * from './seed/seed';

/** Later changes append their entities and migrations here. */
export const ENTITIES = [Staff, Product, Applicant, Application, ActivityHistory, DecisionRecord];
export const MIGRATIONS = [Foundation1764300000000, Decisioning1764400000000];
