import {
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import {
  TASK_WEIGHT_CATEGORIES,
  TaskWeightCategory,
} from '../../performance/performance.constants';
import {
  DELEGATABLE_TASK_PERMISSIONS,
  DelegatableTaskPermissionSlug,
  TASK_ATTACHMENT_TYPES,
  TASK_PRIORITIES,
  TASK_REVIEW_DECISIONS,
  TASK_STATUSES,
  TaskAttachmentType,
  TaskPriority,
  TaskReviewDecision,
  TaskStatus,
} from './task.constants';

export class CreateTaskDto {
  @IsString()
  @IsNotEmpty({ message: 'Task title is required' })
  @MaxLength(200, { message: 'Task title must not exceed 200 characters' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000, { message: 'Description must not exceed 5000 characters' })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() || null : value,
  )
  description?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Project ID must be a valid integer' })
  @Min(1, { message: 'Project ID must be positive' })
  projectId?: number | null;

  @Type(() => Number)
  @IsInt({ message: 'Assignee user ID must be a valid integer' })
  @Min(1, { message: 'Assignee user ID must be positive' })
  assignedToId!: number;

  @IsOptional()
  @IsIn(TASK_PRIORITIES, {
    message: `Priority must be one of: ${TASK_PRIORITIES.join(', ')}`,
  })
  priority?: TaskPriority;

  @IsOptional()
  @IsISO8601({}, { message: 'Deadline must be a valid ISO-8601 date' })
  deadline?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(500, {
    message: 'Assignment note must not exceed 500 characters',
  })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() || null : value,
  )
  assignmentNote?: string | null;

  @IsOptional()
  @IsIn(TASK_WEIGHT_CATEGORIES, {
    message: `Weight category must be one of: ${TASK_WEIGHT_CATEGORIES.join(', ')}`,
  })
  weightCategory?: TaskWeightCategory;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.5)
  @Max(100)
  proposedWeight?: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() || null : value,
  )
  weightNote?: string | null;
}

export class UpdateTaskDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Task title cannot be empty' })
  @MaxLength(200, { message: 'Task title must not exceed 200 characters' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000, { message: 'Description must not exceed 5000 characters' })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() || null : value,
  )
  description?: string | null;

  @IsOptional()
  @IsIn(TASK_PRIORITIES, {
    message: `Priority must be one of: ${TASK_PRIORITIES.join(', ')}`,
  })
  priority?: TaskPriority;

  @IsOptional()
  @IsISO8601({}, { message: 'Deadline must be a valid ISO-8601 date' })
  deadline?: string | null;
}

export class AssignTaskDto {
  @Type(() => Number)
  @IsInt({ message: 'Assignee user ID must be a valid integer' })
  @Min(1, { message: 'Assignee user ID must be positive' })
  assignedToId!: number;

  @IsOptional()
  @IsString()
  @MaxLength(500, {
    message: 'Assignment note must not exceed 500 characters',
  })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() || null : value,
  )
  assignmentNote?: string | null;
}

export class ChangeTaskStatusDto {
  @IsIn(TASK_STATUSES, {
    message: `Status must be one of: ${TASK_STATUSES.join(', ')}`,
  })
  status!: TaskStatus;

  @IsOptional()
  @IsString()
  @MaxLength(500, { message: 'Note must not exceed 500 characters' })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() || null : value,
  )
  note?: string | null;
}

export class SubmitReviewDto {
  @IsOptional()
  @IsString()
  @MaxLength(1000, { message: 'Submission note must not exceed 1000 characters' })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() || null : value,
  )
  note?: string | null;
}

export class ReviewTaskDto {
  @IsIn(TASK_REVIEW_DECISIONS, {
    message: `Decision must be one of: ${TASK_REVIEW_DECISIONS.join(', ')}`,
  })
  decision!: TaskReviewDecision;

  @IsOptional()
  @IsString()
  @MaxLength(1000, { message: 'Feedback must not exceed 1000 characters' })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() || null : value,
  )
  feedback?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  satisfactionScore?: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() || null : value,
  )
  satisfactionNote?: string | null;
}

export class QueryTasksDto {
  @IsOptional()
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  search?: string;

  @IsOptional()
  @IsIn(TASK_STATUSES, {
    message: `Status filter must be one of: ${TASK_STATUSES.join(', ')}`,
  })
  status?: TaskStatus;

  @IsOptional()
  @IsIn(TASK_PRIORITIES, {
    message: `Priority filter must be one of: ${TASK_PRIORITIES.join(', ')}`,
  })
  priority?: TaskPriority;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  projectId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  teamId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  assignedToId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  assignedToRoleId?: number;

  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  assignedByMe?: boolean;

  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  generalOnly?: boolean;

  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  overdue?: boolean;

  @IsOptional()
  @IsIn(['createdAt', 'updatedAt', 'deadline', 'priority', 'status', 'title'])
  sortBy?: 'createdAt' | 'updatedAt' | 'deadline' | 'priority' | 'status' | 'title';

  @IsOptional()
  @IsIn(['asc', 'desc'])
  sortOrder?: 'asc' | 'desc';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number = 15;
}

export class CreateTaskCommentDto {
  @IsString()
  @IsNotEmpty({ message: 'Comment content is required' })
  @MaxLength(3000, { message: 'Comment must not exceed 3000 characters' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  content!: string;
}

export class UpdateTaskCommentDto {
  @IsString()
  @IsNotEmpty({ message: 'Comment content is required' })
  @MaxLength(3000, { message: 'Comment must not exceed 3000 characters' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  content!: string;
}

export class CreateTaskAttachmentDto {
  @IsString()
  @IsNotEmpty({ message: 'Attachment name is required' })
  @MaxLength(200, { message: 'Attachment name must not exceed 200 characters' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  fileName!: string;

  @IsString()
  @IsNotEmpty({ message: 'Attachment URL is required' })
  @MaxLength(1000, { message: 'Attachment URL must not exceed 1000 characters' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  fileUrl!: string;

  @IsOptional()
  @IsIn(TASK_ATTACHMENT_TYPES, {
    message: `Attachment type must be one of: ${TASK_ATTACHMENT_TYPES.join(', ')}`,
  })
  fileType?: TaskAttachmentType;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  fileSize?: number | null;
}

export class GrantTaskDelegationDto {
  @Type(() => Number)
  @IsInt({ message: 'User ID must be a valid integer' })
  @Min(1, { message: 'User ID must be positive' })
  userId!: number;

  @Type(() => Number)
  @IsInt({ message: 'Project ID must be a valid integer' })
  @Min(1, { message: 'Project ID must be positive' })
  projectId!: number;

  @IsIn(DELEGATABLE_TASK_PERMISSIONS, {
    message: `Permission must be one of: ${DELEGATABLE_TASK_PERMISSIONS.join(', ')}`,
  })
  permissionSlug!: DelegatableTaskPermissionSlug;

  @IsOptional()
  @IsISO8601({}, { message: 'expiresAt must be a valid ISO-8601 date string' })
  expiresAt?: string | null;

  @IsString()
  @IsNotEmpty({ message: 'A reason is required when granting delegation' })
  @MaxLength(500, { message: 'Reason must not exceed 500 characters' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  reason!: string;
}
