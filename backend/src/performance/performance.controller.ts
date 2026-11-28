import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import {
  RequireAnyPermission,
  RequirePermissions,
} from '../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../common/enums/permission.enum';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator';
import { extractRequestContext } from '../common/utils/request-context.util';
import { PerformanceService } from './performance.service';
import { EvaluationPeriodService } from './services/evaluation-period.service';
import { XpCalculationService } from './services/xp-calculation.service';
import { TaskWeightReviewService } from './services/task-weight-review.service';
import { TaskEvaluationService } from './services/task-evaluation.service';
import { DisciplinaryService } from './services/disciplinary.service';
import { ExecutiveEvaluationService } from './services/executive-evaluation.service';
import {
  AdjustExecutiveTaskScoreDto,
  CeoTaskDeductionDto,
  CreateDisciplinaryActionDto,
  ProposeTaskWeightDto,
  QueryPerformanceDto,
  ReviewTaskWeightDto,
  SubmitExecutiveEvaluationDto,
  SubmitPmEvaluationDto,
} from './dto/performance-requests.dto';

const PERFORMANCE_ENTRY_PERMISSIONS = [
  PERMISSIONS.PERFORMANCE_VIEW_OWN,
  PERMISSIONS.PERFORMANCE_VIEW_TEAM,
  PERMISSIONS.PERFORMANCE_VIEW_ALL,
  PERMISSIONS.PERFORMANCE_SUBMIT_TASK_EVALUATION,
  PERMISSIONS.PERFORMANCE_APPROVE_TASK_EVALUATION,
  PERMISSIONS.PERFORMANCE_CEO_TASK_DEDUCTION,
  PERMISSIONS.PERFORMANCE_REVIEW_TASK_WEIGHTS,
  PERMISSIONS.PERFORMANCE_MANAGE_DISCIPLINARY_ACTIONS,
] as const;

@Controller('performance')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class PerformanceController {
  constructor(
    private readonly performanceService: PerformanceService,
    private readonly evaluationPeriodService: EvaluationPeriodService,
    private readonly xpCalculationService: XpCalculationService,
    private readonly taskWeightReviewService: TaskWeightReviewService,
    private readonly taskEvaluationService: TaskEvaluationService,
    private readonly disciplinaryService: DisciplinaryService,
    private readonly executiveEvaluationService: ExecutiveEvaluationService,
  ) {}

  @Get('periods')
  @RequireAnyPermission(...PERFORMANCE_ENTRY_PERMISSIONS)
  listPeriods() {
    return this.evaluationPeriodService.listPeriods();
  }

  @Get('me')
  @RequireAnyPermission(
    PERMISSIONS.PERFORMANCE_VIEW_OWN,
    PERMISSIONS.PERFORMANCE_VIEW_TEAM,
    PERMISSIONS.PERFORMANCE_VIEW_ALL,
  )
  getMyPerformance(@CurrentUser() actor: AuthenticatedUser) {
    return this.performanceService.getEmployeePerformanceProfile(
      actor.id,
      actor,
    );
  }

  @Get('me/xp-history')
  @RequireAnyPermission(
    PERMISSIONS.PERFORMANCE_VIEW_OWN,
    PERMISSIONS.PERFORMANCE_VIEW_HISTORY,
    PERMISSIONS.PERFORMANCE_VIEW_ALL,
  )
  getMyXpHistory(@CurrentUser() actor: AuthenticatedUser) {
    return this.xpCalculationService.getUserXpHistory(BigInt(actor.id));
  }

  @Get('me/kpi-history')
  @RequireAnyPermission(
    PERMISSIONS.PERFORMANCE_VIEW_OWN,
    PERMISSIONS.PERFORMANCE_VIEW_HISTORY,
    PERMISSIONS.PERFORMANCE_VIEW_ALL,
  )
  getMyKpiHistory(@CurrentUser() actor: AuthenticatedUser) {
    return this.performanceService.getKpiHistory(actor.id, actor);
  }

  @Get('leaderboard')
  @RequireAnyPermission(...PERFORMANCE_ENTRY_PERMISSIONS)
  getLeaderboard(@Query() query: QueryPerformanceDto) {
    return this.performanceService.getLeaderboard(query);
  }

  @Get('employees')
  @RequireAnyPermission(
    PERMISSIONS.PERFORMANCE_VIEW_TEAM,
    PERMISSIONS.PERFORMANCE_VIEW_ALL,
  )
  listEmployeesPerformance(
    @Query() query: QueryPerformanceDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.performanceService.listEmployeesPerformance(query, actor);
  }

  @Get('employees/:id')
  @RequireAnyPermission(
    PERMISSIONS.PERFORMANCE_VIEW_OWN,
    PERMISSIONS.PERFORMANCE_VIEW_TEAM,
    PERMISSIONS.PERFORMANCE_VIEW_ALL,
  )
  getEmployeePerformance(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.performanceService.getEmployeePerformanceProfile(id, actor);
  }

  @Get('employees/:id/kpi-history')
  @RequireAnyPermission(
    PERMISSIONS.PERFORMANCE_VIEW_OWN,
    PERMISSIONS.PERFORMANCE_VIEW_TEAM,
    PERMISSIONS.PERFORMANCE_VIEW_ALL,
  )
  getEmployeeKpiHistory(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.performanceService.getKpiHistory(id, actor);
  }

  @Get('task-weights')
  @RequireAnyPermission(
    PERMISSIONS.PERFORMANCE_REVIEW_TASK_WEIGHTS,
    PERMISSIONS.PERFORMANCE_VIEW_TEAM,
    PERMISSIONS.PERFORMANCE_VIEW_ALL,
  )
  listWeightReviews(
    @Query() query: QueryPerformanceDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.taskWeightReviewService.listWeightReviews(query, actor);
  }

  @Post('tasks/:taskId/weight')
  @RequireAnyPermission(
    PERMISSIONS.TASKS_CREATE,
    PERMISSIONS.TASKS_MANAGE_TEAM_TASKS,
    PERMISSIONS.PERFORMANCE_VIEW_TEAM,
    PERMISSIONS.PERFORMANCE_VIEW_ALL,
  )
  proposeOrReviseWeight(
    @Param('taskId', ParseIntPipe) taskId: number,
    @Body() dto: ProposeTaskWeightDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.taskWeightReviewService.proposeOrReviseWeight(
      taskId,
      dto,
      actor,
      extractRequestContext(req),
    );
  }

  @Patch('task-weights/:id/review')
  @RequirePermissions(PERMISSIONS.PERFORMANCE_REVIEW_TASK_WEIGHTS)
  reviewTaskWeight(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReviewTaskWeightDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.taskWeightReviewService.reviewWeight(
      id,
      dto,
      actor,
      extractRequestContext(req),
    );
  }

  @Get('tasks/:taskId/evaluations')
  @RequireAnyPermission(...PERFORMANCE_ENTRY_PERMISSIONS, PERMISSIONS.TASKS_VIEW)
  getTaskEvaluationDetail(
    @Param('taskId', ParseIntPipe) taskId: number,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.taskEvaluationService.getTaskEvaluationDetail(taskId, actor);
  }

  @Post('tasks/:taskId/evaluation')
  @RequirePermissions(PERMISSIONS.PERFORMANCE_SUBMIT_TASK_EVALUATION)
  submitPmEvaluation(
    @Param('taskId', ParseIntPipe) taskId: number,
    @Body() dto: SubmitPmEvaluationDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.taskEvaluationService.submitPmSatisfaction(
      taskId,
      dto,
      actor,
      extractRequestContext(req),
    );
  }

  @Get('executive-task-queue')
  @RequireAnyPermission(
    PERMISSIONS.PERFORMANCE_APPROVE_TASK_EVALUATION,
    PERMISSIONS.PERFORMANCE_VIEW_ALL,
  )
  listExecutiveTaskQueue(
    @Query() query: QueryPerformanceDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.taskEvaluationService.listExecutiveApprovalQueue(actor, query);
  }

  @Post('tasks/:taskId/executive-evaluation/read-approve')
  @RequirePermissions(PERMISSIONS.PERFORMANCE_APPROVE_TASK_EVALUATION)
  readApproveExecutiveEvaluation(
    @Param('taskId', ParseIntPipe) taskId: number,
    @Body() dto: AdjustExecutiveTaskScoreDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.taskEvaluationService.readApproveExecutiveComponent(
      taskId,
      actor,
      extractRequestContext(req),
      dto,
    );
  }

  @Post('tasks/:taskId/ceo-deduction')
  @RequirePermissions(PERMISSIONS.PERFORMANCE_CEO_TASK_DEDUCTION)
  applyCeoTaskDeduction(
    @Param('taskId', ParseIntPipe) taskId: number,
    @Body() dto: CeoTaskDeductionDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.taskEvaluationService.applyCeoTaskDeduction(
      taskId,
      dto,
      actor,
      extractRequestContext(req),
    );
  }

  @Get('disciplinary-actions')
  @RequireAnyPermission(
    PERMISSIONS.PERFORMANCE_MANAGE_DISCIPLINARY_ACTIONS,
    PERMISSIONS.PERFORMANCE_VIEW_ALL,
    PERMISSIONS.PERFORMANCE_VIEW_OWN,
  )
  listDisciplinaryActions(
    @Query() query: QueryPerformanceDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.disciplinaryService.listDisciplinaryActions(query, actor);
  }

  @Post('disciplinary-actions')
  @RequirePermissions(PERMISSIONS.PERFORMANCE_MANAGE_DISCIPLINARY_ACTIONS)
  issueDisciplinaryDeduction(
    @Body() dto: CreateDisciplinaryActionDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.disciplinaryService.issueDeduction(
      dto,
      actor,
      extractRequestContext(req),
    );
  }

  @Get('executive-evaluations')
  @RequirePermissions(PERMISSIONS.PERFORMANCE_VIEW_ALL)
  listExecutiveWeeklyEvaluations(
    @Query('evaluationPeriodId') evaluationPeriodId: string | undefined,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const parsed =
      evaluationPeriodId && !Number.isNaN(Number(evaluationPeriodId))
        ? Number(evaluationPeriodId)
        : undefined;
    return this.executiveEvaluationService.listExecutiveWeeklyEvaluations(
      parsed,
      actor,
    );
  }

  @Post('executive-evaluations')
  @RequirePermissions(PERMISSIONS.PERFORMANCE_VIEW_ALL)
  submitExecutiveWeeklyEvaluation(
    @Body() dto: SubmitExecutiveEvaluationDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.executiveEvaluationService.submitWeeklyComponent(
      dto,
      actor,
      extractRequestContext(req),
    );
  }
}
