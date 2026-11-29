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
import { AuthorizationService } from '../authorization/authorization.service';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import { PERMISSIONS } from '../common/enums/permission.enum';
import { RequestContext } from '../common/utils/request-context.util';
import { WeeklyKpiService } from '../performance/services/weekly-kpi.service';
import { CreateProjectDto } from './dto/create-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';
import { QueryProjectsDto } from './dto/query-projects.dto';
import { UnarchiveProjectDto } from './dto/update-project-status.dto';
import { assertValidHttpUrl } from './dto/project.constants';
import {
  PaginatedProjectsResponseDto,
  ProjectDetailDto,
  ProjectOverviewStatsDto,
  ProjectSummaryDto,
} from './dto/project-response.dto';
import { ProjectAssignmentService } from './services/project-assignment.service';
import { ProjectSnapshotService } from './services/project-snapshot.service';

const PROJECT_SUMMARY_INCLUDE = {
  createdBy: { select: { id: true, fullName: true } },
  team: {
    select: {
      id: true,
      name: true,
      status: true,
      pmId: true,
      pm: {
        select: {
          id: true,
          fullName: true,
          email: true,
          profilePicture: true,
        },
      },
    },
  },
  teamSnapshot: {
    include: {
      team: { select: { status: true } },
    },
  },
  _count: {
    select: {
      resources: true,
      milestones: true,
      snapshotMembers: true,
    },
  },
} satisfies Prisma.ProjectInclude;

const PROJECT_DETAIL_INCLUDE = {
  ...PROJECT_SUMMARY_INCLUDE,
  snapshotMembers: {
    orderBy: { id: 'asc' as const },
  },
  resources: {
    orderBy: [{ resourceType: 'asc' as const }, { createdAt: 'desc' as const }],
    include: {
      createdBy: { select: { id: true, fullName: true } },
    },
  },
  milestones: {
    orderBy: [{ dueDate: 'asc' as const }, { id: 'asc' as const }],
    include: {
      createdBy: { select: { id: true, fullName: true } },
    },
  },
} satisfies Prisma.ProjectInclude;

@Injectable()
export class ProjectsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogsService: AuditLogsService,
    private readonly authorizationService: AuthorizationService,
    private readonly assignmentService: ProjectAssignmentService,
    private readonly snapshotService: ProjectSnapshotService,
    @Optional() private readonly weeklyKpiService?: WeeklyKpiService,
  ) {}

  private async recalculateAffectedKpisForProject(
    tx: Prisma.TransactionClient,
    projectId: bigint,
  ) {
    if (!this.weeklyKpiService) return;
    const tasks = await tx.task.findMany({
      where: {
        projectId,
        status: 'COMPLETED',
        assignedPeriodId: { not: null },
      },
      select: { assignedToId: true, assignedPeriodId: true },
    });
    const seen = new Set<string>();
    for (const t of tasks) {
      if (!t.assignedPeriodId) continue;
      const key = `${t.assignedToId.toString()}:${t.assignedPeriodId.toString()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      await this.weeklyKpiService.recalculateEmployeeAndSquadKpiInTx(
        tx,
        t.assignedToId,
        t.assignedPeriodId,
      );
    }
  }

  private toSlugBase(name: string): string {
    const base = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 140);
    return base || 'project';
  }

  private async generateUniqueSlug(
    tx: Prisma.TransactionClient,
    name: string,
    excludeId?: bigint,
  ): Promise<string> {
    const base = this.toSlugBase(name);
    let candidate = base;
    let counter = 2;

    while (true) {
      const existing = await tx.project.findFirst({
        where: {
          slug: candidate,
          ...(excludeId ? { id: { not: excludeId } } : {}),
        },
        select: { id: true },
      });
      if (!existing) {
        return candidate;
      }
      candidate = `${base}-${counter}`;
      counter += 1;
    }
  }

  private validateTimeline(
    startDate: Date | null,
    deadline: Date | null,
  ): void {
    if (startDate && deadline && deadline.getTime() < startDate.getTime()) {
      throw new BadRequestException(
        'Project deadline cannot be earlier than the start date',
      );
    }
  }

  private buildMyProjectsWhere(actorId: bigint): Prisma.ProjectWhereInput {
    return {
      OR: [
        { team: { pmId: actorId } },
        { team: { members: { some: { userId: actorId } } } },
        { teamSnapshot: { pmId: actorId } },
        { snapshotMembers: { some: { userId: actorId } } },
      ],
    };
  }

  async getStats(actorId?: number): Promise<ProjectOverviewStatsDto> {
    const now = new Date();
    const [
      totalProjects,
      activeProjects,
      archivedProjects,
      overdueProjects,
      myProjectsCount,
    ] = await Promise.all([
      this.prisma.project.count(),
      this.prisma.project.count({ where: { status: 'ACTIVE' } }),
      this.prisma.project.count({ where: { status: 'ARCHIVED' } }),
      this.prisma.project.count({
        where: {
          status: 'ACTIVE',
          deadline: { lt: now },
        },
      }),
      actorId !== undefined
        ? this.prisma.project.count({
            where: this.buildMyProjectsWhere(BigInt(actorId)),
          })
        : Promise.resolve(0),
    ]);

    return {
      totalProjects,
      activeProjects,
      archivedProjects,
      overdueProjects,
      ...(actorId !== undefined ? { myProjectsCount } : {}),
    };
  }

  async getMyProjects(
    actor: AuthenticatedUser,
  ): Promise<ProjectSummaryDto[]> {
    const actorId = BigInt(actor.id);
    const projects = await this.prisma.project.findMany({
      where: this.buildMyProjectsWhere(actorId),
      include: {
        ...PROJECT_SUMMARY_INCLUDE,
        team: {
          select: {
            id: true,
            name: true,
            status: true,
            pmId: true,
            pm: {
              select: {
                id: true,
                fullName: true,
                email: true,
                profilePicture: true,
              },
            },
            members: {
              where: { userId: actorId },
              select: { userId: true },
            },
          },
        },
        snapshotMembers: {
          where: { userId: actorId },
          select: { userId: true },
        },
      },
      orderBy: [{ status: 'asc' }, { updatedAt: 'desc' }],
    });

    return projects.map((p) => ProjectSummaryDto.fromEntity(p, actor.id));
  }

  async findAll(
    query: QueryProjectsDto,
    actor?: AuthenticatedUser,
  ): Promise<PaginatedProjectsResponseDto> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const skip = (page - 1) * limit;
    const now = new Date();

    const where: Prisma.ProjectWhereInput = {};
    const andFilters: Prisma.ProjectWhereInput[] = [];

    if (query.mine && actor) {
      andFilters.push(this.buildMyProjectsWhere(BigInt(actor.id)));
    }

    if (query.search) {
      andFilters.push({
        OR: [
          { name: { contains: query.search, mode: 'insensitive' } },
          { description: { contains: query.search, mode: 'insensitive' } },
          {
            teamSnapshot: {
              teamName: { contains: query.search, mode: 'insensitive' },
            },
          },
        ],
      });
    }

    if (andFilters.length > 0) {
      where.AND = andFilters;
    }

    if (query.status) {
      where.status = query.status;
    }

    if (query.teamId) {
      where.teamId = BigInt(query.teamId);
    }

    if (query.overdue) {
      where.status = 'ACTIVE';
      where.deadline = { lt: now };
    }

    const sortBy = query.sortBy ?? 'createdAt';
    const sortOrder = query.sortOrder ?? 'desc';
    const orderBy: Prisma.ProjectOrderByWithRelationInput = {
      [sortBy]: sortOrder,
    };

    const actorIdBigInt = actor ? BigInt(actor.id) : null;

    const [projects, total, stats] = await Promise.all([
      this.prisma.project.findMany({
        where,
        include: {
          ...PROJECT_SUMMARY_INCLUDE,
          ...(actorIdBigInt !== null
            ? {
                team: {
                  select: {
                    id: true,
                    name: true,
                    status: true,
                    pmId: true,
                    pm: {
                      select: {
                        id: true,
                        fullName: true,
                        email: true,
                        profilePicture: true,
                      },
                    },
                    members: {
                      where: { userId: actorIdBigInt },
                      select: { userId: true },
                    },
                  },
                },
                snapshotMembers: {
                  where: { userId: actorIdBigInt },
                  select: { userId: true },
                },
              }
            : {}),
        },
        orderBy,
        skip,
        take: limit,
      }),
      this.prisma.project.count({ where }),
      this.getStats(actor?.id),
    ]);

    return {
      data: projects.map((p) => ProjectSummaryDto.fromEntity(p, actor?.id)),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
      stats,
    };
  }

  async findOne(id: number): Promise<ProjectDetailDto> {
    const project = await this.prisma.project.findUnique({
      where: { id: BigInt(id) },
      include: PROJECT_DETAIL_INCLUDE,
    });

    if (!project) {
      throw new NotFoundException(`Project #${id} was not found`);
    }

    return ProjectDetailDto.fromDetailEntity(project);
  }

  async getActivity(projectId: number) {
    const project = await this.prisma.project.findUnique({
      where: { id: BigInt(projectId) },
      select: { id: true },
    });

    if (!project) {
      throw new NotFoundException(`Project #${projectId} was not found`);
    }

    const logs = await this.prisma.auditLog.findMany({
      where: {
        entityType: 'PROJECT',
        entityId: String(projectId),
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    return logs.map((log) => ({
      id: Number(log.id),
      userId: log.userId !== null ? Number(log.userId) : null,
      userName: log.userName,
      userEmail: log.userEmail,
      userRole: log.userRole,
      module: log.module,
      action: log.action,
      entityType: log.entityType,
      entityId: log.entityId,
      description: log.description,
      oldValues: log.oldValues as Record<string, unknown> | null,
      newValues: log.newValues as Record<string, unknown> | null,
      createdAt: log.createdAt,
    }));
  }

  async create(
    dto: CreateProjectDto,
    actor: AuthenticatedUser,
    ctx: RequestContext,
  ): Promise<ProjectDetailDto> {
    const startDate = dto.startDate ? new Date(dto.startDate) : null;
    const deadline = dto.deadline ? new Date(dto.deadline) : null;
    this.validateTimeline(startDate, deadline);

    if (dto.teamId) {
      const canAssignTeam = await this.authorizationService.hasPermission(
        actor.id,
        PERMISSIONS.PROJECTS_ASSIGN_TEAM,
      );
      if (!canAssignTeam) {
        throw new ForbiddenException(
          'You do not have permission to assign a team to a project',
        );
      }
    }

    const validatedResources = (dto.resources ?? []).map((r) => {
      try {
        return {
          ...r,
          url: assertValidHttpUrl(r.url),
        };
      } catch (err) {
        throw new BadRequestException(
          err instanceof Error ? err.message : 'Invalid resource URL',
        );
      }
    });

    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const slug = await this.generateUniqueSlug(tx, dto.name);

        let validatedTeam: Awaited<
          ReturnType<ProjectAssignmentService['validateTeamForAssignment']>
        > | null = null;
        if (dto.teamId) {
          validatedTeam =
            await this.assignmentService.validateTeamForAssignment(
              tx,
              dto.teamId,
            );
        }

        const project = await tx.project.create({
          data: {
            name: dto.name,
            slug,
            description: dto.description ?? null,
            status: 'ACTIVE',
            teamId: validatedTeam ? validatedTeam.id : null,
            startDate,
            deadline,
            createdById: BigInt(actor.id),
          },
        });

        if (validatedTeam) {
          await this.snapshotService.createOrReplaceSnapshotInTx(
            tx,
            project.id,
            validatedTeam,
          );
        }

        if (validatedResources.length > 0) {
          await tx.projectResource.createMany({
            data: validatedResources.map((r) => ({
              projectId: project.id,
              resourceType: r.resourceType,
              displayName: r.displayName,
              url: r.url,
              description: r.description ?? null,
              createdById: BigInt(actor.id),
            })),
          });
        }

        return tx.project.findUniqueOrThrow({
          where: { id: project.id },
          include: PROJECT_DETAIL_INCLUDE,
        });
      });

      await this.auditLogsService.record({
        userId: actor.id,
        userName: actor.fullName,
        userEmail: actor.email,
        userRole: actor.roleName,
        module: 'PROJECTS',
        action: 'CREATE',
        entityType: 'PROJECT',
        entityId: String(created.id),
        description: `Created project "${created.name}"`,
        newValues: {
          name: created.name,
          status: created.status,
          teamId: created.teamId ? Number(created.teamId) : null,
          teamName: created.teamSnapshot?.teamName ?? null,
          resourceCount: created.resources.length,
        },
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
      });

      return ProjectDetailDto.fromDetailEntity(created);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'Selected team is already occupied by another active project',
        );
      }
      throw error;
    }
  }

  async update(
    id: number,
    dto: UpdateProjectDto,
    actor: AuthenticatedUser,
    ctx: RequestContext,
  ): Promise<ProjectDetailDto> {
    const existing = await this.prisma.project.findUnique({
      where: { id: BigInt(id) },
    });

    if (!existing) {
      throw new NotFoundException(`Project #${id} was not found`);
    }

    if (existing.status === 'ARCHIVED') {
      throw new BadRequestException(
        'Archived projects are read-only. Restore the project first to make changes.',
      );
    }

    const nextStartDate =
      dto.startDate !== undefined
        ? dto.startDate
          ? new Date(dto.startDate)
          : null
        : existing.startDate;
    const nextDeadline =
      dto.deadline !== undefined
        ? dto.deadline
          ? new Date(dto.deadline)
          : null
        : existing.deadline;
    this.validateTimeline(nextStartDate, nextDeadline);

    const updated = await this.prisma.$transaction(async (tx) => {
      const nextSlug =
        dto.name !== undefined && dto.name !== existing.name
          ? await this.generateUniqueSlug(tx, dto.name, existing.id)
          : undefined;

      return tx.project.update({
        where: { id: existing.id },
        data: {
          ...(dto.name !== undefined ? { name: dto.name } : {}),
          ...(nextSlug !== undefined ? { slug: nextSlug } : {}),
          ...(dto.description !== undefined
            ? { description: dto.description }
            : {}),
          ...(dto.startDate !== undefined ? { startDate: nextStartDate } : {}),
          ...(dto.deadline !== undefined ? { deadline: nextDeadline } : {}),
        },
        include: PROJECT_DETAIL_INCLUDE,
      });
    });

    await this.auditLogsService.record({
      userId: actor.id,
      userName: actor.fullName,
      userEmail: actor.email,
      userRole: actor.roleName,
      module: 'PROJECTS',
      action: 'UPDATE',
      entityType: 'PROJECT',
      entityId: String(updated.id),
      description: `Updated project "${updated.name}" details`,
      oldValues: {
        name: existing.name,
        description: existing.description,
        startDate: existing.startDate,
        deadline: existing.deadline,
      },
      newValues: {
        name: updated.name,
        description: updated.description,
        startDate: updated.startDate,
        deadline: updated.deadline,
      },
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });

    return ProjectDetailDto.fromDetailEntity(updated);
  }

  async assignTeam(
    projectId: number,
    teamId: number,
    actor: AuthenticatedUser,
    ctx: RequestContext,
  ): Promise<ProjectDetailDto> {
    await this.assignmentService.assignTeam(projectId, teamId, actor, ctx);
    return this.findOne(projectId);
  }

  async archive(
    id: number,
    actor: AuthenticatedUser,
    ctx: RequestContext,
  ): Promise<ProjectDetailDto> {
    const existing = await this.prisma.project.findUnique({
      where: { id: BigInt(id) },
      include: { teamSnapshot: true },
    });

    if (!existing) {
      throw new NotFoundException(`Project #${id} was not found`);
    }

    if (existing.status === 'ARCHIVED') {
      throw new BadRequestException('Project is already archived');
    }

    const archivedAt = new Date();
    const archived = await this.prisma.$transaction(async (tx) => {
      const updatedProj = await tx.project.update({
        where: { id: existing.id },
        data: {
          status: 'ARCHIVED',
          archivedAt,
        },
        include: PROJECT_DETAIL_INCLUDE,
      });
      await this.recalculateAffectedKpisForProject(tx, existing.id);
      return updatedProj;
    });

    await this.auditLogsService.record({
      userId: actor.id,
      userName: actor.fullName,
      userEmail: actor.email,
      userRole: actor.roleName,
      module: 'PROJECTS',
      action: 'ARCHIVED',
      entityType: 'PROJECT',
      entityId: String(archived.id),
      description: `Archived completed project "${archived.name}" while preserving team snapshot and history`,
      oldValues: {
        status: existing.status,
        archivedAt: existing.archivedAt,
      },
      newValues: {
        status: archived.status,
        archivedAt: archived.archivedAt,
        preservedTeamName: archived.teamSnapshot?.teamName ?? null,
      },
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });

    return ProjectDetailDto.fromDetailEntity(archived);
  }

  async unarchive(
    id: number,
    dto: UnarchiveProjectDto | undefined,
    actor: AuthenticatedUser,
    ctx: RequestContext,
  ): Promise<ProjectDetailDto> {
    const existing = await this.prisma.project.findUnique({
      where: { id: BigInt(id) },
      include: { teamSnapshot: true },
    });

    if (!existing) {
      throw new NotFoundException(`Project #${id} was not found`);
    }

    if (existing.status !== 'ARCHIVED') {
      throw new BadRequestException('Only archived projects can be restored');
    }

    const targetTeamId =
      dto?.teamId ?? (existing.teamId !== null ? Number(existing.teamId) : null);

    if (
      dto?.teamId !== undefined &&
      BigInt(dto.teamId) !== existing.teamId &&
      !(await this.authorizationService.hasPermission(
        actor.id,
        PERMISSIONS.PROJECTS_ASSIGN_TEAM,
      ))
    ) {
      throw new ForbiddenException(
        'You do not have permission to change the assigned team while restoring a project',
      );
    }

    try {
      const restored = await this.prisma.$transaction(async (tx) => {
        let validatedTeam: Awaited<
          ReturnType<ProjectAssignmentService['validateTeamForAssignment']>
        > | null = null;

        if (targetTeamId) {
          validatedTeam =
            await this.assignmentService.validateTeamForAssignment(
              tx,
              targetTeamId,
              existing.id,
            );
        }

        const proj = await tx.project.update({
          where: { id: existing.id },
          data: {
            status: 'ACTIVE',
            archivedAt: null,
            ...(validatedTeam ? { teamId: validatedTeam.id } : {}),
          },
        });

        if (
          validatedTeam &&
          (!existing.teamSnapshot || dto?.teamId !== undefined)
        ) {
          await this.snapshotService.createOrReplaceSnapshotInTx(
            tx,
            proj.id,
            validatedTeam,
          );
        }

        await this.recalculateAffectedKpisForProject(tx, proj.id);

        return tx.project.findUniqueOrThrow({
          where: { id: proj.id },
          include: PROJECT_DETAIL_INCLUDE,
        });
      });

      await this.auditLogsService.record({
        userId: actor.id,
        userName: actor.fullName,
        userEmail: actor.email,
        userRole: actor.roleName,
        module: 'PROJECTS',
        action: 'UNARCHIVED',
        entityType: 'PROJECT',
        entityId: String(restored.id),
        description: `Restored project "${restored.name}" from archive to ACTIVE`,
        oldValues: {
          status: existing.status,
          archivedAt: existing.archivedAt,
        },
        newValues: {
          status: restored.status,
          archivedAt: restored.archivedAt,
        },
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
      });

      return ProjectDetailDto.fromDetailEntity(restored);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'Assigned team is already occupied by another active project',
        );
      }
      throw error;
    }
  }

  async remove(
    id: number,
    actor: AuthenticatedUser,
    ctx: RequestContext,
    force = false,
  ): Promise<{ message: string }> {
    const existing = await this.prisma.project.findUnique({
      where: { id: BigInt(id) },
      include: {
        teamSnapshot: { select: { id: true, teamName: true } },
        _count: { select: { tasks: true } },
      },
    });

    if (!existing) {
      throw new NotFoundException(`Project #${id} was not found`);
    }

    const taskCount = existing._count?.tasks ?? 0;
    const blockers: string[] = [];
    if (existing.status === 'ARCHIVED') {
      blockers.push('the project is archived and preserves historical records');
    }
    if (taskCount > 0) {
      blockers.push(`it has ${taskCount} associated task(s)`);
    }

    if (blockers.length > 0 && !force) {
      await this.auditLogsService.record({
        userId: actor.id,
        userName: actor.fullName,
        userEmail: actor.email,
        userRole: actor.roleName,
        module: 'PROJECTS',
        action: 'PROTECTED_ACTION_BLOCKED',
        entityType: 'PROJECT',
        entityId: String(existing.id),
        description: `Normal deletion of project "${existing.name}" requires force confirmation (${blockers.join('; ')})`,
        oldValues: {
          name: existing.name,
          status: existing.status,
          taskCount,
          hasSnapshot: Boolean(existing.teamSnapshot),
        },
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
      });

      throw new ConflictException(
        `Cannot delete "${existing.name}" because ${blockers.join(' and ')}.`,
      );
    }

    await this.prisma.$transaction(async (tx) => {
      if (taskCount > 0) {
        await tx.task.deleteMany({
          where: { projectId: existing.id },
        });
      }
      await tx.project.delete({
        where: { id: existing.id },
      });
    });

    await this.auditLogsService.record({
      userId: actor.id,
      userName: actor.fullName,
      userEmail: actor.email,
      userRole: actor.roleName,
      module: 'PROJECTS',
      action: 'DELETE',
      entityType: 'PROJECT',
      entityId: String(existing.id),
      description: force
        ? `Force deleted project "${existing.name}" (including ${taskCount} task(s))`
        : `Deleted project "${existing.name}"`,
      oldValues: {
        name: existing.name,
        status: existing.status,
        taskCount,
        teamId: existing.teamId !== null ? Number(existing.teamId) : null,
        forced: force,
      },
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });

    return { message: `Project "${existing.name}" deleted successfully` };
  }
}
