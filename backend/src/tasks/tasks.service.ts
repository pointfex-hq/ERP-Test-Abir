import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { EvaluationPeriodService } from '../performance/services/evaluation-period.service';
import { XpCalculationService } from '../performance/services/xp-calculation.service';
import { TaskWeightReviewService } from '../performance/services/task-weight-review.service';
import { TaskEvaluationService } from '../performance/services/task-evaluation.service';
import { WeeklyKpiService } from '../performance/services/weekly-kpi.service';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import { RequestContext } from '../common/utils/request-context.util';
import {
  ALLOWED_DIRECT_STATUS_TRANSITIONS,
  TaskPriority,
  TaskStatus,
} from './dto/task.constants';
import {
  AssignTaskDto,
  ChangeTaskStatusDto,
  CreateTaskDto,
  QueryTasksDto,
  ReviewTaskDto,
  SubmitReviewDto,
  UpdateTaskDto,
} from './dto/task-requests.dto';
import {
  isTaskOverdue,
  PaginatedTasksResponseDto,
  TaskAssignmentDto,
  TaskAttachmentDto,
  TaskCommentDto,
  TaskDetailDto,
  TaskManagementOverviewDto,
  TaskOverviewStatsDto,
  TasksByAssigneeSummaryDto,
  TasksByProjectSummaryDto,
  TaskSummaryDto,
  TaskUserRefDto,
} from './dto/task-response.dto';
import {
  TaskAuthContext,
  TaskAuthorizationService,
} from './services/task-authorization.service';

const TASK_SUMMARY_INCLUDE = {
  project: {
    select: {
      id: true,
      name: true,
      status: true,
      teamId: true,
      team: {
        select: {
          id: true,
          name: true,
          status: true,
          pmId: true,
          pm: { select: { fullName: true } },
        },
      },
      teamSnapshot: {
        select: {
          teamName: true,
          pmId: true,
          pmName: true,
        },
      },
    },
  },
  assignedTo: {
    select: {
      id: true,
      fullName: true,
      email: true,
      profilePicture: true,
      role: { select: { name: true } },
    },
  },
  assignments: {
    include: {
      assignedBy: {
        select: {
          id: true,
          fullName: true,
          email: true,
          profilePicture: true,
          role: { select: { name: true } },
        },
      },
      assignedTo: {
        select: {
          id: true,
          fullName: true,
          email: true,
          profilePicture: true,
          role: { select: { name: true } },
        },
      },
    },
    orderBy: [{ assignedAt: 'asc' as const }, { id: 'asc' as const }],
  },
  _count: {
    select: {
      comments: true,
      attachments: true,
      assignments: true,
    },
  },
  taskWeight: {
    select: {
      id: true,
      category: true,
      proposedWeight: true,
      approvedWeight: true,
      status: true,
      reviewNote: true,
    },
  },
  satisfactionSummary: {
    select: {
      pmScore: true,
      officialScore: true,
      status: true,
    },
  },
} satisfies Prisma.TaskInclude;

const TASK_DETAIL_INCLUDE = {
  ...TASK_SUMMARY_INCLUDE,
  comments: {
    include: {
      user: {
        select: {
          id: true,
          fullName: true,
          email: true,
          profilePicture: true,
          role: { select: { name: true } },
        },
      },
    },
    orderBy: [{ createdAt: 'asc' as const }, { id: 'asc' as const }],
  },
  attachments: {
    include: {
      uploadedBy: {
        select: {
          id: true,
          fullName: true,
          email: true,
          profilePicture: true,
          role: { select: { name: true } },
        },
      },
    },
    orderBy: { createdAt: 'desc' as const },
  },
} satisfies Prisma.TaskInclude;

@Injectable()
export class TasksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogsService: AuditLogsService,
    private readonly taskAuth: TaskAuthorizationService,
    @Optional() private readonly evaluationPeriodService?: EvaluationPeriodService,
    @Optional() private readonly xpCalculationService?: XpCalculationService,
    @Optional() private readonly taskWeightReviewService?: TaskWeightReviewService,
    @Optional() private readonly taskEvaluationService?: TaskEvaluationService,
    @Optional() private readonly weeklyKpiService?: WeeklyKpiService,
  ) {}

  private buildFilterWhere(
    baseWhere: Prisma.TaskWhereInput,
    query: QueryTasksDto,
    actorId?: bigint,
  ): Prisma.TaskWhereInput {
    const andClauses: Prisma.TaskWhereInput[] = [];
    if (Object.keys(baseWhere).length > 0) {
      andClauses.push(baseWhere);
    }

    if (query.search) {
      andClauses.push({
        OR: [
          { taskNumber: { contains: query.search, mode: 'insensitive' } },
          { title: { contains: query.search, mode: 'insensitive' } },
          { description: { contains: query.search, mode: 'insensitive' } },
          {
            project: {
              name: { contains: query.search, mode: 'insensitive' },
            },
          },
          {
            assignedTo: {
              fullName: { contains: query.search, mode: 'insensitive' },
            },
          },
        ],
      });
    }

    if (query.status) {
      andClauses.push({ status: query.status });
    }

    if (query.priority) {
      andClauses.push({ priority: query.priority });
    }

    if (query.generalOnly) {
      andClauses.push({ projectId: null });
    } else if (query.projectId) {
      andClauses.push({ projectId: BigInt(query.projectId) });
    }

    if (query.teamId) {
      const teamBig = BigInt(query.teamId);
      andClauses.push({
        project: {
          OR: [{ teamId: teamBig }, { teamSnapshot: { teamId: teamBig } }],
        },
      });
    }

    if (query.assignedToId) {
      andClauses.push({ assignedToId: BigInt(query.assignedToId) });
    }

    if (query.assignedToRoleId) {
      andClauses.push({
        assignedTo: { roleId: BigInt(query.assignedToRoleId) },
      });
    }

    if (query.assignedByMe && actorId !== undefined) {
      andClauses.push({
        assignments: {
          some: { isCurrent: true, assignedById: actorId },
        },
      });
    }

    if (query.overdue) {
      andClauses.push({
        deadline: { lt: new Date() },
        status: { notIn: ['COMPLETED', 'CANCELLED'] },
      });
    }

    return andClauses.length > 0 ? { AND: andClauses } : {};
  }

  private buildOrderBy(
    query: QueryTasksDto,
  ): Prisma.TaskOrderByWithRelationInput[] {
    const order = query.sortOrder ?? 'desc';
    switch (query.sortBy) {
      case 'deadline':
        return [{ deadline: order }, { createdAt: 'desc' }];
      case 'priority':
        return [{ priority: order }, { createdAt: 'desc' }];
      case 'status':
        return [{ status: order }, { createdAt: 'desc' }];
      case 'title':
        return [{ title: order }];
      case 'updatedAt':
        return [{ updatedAt: order }];
      case 'createdAt':
      default:
        return [{ createdAt: order }, { id: order }];
    }
  }

  private async computeStatsForWhere(
    scopeWhere: Prisma.TaskWhereInput,
  ): Promise<TaskOverviewStatsDto> {
    const now = new Date();
    const wrap = (extra: Prisma.TaskWhereInput): Prisma.TaskWhereInput =>
      Object.keys(scopeWhere).length > 0 ? { AND: [scopeWhere, extra] } : extra;

    const [
      totalTasks,
      todoTasks,
      inProgressTasks,
      inReviewTasks,
      completedTasks,
      blockedTasks,
      cancelledTasks,
      overdueTasks,
    ] = await Promise.all([
      this.prisma.task.count({ where: scopeWhere }),
      this.prisma.task.count({ where: wrap({ status: 'TODO' }) }),
      this.prisma.task.count({ where: wrap({ status: 'IN_PROGRESS' }) }),
      this.prisma.task.count({ where: wrap({ status: 'IN_REVIEW' }) }),
      this.prisma.task.count({ where: wrap({ status: 'COMPLETED' }) }),
      this.prisma.task.count({ where: wrap({ status: 'BLOCKED' }) }),
      this.prisma.task.count({ where: wrap({ status: 'CANCELLED' }) }),
      this.prisma.task.count({
        where: wrap({
          deadline: { lt: now },
          status: { notIn: ['COMPLETED', 'CANCELLED'] },
        }),
      }),
    ]);

    return {
      totalTasks,
      todoTasks,
      inProgressTasks,
      inReviewTasks,
      completedTasks,
      blockedTasks,
      cancelledTasks,
      overdueTasks,
    };
  }

  private async paginateTasks(
    scopeWhere: Prisma.TaskWhereInput,
    query: QueryTasksDto,
    ctx: TaskAuthContext,
  ): Promise<PaginatedTasksResponseDto> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 15;
    const skip = (page - 1) * limit;
    const where = this.buildFilterWhere(scopeWhere, query, ctx.actorId);
    const orderBy = this.buildOrderBy(query);

    const [total, rows, stats] = await Promise.all([
      this.prisma.task.count({ where }),
      this.prisma.task.findMany({
        where,
        include: TASK_SUMMARY_INCLUDE,
        orderBy,
        skip,
        take: limit,
      }),
      this.computeStatsForWhere(scopeWhere),
    ]);

    return {
      data: rows.map((row) =>
        TaskSummaryDto.fromEntity(
          row,
          this.taskAuth.computeCapabilities(row, ctx),
        ),
      ),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
      stats,
    };
  }

  async getMyTasks(
    query: QueryTasksDto,
    actor: AuthenticatedUser,
  ): Promise<PaginatedTasksResponseDto> {
    const ctx = await this.taskAuth.getAuthContext(actor);
    return this.paginateTasks({ assignedToId: ctx.actorId }, query, ctx);
  }

  async getManagedTasks(
    query: QueryTasksDto,
    actor: AuthenticatedUser,
  ): Promise<PaginatedTasksResponseDto> {
    const ctx = await this.taskAuth.getAuthContext(actor);
    if (!this.taskAuth.hasAnyManagementAccess(ctx)) {
      throw new ForbiddenException(
        'You do not have permission to access Task Management',
      );
    }

    const scopeWhere = this.taskAuth.buildManagedTasksWhere(ctx);
    return this.paginateTasks(scopeWhere, query, ctx);
  }

  async getManagementOverview(
    actor: AuthenticatedUser,
  ): Promise<TaskManagementOverviewDto> {
    const ctx = await this.taskAuth.getAuthContext(actor);
    if (!this.taskAuth.hasAnyManagementAccess(ctx)) {
      throw new ForbiddenException(
        'You do not have permission to view the Task Management overview',
      );
    }

    const scopeWhere = this.taskAuth.buildManagedTasksWhere(ctx);
    const scope: TaskManagementOverviewDto['scope'] =
      ctx.isProtected || ctx.hasGlobalViewAll
        ? 'COMPANY'
        : ctx.pmProjectIds.length > 0
          ? 'PROJECT_MANAGER'
          : 'DELEGATED';

    const [stats, tasksForAggregation, recentAssignments] = await Promise.all([
      this.computeStatsForWhere(scopeWhere),
      this.prisma.task.findMany({
        where: scopeWhere,
        select: {
          status: true,
          deadline: true,
          projectId: true,
          project: {
            select: {
              id: true,
              name: true,
              team: { select: { name: true } },
            },
          },
          assignedToId: true,
          assignedTo: {
            select: {
              id: true,
              fullName: true,
              email: true,
              profilePicture: true,
              role: { select: { name: true } },
            },
          },
        },
      }),
      this.prisma.taskAssignment.findMany({
        where: {
          task: scopeWhere,
        },
        include: {
          task: {
            select: {
              id: true,
              taskNumber: true,
              title: true,
              project: { select: { name: true } },
            },
          },
          assignedBy: {
            select: {
              id: true,
              fullName: true,
              email: true,
              profilePicture: true,
              role: { select: { name: true } },
            },
          },
          assignedTo: {
            select: {
              id: true,
              fullName: true,
              email: true,
              profilePicture: true,
              role: { select: { name: true } },
            },
          },
        },
        orderBy: [{ assignedAt: 'desc' }, { id: 'desc' }],
        take: 10,
      }),
    ]);

    const assigneeMap = new Map<string, TasksByAssigneeSummaryDto>();
    const projectMap = new Map<number, TasksByProjectSummaryDto>();

    if (scope !== 'COMPANY' && ctx.manageableProjectIds.length > 0) {
      const managedProjects = await this.prisma.project.findMany({
        where: {
          id: { in: ctx.manageableProjectIds.map((id) => BigInt(id)) },
          status: 'ACTIVE',
        },
        select: {
          id: true,
          name: true,
          team: {
            select: {
              name: true,
              members: {
                select: {
                  user: {
                    select: {
                      id: true,
                      fullName: true,
                      email: true,
                      profilePicture: true,
                      role: { select: { name: true } },
                    },
                  },
                },
              },
            },
          },
        },
      });

      for (const proj of managedProjects) {
        const pid = Number(proj.id);
        if (!projectMap.has(pid)) {
          projectMap.set(pid, {
            id: pid,
            name: proj.name,
            teamName: proj.team?.name ?? null,
            totalTasks: 0,
            activeTasks: 0,
            inReviewTasks: 0,
            completedTasks: 0,
          });
        }
        for (const m of proj.team?.members ?? []) {
          const key = m.user.id.toString();
          if (!assigneeMap.has(key)) {
            assigneeMap.set(key, {
              user: TaskUserRefDto.fromEntity(m.user),
              totalTasks: 0,
              todoTasks: 0,
              inProgressTasks: 0,
              inReviewTasks: 0,
              completedTasks: 0,
              overdueTasks: 0,
            });
          }
        }
      }
    }

    for (const t of tasksForAggregation) {
      const key = t.assignedToId.toString();
      let entry = assigneeMap.get(key);
      if (!entry) {
        entry = {
          user: TaskUserRefDto.fromEntity(t.assignedTo),
          totalTasks: 0,
          todoTasks: 0,
          inProgressTasks: 0,
          inReviewTasks: 0,
          completedTasks: 0,
          overdueTasks: 0,
        };
        assigneeMap.set(key, entry);
      }
      entry.totalTasks += 1;
      if (t.status === 'TODO') entry.todoTasks += 1;
      if (t.status === 'IN_PROGRESS') entry.inProgressTasks += 1;
      if (t.status === 'IN_REVIEW') entry.inReviewTasks += 1;
      if (t.status === 'COMPLETED') entry.completedTasks += 1;
      if (isTaskOverdue(t.status, t.deadline)) entry.overdueTasks += 1;

      if (t.projectId !== null && t.project) {
        const pid = Number(t.projectId);
        let pEntry = projectMap.get(pid);
        if (!pEntry) {
          pEntry = {
            id: pid,
            name: t.project.name,
            teamName: t.project.team?.name ?? null,
            totalTasks: 0,
            activeTasks: 0,
            inReviewTasks: 0,
            completedTasks: 0,
          };
          projectMap.set(pid, pEntry);
        }
        pEntry.totalTasks += 1;
        if (t.status === 'TODO' || t.status === 'IN_PROGRESS' || t.status === 'BLOCKED') {
          pEntry.activeTasks += 1;
        }
        if (t.status === 'IN_REVIEW') pEntry.inReviewTasks += 1;
        if (t.status === 'COMPLETED') pEntry.completedTasks += 1;
      }
    }

    const tasksByAssignee = Array.from(assigneeMap.values()).sort(
      (a, b) => b.totalTasks - a.totalTasks,
    );
    const projectsSummary = Array.from(projectMap.values()).sort((a, b) =>
      a.name.localeCompare(b.name),
    );

    return {
      scope,
      stats,
      tasksByAssignee,
      projectsSummary,
      recentAssignments: recentAssignments.map((a) => ({
        id: Number(a.id),
        taskId: Number(a.taskId),
        taskNumber: a.task.taskNumber,
        taskTitle: a.task.title,
        projectName: a.task.project?.name ?? null,
        assignedBy: TaskUserRefDto.fromEntity(a.assignedBy),
        assignedTo: TaskUserRefDto.fromEntity(a.assignedTo),
        assignedAt: a.assignedAt,
      })),
    };
  }

  async findOne(
    id: number,
    actor: AuthenticatedUser,
    reqCtx?: RequestContext,
  ): Promise<TaskDetailDto> {
    const [task, ctx] = await Promise.all([
      this.prisma.task.findUnique({
        where: { id: BigInt(id) },
        include: TASK_DETAIL_INCLUDE,
      }),
      this.taskAuth.getAuthContext(actor),
    ]);

    if (!task) {
      throw new NotFoundException(`Task #${id} not found`);
    }

    if (!this.taskAuth.canAccessTask(task, ctx)) {
      await this.auditLogsService.record({
        userId: actor.id,
        userName: actor.fullName,
        userEmail: actor.email,
        userRole: actor.roleName,
        module: 'TASKS',
        action: 'UNAUTHORIZED_ACCESS',
        entityType: 'Task',
        entityId: String(task.id),
        description: `Rejected unauthorized view attempt on task ${task.taskNumber} by ${actor.email}`,
        ipAddress: reqCtx?.ipAddress,
        userAgent: reqCtx?.userAgent,
      });
      throw new ForbiddenException(
        'You are not authorized to access this task',
      );
    }

    const capabilities = this.taskAuth.computeCapabilities(task, ctx);
    const summary = TaskSummaryDto.fromEntity(task, capabilities);

    return {
      ...summary,
      capabilities,
      assignments: task.assignments.map((a) => TaskAssignmentDto.fromEntity(a)),
      comments: task.comments.map((c) => TaskCommentDto.fromEntity(c)),
      attachments: task.attachments.map((att) =>
        TaskAttachmentDto.fromEntity(att),
      ),
    };
  }

  async create(
    dto: CreateTaskDto,
    actor: AuthenticatedUser,
    reqCtx?: RequestContext,
  ): Promise<TaskDetailDto> {
    const ctx = await this.taskAuth.getAuthContext(actor);
    const projectId = dto.projectId ?? null;

    const { targetUser, project } =
      await this.taskAuth.assertCanCreateOrAssignTask(
        ctx,
        projectId,
        dto.assignedToId,
        'CREATE',
      );

    let deadlineDate: Date | null = null;
    if (dto.deadline) {
      deadlineDate = new Date(dto.deadline);
      if (Number.isNaN(deadlineDate.getTime())) {
        throw new BadRequestException('Invalid deadline format');
      }
    }

    const createdId = await this.prisma.$transaction(async (tx) => {
      const assignedPeriod = await this.evaluationPeriodService?.ensurePeriodForDate(
        new Date(),
        tx,
      );
      const tempNumber = `TMP-${randomUUID().slice(0, 20)}`;
      const task = await tx.task.create({
        data: {
          taskNumber: tempNumber,
          title: dto.title,
          description: dto.description ?? null,
          projectId: project ? project.id : null,
          assignedToId: targetUser.id,
          ...(assignedPeriod ? { assignedPeriodId: assignedPeriod.id } : {}),
          priority: (dto.priority ?? 'MEDIUM') as TaskPriority,
          status: 'TODO',
          deadline: deadlineDate,
        },
      });

      const taskNumber = `TSK-${1000 + Number(task.id)}`;
      await tx.task.update({
        where: { id: task.id },
        data: { taskNumber },
      });

      await tx.taskAssignment.create({
        data: {
          taskId: task.id,
          assignedById: ctx.actorId,
          assignedToId: targetUser.id,
          assignmentNote: dto.assignmentNote ?? null,
          isCurrent: true,
        },
      });

      if (dto.weightCategory && this.taskWeightReviewService) {
        await this.taskWeightReviewService.proposeOrReviseWeightInTx(
          tx,
          task.id,
          {
            category: dto.weightCategory,
            proposedWeight: dto.proposedWeight,
            note: dto.weightNote ?? null,
          },
          actor,
          reqCtx,
        );
      }

      await tx.auditLog.create({
        data: {
          userId: ctx.actorId,
          userName: actor.fullName,
          userEmail: actor.email,
          userRole: actor.roleName,
          module: 'TASKS',
          action: 'CREATE',
          entityType: 'Task',
          entityId: String(task.id),
          description: `Created task ${taskNumber} ("${dto.title}") assigned to ${targetUser.fullName}${project ? ` in project "${project.name}"` : ' (General / Company Task)'}`,
          newValues: {
            taskNumber,
            title: dto.title,
            projectId: project ? Number(project.id) : null,
            assignedToId: Number(targetUser.id),
            assignedToName: targetUser.fullName,
            priority: dto.priority ?? 'MEDIUM',
            deadline: deadlineDate?.toISOString() ?? null,
          },
          ipAddress: reqCtx?.ipAddress ?? null,
          userAgent: reqCtx?.userAgent ?? null,
        },
      });

      return Number(task.id);
    });

    return this.findOne(createdId, actor, reqCtx);
  }

  async update(
    id: number,
    dto: UpdateTaskDto,
    actor: AuthenticatedUser,
    reqCtx?: RequestContext,
  ): Promise<TaskDetailDto> {
    const [existing, ctx] = await Promise.all([
      this.prisma.task.findUnique({
        where: { id: BigInt(id) },
        include: TASK_SUMMARY_INCLUDE,
      }),
      this.taskAuth.getAuthContext(actor),
    ]);

    if (!existing) {
      throw new NotFoundException(`Task #${id} not found`);
    }
    if (existing.project?.status === 'ARCHIVED') {
      throw new BadRequestException(
        'Tasks belonging to an archived project are read-only',
      );
    }

    const capabilities = this.taskAuth.computeCapabilities(existing, ctx);
    if (!capabilities.canEdit) {
      throw new ForbiddenException(
        'You are not authorized to edit this task or the task is already closed',
      );
    }

    let nextDeadline = existing.deadline;
    if (dto.deadline !== undefined) {
      if (dto.deadline === null || dto.deadline === '') {
        nextDeadline = null;
      } else {
        const parsed = new Date(dto.deadline);
        if (Number.isNaN(parsed.getTime())) {
          throw new BadRequestException('Invalid deadline date');
        }
        nextDeadline = parsed;
      }
    }

    const oldValues: Record<string, unknown> = {};
    const newValues: Record<string, unknown> = {};

    if (dto.title !== undefined && dto.title !== existing.title) {
      oldValues.title = existing.title;
      newValues.title = dto.title;
    }
    if (
      dto.description !== undefined &&
      dto.description !== existing.description
    ) {
      oldValues.description = existing.description;
      newValues.description = dto.description;
    }
    if (dto.priority !== undefined && dto.priority !== existing.priority) {
      oldValues.priority = existing.priority;
      newValues.priority = dto.priority;
    }
    if (
      dto.deadline !== undefined &&
      (nextDeadline?.toISOString() ?? null) !==
        (existing.deadline?.toISOString() ?? null)
    ) {
      oldValues.deadline = existing.deadline?.toISOString() ?? null;
      newValues.deadline = nextDeadline?.toISOString() ?? null;
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.task.update({
        where: { id: existing.id },
        data: {
          ...(dto.title !== undefined ? { title: dto.title } : {}),
          ...(dto.description !== undefined
            ? { description: dto.description }
            : {}),
          ...(dto.priority !== undefined ? { priority: dto.priority } : {}),
          ...(dto.deadline !== undefined ? { deadline: nextDeadline } : {}),
        },
      });

      await tx.auditLog.create({
        data: {
          userId: ctx.actorId,
          userName: actor.fullName,
          userEmail: actor.email,
          userRole: actor.roleName,
          module: 'TASKS',
          action: 'UPDATE',
          entityType: 'Task',
          entityId: String(existing.id),
          description: `Updated task ${existing.taskNumber} ("${dto.title ?? existing.title}")`,
          oldValues:
            Object.keys(oldValues).length > 0
              ? (oldValues as Prisma.InputJsonValue)
              : undefined,
          newValues:
            Object.keys(newValues).length > 0
              ? (newValues as Prisma.InputJsonValue)
              : undefined,
          ipAddress: reqCtx?.ipAddress ?? null,
          userAgent: reqCtx?.userAgent ?? null,
        },
      });
    });

    return this.findOne(id, actor, reqCtx);
  }

  async assign(
    id: number,
    dto: AssignTaskDto,
    actor: AuthenticatedUser,
    reqCtx?: RequestContext,
  ): Promise<TaskDetailDto> {
    const [existing, ctx] = await Promise.all([
      this.prisma.task.findUnique({
        where: { id: BigInt(id) },
        include: TASK_SUMMARY_INCLUDE,
      }),
      this.taskAuth.getAuthContext(actor),
    ]);

    if (!existing) {
      throw new NotFoundException(`Task #${id} not found`);
    }
    if (existing.project?.status === 'ARCHIVED') {
      throw new BadRequestException(
        'Tasks belonging to an archived project cannot be reassigned',
      );
    }

    if (
      existing.status === 'COMPLETED' ||
      existing.status === 'CANCELLED'
    ) {
      throw new BadRequestException(
        `Cannot reassign a task that is already ${existing.status}`,
      );
    }

    if (Number(existing.assignedToId) === dto.assignedToId) {
      throw new BadRequestException(
        `${existing.assignedTo.fullName} is already the current assignee for ${existing.taskNumber}`,
      );
    }

    const capabilities = this.taskAuth.computeCapabilities(existing, ctx);
    if (!capabilities.canReassign) {
      throw new ForbiddenException(
        'You are not authorized to reassign or delegate this task',
      );
    }

    const { targetUser } = await this.taskAuth.assertCanCreateOrAssignTask(
      ctx,
      existing.projectId !== null ? Number(existing.projectId) : null,
      dto.assignedToId,
      'REASSIGN',
      existing,
    );

    await this.prisma.$transaction(async (tx) => {
      await tx.taskAssignment.updateMany({
        where: { taskId: existing.id, isCurrent: true },
        data: { isCurrent: false },
      });

      await tx.taskAssignment.create({
        data: {
          taskId: existing.id,
          assignedById: ctx.actorId,
          assignedToId: targetUser.id,
          assignmentNote: dto.assignmentNote ?? null,
          isCurrent: true,
        },
      });

      await tx.task.update({
        where: { id: existing.id },
        data: { assignedToId: targetUser.id },
      });

      await tx.auditLog.create({
        data: {
          userId: ctx.actorId,
          userName: actor.fullName,
          userEmail: actor.email,
          userRole: actor.roleName,
          module: 'TASKS',
          action: 'TASK_REASSIGNED',
          entityType: 'Task',
          entityId: String(existing.id),
          description: `Reassigned task ${existing.taskNumber} from ${existing.assignedTo.fullName} to ${targetUser.fullName}`,
          oldValues: {
            assignedToId: Number(existing.assignedToId),
            assignedToName: existing.assignedTo.fullName,
          },
          newValues: {
            assignedToId: Number(targetUser.id),
            assignedToName: targetUser.fullName,
            assignmentNote: dto.assignmentNote ?? null,
          },
          ipAddress: reqCtx?.ipAddress ?? null,
          userAgent: reqCtx?.userAgent ?? null,
        },
      });
    });

    return this.findOne(id, actor, reqCtx);
  }

  async changeStatus(
    id: number,
    dto: ChangeTaskStatusDto,
    actor: AuthenticatedUser,
    reqCtx?: RequestContext,
  ): Promise<TaskDetailDto> {
    const [existing, ctx] = await Promise.all([
      this.prisma.task.findUnique({
        where: { id: BigInt(id) },
        include: TASK_SUMMARY_INCLUDE,
      }),
      this.taskAuth.getAuthContext(actor),
    ]);

    if (!existing) {
      throw new NotFoundException(`Task #${id} not found`);
    }
    if (existing.project?.status === 'ARCHIVED') {
      throw new BadRequestException(
        'Tasks belonging to an archived project are read-only',
      );
    }

    const currentStatus = existing.status as TaskStatus;
    if (currentStatus === dto.status) {
      throw new BadRequestException(`Task is already in ${dto.status} status`);
    }

    const capabilities = this.taskAuth.computeCapabilities(existing, ctx);
    if (dto.status === 'CANCELLED') {
      if (!capabilities.canCancel) {
        throw new ForbiddenException(
          'You are not authorized to cancel this task',
        );
      }
    } else if (dto.status === 'IN_REVIEW') {
      if (!capabilities.canSubmitReview) {
        throw new ForbiddenException(
          'Only the assigned employee can submit an in-progress task for review',
        );
      }
    } else if (!capabilities.canChangeStatus) {
      throw new ForbiddenException(
        'You are not authorized to change the status of this task',
      );
    }

    const allowedTargets =
      ALLOWED_DIRECT_STATUS_TRANSITIONS[currentStatus] ?? [];
    if (!allowedTargets.includes(dto.status)) {
      if (dto.status === 'COMPLETED') {
        throw new BadRequestException(
          'Tasks must go through IN_REVIEW and be approved by a reviewer to be marked COMPLETED',
        );
      }
      throw new BadRequestException(
        `Invalid status transition from ${currentStatus} to ${dto.status}`,
      );
    }

    const now = new Date();
    const action =
      dto.status === 'CANCELLED'
        ? 'TASK_CANCELLED'
        : dto.status === 'IN_REVIEW'
          ? 'SUBMITTED_FOR_REVIEW'
          : 'STATUS_CHANGE';

    await this.prisma.$transaction(async (tx) => {
      await tx.task.update({
        where: { id: existing.id },
        data: {
          status: dto.status,
          ...(dto.status === 'CANCELLED' ? { cancelledAt: now } : {}),
        },
      });

      if (dto.note) {
        await tx.taskComment.create({
          data: {
            taskId: existing.id,
            userId: ctx.actorId,
            content: `[Status changed to ${dto.status}] ${dto.note}`,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          userId: ctx.actorId,
          userName: actor.fullName,
          userEmail: actor.email,
          userRole: actor.roleName,
          module: 'TASKS',
          action,
          entityType: 'Task',
          entityId: String(existing.id),
          description: `Changed task ${existing.taskNumber} status from ${currentStatus} to ${dto.status}`,
          oldValues: { status: currentStatus },
          newValues: {
            status: dto.status,
            ...(dto.note ? { note: dto.note } : {}),
          },
          ipAddress: reqCtx?.ipAddress ?? null,
          userAgent: reqCtx?.userAgent ?? null,
        },
      });
    });

    return this.findOne(id, actor, reqCtx);
  }

  async submitForReview(
    id: number,
    dto: SubmitReviewDto,
    actor: AuthenticatedUser,
    reqCtx?: RequestContext,
  ): Promise<TaskDetailDto> {
    const [existing, ctx] = await Promise.all([
      this.prisma.task.findUnique({
        where: { id: BigInt(id) },
        include: TASK_SUMMARY_INCLUDE,
      }),
      this.taskAuth.getAuthContext(actor),
    ]);

    if (!existing) {
      throw new NotFoundException(`Task #${id} not found`);
    }
    if (existing.project?.status === 'ARCHIVED') {
      throw new BadRequestException(
        'Tasks belonging to an archived project cannot be reassigned',
      );
    }

    if (existing.status !== 'IN_PROGRESS') {
      throw new BadRequestException(
        'Only tasks in IN_PROGRESS status can be submitted for review',
      );
    }

    const capabilities = this.taskAuth.computeCapabilities(existing, ctx);
    if (!capabilities.canSubmitReview) {
      throw new ForbiddenException(
        'Only the current assignee with permission can submit this task for review',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.task.update({
        where: { id: existing.id },
        data: { status: 'IN_REVIEW' },
      });

      if (dto.note) {
        await tx.taskComment.create({
          data: {
            taskId: existing.id,
            userId: ctx.actorId,
            content: `[Submitted for review] ${dto.note}`,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          userId: ctx.actorId,
          userName: actor.fullName,
          userEmail: actor.email,
          userRole: actor.roleName,
          module: 'TASKS',
          action: 'SUBMITTED_FOR_REVIEW',
          entityType: 'Task',
          entityId: String(existing.id),
          description: `${actor.fullName} submitted task ${existing.taskNumber} for review`,
          oldValues: { status: 'IN_PROGRESS' },
          newValues: { status: 'IN_REVIEW', note: dto.note ?? null },
          ipAddress: reqCtx?.ipAddress ?? null,
          userAgent: reqCtx?.userAgent ?? null,
        },
      });
    });

    return this.findOne(id, actor, reqCtx);
  }

  async reviewTask(
    id: number,
    dto: ReviewTaskDto,
    actor: AuthenticatedUser,
    reqCtx?: RequestContext,
  ): Promise<TaskDetailDto> {
    const [existing, ctx] = await Promise.all([
      this.prisma.task.findUnique({
        where: { id: BigInt(id) },
        include: TASK_SUMMARY_INCLUDE,
      }),
      this.taskAuth.getAuthContext(actor),
    ]);

    if (!existing) {
      throw new NotFoundException(`Task #${id} not found`);
    }
    if (existing.project?.status === 'ARCHIVED') {
      throw new BadRequestException(
        'Tasks belonging to an archived project cannot be reassigned',
      );
    }

    if (existing.status !== 'IN_REVIEW') {
      throw new BadRequestException(
        'Only tasks currently in IN_REVIEW status can be approved or rejected',
      );
    }

    const capabilities = this.taskAuth.computeCapabilities(existing, ctx);
    if (!capabilities.canReview) {
      throw new ForbiddenException(
        'You are not authorized to review this submitted task',
      );
    }

    const isApprove = dto.decision === 'APPROVE';
    const nextStatus: TaskStatus = isApprove ? 'COMPLETED' : 'IN_PROGRESS';
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      const resolvedPeriod = existing.assignedPeriodId
        ? { id: existing.assignedPeriodId }
        : await this.evaluationPeriodService?.ensurePeriodForDate(
            existing.createdAt,
            tx,
          );

      await tx.task.update({
        where: { id: existing.id },
        data: {
          status: nextStatus,
          ...(isApprove ? { completedAt: now } : { completedAt: null }),
          ...(!existing.assignedPeriodId && resolvedPeriod
            ? { assignedPeriodId: resolvedPeriod.id }
            : {}),
        },
      });

      if (dto.feedback) {
        await tx.taskComment.create({
          data: {
            taskId: existing.id,
            userId: ctx.actorId,
            content: `[${isApprove ? 'Review Approved' : 'Changes Requested'}] ${dto.feedback}`,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          userId: ctx.actorId,
          userName: actor.fullName,
          userEmail: actor.email,
          userRole: actor.roleName,
          module: 'TASKS',
          action: isApprove ? 'REVIEW_APPROVED' : 'REVIEW_REJECTED',
          entityType: 'Task',
          entityId: String(existing.id),
          description: `${actor.fullName} ${isApprove ? 'approved' : 'returned'} task ${existing.taskNumber}${dto.feedback ? `: ${dto.feedback}` : ''}`,
          oldValues: { status: 'IN_REVIEW' },
          newValues: {
            status: nextStatus,
            decision: dto.decision,
            feedback: dto.feedback ?? null,
          },
          ipAddress: reqCtx?.ipAddress ?? null,
          userAgent: reqCtx?.userAgent ?? null,
        },
      });

      if (isApprove) {
        await this.xpCalculationService?.reconcileTaskXpInTx(
          tx,
          existing.id,
          {
            id: ctx.actorId,
            fullName: actor.fullName,
            email: actor.email,
            roleName: actor.roleName,
          },
          dto.feedback ?? `Task ${existing.taskNumber} completion approved`,
          reqCtx,
        );
        if (resolvedPeriod) {
          await this.weeklyKpiService?.recalculateEmployeeAndSquadKpiInTx(
            tx,
            existing.assignedToId,
            resolvedPeriod.id,
          );
        }
      }
    });

    if (
      isApprove &&
      dto.satisfactionScore !== undefined &&
      dto.satisfactionScore !== null &&
      this.taskEvaluationService
    ) {
      await this.taskEvaluationService.submitPmSatisfaction(
        id,
        {
          score: dto.satisfactionScore,
          note: dto.satisfactionNote ?? null,
        },
        actor,
        reqCtx,
      );
    }

    return this.findOne(id, actor, reqCtx);
  }

  /**
   * Reopens a previously COMPLETED task back to IN_PROGRESS.
   * Per confirmed policy (Decision #2), previously awarded XP is reversed via
   * TASK_COMPLETION_REVERSAL and any existing KPI evaluation is invalidated.
   */
  async reopenTask(
    id: number,
    note: string | undefined,
    actor: AuthenticatedUser,
    reqCtx?: RequestContext,
  ): Promise<TaskDetailDto> {
    const [existing, ctx] = await Promise.all([
      this.prisma.task.findUnique({
        where: { id: BigInt(id) },
        include: TASK_SUMMARY_INCLUDE,
      }),
      this.taskAuth.getAuthContext(actor),
    ]);

    if (!existing) {
      throw new NotFoundException(`Task #${id} not found`);
    }
    if (existing.project?.status === 'ARCHIVED') {
      throw new BadRequestException(
        'Tasks belonging to an archived project cannot be reopened',
      );
    }
    if (existing.status !== 'COMPLETED') {
      throw new BadRequestException(
        `Only COMPLETED tasks can be reopened (current status: ${existing.status})`,
      );
    }
    const projectPmId =
      existing.project?.team?.pmId ?? existing.project?.teamSnapshot?.pmId ?? null;
    const isTaskPm = projectPmId !== null && projectPmId === ctx.actorId;
    if (
      !ctx.isProtected &&
      !ctx.hasGlobalViewAll &&
      !(isTaskPm && ctx.effectiveSlugs.has('tasks.review'))
    ) {
      throw new ForbiddenException(
        'Only authorized managers or the project PM may reopen a completed task',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.task.update({
        where: { id: existing.id },
        data: {
          status: 'IN_PROGRESS',
          completedAt: null,
        },
      });

      if (note) {
        await tx.taskComment.create({
          data: {
            taskId: existing.id,
            userId: ctx.actorId,
            content: `[Task Reopened] ${note}`,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          userId: ctx.actorId,
          userName: actor.fullName,
          userEmail: actor.email,
          userRole: actor.roleName,
          module: 'TASKS',
          action: 'STATUS_CHANGE',
          entityType: 'Task',
          entityId: String(existing.id),
          description: `Reopened completed task ${existing.taskNumber}${note ? `: ${note}` : ''}`,
          oldValues: { status: 'COMPLETED' },
          newValues: { status: 'IN_PROGRESS', note: note ?? null },
          ipAddress: reqCtx?.ipAddress ?? null,
          userAgent: reqCtx?.userAgent ?? null,
        },
      });

      await this.xpCalculationService?.reconcileTaskXpInTx(
        tx,
        existing.id,
        {
          id: ctx.actorId,
          fullName: actor.fullName,
          email: actor.email,
          roleName: actor.roleName,
        },
        note ?? `Task ${existing.taskNumber} reopened`,
        reqCtx,
      );

      await this.taskEvaluationService?.invalidateTaskSatisfactionInTx(
        tx,
        existing.id,
        actor,
        note ?? `Task ${existing.taskNumber} reopened`,
      );
    });

    return this.findOne(id, actor, reqCtx);
  }

  async remove(
    id: number,
    actor: AuthenticatedUser,
    reqCtx?: RequestContext,
    force = false,
  ): Promise<{ message: string }> {
    const [existing, ctx] = await Promise.all([
      this.prisma.task.findUnique({
        where: { id: BigInt(id) },
        include: TASK_SUMMARY_INCLUDE,
      }),
      this.taskAuth.getAuthContext(actor),
    ]);

    if (!existing) {
      throw new NotFoundException(`Task #${id} not found`);
    }
    if (existing.project?.status === 'ARCHIVED') {
      throw new BadRequestException(
        'Tasks belonging to an archived project are read-only',
      );
    }

    const capabilities = this.taskAuth.computeCapabilities(existing, ctx);
    if (!capabilities.canDelete) {
      throw new ForbiddenException(
        'You do not have permission to delete this task',
      );
    }

    const blockers: string[] = [];
    if (existing.status !== 'TODO') {
      blockers.push(`status is ${existing.status}`);
    }
    if (existing._count.assignments > 1) {
      blockers.push(`${existing._count.assignments} assignment history records`);
    }
    if (existing._count.comments > 0) {
      blockers.push(`${existing._count.comments} comment(s)`);
    }
    if (existing._count.attachments > 0) {
      blockers.push(`${existing._count.attachments} attachment(s)`);
    }

    if (blockers.length > 0 && !force) {
      throw new ConflictException(
        `Cannot delete ${existing.taskNumber} normally because ${blockers.join(', ')}.`,
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.task.delete({ where: { id: existing.id } });

      await tx.auditLog.create({
        data: {
          userId: ctx.actorId,
          userName: actor.fullName,
          userEmail: actor.email,
          userRole: actor.roleName,
          module: 'TASKS',
          action: 'DELETE',
          entityType: 'Task',
          entityId: String(existing.id),
          description: force
            ? `Force deleted task ${existing.taskNumber} ("${existing.title}")`
            : `Permanently deleted unused task ${existing.taskNumber} ("${existing.title}")`,
          oldValues: {
            taskNumber: existing.taskNumber,
            title: existing.title,
            projectId:
              existing.projectId !== null ? Number(existing.projectId) : null,
            forced: force,
          },
          ipAddress: reqCtx?.ipAddress ?? null,
          userAgent: reqCtx?.userAgent ?? null,
        },
      });
    });

    return { message: `Task ${existing.taskNumber} permanently deleted` };
  }

  async getAssignments(
    id: number,
    actor: AuthenticatedUser,
  ): Promise<TaskAssignmentDto[]> {
    const detail = await this.findOne(id, actor);
    return detail.assignments;
  }

  async getHistory(id: number, actor: AuthenticatedUser) {
    const [task, ctx] = await Promise.all([
      this.prisma.task.findUnique({
        where: { id: BigInt(id) },
        include: TASK_SUMMARY_INCLUDE,
      }),
      this.taskAuth.getAuthContext(actor),
    ]);

    if (!task) {
      throw new NotFoundException(`Task #${id} not found`);
    }

    if (!this.taskAuth.canAccessTask(task, ctx)) {
      throw new ForbiddenException(
        'You are not authorized to view this task history',
      );
    }

    const logs = await this.prisma.auditLog.findMany({
      where: {
        module: 'TASKS',
        entityId: String(task.id),
      },
      orderBy: { createdAt: 'desc' },
      take: 60,
    });

    return logs.map((l) => ({
      id: Number(l.id),
      userId: l.userId !== null ? Number(l.userId) : null,
      userName: l.userName,
      userEmail: l.userEmail,
      userRole: l.userRole,
      module: l.module,
      action: l.action,
      entityType: l.entityType,
      entityId: l.entityId,
      description: l.description,
      oldValues: l.oldValues,
      newValues: l.newValues,
      createdAt: l.createdAt,
    }));
  }

  async getAssignableProjects(actor: AuthenticatedUser) {
    const ctx = await this.taskAuth.getAuthContext(actor);
    return this.taskAuth.getAssignableProjects(ctx);
  }

  async getEligibleAssignees(
    actor: AuthenticatedUser,
    projectId?: number,
  ) {
    const ctx = await this.taskAuth.getAuthContext(actor);
    return this.taskAuth.getEligibleAssignees(ctx, projectId ?? null);
  }
}
