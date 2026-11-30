import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayUnique, IsArray, IsBoolean, IsInt, IsNotEmpty, IsOptional, IsPositive, IsString, IsUUID, MaxLength, ValidateNested } from 'class-validator';

export class PortalConsentsDto {
  @ApiPropertyOptional() @IsOptional() @IsBoolean() creditCheck?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() dataProcessing?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() terms?: boolean;
}

export class PortalLoginDto {
  @ApiProperty({ format: 'uuid', description: 'Seeded applicant id (demo access, simulated)' })
  @IsUUID()
  applicantId: string;
}

export class PortalCreateApplicationDto {
  /** Accepted but ignored: the applicant always comes from the token. */
  @ApiPropertyOptional({ description: 'Ignored. The applicant is the signed-in borrower.' })
  @IsOptional()
  @IsUUID()
  applicantId?: string;

  @ApiProperty({ format: 'uuid' }) @IsUUID() productId: string;
  @ApiProperty({ description: 'Loan amount in integer centavos', example: 15000000 }) @IsInt() @IsPositive() amount: number;
  @ApiProperty({ example: 24 }) @IsInt() @IsPositive() tenorMonths: number;
  @ApiProperty({ example: 'Home renovation' }) @IsString() @IsNotEmpty() @MaxLength(200) purpose: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional() @IsArray() @ArrayMaxSize(10) @ArrayUnique() @IsUUID('4', { each: true })
  documentIds?: string[];

  @ApiPropertyOptional({ type: PortalConsentsDto, description: 'All three must be true or the request is refused with 422.' })
  @IsOptional() @ValidateNested() @Type(() => PortalConsentsDto)
  consents?: PortalConsentsDto;
}

export class InfoResponseDto {
  @ApiPropertyOptional({ type: [String] })
  @IsOptional() @IsArray() @ArrayMaxSize(10) @ArrayUnique() @IsUUID('4', { each: true })
  documentIds?: string[];

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) note?: string;
}

export class DeclineOfferDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) reason?: string;
}

export class SignAgreementDto {
  @ApiProperty({ description: 'The borrower acknowledges the disclosure statement.' })
  @IsBoolean()
  acknowledgeDisclosure: boolean;
}
