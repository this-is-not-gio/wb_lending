import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize, ArrayUnique, IsArray, IsEmail, IsInt, IsNotEmpty, IsOptional, IsPositive, IsString, IsUUID, MaxLength, ValidateNested,
} from 'class-validator';
import { CreateApplicantDto } from '../catalog/applicant.dto';

/** One draft from an emailed bundle (design 4): an existing customer id or new customer details, never both. */
export class EmailBundleDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  applicantId?: string;

  @ApiPropertyOptional({ type: CreateApplicantDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => CreateApplicantDto)
  newApplicant?: CreateApplicantDto;

  @ApiProperty({ example: 'grace.villamor@example.com' })
  @IsEmail({}, { message: 'sender must be an email address' })
  @MaxLength(254)
  sender: string;

  @ApiProperty({ example: 'Loan application documents' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  subject: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  productId?: string;

  @ApiPropertyOptional({ description: 'Loan amount in integer centavos' })
  @IsOptional()
  @IsInt()
  @IsPositive()
  amount?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @IsPositive()
  tenorMonths?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  purpose?: string;

  @ApiProperty({ type: [String], description: 'Uploaded documents from the email' })
  @IsArray()
  @ArrayMaxSize(10)
  @ArrayUnique()
  @IsUUID('4', { each: true })
  documentIds: string[];
}
