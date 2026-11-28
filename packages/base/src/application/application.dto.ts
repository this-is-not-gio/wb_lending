import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsInt, IsNotEmpty, IsOptional, IsPositive, IsString, IsUUID, MaxLength } from 'class-validator';
import { ApplicationStatus } from './application.entity';

export class CreateApplicationDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  applicantId: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  productId: string;

  @ApiProperty({ description: 'Loan amount in integer centavos', example: 15000000 })
  @IsInt()
  @IsPositive()
  amount: number;

  @ApiProperty({ example: 24 })
  @IsInt()
  @IsPositive()
  tenorMonths: number;

  @ApiProperty({ example: 'Home renovation' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  purpose: string;
}

export class ListApplicationsQuery {
  @ApiPropertyOptional({ enum: Object.values(ApplicationStatus) })
  @IsOptional()
  @IsIn(Object.values(ApplicationStatus))
  status?: string;
}
