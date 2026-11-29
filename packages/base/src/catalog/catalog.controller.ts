import { randomUUID } from 'node:crypto';
import { BadRequestException, Body, Controller, Get, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { Role, Roles } from '@wb-lending/core';
import { CreateApplicantDto } from './applicant.dto';
import { Applicant } from './applicant.entity';
import { Product } from './product.entity';

@ApiTags('catalog')
@ApiBearerAuth()
@Controller()
export class CatalogController {
  constructor(@InjectDataSource() private readonly ds: DataSource) {}

  @Get('products')
  products() {
    return this.ds.getRepository(Product).find({ order: { code: 'ASC' } });
  }

  @Get('applicants')
  applicants() {
    // The picker prefills the customer card. Never expose sanctions, default, bureau or verified-income data here.
    return this.ds.getRepository(Applicant).find({
      select: {
        id: true,
        fullName: true,
        dateOfBirth: true,
        employer: true,
        declaredMonthlyIncomeCentavos: true,
        monthlyObligationsCentavos: true,
        yearsAsCustomer: true,
      },
      order: { fullName: 'ASC' },
    });
  }

  /**
   * Registers a walk-in customer. Nothing is known about them yet, so: verified income equals declared
   * (no mismatch trigger), 0 years as customer, no bureau file (thin-file referral), no flags.
   */
  @Post('applicants')
  @Roles(Role.LOAN_OFFICER)
  async createApplicant(@Body() dto: CreateApplicantDto) {
    const name = dto.fullName.trim();
    if (!name) throw new BadRequestException('fullName must not be blank');
    if (new Date(dto.dateOfBirth).getTime() > Date.now()) throw new BadRequestException('dateOfBirth must be in the past');
    const repo = this.ds.getRepository(Applicant);
    const saved = await repo.save(
      repo.create({
        id: randomUUID(),
        fullName: name,
        dateOfBirth: dto.dateOfBirth.slice(0, 10),
        employer: dto.employer?.trim() || null,
        declaredMonthlyIncomeCentavos: dto.declaredMonthlyIncome,
        verifiedMonthlyIncomeCentavos: dto.declaredMonthlyIncome,
        monthlyObligationsCentavos: dto.monthlyObligations,
        yearsAsCustomer: 0,
        sanctionsMatch: false,
        existingDefault: false,
        bureauFile: 'NONE',
        stableInflow: false,
        recentMissedPayment: false,
      }),
    );
    return {
      id: saved.id,
      fullName: saved.fullName,
      dateOfBirth: saved.dateOfBirth,
      employer: saved.employer,
      declaredMonthlyIncomeCentavos: saved.declaredMonthlyIncomeCentavos,
      monthlyObligationsCentavos: saved.monthlyObligationsCentavos,
      yearsAsCustomer: saved.yearsAsCustomer,
    };
  }
}
