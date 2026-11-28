import {
  IsIn,
  IsInt,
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
  TASK_WEIGHT_DECISIONS,
  TaskWeightCategory,
  TaskWeightDecision,
} from '../performance.constants';

export class ProposeTaskWeightDto {
  @IsIn(TASK_WEIGHT_CATEGORIES, {
    message: `Category must be one of: ${TASK_WEIGHT_CATEGORIES.join(', ')}`,
  })
  category!: TaskWeightCategory;

  @IsOptional()
  @Type(() => Number)
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'Proposed weight must be a numeric value' },
  )
  @Min(0.5, { message: 'Proposed weight must be at least 0.5' })
  @Max(100, { message: 'Proposed weight must not exceed 100' })
  proposedWeight?: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() || null : value,
  )
  note?: string | null;
}

export class ReviewTaskWeightDto {
  @IsIn(TASK_WEIGHT_DECISIONS, {
    message: `Decision must be one of: ${TASK_WEIGHT_DECISIONS.join(', ')}`,
  })
  decision!: TaskWeightDecision;

  @IsOptional()
  @Type(() => Number)
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'Approved weight must be a numeric value' },
  )
  @Min(0.5, { message: 'Approved weight must be at least 0.5' })
  @Max(100, { message: 'Approved weight must not exceed 100' })
  approvedWeight?: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() || null : value,
  )
  reviewNote?: string | null;
}

export class SubmitPmEvaluationDto {
  @Type(() => Number)
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'Satisfaction score must be a number' },
  )
  @Min(0, { message: 'Score must be at least 0' })
  @Max(100, { message: 'Score must not exceed 100' })
  score!: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() || null : value,
  )
  note?: string | null;
}

export class CreateDisciplinaryActionDto {
  @Type(() => Number)
  @IsInt({ message: 'Employee user ID must be an integer' })
  @Min(1)
  userId!: number;

  @Type(() => Number)
  @IsInt({ message: 'Evaluation period ID must be an integer' })
  @Min(1)
  evaluationPeriodId!: number;

  @Type(() => Number)
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'Deduction points must be numeric' },
  )
  @Min(0.01, { message: 'Deduction must be greater than 0 percentage points' })
  @Max(100, { message: 'Deduction must not exceed 100 percentage points' })
  deductionPoints!: number;

  @IsString()
  @IsNotEmpty({ message: 'Disciplinary deduction reason is required' })
  @MaxLength(500, { message: 'Reason must not exceed 500 characters' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  reason!: string;
}

export class SubmitExecutiveEvaluationDto {
  @Type(() => Number)
  @IsInt({ message: 'Target executive user ID must be an integer' })
  @Min(1)
  targetUserId!: number;

  @Type(() => Number)
  @IsInt({ message: 'Evaluation period ID must be an integer' })
  @Min(1)
  evaluationPeriodId!: number;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Score must be a number' })
  @Min(0, { message: 'Score must be at least 0' })
  @Max(100, { message: 'Score must not exceed 100' })
  score!: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() || null : value,
  )
  note?: string | null;
}

export class AdjustExecutiveTaskScoreDto {
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Score must be a number' })
  @Min(0, { message: 'Score must be at least 0' })
  @Max(100, { message: 'Score must not exceed 100' })
  score?: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() || null : value,
  )
  note?: string | null;
}

export class CeoTaskDeductionDto {
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Deduction must be numeric' })
  @Min(0, { message: 'Deduction cannot be negative' })
  @Max(100, { message: 'Deduction must not exceed 100 points' })
  deductionPoints!: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() || null : value,
  )
  note?: string | null;
}

export class QueryPerformanceDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  evaluationPeriodId?: number;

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
  userId?: number;

  @IsOptional()
  @IsString()
  status?: string;
}
