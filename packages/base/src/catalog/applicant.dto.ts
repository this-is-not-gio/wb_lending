import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

/** A walk-in customer who is not yet in core banking. The bureau, KYC and income checks fill in the rest. */
export class CreateApplicantDto {
  @ApiProperty({ example: 'Liza Navarro' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  fullName: string;

  @ApiProperty({ example: '1992-04-18', description: 'ISO date (YYYY-MM-DD)' })
  @IsDateString({ strict: true })
  dateOfBirth: string;

  @ApiPropertyOptional({ example: 'Meridian Logistics Inc.' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  employer?: string;

  @ApiProperty({ description: 'Declared monthly income in integer centavos', example: 8500000 })
  @IsInt()
  @Min(0)
  @Max(100_000_000_000)
  declaredMonthlyIncome: number;

  @ApiProperty({ description: 'Existing monthly obligations in integer centavos', example: 900000 })
  @IsInt()
  @Min(0)
  @Max(100_000_000_000)
  monthlyObligations: number;
}
