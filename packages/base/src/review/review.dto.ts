import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsInt, IsOptional, IsString, MaxLength } from 'class-validator';
import { RECOMMENDATION_REASON_CODES } from './reason-codes';

export const RECOMMENDATION_ACTIONS = ['APPROVE', 'DECLINE', 'COUNTER_OFFER'] as const;
export const APPROVER_ACTIONS = ['APPROVE', 'DECLINE', 'RETURN'] as const;

export class RecommendationDto {
  @ApiProperty({ enum: RECOMMENDATION_ACTIONS })
  @IsIn(RECOMMENDATION_ACTIONS)
  action: (typeof RECOMMENDATION_ACTIONS)[number];

  /** Checked in the service so a missing or unknown code is a 422 business-rule refusal, not a 400. */
  @ApiPropertyOptional({ enum: RECOMMENDATION_REASON_CODES })
  @IsOptional()
  @IsString()
  reasonCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;

  @ApiPropertyOptional({ description: 'Counter-offer amount in integer centavos', example: 12000000 })
  @IsOptional()
  @IsInt()
  amount?: number;

  @ApiPropertyOptional({ description: 'Counter-offer tenor in months', example: 36 })
  @IsOptional()
  @IsInt()
  tenorMonths?: number;
}

export class ApprovalDto {
  @ApiProperty({ enum: APPROVER_ACTIONS })
  @IsIn(APPROVER_ACTIONS)
  action: (typeof APPROVER_ACTIONS)[number];

  @ApiPropertyOptional({ description: 'Required for RETURN' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}
