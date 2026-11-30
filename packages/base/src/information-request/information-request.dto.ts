import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsOptional, IsString, IsUUID, MaxLength, ValidateNested } from 'class-validator';
import { Role } from '@wb-lending/core';

export class InformationRequestItemDto {
  /** Blank labels are refused in the service (422), like the other business-rule refusals. There is no `required` flag. */
  @ApiProperty({ example: 'Proof of income' })
  @IsString()
  @MaxLength(200)
  label: string;
}

/** Items and message are both optional; the service requires at least one of them (422). */
export class SendInformationRequestDto {
  @ApiPropertyOptional({ type: [InformationRequestItemDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => InformationRequestItemDto)
  items?: InformationRequestItemDto[];

  @ApiPropertyOptional({ example: 'Please clarify your employer' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  message?: string;
}

export class WithdrawDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}

export class ReassignDto {
  /** A malformed id is a 400; an unknown or non-officer id is a 422 from the service. */
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  officerId: string;
}

export class ListStaffQuery {
  @ApiProperty({ enum: [Role.LOAN_OFFICER] })
  @IsIn([Role.LOAN_OFFICER])
  role: Role.LOAN_OFFICER;
}
