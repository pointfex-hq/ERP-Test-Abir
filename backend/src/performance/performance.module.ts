import { Module } from '@nestjs/common';
import { PerformanceController } from './performance.controller';
import { PerformanceService } from './performance.service';
import { EvaluationPeriodService } from './services/evaluation-period.service';
import { XpCalculationService } from './services/xp-calculation.service';
import { TaskWeightReviewService } from './services/task-weight-review.service';
import { TaskEvaluationService } from './services/task-evaluation.service';
import { WeeklyKpiService } from './services/weekly-kpi.service';
import { DisciplinaryService } from './services/disciplinary.service';
import { ExecutiveEvaluationService } from './services/executive-evaluation.service';

@Module({
  controllers: [PerformanceController],
  providers: [
    PerformanceService,
    EvaluationPeriodService,
    XpCalculationService,
    TaskWeightReviewService,
    TaskEvaluationService,
    WeeklyKpiService,
    DisciplinaryService,
    ExecutiveEvaluationService,
  ],
  exports: [
    PerformanceService,
    EvaluationPeriodService,
    XpCalculationService,
    TaskWeightReviewService,
    TaskEvaluationService,
    WeeklyKpiService,
    DisciplinaryService,
  ],
})
export class PerformanceModule {}
