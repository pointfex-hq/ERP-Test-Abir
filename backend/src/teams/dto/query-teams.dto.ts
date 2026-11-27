import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

export const TEAM_STATUSES = ['ACTIVE', 'DISSOLVED'] as const;
export type TeamStatus = (typeof TEAM_STATUSES)[number];

export class QueryTeamsDto {
  @IsOptional()
  @IsString()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() || undefined : undefined,
  )
  search?: string;

  @IsOptional()
  @IsIn(TEAM_STATUSES, {
    message: 'Status filter must be ACTIVE or DISSOLVED',
  })
  status?: TeamStatus;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'PM filter must be a valid integer' })
  @Min(1)
  pmId?: number;

  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  mine?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 10;
}
