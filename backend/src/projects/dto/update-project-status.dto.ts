import { Type } from 'class-transformer';
import { IsInt, IsOptional, Min } from 'class-validator';

export class UnarchiveProjectDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Team ID must be a valid integer' })
  @Min(1)
  teamId?: number;
}
