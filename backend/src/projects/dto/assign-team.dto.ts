import { Type } from 'class-transformer';
import { IsInt, Min } from 'class-validator';

export class AssignTeamDto {
  @Type(() => Number)
  @IsInt({ message: 'Team ID must be a valid integer' })
  @Min(1, { message: 'Team ID must be positive' })
  teamId!: number;
}
