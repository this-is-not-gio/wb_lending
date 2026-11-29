import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export const COMMITTEE_VOTES = ['APPROVE', 'APPROVE_WITH_CONDITIONS', 'DECLINE'] as const;

export class RouteToCommitteeDto {
  /** Checked in the service so a missing note is a 422 business-rule refusal, not a 400. */
  @ApiPropertyOptional({ description: 'Why the case goes to committee (required)' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}

export class CommitteeVoteDto {
  @ApiProperty({ enum: COMMITTEE_VOTES })
  @IsIn(COMMITTEE_VOTES)
  vote: (typeof COMMITTEE_VOTES)[number];

  @ApiPropertyOptional({ description: 'Required for APPROVE_WITH_CONDITIONS' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  conditions?: string;

  @ApiPropertyOptional({ description: 'Required for DECLINE' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}
