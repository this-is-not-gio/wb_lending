import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsNotEmpty, IsOptional, IsPositive, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';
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

  @ApiPropertyOptional({ description: 'Case-insensitive substring of applicant name or reference (1-100 chars)' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}
