import { Type } from 'class-transformer';
import { IsInt, Min } from 'class-validator';

export class ChangeTeamPmDto {
  @Type(() => Number)
  @IsInt({ message: 'Project Manager ID must be a valid integer' })
  @Min(1, { message: 'Project Manager ID must be positive' })
  pmId!: number;
}
