import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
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
    return this.ds.getRepository(Applicant).find({ order: { fullName: 'ASC' } });
  }
}
