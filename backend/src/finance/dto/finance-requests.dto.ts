import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class QueryPersonalWalletDto {
  @IsOptional()
  @IsString()
  txType?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  evaluationPeriodId?: number;

  @IsOptional()
  @IsDateString()
  fromDate?: string;

  @IsOptional()
  @IsDateString()
  toDate?: string;
}

export class CreateCapitalRequestDto {
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  amount!: number;

  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsIn(['INITIAL', 'ADDITIONAL'])
  requestType?: 'INITIAL' | 'ADDITIONAL';
}

export class ReviewDecisionDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class RejectDecisionDto {
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  note!: string;
}

export class AllocateProjectBudgetDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  projectId!: number;

  @Type(() => Number)
  @IsNumber()
  @Min(1)
  amount!: number;

  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  roundLabel?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  evaluationPeriodId?: number;
}

export class CreateProjectBudgetRequestDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  teamId!: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  projectId?: number;

  @Type(() => Number)
  @IsNumber()
  @Min(1)
  amount!: number;

  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;
}

export class SetDeveloperCommitmentDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  userId!: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  committedAmount!: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class PrepareTeamPayrollDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  teamId!: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  evaluationPeriodId!: number;
}

export class QueryAuditTransactionsDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  teamId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  projectId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  employeeId?: number;

  @IsOptional()
  @IsString()
  txType?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  evaluationPeriodId?: number;

  @IsOptional()
  @IsDateString()
  fromDate?: string;

  @IsOptional()
  @IsDateString()
  toDate?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class CreateManualAdjustmentDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  userId!: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  teamId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  evaluationPeriodId?: number;

  @IsIn(['BONUS', 'PENALTY'])
  adjustmentType!: 'BONUS' | 'PENALTY';

  @IsOptional()
  @IsIn(['IMMEDIATE', 'NEXT_PAYROLL'])
  applyTiming?: 'IMMEDIATE' | 'NEXT_PAYROLL';

  @IsOptional()
  @IsString()
  @MaxLength(60)
  category?: string;

  @Type(() => Number)
  @IsNumber()
  @Min(1)
  amount!: number;

  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;
}

export class CreatePmManualAdjustmentDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  userId!: number;

  @IsIn(['BONUS', 'PENALTY'])
  adjustmentType!: 'BONUS' | 'PENALTY';

  @Type(() => Number)
  @IsNumber()
  @Min(1)
  amount!: number;

  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  category?: string;
}

export class ModifyManualAdjustmentDto {
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  amount!: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class RoleCompensationRuleInputDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  roleId!: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  weeklyBaseSalary!: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  kpiBonusThreshold?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  kpiBonusRatePerPoint?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(500)
  maxBonusPercent?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  maxBonusAmount?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  kpiPenaltyThreshold?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  kpiPenaltyRatePerPoint?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  maxPenaltyPercent?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  maxPenaltyAmount?: number | null;
}

export class UpdateFinanceSettingsDto {
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  defaultWeeklyBaseSalary!: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  kpiBonusThreshold!: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  kpiBonusRatePerPoint!: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(500)
  maxBonusPercent?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  maxBonusAmount?: number | null;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  kpiPenaltyThreshold!: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  kpiPenaltyRatePerPoint!: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  maxPenaltyPercent?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  maxPenaltyAmount?: number | null;

  @IsOptional()
  @IsIn(['WEEKLY', 'BIWEEKLY', 'MONTHLY'])
  paymentFrequency?: string;

  @IsOptional()
  @IsBoolean()
  requireCeoApprovalForMajorChanges?: boolean;

  @IsOptional()
  @IsBoolean()
  requireCeoApprovalForCLevelSalaries?: boolean;

  @IsOptional()
  @IsBoolean()
  requireApprovalForManualAdjustments?: boolean;

  @IsOptional()
  @IsBoolean()
  requireApprovalForKpiPenalties?: boolean;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RoleCompensationRuleInputDto)
  roleRules?: RoleCompensationRuleInputDto[];
}

export class UpsertSalaryOverrideDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  userId!: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  weeklyBaseSalary!: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
