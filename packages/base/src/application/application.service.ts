import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AuthUser, UnprocessableProblem, formatCentavos } from '@wb-lending/core';
import { Applicant } from '../catalog/applicant.entity';
import { Product } from '../catalog/product.entity';
import { Application, ApplicationStatus } from './application.entity';
import { ActivityHistory } from './activity-history.entity';
import { CreateApplicationDto, ListApplicationsQuery } from './application.dto';
import { recordHistory } from './transition';


export interface ApplicationView {
  id: string;
  reference: string;
  status: string;
  amount: number;
  tenorMonths: number;
  purpose: string;
  createdById: string;
  createdAt: Date;
  applicant: { id: string; fullName: string };
  product: { id: string; code: string; name: string };
}

@Injectable()
export class ApplicationService {
  constructor(@InjectDataSource() private readonly ds: DataSource) {}

  async create(dto: CreateApplicationDto, actor: AuthUser): Promise<ApplicationView> {
    const [applicant, product] = await Promise.all([
      this.ds.getRepository(Applicant).findOneBy({ id: dto.applicantId }),
      this.ds.getRepository(Product).findOneBy({ id: dto.productId }),
    ]);
    const missing: string[] = [];
    if (!applicant) missing.push('applicantId does not match a known applicant');
    if (!product) missing.push('productId does not match a known product');
    if (!applicant || !product) throw new UnprocessableProblem('Unknown applicant or product.', missing);

    const errors: string[] = [];
    if (dto.amount < product.minAmountCentavos || dto.amount > product.maxAmountCentavos) {
      errors.push(
        `amount must be between ${product.minAmountCentavos} and ${product.maxAmountCentavos} centavos ` +
          `(${formatCentavos(product.minAmountCentavos)} to ${formatCentavos(product.maxAmountCentavos)})`,
      );
    }
    if (dto.tenorMonths < product.minTenorMonths || dto.tenorMonths > product.maxTenorMonths) {
      errors.push(`tenorMonths must be between ${product.minTenorMonths} and ${product.maxTenorMonths}`);
    }
    if (errors.length) {
      throw new UnprocessableProblem(`Application is outside product ${product.code} limits.`, errors);
    }

    const id = await this.ds.transaction(async (m) => {
      const saved = await m.save(
        m.create(Application, {
          applicantId: applicant.id,
          productId: product.id,
          amountCentavos: dto.amount,
          tenorMonths: dto.tenorMonths,
          purpose: dto.purpose.trim(),
          status: ApplicationStatus.SUBMITTED,
          createdById: actor.id,
        }),
      );
      await recordHistory(m, saved.id, null, ApplicationStatus.SUBMITTED, actor, 'Application submitted');
      return saved.id;
    });
    return (await this.get(id)).application;
  }

  async list(query: ListApplicationsQuery = {}): Promise<ApplicationView[]> {
    const qb = this.ds
      .getRepository(Application)
      .createQueryBuilder('a')
      .innerJoinAndSelect('a.applicant', 'applicant')
      .innerJoinAndSelect('a.product', 'product')
      .orderBy('a.createdAt', 'DESC')
      .addOrderBy('a.reference', 'DESC');
    if (query.status) qb.andWhere('a.status = :status', { status: query.status });
    if (query.q) {
      // q is a literal substring: escape LIKE metacharacters (backslash first).
      const like = `%${query.q.replace(/[\\%_]/g, '\\$&')}%`;
      qb.andWhere('(applicant.fullName ILIKE :like OR a.reference ILIKE :like)', { like });
    }
    if (query.limit) qb.limit(query.limit);
    return (await qb.getMany()).map(toView);
  }

  async get(id: string) {
    const app = await this.ds.getRepository(Application).findOne({
      where: { id },
      relations: { applicant: true, product: true },
    });
    if (!app) throw new NotFoundException(`Application ${id} was not found.`);
    const history = await this.ds.getRepository(ActivityHistory).find({
      where: { applicationId: id },
      order: { id: 'ASC' },
    });
    return {
      application: toView(app),
      applicant: app.applicant!,
      product: app.product!,
      history: history.map((h) => ({
        actorId: h.actorId,
        actorName: h.actorName,
        actorRole: h.actorRole,
        action: h.action,
        fromStatus: h.fromStatus,
        toStatus: h.toStatus,
        createdAt: h.createdAt,
      })),
    };
  }
}

function toView(a: Application): ApplicationView {
  return {
    id: a.id,
    reference: a.reference,
    status: a.status,
    amount: a.amountCentavos,
    tenorMonths: a.tenorMonths,
    purpose: a.purpose,
    createdById: a.createdById,
    createdAt: a.createdAt,
    applicant: { id: a.applicant!.id, fullName: a.applicant!.fullName },
    product: { id: a.product!.id, code: a.product!.code, name: a.product!.name },
  };
}
