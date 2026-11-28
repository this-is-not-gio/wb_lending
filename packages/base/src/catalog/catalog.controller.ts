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
    // Picker only needs id + name; never expose DOB, income, sanctions or bureau data here.
    return this.ds.getRepository(Applicant).find({ select: { id: true, fullName: true }, order: { fullName: 'ASC' } });
  }
}
