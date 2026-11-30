import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export const CHECK_ACTIONS = ['CONFIRM', 'REJECT'] as const;

export class CheckBookingDto {
  @ApiProperty({ enum: CHECK_ACTIONS })
  @IsIn(CHECK_ACTIONS)
  action: (typeof CHECK_ACTIONS)[number];

  @ApiPropertyOptional({ description: 'Required when rejecting.' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}

/** Mode is validated by AdminService against the adapter's allowed modes (unknown value is a 400). */
export class SetServiceModeDto {
  @ApiProperty({ enum: ['NORMAL', 'OUTAGE', 'TIMEOUT'] })
  @IsString()
  mode: string;
}
