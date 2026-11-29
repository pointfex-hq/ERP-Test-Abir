import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthorizationService } from '../../authorization/authorization.service';
import { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { PERMISSIONS } from '../../common/enums/permission.enum';
import { RequestContext } from '../../common/utils/request-context.util';
import {
  C_LEVEL_ROLE_NAMES,
  clamp0To100,
  mapRoleNameToTaskComponent,
  round2,
  TASK_EXEC_POOL_SHARE,
  TASK_PM_SHARE_WITH_EXEC,
} from '../performance.constants';
import {
  AdjustExecutiveTaskScoreDto,
  CeoTaskDeductionDto,
  QueryPerformanceDto,
  SubmitPmEvaluationDto,
} from '../dto/performance-requests.dto';
import { EvaluationPeriodService } from './evaluation-period.service';
import { WeeklyKpiService } from './weekly-kpi.service';

@Injectable()
export class TaskEvaluationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authorizationService: AuthorizationService,
    private readonly evaluationPeriodService: EvaluationPeriodService,
    private readonly weeklyKpiService: WeeklyKpiService,
  ) { }

  computeWeightedOfficialScore(
    scores: Array<{
      component?: string;
      score: number;
      weight: number;
      approvalStatus: string;
    }>,
    options?: {
      isCLevelTask?: boolean;
      ceoDeduction?: number;
    },
  ): number | null {
    const approved = scores.filter((s) => s.approvalStatus === 'APPROVED');
    if (approved.length === 0) return null;

    const ceoDeduction = options?.ceoDeduction ?? 0;
    const pmEntry = approved.find((s) => s.component === 'PM');
    const execEntries = approved.filter(
      (s) => s.component && s.component !== 'PM',
    );

    if (options?.isCLevelTask) {
      if (execEntries.length > 0) {
        const mean =
          execEntries.reduce((acc, s) => acc + s.score, 0) / execEntries.length;
        return clamp0To100(round2(mean - ceoDeduction));
      }
      if (pmEntry) {
        return clamp0To100(round2(pmEntry.score - ceoDeduction));
      }
      return null;
    }

    // Default Dev/PM task: if no C-level executive adjusted, PM score is 100%
    if (pmEntry && approved.some((s) => Boolean(s.component))) {
      const raw =
        execEntries.length === 0
          ? pmEntry.score
          : pmEntry.score * TASK_PM_SHARE_WITH_EXEC +
          execEntries.reduce(
            (acc, s) => acc + s.score * (TASK_EXEC_POOL_SHARE / execEntries.length),
            0,
          );
      return clamp0To100(round2(raw - ceoDeduction));
    }

    const totalWeight = approved.reduce((acc, s) => acc + s.weight, 0);
    if (totalWeight <= 0) return null;

    const weightedSum = approved.reduce(
      (acc, s) => acc + s.score * s.weight,
      0,
    );
    return clamp0To100(round2(weightedSum / totalWeight - ceoDeduction));
  }

  async submitPmSatisfaction(
    taskId: number,
    dto: SubmitPmEvaluationDto,
    actor: AuthenticatedUser,
    reqCtx?: RequestContext,
  ) {
    const effectiveSlugs = new Set(
      await this.authorizationService.getEffectivePermissions(actor.id),
    );
    const hasSubmitPerm =
      Boolean(actor.isProtected) ||
      effectiveSlugs.has(PERMISSIONS.PERFORMANCE_SUBMIT_TASK_EVALUATION);
    if (!hasSubmitPerm) {
      throw new ForbiddenException(
        'You do not have permission to submit task satisfaction evaluations',
      );
    }

    const task = await this.prisma.task.findUnique({
      where: { id: BigInt(taskId) },
      include: {
        assignedTo: {
          select: { id: true, fullName: true, role: { select: { name: true } } },
        },
        project: {
          select: {
            id: true,
            status: true,
            teamId: true,
            team: { select: { id: true, pmId: true } },
            teamSnapshot: { select: { teamId: true, pmId: true } },
          },
        },
        satisfactionSummary: true,
      },
    });

    if (!task) {
      throw new NotFoundException(`Task #${taskId} not found`);
    }
    if (task.project?.status === 'ARCHIVED') {
      throw new BadRequestException(
        'Cannot evaluate tasks belonging to an archived project',
      );
    }

    if (task.status !== 'COMPLETED') {
      throw new BadRequestException(
        'Tasks must be completed and PM-approved before satisfaction scoring',
      );
    }

    const actorId = BigInt(actor.id);
    const projectPmId =
      task.project?.team?.pmId ?? task.project?.teamSnapshot?.pmId ?? null;
    const isTaskProjectPm = projectPmId !== null && projectPmId === actorId;
    const hasScopedGrant =
      task.projectId !== null
        ? (
          await this.authorizationService.getScopedProjectIds(
            actor.id,
            PERMISSIONS.TASKS_MANAGE_TEAM_TASKS,
          )
        )
        : [];
    const hasProjectManagementGrant =
      hasScopedGrant === 'ALL' ||
      (Array.isArray(hasScopedGrant) &&
        task.projectId !== null &&
        hasScopedGrant.includes(Number(task.projectId)));

    // Only the assigned PM of the relevant project/team (or authorized general-task reviewer) can submit PM evaluation
    if (task.projectId !== null) {
      if (!isTaskProjectPm && !actor.isProtected && !hasProjectManagementGrant) {
        throw new ForbiddenException(
          'Only the assigned Project Manager of this task project may submit the PM satisfaction score',
        );
      }
    } else if (
      !actor.isProtected &&
      !effectiveSlugs.has(PERMISSIONS.PERFORMANCE_VIEW_ALL) &&
      !effectiveSlugs.has(PERMISSIONS.TASKS_REVIEW_GENERAL)
    ) {
      throw new ForbiddenException(
        'Only authorized reviewers may evaluate general company tasks',
      );
    }

    if (
      task.satisfactionSummary &&
      task.satisfactionSummary.status !== 'INVALIDATED'
    ) {
      throw new ConflictException(
        'Task satisfaction evaluation has already been submitted for this task',
      );
    }

    const resolvedTeamId =
      task.project?.teamId ?? task.project?.teamSnapshot?.teamId ?? null;
    const now = new Date();
    const isCLevelTask = C_LEVEL_ROLE_NAMES.has(
      (task.assignedTo?.role?.name ?? '').trim().toUpperCase(),
    );
    const actorExecComp = mapRoleNameToTaskComponent(actor.roleName);
    const initialComponent =
      isCLevelTask && actorExecComp ? actorExecComp : ('PM' as const);

    await this.prisma.$transaction(async (tx) => {
      // Decision #1: evaluation belongs to the week in which the task was assigned
      const period = task.assignedPeriodId
        ? await tx.evaluationPeriod.findUniqueOrThrow({
          where: { id: task.assignedPeriodId },
        })
        : await this.evaluationPeriodService.ensurePeriodForDate(
          task.createdAt,
          tx,
        );

      if (!task.assignedPeriodId) {
        await tx.task.update({
          where: { id: task.id },
          data: { assignedPeriodId: period.id },
        });
      }

      if (task.satisfactionSummary?.status === 'INVALIDATED') {
        await tx.taskEvaluatorScore.deleteMany({
          where: { taskId: task.id },
        });
      }

      const summary = await tx.taskSatisfactionSummary.upsert({
        where: { taskId: task.id },
        update: {
          employeeId: task.assignedToId,
          projectId: task.projectId,
          teamId: resolvedTeamId,
          evaluationPeriodId: period.id,
          pmScore: dto.score,
          officialScore: round2(dto.score),
          ceoDeduction: 0,
          ceoDeductionNote: null,
          status: 'AVAILABLE',
          pmSubmittedById: actorId,
          pmSubmittedAt: now,
        },
        create: {
          taskId: task.id,
          employeeId: task.assignedToId,
          projectId: task.projectId,
          teamId: resolvedTeamId,
          evaluationPeriodId: period.id,
          pmScore: dto.score,
          officialScore: round2(dto.score),
          ceoDeduction: 0,
          ceoDeductionNote: null,
          status: 'AVAILABLE',
          pmSubmittedById: actorId,
          pmSubmittedAt: now,
        },
      });

      await tx.taskEvaluatorScore.create({
        data: {
          summaryId: summary.id,
          taskId: task.id,
          component: initialComponent,
          weight: 1,
          evaluatorId: actorId,
          score: dto.score,
          approvalStatus: 'APPROVED',
          submittedAt: now,
          approvedById: actorId,
          approvedAt: now,
        },
      });

      const componentsSnapshot = {
        [initialComponent]: { score: dto.score, approvalStatus: 'APPROVED' },
      };

      await tx.kpiHistoryEntry.create({
        data: {
          userId: task.assignedToId,
          evaluationPeriodId: period.id,
          teamId: resolvedTeamId,
          taskId: task.id,
          eventType: 'PM_EVALUATION_SUBMITTED',
          previousScore: null,
          updatedScore: round2(dto.score),
          scoreDelta: null,
          pmScore: dto.score,
          componentsSnapshot,
          reason: dto.note ?? 'Satisfaction evaluation submitted',
          authorizedById: actorId,
        },
      });

      await tx.auditLog.createMany({
        data: [
          {
            userId: actorId,
            userName: actor.fullName,
            userEmail: actor.email,
            userRole: actor.roleName,
            module: 'PERFORMANCE',
            action: 'PM_SATISFACTION_SUBMITTED',
            entityType: 'TaskSatisfactionSummary',
            entityId: String(summary.id),
            description: `${actor.fullName} submitted satisfaction score ${dto.score} for ${task.taskNumber}`,
            newValues: {
              taskId: Number(task.id),
              score: dto.score,
              component: initialComponent,
              periodKey: period.periodKey,
            },
            ipAddress: reqCtx?.ipAddress ?? null,
            userAgent: reqCtx?.userAgent ?? null,
          },
        ],
      });

      await this.weeklyKpiService.recalculateEmployeeAndSquadKpiInTx(
        tx,
        task.assignedToId,
        period.id,
      );

      return { summary, period };
    });

    return this.getTaskEvaluationDetail(taskId, actor);
  }

  async readApproveExecutiveComponent(
    taskId: number,
    actor: AuthenticatedUser,
    reqCtx?: RequestContext,
    dto?: AdjustExecutiveTaskScoreDto,
  ) {
    const effectiveSlugs = new Set(
      await this.authorizationService.getEffectivePermissions(actor.id),
    );
    const hasApprovePerm =
      Boolean(actor.isProtected) ||
      effectiveSlugs.has(PERMISSIONS.PERFORMANCE_APPROVE_TASK_EVALUATION);

    if (!hasApprovePerm) {
      throw new ForbiddenException(
        'You do not have permission to score or adjust executive task evaluations',
      );
    }

    const component = mapRoleNameToTaskComponent(actor.roleName);
    if (!component) {
      throw new ForbiddenException(
        'Only CTO, CPO, CFO, or CHRO role holders can submit an executive task score',
      );
    }

    const task = await this.prisma.task.findUnique({
      where: { id: BigInt(taskId) },
      include: {
        assignedTo: {
          select: { id: true, fullName: true, role: { select: { name: true } } },
        },
        project: {
          select: {
            id: true,
            status: true,
            teamId: true,
            teamSnapshot: { select: { teamId: true } },
          },
        },
        satisfactionSummary: {
          include: {
            evaluatorScores: true,
          },
        },
      },
    });

    if (!task) {
      throw new NotFoundException(`Task #${taskId} not found`);
    }
    if (task.project?.status === 'ARCHIVED') {
      throw new BadRequestException(
        'Cannot score tasks belonging to an archived project',
      );
    }

    if (task.status !== 'COMPLETED') {
      throw new BadRequestException(
        'Tasks must be completed before executive scoring',
      );
    }

    const isCLevelTask = C_LEVEL_ROLE_NAMES.has(
      (task.assignedTo?.role?.name ?? '').trim().toUpperCase(),
    );

    if (!task.satisfactionSummary && !isCLevelTask) {
      throw new NotFoundException(
        `No satisfaction evaluation found for task #${taskId}. PM evaluation must be submitted first.`,
      );
    }

    if (task.satisfactionSummary?.status === 'INVALIDATED') {
      throw new BadRequestException(
        'Cannot score or adjust an invalidated task evaluation',
      );
    }

    const existingSummary = task.satisfactionSummary;
    const existingExecEntry = existingSummary?.evaluatorScores.find(
      (s) => s.component === component && s.approvalStatus === 'APPROVED',
    );
    const hasExplicitScore = dto?.score !== undefined && dto?.score !== null;

    if (existingExecEntry && !hasExplicitScore) {
      throw new ConflictException(
        `${component} component has already been recorded for ${task.taskNumber}`,
      );
    }

    if (!existingSummary && !hasExplicitScore) {
      throw new BadRequestException(
        'A numeric score (0–100) is required when scoring a C-level task',
      );
    }

    const nextScore = hasExplicitScore
      ? dto!.score!
      : (existingSummary?.pmScore ?? 0);
    const actorId = BigInt(actor.id);
    const now = new Date();
    const resolvedTeamId =
      task.project?.teamId ?? task.project?.teamSnapshot?.teamId ?? null;
    const previousOfficialScore = existingSummary?.officialScore ?? null;

    await this.prisma.$transaction(async (tx) => {
      let summary = existingSummary;
      if (!summary) {
        const period = task.assignedPeriodId
          ? await tx.evaluationPeriod.findUniqueOrThrow({
            where: { id: task.assignedPeriodId },
          })
          : await this.evaluationPeriodService.ensurePeriodForDate(
            task.createdAt,
            tx,
          );
        if (!task.assignedPeriodId) {
          await tx.task.update({
            where: { id: task.id },
            data: { assignedPeriodId: period.id },
          });
        }
        const createdSummary = await tx.taskSatisfactionSummary.create({
          data: {
            taskId: task.id,
            employeeId: task.assignedToId,
            projectId: task.projectId,
            teamId: resolvedTeamId,
            evaluationPeriodId: period.id,
            pmScore: null,
            officialScore: round2(nextScore),
            ceoDeduction: 0,
            status: 'AVAILABLE',
            pmSubmittedById: actorId,
            pmSubmittedAt: now,
          },
          include: { evaluatorScores: true },
        });
        summary = createdSummary;
      }

      const targetRow = summary.evaluatorScores.find(
        (s) => s.component === component,
      );
      if (targetRow) {
        await tx.taskEvaluatorScore.update({
          where: { id: targetRow.id },
          data: {
            evaluatorId: actorId,
            score: nextScore,
            approvalStatus: 'APPROVED',
            approvedById: actorId,
            approvedAt: now,
          },
        });
      } else {
        await tx.taskEvaluatorScore.create({
          data: {
            summaryId: summary.id,
            taskId: task.id,
            component,
            weight: isCLevelTask ? 1 : TASK_EXEC_POOL_SHARE,
            evaluatorId: actorId,
            score: nextScore,
            approvalStatus: 'APPROVED',
            submittedAt: now,
            approvedById: actorId,
            approvedAt: now,
          },
        });
      }

      const allComponents = await tx.taskEvaluatorScore.findMany({
        where: { summaryId: summary.id },
      });

      const activeExecs = allComponents.filter(
        (c) => c.component !== 'PM' && c.approvalStatus === 'APPROVED',
      );
      const pmRow = allComponents.find((c) => c.component === 'PM');

      if (isCLevelTask) {
        if (activeExecs.length > 0) {
          const share = round2(1 / activeExecs.length);
          for (const execRow of activeExecs) {
            await tx.taskEvaluatorScore.update({
              where: { id: execRow.id },
              data: { weight: share },
            });
          }
        }
      } else if (pmRow && activeExecs.length > 0) {
        const eachExecWeight = round2(TASK_EXEC_POOL_SHARE / activeExecs.length);
        await tx.taskEvaluatorScore.update({
          where: { id: pmRow.id },
          data: { weight: TASK_PM_SHARE_WITH_EXEC },
        });
        for (const execRow of activeExecs) {
          await tx.taskEvaluatorScore.update({
            where: { id: execRow.id },
            data: { weight: eachExecWeight },
          });
        }
      }

      const newOfficialScore = this.computeWeightedOfficialScore(allComponents, {
        isCLevelTask,
        ceoDeduction: summary.ceoDeduction,
      });
      await tx.taskSatisfactionSummary.update({
        where: { id: summary.id },
        data: {
          officialScore: newOfficialScore,
          status: newOfficialScore !== null ? 'AVAILABLE' : 'PENDING',
        },
      });

      const snapshot: Record<string, { score: number; approvalStatus: string }> =
        {};
      for (const c of allComponents.filter((s) => s.approvalStatus === 'APPROVED')) {
        snapshot[c.component] = {
          score: c.score,
          approvalStatus: c.approvalStatus,
        };
      }

      const delta =
        previousOfficialScore !== null && newOfficialScore !== null
          ? round2(newOfficialScore - previousOfficialScore)
          : null;

      await tx.kpiHistoryEntry.create({
        data: {
          userId: summary.employeeId,
          evaluationPeriodId: summary.evaluationPeriodId,
          teamId: summary.teamId,
          taskId: task.id,
          eventType: 'EXEC_READ_APPROVED',
          previousScore: previousOfficialScore,
          updatedScore: newOfficialScore,
          scoreDelta: delta,
          pmScore: summary.pmScore,
          componentsSnapshot: snapshot,
          reason:
            dto?.note ??
            `${component} (${actor.fullName}) scored ${nextScore}`,
          authorizedById: actorId,
        },
      });

      await tx.auditLog.create({
        data: {
          userId: actorId,
          userName: actor.fullName,
          userEmail: actor.email,
          userRole: actor.roleName,
          module: 'PERFORMANCE',
          action: 'EXEC_READ_APPROVED',
          entityType: 'TaskEvaluatorScore',
          entityId: String(summary.id),
          description: `${component} (${actor.fullName}) set score ${nextScore} for ${task.taskNumber} (${previousOfficialScore ?? 'Pending'} -> ${newOfficialScore})`,
          oldValues: {
            officialScore: previousOfficialScore,
          },
          newValues: {
            component,
            score: nextScore,
            officialScore: newOfficialScore,
            note: dto?.note ?? null,
          },
          ipAddress: reqCtx?.ipAddress ?? null,
          userAgent: reqCtx?.userAgent ?? null,
        },
      });

      await this.weeklyKpiService.recalculateEmployeeAndSquadKpiInTx(
        tx,
        summary.employeeId,
        summary.evaluationPeriodId,
      );
    });

    return this.getTaskEvaluationDetail(taskId, actor);
  }

  async applyCeoTaskDeduction(
    taskId: number,
    dto: CeoTaskDeductionDto,
    actor: AuthenticatedUser,
    reqCtx?: RequestContext,
  ) {
    const effectiveSlugs = new Set(
      await this.authorizationService.getEffectivePermissions(actor.id),
    );
    const isCeo =
      Boolean(actor.isProtected) ||
      actor.roleName.trim().toUpperCase() === 'CEO';
    const hasPerm =
      Boolean(actor.isProtected) ||
      effectiveSlugs.has(PERMISSIONS.PERFORMANCE_CEO_TASK_DEDUCTION);

    if (!isCeo || !hasPerm) {
      throw new ForbiddenException(
        'Only CEO with permission may deduct points from a task evaluation score',
      );
    }

    const task = await this.prisma.task.findUnique({
      where: { id: BigInt(taskId) },
      include: {
        assignedTo: { select: { id: true, role: { select: { name: true } } } },
        project: { select: { status: true } },
        satisfactionSummary: { include: { evaluatorScores: true } },
      },
    });

    if (task?.project?.status === 'ARCHIVED') {
      throw new BadRequestException(
        'Cannot deduct points on tasks belonging to an archived project',
      );
    }

    if (!task || !task.satisfactionSummary || task.satisfactionSummary.status === 'INVALIDATED') {
      throw new BadRequestException(
        'Task must have an active satisfaction score before applying a CEO deduction',
      );
    }

    const isCLevelTask = C_LEVEL_ROLE_NAMES.has(
      (task.assignedTo?.role?.name ?? '').trim().toUpperCase(),
    );
    const summary = task.satisfactionSummary;
    const rawScore = this.computeWeightedOfficialScore(summary.evaluatorScores, {
      isCLevelTask,
      ceoDeduction: 0,
    });
    if (rawScore === null) {
      throw new BadRequestException(
        'At least one evaluation score is required before CEO deduction',
      );
    }

    const prevOfficial = summary.officialScore;
    const nextOfficial = clamp0To100(round2(rawScore - dto.deductionPoints));
    const actorId = BigInt(actor.id);

    await this.prisma.$transaction(async (tx) => {
      await tx.taskSatisfactionSummary.update({
        where: { id: summary.id },
        data: {
          ceoDeduction: dto.deductionPoints,
          ceoDeductionNote: dto.note ?? null,
          officialScore: nextOfficial,
        },
      });

      await tx.kpiHistoryEntry.create({
        data: {
          userId: summary.employeeId,
          evaluationPeriodId: summary.evaluationPeriodId,
          teamId: summary.teamId,
          taskId: task.id,
          eventType: 'CEO_TASK_DEDUCTION',
          previousScore: prevOfficial,
          updatedScore: nextOfficial,
          scoreDelta:
            prevOfficial !== null ? round2(nextOfficial - prevOfficial) : null,
          pmScore: summary.pmScore,
          reason:
            dto.note ??
            `CEO deducted ${dto.deductionPoints} pts (${prevOfficial ?? rawScore} -> ${nextOfficial})`,
          authorizedById: actorId,
        },
      });

      await tx.auditLog.create({
        data: {
          userId: actorId,
          userName: actor.fullName,
          userEmail: actor.email,
          userRole: actor.roleName,
          module: 'PERFORMANCE',
          action: 'CEO_TASK_DEDUCTION',
          entityType: 'TaskSatisfactionSummary',
          entityId: String(summary.id),
          description: `CEO (${actor.fullName}) deducted ${dto.deductionPoints} pts on ${task.taskNumber} (${prevOfficial ?? rawScore} -> ${nextOfficial})`,
          oldValues: {
            ceoDeduction: summary.ceoDeduction,
            officialScore: prevOfficial,
          },
          newValues: {
            ceoDeduction: dto.deductionPoints,
            officialScore: nextOfficial,
            note: dto.note ?? null,
          },
          ipAddress: reqCtx?.ipAddress ?? null,
          userAgent: reqCtx?.userAgent ?? null,
        },
      });

      await this.weeklyKpiService.recalculateEmployeeAndSquadKpiInTx(
        tx,
        summary.employeeId,
        summary.evaluationPeriodId,
      );
    });

    return this.getTaskEvaluationDetail(taskId, actor);
  }

  /**
   * Called when a completed task is reopened/reversed (Decision #2).
   */
  async invalidateTaskSatisfactionInTx(
    tx: Prisma.TransactionClient,
    taskId: bigint,
    actor: AuthenticatedUser,
    reason: string,
  ) {
    const summary = await tx.taskSatisfactionSummary.findUnique({
      where: { taskId },
      include: { evaluatorScores: true },
    });
    if (!summary || summary.status === 'INVALIDATED') return;

    const prevScore = summary.officialScore;
    await tx.taskSatisfactionSummary.update({
      where: { id: summary.id },
      data: {
        status: 'INVALIDATED',
        officialScore: null,
      },
    });

    await tx.kpiHistoryEntry.create({
      data: {
        userId: summary.employeeId,
        evaluationPeriodId: summary.evaluationPeriodId,
        teamId: summary.teamId,
        taskId,
        eventType: 'TASK_REOPENED_INVALIDATED',
        previousScore: prevScore,
        updatedScore: null,
        scoreDelta: prevScore !== null ? -prevScore : null,
        pmScore: summary.pmScore,
        reason,
        authorizedById: BigInt(actor.id),
      },
    });

    await this.weeklyKpiService.recalculateEmployeeAndSquadKpiInTx(
      tx,
      summary.employeeId,
      summary.evaluationPeriodId,
    );
  }

  async getTaskEvaluationDetail(taskId: number, actor: AuthenticatedUser) {
    const task = await this.prisma.task.findUnique({
      where: { id: BigInt(taskId) },
      include: {
        assignedTo: {
          select: { id: true, fullName: true, role: { select: { name: true } } },
        },
        project: {
          select: {
            id: true,
            name: true,
            team: { select: { id: true, name: true, pmId: true } },
            teamSnapshot: { select: { teamName: true, pmId: true } },
          },
        },
        taskWeight: {
          include: {
            proposedBy: { select: { id: true, fullName: true } },
            reviewedBy: { select: { id: true, fullName: true } },
          },
        },
        satisfactionSummary: {
          include: {
            evaluationPeriod: true,
            pmSubmittedBy: { select: { id: true, fullName: true } },
            evaluatorScores: {
              include: {
                approvedBy: {
                  select: { id: true, fullName: true, role: { select: { name: true } } },
                },
              },
              orderBy: { id: 'asc' },
            },
          },
        },
      },
    });

    if (!task) {
      throw new NotFoundException(`Task #${taskId} not found`);
    }

    const effectiveSlugs = new Set(
      await this.authorizationService.getEffectivePermissions(actor.id),
    );
    const actorId = BigInt(actor.id);
    const pmId =
      task.project?.team?.pmId ?? task.project?.teamSnapshot?.pmId ?? null;
    const isTaskPm = pmId !== null && pmId === actorId;
    const isAssignee = task.assignedToId === actorId;
    const hasGlobal =
      Boolean(actor.isProtected) ||
      effectiveSlugs.has(PERMISSIONS.PERFORMANCE_VIEW_ALL) ||
      effectiveSlugs.has(PERMISSIONS.TASKS_VIEW_ALL);

    if (!hasGlobal && !isTaskPm && !isAssignee) {
      throw new ForbiddenException(
        'You do not have access to this task performance evaluation',
      );
    }

    const execComp = mapRoleNameToTaskComponent(actor.roleName);
    const summary = task.satisfactionSummary;
    const isCLevelTask = C_LEVEL_ROLE_NAMES.has(
      (task.assignedTo?.role?.name ?? '').trim().toUpperCase(),
    );
    const approvedComponents = summary
      ? summary.evaluatorScores.filter((s) => s.approvalStatus === 'APPROVED')
      : [];
    const isCeoActor =
      Boolean(actor.isProtected) ||
      actor.roleName.trim().toUpperCase() === 'CEO';

    return {
      taskId: Number(task.id),
      taskNumber: task.taskNumber,
      taskTitle: task.title,
      taskStatus: task.status,
      completedAt: task.completedAt,
      assignee: {
        id: Number(task.assignedTo.id),
        fullName: task.assignedTo.fullName,
        roleName: task.assignedTo.role.name,
      },
      project: task.project
        ? {
          id: Number(task.project.id),
          name: task.project.name,
          teamName:
            task.project.team?.name ??
            task.project.teamSnapshot?.teamName ??
            null,
        }
        : null,
      taskWeight: task.taskWeight
        ? {
          id: Number(task.taskWeight.id),
          category: task.taskWeight.category,
          proposedWeight: task.taskWeight.proposedWeight,
          proposedXp: Math.round(task.taskWeight.proposedWeight * 10),
          approvedWeight: task.taskWeight.approvedWeight,
          approvedXp:
            task.taskWeight.approvedWeight !== null
              ? Math.round(task.taskWeight.approvedWeight * 10)
              : null,
          status: task.taskWeight.status,
          reviewNote: task.taskWeight.reviewNote,
          reviewedAt: task.taskWeight.reviewedAt,
        }
        : null,
      evaluation: summary
        ? {
          id: Number(summary.id),
          evaluationPeriod: {
            id: Number(summary.evaluationPeriod.id),
            periodKey: summary.evaluationPeriod.periodKey,
            label: summary.evaluationPeriod.label,
          },
          pmScore: summary.pmScore,
          officialScore: summary.officialScore,
          ceoDeduction: summary.ceoDeduction,
          ceoDeductionNote: summary.ceoDeductionNote,
          isCLevelTask,
          status: summary.status,
          pmSubmittedAt: summary.pmSubmittedAt,
          pmSubmittedByName: summary.pmSubmittedBy?.fullName ?? null,
          hasExecutiveAdjustment: approvedComponents.some(
            (c) => c.component !== 'PM',
          ),
          components: approvedComponents.map((s) => ({
            id: Number(s.id),
            component: s.component,
            weight: s.weight,
            score: s.score,
            approvalStatus: s.approvalStatus,
            submittedAt: s.submittedAt,
            approvedAt: s.approvedAt,
            approvedByName: s.approvedBy?.fullName ?? null,
          })),
        }
        : null,
      capabilities: {
        canProposeWeight:
          (hasGlobal || isTaskPm || effectiveSlugs.has(PERMISSIONS.TASKS_CREATE)) &&
          (!task.taskWeight || task.taskWeight.status === 'PENDING'),
        canReviewWeight:
          (Boolean(actor.isProtected) ||
            effectiveSlugs.has(PERMISSIONS.PERFORMANCE_REVIEW_TASK_WEIGHTS)) &&
          task.taskWeight !== null &&
          task.taskWeight.proposedById !== actorId,
        canSubmitPmScore:
          task.status === 'COMPLETED' &&
          !isCLevelTask &&
          (!summary || summary.status === 'INVALIDATED') &&
          (Boolean(actor.isProtected) ||
            (effectiveSlugs.has(PERMISSIONS.PERFORMANCE_SUBMIT_TASK_EVALUATION) &&
              (task.projectId === null
                ? effectiveSlugs.has(PERMISSIONS.TASKS_REVIEW_GENERAL) ||
                effectiveSlugs.has(PERMISSIONS.PERFORMANCE_VIEW_ALL)
                : isTaskPm))),
        canReadApproveExecutive:
          Boolean(execComp) &&
          task.status === 'COMPLETED' &&
          (isCLevelTask || (Boolean(summary) && summary?.status !== 'INVALIDATED')) &&
          (Boolean(actor.isProtected) ||
            effectiveSlugs.has(PERMISSIONS.PERFORMANCE_APPROVE_TASK_EVALUATION)),
        canCeoApplyDeduction:
          isCeoActor &&
          (Boolean(actor.isProtected) ||
            effectiveSlugs.has(PERMISSIONS.PERFORMANCE_CEO_TASK_DEDUCTION)) &&
          Boolean(summary && summary.status !== 'INVALIDATED' && summary.officialScore !== null),
        executiveComponent: execComp,
      },
    };
  }

  async listExecutiveApprovalQueue(
    actor: AuthenticatedUser,
    query?: QueryPerformanceDto,
  ) {
    const effectiveSlugs = new Set(
      await this.authorizationService.getEffectivePermissions(actor.id),
    );
    const hasPerm =
      Boolean(actor.isProtected) ||
      effectiveSlugs.has(PERMISSIONS.PERFORMANCE_APPROVE_TASK_EVALUATION) ||
      effectiveSlugs.has(PERMISSIONS.PERFORMANCE_CEO_TASK_DEDUCTION) ||
      effectiveSlugs.has(PERMISSIONS.PERFORMANCE_VIEW_ALL);
    if (!hasPerm) {
      throw new ForbiddenException(
        'You do not have permission to view executive task evaluations',
      );
    }

    const comp = mapRoleNameToTaskComponent(actor.roleName);
    const isCeoActor =
      Boolean(actor.isProtected) ||
      actor.roleName.trim().toUpperCase() === 'CEO';
    const canAdjustPerm =
      Boolean(actor.isProtected) ||
      effectiveSlugs.has(PERMISSIONS.PERFORMANCE_APPROVE_TASK_EVALUATION);
    const canCeoDeductPerm =
      isCeoActor &&
      (Boolean(actor.isProtected) ||
        effectiveSlugs.has(PERMISSIONS.PERFORMANCE_CEO_TASK_DEDUCTION));

    const tasks = await this.prisma.task.findMany({
      where: {
        status: 'COMPLETED',
        AND: [
          {
            OR: [{ projectId: null }, { project: { status: 'ACTIVE' } }],
          },
          {
            OR: [
              { satisfactionSummary: { status: { not: 'INVALIDATED' } } },
              {
                assignedTo: {
                  role: { name: { in: ['CTO', 'CFO', 'CHRO', 'CPO'] } },
                },
              },
            ],
          },
        ],
        ...(query?.projectId ? { projectId: BigInt(query.projectId) } : {}),
        ...(query?.teamId
          ? {
            project: {
              OR: [
                { teamId: BigInt(query.teamId) },
                { teamSnapshot: { teamId: BigInt(query.teamId) } },
              ],
            },
          }
          : {}),
        ...(query?.evaluationPeriodId
          ? { assignedPeriodId: BigInt(query.evaluationPeriodId) }
          : {}),
      },
      include: {
        assignedPeriod: true,
        assignedTo: {
          select: {
            id: true,
            fullName: true,
            profilePicture: true,
            role: { select: { name: true } },
          },
        },
        project: {
          select: {
            id: true,
            name: true,
            team: { select: { id: true, name: true, pmId: true } },
            teamSnapshot: { select: { teamId: true, teamName: true, pmId: true } },
          },
        },
        satisfactionSummary: {
          include: {
            evaluationPeriod: true,
            pmSubmittedBy: { select: { id: true, fullName: true } },
            evaluatorScores: {
              where: { approvalStatus: 'APPROVED' },
              include: { approvedBy: { select: { id: true, fullName: true } } },
              orderBy: { id: 'asc' },
            },
          },
        },
      },
      orderBy: [{ completedAt: 'desc' }, { id: 'desc' }],
    });

    return tasks.map((t) => {
      const s = t.satisfactionSummary;
      const validSummary = s && s.status !== 'INVALIDATED' ? s : null;
      const execScores =
        validSummary?.evaluatorScores.filter((e) => e.component !== 'PM') ?? [];
      const myExecScore = comp
        ? execScores.find((e) => e.component === comp)
        : undefined;
      const empRoleUpper = t.assignedTo.role.name.trim().toUpperCase();
      const teamPmId =
        t.project?.team?.pmId ?? t.project?.teamSnapshot?.pmId ?? null;
      const isCLevel = C_LEVEL_ROLE_NAMES.has(empRoleUpper);
      const isPm =
        empRoleUpper === 'PROJECT MANAGER' ||
        (teamPmId !== null && teamPmId === t.assignedTo.id);
      const isSelfEvaluated =
        validSummary?.pmSubmittedById !== null &&
        validSummary?.pmSubmittedById === t.assignedTo.id;
      const isPriorityHighlight = isCLevel || isPm || isSelfEvaluated;
      const highlightReason: 'C_LEVEL' | 'PM' | 'SELF_EVALUATED' | null =
        isCLevel
          ? 'C_LEVEL'
          : isPm
            ? 'PM'
            : isSelfEvaluated
              ? 'SELF_EVALUATED'
              : null;

      const resolvedTeamId =
        t.project?.team?.id ?? t.project?.teamSnapshot?.teamId ?? null;
      const resolvedTeamName =
        t.project?.team?.name ?? t.project?.teamSnapshot?.teamName ?? null;
      const periodObj = validSummary?.evaluationPeriod ?? t.assignedPeriod;

      return {
        id: validSummary ? Number(validSummary.id) : Number(t.id),
        taskId: Number(t.id),
        taskNumber: t.taskNumber,
        taskTitle: t.title,
        taskDescription: t.description,
        completedAt: t.completedAt,
        component: comp ?? 'EXEC',
        weight:
          myExecScore?.weight ??
          (isCLevel
            ? 1 / Math.max(1, execScores.length + 1)
            : execScores.length === 0
              ? 0.6
              : 0.6 / (execScores.length + 1)),
        provisionalScore:
          myExecScore?.score ?? validSummary?.pmScore ?? validSummary?.officialScore ?? null,
        pmScore: validSummary?.pmScore ?? null,
        officialTaskScore: validSummary?.officialScore ?? null,
        ceoDeduction: validSummary?.ceoDeduction ?? 0,
        ceoDeductionNote: validSummary?.ceoDeductionNote ?? null,
        isCLevelTask: isCLevel,
        approvalStatus: isCLevel
          ? execScores.length >= 4
            ? ('APPROVED' as const)
            : execScores.length > 0
              ? ('PROVISIONAL' as const)
              : ('PENDING' as const)
          : execScores.length > 0
            ? ('APPROVED' as const)
            : ('PROVISIONAL' as const),
        hasExecutiveAdjustment: execScores.length > 0,
        execAdjustmentCount: execScores.length,
        execComponents: execScores.map((e) => ({
          component: e.component,
          weight: e.weight,
          score: e.score,
          approvedByName: e.approvedBy?.fullName ?? null,
          approvedAt: e.approvedAt,
        })),
        myAdjustedScore: myExecScore?.score ?? null,
        canReadApprove: Boolean(comp && canAdjustPerm),
        canCeoDeduct: Boolean(
          canCeoDeductPerm &&
          validSummary &&
          validSummary.officialScore !== null,
        ),
        approvedAt: myExecScore?.approvedAt ?? null,
        approvedByName: myExecScore?.approvedBy?.fullName ?? null,
        submittedAt:
          validSummary?.pmSubmittedAt ?? t.completedAt ?? t.createdAt,
        pmName: validSummary?.pmSubmittedBy?.fullName ?? null,
        isPriorityHighlight,
        highlightReason,
        employee: {
          id: Number(t.assignedTo.id),
          fullName: t.assignedTo.fullName,
          profilePicture: t.assignedTo.profilePicture,
          roleName: t.assignedTo.role.name,
        },
        projectName: t.project?.name ?? 'General / Company Task',
        teamId: resolvedTeamId !== null ? Number(resolvedTeamId) : null,
        teamName: resolvedTeamName,
        evaluationPeriod: periodObj
          ? {
            id: Number(periodObj.id),
            periodKey: periodObj.periodKey,
            label: periodObj.label,
          }
          : null,
      };
    });
  }
}
