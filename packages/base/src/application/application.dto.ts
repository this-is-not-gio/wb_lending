import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, ArrayNotEmpty, ArrayUnique, IsArray, IsIn, IsInt, IsNotEmpty, IsOptional, IsPositive, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';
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

  @ApiProperty({ type: [String], description: 'Ids of uploaded documents covering every type the product requires' })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(10)
  @ArrayUnique()
  @IsUUID('4', { each: true })
  documentIds: string[];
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

/** A partly filled application. Only the customer is required; the rest is checked in full at submission. */
export class SaveDraftDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  applicantId: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  productId?: string;

  @ApiPropertyOptional({ description: 'Loan amount in integer centavos', example: 15000000 })
  @IsOptional()
  @IsInt()
  @IsPositive()
  amount?: number;

  @ApiPropertyOptional({ example: 24 })
  @IsOptional()
  @IsInt()
  @IsPositive()
  tenorMonths?: number;

  @ApiPropertyOptional({ example: 'Home renovation' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  purpose?: string;

  @ApiPropertyOptional({ type: [String], description: 'Uploaded documents to keep with the draft' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ArrayUnique()
  @IsUUID('4', { each: true })
  documentIds?: string[];
}
