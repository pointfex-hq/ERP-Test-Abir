import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import {
  PROJECT_MILESTONE_STATUSES,
  ProjectMilestoneStatus,
} from './project.constants';

export class UpdateProjectMilestoneDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Milestone title cannot be empty' })
  @MaxLength(160)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() || null : value,
  )
  description?: string | null;

  @IsOptional()
  @IsDateString({}, { message: 'Due date must be a valid ISO date' })
  dueDate?: string;

  @IsOptional()
  @IsIn(PROJECT_MILESTONE_STATUSES, {
    message: 'Milestone status must be PENDING, IN_PROGRESS, or COMPLETED',
  })
  status?: ProjectMilestoneStatus;
}
