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

/** Mode is validated in the controller so an unknown value is a 422, like other business-rule refusals. */
export class SetServiceModeDto {
  @ApiProperty({ enum: ['NORMAL', 'OUTAGE', 'TIMEOUT'] })
  @IsString()
  mode: string;
}
