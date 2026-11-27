import { IsOptional, IsString } from 'class-validator';
import { Transform } from 'class-transformer';

export class SearchAssignableUsersDto {
  @IsOptional()
  @IsString()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() || undefined : undefined,
  )
  search?: string;
}
