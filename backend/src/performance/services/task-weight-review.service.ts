import {
  BadRequestException,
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
  computeXpForWeight,
  TASK_WEIGHT_PRESETS,
  TaskWeightCategory,
} from '../performance.constants';
import {
  ProposeTaskWeightDto,
  QueryPerformanceDto,
  ReviewTaskWeightDto,
} from '../dto/performance-requests.dto';
import { XpCalculationService } from './xp-calculation.service';

@Injectable()
export class TaskWeightReviewService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authorizationService: AuthorizationService,
    private readonly xpCalculationService: XpCalculationService,
  ) { }

  resolveProposedWeightValue(dto: ProposeTaskWeightDto): number {
    if (dto.category === 'CUSTOM') {
      if (dto.proposedWeight === undefined || dto.proposedWeight === null) {
        throw new BadRequestException(
          'A numeric weight is required when selecting Custom task category',
        );
      }
      return dto.proposedWeight;
    }
    return TASK_WEIGHT_PRESETS[dto.category];
  }

  async proposeOrReviseWeightInTx(
    tx: Prisma.TransactionClient,
    taskId: bigint,
    dto: ProposeTaskWeightDto,
    actor: AuthenticatedUser,
    reqCtx?: RequestContext,
  ) {
    const task = await tx.task.findUnique({
      where: { id: taskId },
      include: {
        project: {
          select: {
            id: true,
            name: true,
            status: true,
            team: { select: { pmId: true } },
            teamSnapshot: { select: { pmId: true } },
          },
        },
        taskWeight: true,
      },
    });
    if (!task) {
      throw new NotFoundException(`Task #${taskId} not found`);
    }
    if (task.project?.status === 'ARCHIVED') {
      throw new BadRequestException(
        'Tasks belonging to an archived project cannot have weights proposed or revised',
      );
    }

    const actorId = BigInt(actor.id);
    const pmId =
      task.project?.team?.pmId ?? task.project?.teamSnapshot?.pmId ?? null;
    const isTaskPm = pmId !== null && pmId === actorId;
    const effectiveSlugs = new Set(
      await this.authorizationService.getEffectivePermissions(actor.id),
    );
    const hasGlobalTaskAccess =
      Boolean(actor.isProtected) ||
      effectiveSlugs.has(PERMISSIONS.TASKS_VIEW_ALL);
    const canPropose =
      hasGlobalTaskAccess ||
      isTaskPm ||
      effectiveSlugs.has(PERMISSIONS.TASKS_CREATE) ||
      effectiveSlugs.has(PERMISSIONS.TASKS_MANAGE_TEAM_TASKS);

    if (!canPropose) {
      throw new ForbiddenException(
        'You are not authorized to propose or revise weights for this task',
      );
    }

    const proposedWeight = this.resolveProposedWeightValue(dto);
    const existing = task.taskWeight;

    if (existing) {
      if (existing.status !== 'PENDING') {
        throw new BadRequestException(
          `Cannot revise task weight once it is already ${existing.status}. CHRO review/modification is required.`,
        );
      }

      const updated = await tx.taskWeight.update({
        where: { id: existing.id },
        data: {
          category: dto.category,
          proposedWeight,
          proposedById: actorId,
          reviewNote: dto.note ?? existing.reviewNote,
        },
      });

      await tx.taskWeightHistory.create({
        data: {
          taskWeightId: existing.id,
          taskId: task.id,
          action: 'PM_REVISED',
          category: dto.category,
          proposedWeight,
          approvedWeight: null,
          status: 'PENDING',
          actorId,
          note: dto.note ?? 'Revised pending weight proposal',
        },
      });

      await tx.auditLog.create({
        data: {
          userId: actorId,
          userName: actor.fullName,
          userEmail: actor.email,
          userRole: actor.roleName,
          module: 'PERFORMANCE',
          action: 'TASK_WEIGHT_REVISED',
          entityType: 'TaskWeight',
          entityId: String(updated.id),
          description: `Revised pending weight proposal for ${task.taskNumber} from ${existing.proposedWeight} to ${proposedWeight} (${dto.category})`,
          oldValues: {
            category: existing.category,
            proposedWeight: existing.proposedWeight,
          },
          newValues: {
            category: dto.category,
            proposedWeight,
          },
          ipAddress: reqCtx?.ipAddress ?? null,
          userAgent: reqCtx?.userAgent ?? null,
        },
      });

      if (task.status === 'COMPLETED') {
        await this.xpCalculationService.reconcileTaskXpInTx(
          tx,
          task.id,
          {
            id: actorId,
            fullName: actor.fullName,
            email: actor.email,
            roleName: actor.roleName,
          },
          dto.note ?? `Provisional weight revised for ${task.taskNumber}`,
          reqCtx,
        );
      }

      return updated;
    }

    const created = await tx.taskWeight.create({
      data: {
        taskId: task.id,
        category: dto.category,
        proposedWeight,
        status: 'PENDING',
        proposedById: actorId,
        reviewNote: dto.note ?? null,
      },
    });

    await tx.taskWeightHistory.create({
      data: {
        taskWeightId: created.id,
        taskId: task.id,
        action: 'PROPOSED',
        category: dto.category,
        proposedWeight,
        approvedWeight: null,
        status: 'PENDING',
        actorId,
        note: dto.note ?? null,
      },
    });

    await tx.auditLog.create({
      data: {
        userId: actorId,
        userName: actor.fullName,
        userEmail: actor.email,
        userRole: actor.roleName,
        module: 'PERFORMANCE',
        action: 'TASK_WEIGHT_PROPOSED',
        entityType: 'TaskWeight',
        entityId: String(created.id),
        description: `Proposed weight ${proposedWeight} (${dto.category}, ${computeXpForWeight(proposedWeight)} XP) for task ${task.taskNumber}`,
        newValues: {
          taskId: Number(task.id),
          category: dto.category,
          proposedWeight,
          proposedXp: computeXpForWeight(proposedWeight),
        },
        ipAddress: reqCtx?.ipAddress ?? null,
        userAgent: reqCtx?.userAgent ?? null,
      },
    });

    if (task.status === 'COMPLETED') {
      await this.xpCalculationService.reconcileTaskXpInTx(
        tx,
        task.id,
        {
          id: actorId,
          fullName: actor.fullName,
          email: actor.email,
          roleName: actor.roleName,
        },
        dto.note ?? `Provisional weight proposed for ${task.taskNumber}`,
        reqCtx,
      );
    }

    return created;
  }

  private serializeTaskWeightSummary(weight: {
    id: bigint;
    taskId: bigint;
    category: string;
    proposedWeight: number;
    approvedWeight: number | null;
    status: string;
    reviewNote: string | null;
    reviewedAt: Date | null;
  }) {
    return {
      id: Number(weight.id),
      taskId: Number(weight.taskId),
      category: weight.category as TaskWeightCategory,
      proposedWeight: weight.proposedWeight,
      proposedXp: computeXpForWeight(weight.proposedWeight),
      approvedWeight: weight.approvedWeight,
      approvedXp:
        weight.approvedWeight !== null
          ? computeXpForWeight(weight.approvedWeight)
          : null,
      status: weight.status,
      reviewNote: weight.reviewNote,
      reviewedAt: weight.reviewedAt,
    };
  }

  async proposeOrReviseWeight(
    taskId: number,
    dto: ProposeTaskWeightDto,
    actor: AuthenticatedUser,
    reqCtx?: RequestContext,
  ) {
    const saved = await this.prisma.$transaction((tx) =>
      this.proposeOrReviseWeightInTx(tx, BigInt(taskId), dto, actor, reqCtx),
    );
    return this.serializeTaskWeightSummary(saved);
  }

  async reviewWeight(
    weightId: number,
    dto: ReviewTaskWeightDto,
    actor: AuthenticatedUser,
    reqCtx?: RequestContext,
  ) {
    const effectiveSlugs = new Set(
      await this.authorizationService.getEffectivePermissions(actor.id),
    );
    const hasReviewPerm =
      Boolean(actor.isProtected) ||
      effectiveSlugs.has(PERMISSIONS.PERFORMANCE_REVIEW_TASK_WEIGHTS);
    const hasModifyPerm =
      Boolean(actor.isProtected) ||
      effectiveSlugs.has(PERMISSIONS.PERFORMANCE_MODIFY_TASK_WEIGHTS);

    if (!hasReviewPerm) {
      throw new ForbiddenException(
        'You do not have permission to review task weights',
      );
    }

    const existing = await this.prisma.taskWeight.findUnique({
      where: { id: BigInt(weightId) },
      include: {
        task: {
          select: {
            id: true,
            taskNumber: true,
            title: true,
            status: true,
            assignedToId: true,
            project: { select: { status: true } },
          },
        },
      },
    });

    if (!existing) {
      throw new NotFoundException(`Task weight proposal #${weightId} not found`);
    }
    if (existing.task.project?.status === 'ARCHIVED') {
      throw new BadRequestException(
        'Cannot review task weights for an archived project',
      );
    }

    const actorId = BigInt(actor.id);

    // PM cannot approve or finalize their own proposed weight
    if (existing.proposedById !== null && existing.proposedById === actorId) {
      throw new ForbiddenException(
        'You cannot approve, modify, or finalize your own proposed task weight',
      );
    }

    const isAlreadyFinalized = existing.status !== 'PENDING';
    if ((dto.decision === 'MODIFY' || isAlreadyFinalized) && !hasModifyPerm) {
      throw new ForbiddenException(
        'You do not have permission to modify task weights',
      );
    }

    let nextStatus: 'APPROVED';
    let nextApprovedWeight: number;
    let historyAction: string;
    let auditAction: 'TASK_WEIGHT_APPROVED' | 'TASK_WEIGHT_MODIFIED';

    if (dto.decision === 'MODIFY') {
      if (dto.approvedWeight === undefined || dto.approvedWeight === null) {
        throw new BadRequestException(
          'approvedWeight is required when modifying a task weight',
        );
      }
      nextStatus = 'APPROVED';
      nextApprovedWeight = dto.approvedWeight;
      historyAction = isAlreadyFinalized
        ? 'CHRO_POST_MODIFIED'
        : 'CHRO_MODIFIED_AND_APPROVED';
      auditAction = 'TASK_WEIGHT_MODIFIED';
    } else {
      nextStatus = 'APPROVED';
      nextApprovedWeight = dto.approvedWeight ?? existing.proposedWeight;
      historyAction = 'CHRO_APPROVED';
      auditAction = 'TASK_WEIGHT_APPROVED';
    }

    const now = new Date();

    const updated = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.taskWeight.update({
        where: { id: existing.id },
        data: {
          status: nextStatus,
          approvedWeight: nextApprovedWeight,
          reviewedById: actorId,
          reviewedAt: now,
          reviewNote: dto.reviewNote ?? null,
        },
      });

      await tx.taskWeightHistory.create({
        data: {
          taskWeightId: existing.id,
          taskId: existing.taskId,
          action: historyAction,
          category: existing.category,
          proposedWeight: existing.proposedWeight,
          approvedWeight: nextApprovedWeight,
          status: nextStatus,
          actorId,
          note: dto.reviewNote ?? null,
        },
      });

      await tx.auditLog.create({
        data: {
          userId: actorId,
          userName: actor.fullName,
          userEmail: actor.email,
          userRole: actor.roleName,
          module: 'PERFORMANCE',
          action: auditAction,
          entityType: 'TaskWeight',
          entityId: String(saved.id),
          description: `${historyAction} for ${existing.task.taskNumber} (proposed=${existing.proposedWeight}, approved=${nextApprovedWeight ?? 'null'})`,
          oldValues: {
            status: existing.status,
            approvedWeight: existing.approvedWeight,
          },
          newValues: {
            status: nextStatus,
            approvedWeight: nextApprovedWeight,
            reviewNote: dto.reviewNote ?? null,
          },
          ipAddress: reqCtx?.ipAddress ?? null,
          userAgent: reqCtx?.userAgent ?? null,
        },
      });

      // Reconcile XP atomically (credits XP if task is COMPLETED, adjusts delta on modification, reverses if rejected)
      await this.xpCalculationService.reconcileTaskXpInTx(
        tx,
        existing.taskId,
        {
          id: actorId,
          fullName: actor.fullName,
          email: actor.email,
          roleName: actor.roleName,
        },
        dto.reviewNote ?? `${historyAction} on ${existing.task.taskNumber}`,
        reqCtx,
      );

      return saved;
    });

    return this.serializeTaskWeightSummary(updated);
  }

  async listWeightReviews(query: QueryPerformanceDto, actor: AuthenticatedUser) {
    const effectiveSlugs = new Set(
      await this.authorizationService.getEffectivePermissions(actor.id),
    );
    const canReview =
      Boolean(actor.isProtected) ||
      effectiveSlugs.has(PERMISSIONS.PERFORMANCE_REVIEW_TASK_WEIGHTS) ||
      effectiveSlugs.has(PERMISSIONS.PERFORMANCE_VIEW_ALL);
    const canViewTeam = effectiveSlugs.has(PERMISSIONS.PERFORMANCE_VIEW_TEAM);

    if (!canReview && !canViewTeam) {
      throw new ForbiddenException(
        'You do not have permission to view task weight reviews',
      );
    }

    const where: Prisma.TaskWeightWhereInput = {
      status: query.status ? query.status : { not: 'REJECTED' },
    };
    const taskFilter: Prisma.TaskWhereInput = {
      OR: [{ projectId: null }, { project: { status: 'ACTIVE' } }],
    };
    if (query.projectId) {
      taskFilter.projectId = BigInt(query.projectId);
    }
    if (query.teamId) {
      const teamBig = BigInt(query.teamId);
      taskFilter.project = {
        OR: [{ teamId: teamBig }, { teamSnapshot: { teamId: teamBig } }],
      };
    }
    if (!canReview && canViewTeam) {
      const actorId = BigInt(actor.id);
      taskFilter.project = {
        ...(taskFilter.project as Prisma.ProjectWhereInput | undefined),
        AND: [
          {
            OR: [
              { team: { pmId: actorId } },
              { teamSnapshot: { pmId: actorId } },
            ],
          },
        ],
      };
    }
    if (Object.keys(taskFilter).length > 0) {
      where.task = taskFilter;
    }

    const items = await this.prisma.taskWeight.findMany({
      where,
      include: {
        proposedBy: {
          select: { id: true, fullName: true, role: { select: { name: true } } },
        },
        reviewedBy: {
          select: { id: true, fullName: true, role: { select: { name: true } } },
        },
        task: {
          select: {
            id: true,
            taskNumber: true,
            title: true,
            description: true,
            status: true,
            completedAt: true,
            assignedPeriod: {
              select: { id: true, periodKey: true, label: true },
            },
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
            xpTransactions: {
              orderBy: { createdAt: 'desc' },
              include: {
                authorizedBy: { select: { id: true, fullName: true } },
              },
            },
          },
        },
        history: {
          orderBy: { createdAt: 'desc' },
          include: {
            actor: {
              select: {
                id: true,
                fullName: true,
                role: { select: { name: true } },
              },
            },
          },
        },
      },
      orderBy: [{ status: 'asc' }, { updatedAt: 'desc' }],
    });

    return items.map((w) => {
      const assigneeRoleUpper = w.task.assignedTo.role.name.trim().toUpperCase();
      const teamPmId =
        w.task.project?.team?.pmId ?? w.task.project?.teamSnapshot?.pmId ?? null;
      const isAssigneeCLevel = C_LEVEL_ROLE_NAMES.has(assigneeRoleUpper);
      const isAssigneePm =
        assigneeRoleUpper === 'PROJECT MANAGER' ||
        (teamPmId !== null && teamPmId === w.task.assignedTo.id);
      const isSelfAssigned =
        w.proposedBy !== null && w.proposedBy.id === w.task.assignedTo.id;
      const isPriorityHighlight =
        isAssigneeCLevel || isAssigneePm || isSelfAssigned;
      const highlightReason: 'C_LEVEL' | 'PM' | 'SELF_ASSIGNED' | null =
        isAssigneeCLevel
          ? 'C_LEVEL'
          : isAssigneePm
            ? 'PM'
            : isSelfAssigned
              ? 'SELF_ASSIGNED'
              : null;
      const resolvedTeamId =
        w.task.project?.team?.id ?? w.task.project?.teamSnapshot?.teamId ?? null;
      const effectiveWeight = w.approvedWeight ?? w.proposedWeight;

      return {
        id: Number(w.id),
        taskId: Number(w.taskId),
        taskNumber: w.task.taskNumber,
        taskTitle: w.task.title,
        taskDescription: w.task.description,
        taskStatus: w.task.status,
        completedAt: w.task.completedAt,
        evaluationPeriod: w.task.assignedPeriod
          ? {
            id: Number(w.task.assignedPeriod.id),
            periodKey: w.task.assignedPeriod.periodKey,
            label: w.task.assignedPeriod.label,
          }
          : null,
        project: w.task.project
          ? {
            id: Number(w.task.project.id),
            name: w.task.project.name,
            teamId: resolvedTeamId !== null ? Number(resolvedTeamId) : null,
            teamName:
              w.task.project.team?.name ??
              w.task.project.teamSnapshot?.teamName ??
              null,
          }
          : null,
        assignee: {
          id: Number(w.task.assignedTo.id),
          fullName: w.task.assignedTo.fullName,
          profilePicture: w.task.assignedTo.profilePicture,
          roleName: w.task.assignedTo.role.name,
        },
        isPriorityHighlight,
        highlightReason,
        category: w.category,
        proposedWeight: w.proposedWeight,
        proposedXp: computeXpForWeight(w.proposedWeight),
        approvedWeight: w.approvedWeight,
        approvedXp:
          w.approvedWeight !== null ? computeXpForWeight(w.approvedWeight) : null,
        effectiveWeight,
        effectiveXp: computeXpForWeight(effectiveWeight),
        status: w.status,
        reviewNote: w.reviewNote,
        reviewedAt: w.reviewedAt,
        proposedBy: w.proposedBy
          ? {
            id: Number(w.proposedBy.id),
            fullName: w.proposedBy.fullName,
            roleName: w.proposedBy.role.name,
          }
          : null,
        reviewedBy: w.reviewedBy
          ? {
            id: Number(w.reviewedBy.id),
            fullName: w.reviewedBy.fullName,
            roleName: w.reviewedBy.role.name,
          }
          : null,
        xpAwardedTotal: w.task.xpTransactions.reduce(
          (sum, tx) => sum + tx.xpDelta,
          0,
        ),
        xpTransactions: w.task.xpTransactions.map((tx) => ({
          id: Number(tx.id),
          transactionType: tx.transactionType,
          xpDelta: tx.xpDelta,
          previousWeight: tx.previousWeight,
          newWeight: tx.newWeight,
          createdAt: tx.createdAt,
          authorizedByName: tx.authorizedBy?.fullName ?? null,
        })),
        history: w.history.map((h) => ({
          id: Number(h.id),
          action: h.action,
          category: h.category,
          proposedWeight: h.proposedWeight,
          approvedWeight: h.approvedWeight,
          status: h.status,
          note: h.note,
          createdAt: h.createdAt,
          actor: h.actor
            ? {
              id: Number(h.actor.id),
              fullName: h.actor.fullName,
              roleName: h.actor.role.name,
            }
            : null,
        })),
      };
    });
  }
}
