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
import { UserStatus } from '../../common/enums/user-status.enum';
import {
  EligibleProjectDto,
  TaskCapabilitiesDto,
  TaskUserRefDto,
} from '../dto/task-response.dto';

export interface TaskAuthContext {
  actorId: bigint;
  isProtected: boolean;
  effectiveSlugs: Set<string>;
  hasGlobalViewAll: boolean;
  hasGlobalManageTeamTasks: boolean;
  hasGlobalDelegate: boolean;
  pmProjectIds: number[];
  scopedManageProjectIds: number[];
  scopedDelegateProjectIds: number[];
  /** Union of project IDs the actor can manage tasks for (PM + scoped grants) */
  manageableProjectIds: number[];
}

export interface TaskAccessShape {
  id: bigint;
  projectId: bigint | null;
  assignedToId: bigint;
  status: string;
  project: {
    id: bigint;
    status: string;
    teamId: bigint | null;
    team: {
      id: bigint;
      status: string;
      pmId: bigint;
    } | null;
    teamSnapshot: {
      pmId: bigint | null;
    } | null;
  } | null;
  assignments: Array<{
    assignedById: bigint;
    assignedToId: bigint;
    isCurrent: boolean;
  }>;
  _count?: {
    comments: number;
    attachments: number;
    assignments: number;
  };
}

const PM_OR_EXECUTIVE_ROLE_NAMES = new Set([
  'CEO',
  'CTO',
  'CFO',
  'CHRO',
  'CPO',
  'Project Manager',
  'Assistant Project Manager',
]);

@Injectable()
export class TaskAuthorizationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authorizationService: AuthorizationService,
  ) {}

  async getAuthContext(actor: AuthenticatedUser): Promise<TaskAuthContext> {
    const actorId = BigInt(actor.id);
    const [
      effectiveList,
      scopedManageProjects,
      scopedDelegateProjects,
      pmProjects,
    ] = await Promise.all([
      this.authorizationService.getEffectivePermissions(actor.id),
      this.authorizationService.getScopedProjectIds(
        actor.id,
        PERMISSIONS.TASKS_MANAGE_TEAM_TASKS,
      ),
      this.authorizationService.getScopedProjectIds(
        actor.id,
        PERMISSIONS.TASKS_DELEGATE,
      ),
      this.prisma.project.findMany({
        where: {
          OR: [
            { team: { pmId: actorId } },
            { teamSnapshot: { pmId: actorId } },
          ],
        },
        select: { id: true },
      }),
    ]);

    const effectiveSlugs = new Set(effectiveList);
    const pmProjectIds = pmProjects.map((p) => Number(p.id));
    const scopedManageProjectIds =
      scopedManageProjects === 'ALL' ? [] : scopedManageProjects;
    const scopedDelegateProjectIds =
      scopedDelegateProjects === 'ALL' ? [] : scopedDelegateProjects;

    const manageableSet = new Set<number>([
      ...pmProjectIds,
      ...scopedManageProjectIds,
      ...scopedDelegateProjectIds,
    ]);

    return {
      actorId,
      isProtected: Boolean(actor.isProtected),
      effectiveSlugs,
      hasGlobalViewAll:
        Boolean(actor.isProtected) || effectiveSlugs.has(PERMISSIONS.TASKS_VIEW_ALL),
      hasGlobalManageTeamTasks:
        Boolean(actor.isProtected) || scopedManageProjects === 'ALL',
      hasGlobalDelegate:
        Boolean(actor.isProtected) || scopedDelegateProjects === 'ALL',
      pmProjectIds,
      scopedManageProjectIds,
      scopedDelegateProjectIds,
      manageableProjectIds: Array.from(manageableSet),
    };
  }

  hasAnyManagementAccess(ctx: TaskAuthContext): boolean {
    if (ctx.isProtected || ctx.hasGlobalViewAll) return true;
    if (
      ctx.effectiveSlugs.has(PERMISSIONS.TASKS_CREATE) ||
      ctx.effectiveSlugs.has(PERMISSIONS.TASKS_ASSIGN_TO_PM) ||
      ctx.effectiveSlugs.has(PERMISSIONS.TASKS_ASSIGN_TO_MEMBER) ||
      ctx.effectiveSlugs.has(PERMISSIONS.TASKS_ASSIGN_GENERAL) ||
      ctx.effectiveSlugs.has(PERMISSIONS.TASKS_REVIEW_GENERAL) ||
      ctx.hasGlobalManageTeamTasks ||
      ctx.hasGlobalDelegate
    ) {
      return true;
    }
    return (
      ctx.scopedManageProjectIds.length > 0 ||
      ctx.scopedDelegateProjectIds.length > 0
    );
  }

  private hasActiveProjectScope(
    ctx: TaskAuthContext,
    projectId: number | bigint | null,
    allowedProjectIds: number[],
    globalFlag: boolean,
  ): boolean {
    if (ctx.isProtected || globalFlag) return true;
    if (projectId === null) return false;
    return allowedProjectIds.includes(Number(projectId));
  }

  canManageProjectTasks(
    ctx: TaskAuthContext,
    projectId: number | bigint | null,
    taskProjectPmId?: bigint | null,
  ): boolean {
    if (ctx.isProtected || ctx.hasGlobalViewAll) return true;
    if (projectId === null) {
      return (
        ctx.effectiveSlugs.has(PERMISSIONS.TASKS_ASSIGN_GENERAL) ||
        ctx.effectiveSlugs.has(PERMISSIONS.TASKS_REVIEW_GENERAL)
      );
    }
    const pid = Number(projectId);
    if (
      taskProjectPmId !== undefined &&
      taskProjectPmId !== null &&
      taskProjectPmId === ctx.actorId &&
      (ctx.effectiveSlugs.has(PERMISSIONS.TASKS_CREATE) ||
        ctx.effectiveSlugs.has(PERMISSIONS.TASKS_ASSIGN_TO_MEMBER) ||
        ctx.effectiveSlugs.has(PERMISSIONS.TASKS_MANAGE_TEAM_TASKS))
    ) {
      return true;
    }
    if (ctx.pmProjectIds.includes(pid)) {
      return (
        ctx.effectiveSlugs.has(PERMISSIONS.TASKS_CREATE) ||
        ctx.effectiveSlugs.has(PERMISSIONS.TASKS_ASSIGN_TO_MEMBER) ||
        ctx.hasGlobalManageTeamTasks
      );
    }
    return (
      ctx.scopedManageProjectIds.includes(pid) ||
      ctx.scopedDelegateProjectIds.includes(pid)
    );
  }

  canAccessTask(task: TaskAccessShape, ctx: TaskAuthContext): boolean {
    if (ctx.isProtected || ctx.hasGlobalViewAll) return true;
    if (task.assignedToId === ctx.actorId) return true;
    if (
      task.assignments.some(
        (a) => a.assignedById === ctx.actorId || a.assignedToId === ctx.actorId,
      )
    ) {
      return true;
    }
    if (task.projectId === null) {
      return (
        ctx.effectiveSlugs.has(PERMISSIONS.TASKS_ASSIGN_GENERAL) ||
        ctx.effectiveSlugs.has(PERMISSIONS.TASKS_REVIEW_GENERAL)
      );
    }
    const pid = Number(task.projectId);
    const pmId = task.project?.team?.pmId ?? task.project?.teamSnapshot?.pmId;
    if (pmId && pmId === ctx.actorId) return true;
    if (
      ctx.scopedManageProjectIds.includes(pid) ||
      ctx.scopedDelegateProjectIds.includes(pid)
    ) {
      return true;
    }
    return false;
  }

  computeCapabilities(
    task: TaskAccessShape,
    ctx: TaskAuthContext,
  ): TaskCapabilitiesDto {
    const isAssignee = task.assignedToId === ctx.actorId;
    const currentAssignment =
      task.assignments.find((a) => a.isCurrent) ?? task.assignments[0] ?? null;
    const isCurrentAssigner =
      currentAssignment?.assignedById === ctx.actorId || false;

    const projectPmId =
      task.project?.team?.pmId ?? task.project?.teamSnapshot?.pmId ?? null;
    const isProjectPm = projectPmId !== null && projectPmId === ctx.actorId;

    const isTerminal =
      task.status === 'COMPLETED' || task.status === 'CANCELLED';

    const hasProjectAuthority =
      task.projectId !== null &&
      (ctx.isProtected ||
        ctx.hasGlobalViewAll ||
        isProjectPm ||
        ctx.scopedManageProjectIds.includes(Number(task.projectId)));

    const hasDelegationOnProject =
      task.projectId !== null &&
      ctx.scopedDelegateProjectIds.includes(Number(task.projectId));

    const hasGeneralAuthority =
      task.projectId === null &&
      (ctx.isProtected ||
        ctx.hasGlobalViewAll ||
        ctx.effectiveSlugs.has(PERMISSIONS.TASKS_REVIEW_GENERAL) ||
        (isCurrentAssigner &&
          ctx.effectiveSlugs.has(PERMISSIONS.TASKS_ASSIGN_GENERAL)));

    const canEdit =
      !isTerminal &&
      ctx.effectiveSlugs.has(PERMISSIONS.TASKS_UPDATE) &&
      (hasProjectAuthority || hasGeneralAuthority);

    const canReassign =
      !isTerminal &&
      (ctx.isProtected ||
        hasDelegationOnProject ||
        (task.projectId !== null &&
          (isProjectPm || ctx.hasGlobalViewAll) &&
          (ctx.effectiveSlugs.has(PERMISSIONS.TASKS_ASSIGN_TO_MEMBER) ||
            ctx.effectiveSlugs.has(PERMISSIONS.TASKS_ASSIGN_TO_PM) ||
            ctx.effectiveSlugs.has(PERMISSIONS.TASKS_DELEGATE) ||
            ctx.effectiveSlugs.has(PERMISSIONS.TASKS_MANAGE_TEAM_TASKS))) ||
        (task.projectId === null &&
          ctx.effectiveSlugs.has(PERMISSIONS.TASKS_ASSIGN_GENERAL) &&
          (ctx.hasGlobalViewAll || isCurrentAssigner) &&
          (ctx.effectiveSlugs.has(PERMISSIONS.TASKS_ASSIGN_TO_PM) ||
            ctx.effectiveSlugs.has(PERMISSIONS.TASKS_ASSIGN_TO_MEMBER))));

    const canChangeStatus =
      !isTerminal &&
      task.status !== 'IN_REVIEW' &&
      (ctx.isProtected ||
        (ctx.effectiveSlugs.has(PERMISSIONS.TASKS_CHANGE_STATUS) &&
          (isAssignee || hasProjectAuthority || hasGeneralAuthority)));

    const canSubmitReview =
      task.status === 'IN_PROGRESS' &&
      isAssignee &&
      (ctx.isProtected ||
        ctx.effectiveSlugs.has(PERMISSIONS.TASKS_SUBMIT_REVIEW) ||
        ctx.effectiveSlugs.has(PERMISSIONS.TASKS_CHANGE_STATUS));

    // PM (in own project), C-level, and Delegated Dev (in project scope) review project tasks;
    // General tasks are reviewed by users holding tasks.review_general (or protected CEO).
    const canReview =
      task.status === 'IN_REVIEW' &&
      (ctx.isProtected ||
        hasDelegationOnProject ||
        (task.projectId !== null &&
          ctx.scopedManageProjectIds.includes(Number(task.projectId))) ||
        (task.projectId !== null
          ? ctx.effectiveSlugs.has(PERMISSIONS.TASKS_REVIEW) &&
            (isProjectPm || ctx.hasGlobalViewAll)
          : ctx.effectiveSlugs.has(PERMISSIONS.TASKS_REVIEW_GENERAL)));

    const canCancel =
      !isTerminal &&
      (ctx.isProtected ||
        hasProjectAuthority ||
        hasGeneralAuthority) &&
      (ctx.effectiveSlugs.has(PERMISSIONS.TASKS_UPDATE) ||
        ctx.effectiveSlugs.has(PERMISSIONS.TASKS_CHANGE_STATUS));

    const canDelete =
      ctx.isProtected ||
      (ctx.effectiveSlugs.has(PERMISSIONS.TASKS_DELETE) &&
        (hasProjectAuthority || hasGeneralAuthority));

    const canAccess = this.canAccessTask(task, ctx);
    const canComment =
      canAccess &&
      (ctx.isProtected ||
        ctx.effectiveSlugs.has(PERMISSIONS.TASKS_MANAGE_COMMENTS));
    const canAttach =
      canAccess &&
      (ctx.isProtected ||
        ctx.effectiveSlugs.has(PERMISSIONS.TASKS_MANAGE_ATTACHMENTS));

    return {
      canEdit,
      canReassign,
      canChangeStatus,
      canSubmitReview,
      canReview,
      canDelete,
      canCancel,
      canComment,
      canAttach,
    };
  }

  /**
   * Validates that actor is permitted to assign `targetUserId` in `projectId`
   * and that project/team membership constraints are honored.
   */
  async assertCanCreateOrAssignTask(
    ctx: TaskAuthContext,
    projectId: number | null,
    targetUserId: number,
    mode: 'CREATE' | 'REASSIGN',
    existingTask?: TaskAccessShape,
  ): Promise<{
    targetUser: {
      id: bigint;
      fullName: string;
      email: string;
      status: string;
      role: { id: bigint; name: string };
    };
    project: {
      id: bigint;
      name: string;
      status: string;
      teamId: bigint | null;
    } | null;
  }> {
    if (mode === 'CREATE') {
      const canCreateProjectTask =
        ctx.isProtected ||
        ctx.effectiveSlugs.has(PERMISSIONS.TASKS_CREATE) ||
        (projectId !== null &&
          (ctx.scopedDelegateProjectIds.includes(projectId) ||
            ctx.scopedManageProjectIds.includes(projectId)));

      if (!canCreateProjectTask) {
        throw new ForbiddenException(
          'You do not have permission to create tasks',
        );
      }
    }

    const targetUser = await this.prisma.user.findUnique({
      where: { id: BigInt(targetUserId) },
      include: { role: { select: { id: true, name: true } } },
    });

    if (!targetUser) {
      throw new NotFoundException(`Target assignee #${targetUserId} not found`);
    }

    if (targetUser.status !== UserStatus.ACTIVE) {
      throw new BadRequestException(
        `Cannot assign a task to an inactive or suspended employee (${targetUser.fullName})`,
      );
    }

    if (projectId !== null) {
      const project = await this.prisma.project.findUnique({
        where: { id: BigInt(projectId) },
        include: {
          team: {
            include: {
              members: { select: { userId: true } },
            },
          },
        },
      });

      if (!project) {
        throw new NotFoundException(`Project #${projectId} not found`);
      }

      if (project.status !== 'ACTIVE') {
        throw new BadRequestException(
          `Cannot assign tasks to archived project "${project.name}"`,
        );
      }

      if (!project.team || project.team.status !== 'ACTIVE') {
        throw new BadRequestException(
          `Project "${project.name}" does not have an active assigned team`,
        );
      }

      const isProjectPm = project.team.pmId === ctx.actorId;
      const hasScopedProjectDelegation =
        ctx.scopedDelegateProjectIds.includes(projectId) ||
        ctx.scopedManageProjectIds.includes(projectId);

      // Check actor authority in this project
      const actorHasProjectScope =
        ctx.isProtected ||
        ctx.hasGlobalViewAll ||
        isProjectPm ||
        hasScopedProjectDelegation ||
        (mode === 'REASSIGN' &&
          existingTask?.assignments.some(
            (a) => a.isCurrent && a.assignedById === ctx.actorId,
          ) &&
          (ctx.effectiveSlugs.has(PERMISSIONS.TASKS_ASSIGN_TO_MEMBER) ||
            ctx.effectiveSlugs.has(PERMISSIONS.TASKS_ASSIGN_TO_PM)));

      if (!actorHasProjectScope) {
        throw new ForbiddenException(
          `You are not authorized to manage or assign tasks in project "${project.name}"`,
        );
      }

      // Check target belongs to project's assigned team
      const isTargetProjectPm = project.team.pmId === targetUser.id;
      const isTargetTeamMember = project.team.members.some(
        (m) => m.userId === targetUser.id,
      );

      if (!isTargetProjectPm && !isTargetTeamMember) {
        throw new BadRequestException(
          `${targetUser.fullName} is not a member of "${project.name}"'s assigned team (${project.team.name})`,
        );
      }

      // Check role-appropriate assignment permission
      if (isTargetProjectPm && !isProjectPm) {
        if (
          !ctx.isProtected &&
          !ctx.effectiveSlugs.has(PERMISSIONS.TASKS_ASSIGN_TO_PM)
        ) {
          throw new ForbiddenException(
            'You do not have permission to assign tasks to Project Managers',
          );
        }
      } else if (isTargetTeamMember) {
        const canAssignMember =
          ctx.isProtected ||
          ctx.effectiveSlugs.has(PERMISSIONS.TASKS_ASSIGN_TO_MEMBER) ||
          ctx.effectiveSlugs.has(PERMISSIONS.TASKS_DELEGATE) ||
          ctx.effectiveSlugs.has(PERMISSIONS.TASKS_MANAGE_TEAM_TASKS) ||
          hasScopedProjectDelegation;

        if (!canAssignMember) {
          throw new ForbiddenException(
            'You do not have permission to assign tasks to team members',
          );
        }
      }

      return {
        targetUser,
        project: {
          id: project.id,
          name: project.name,
          status: project.status,
          teamId: project.teamId,
        },
      };
    }

    // General / Company Task (projectId === null)
    const canManageGeneral =
      ctx.isProtected ||
      ctx.effectiveSlugs.has(PERMISSIONS.TASKS_ASSIGN_GENERAL);

    if (!canManageGeneral) {
      throw new ForbiddenException(
        'You do not have permission to create or assign general company tasks',
      );
    }

    const isTargetExecutiveOrPm = PM_OR_EXECUTIVE_ROLE_NAMES.has(
      targetUser.role.name,
    );
    const isSelfAssignment = targetUser.id === ctx.actorId;
    if (isTargetExecutiveOrPm) {
      const canAssignPmOrExec =
        ctx.isProtected ||
        isSelfAssignment ||
        ctx.effectiveSlugs.has(PERMISSIONS.TASKS_ASSIGN_TO_PM);
      if (!canAssignPmOrExec) {
        throw new ForbiddenException(
          'You do not have permission to assign tasks to executives or Project Managers',
        );
      }
    } else {
      const canAssignMember =
        ctx.isProtected ||
        isSelfAssignment ||
        ctx.effectiveSlugs.has(PERMISSIONS.TASKS_ASSIGN_TO_MEMBER);
      if (!canAssignMember) {
        throw new ForbiddenException(
          'You do not have permission to assign tasks to team members',
        );
      }
    }

    return { targetUser, project: null };
  }

  async getAssignableProjects(
    ctx: TaskAuthContext,
  ): Promise<EligibleProjectDto[]> {
    const where: Prisma.ProjectWhereInput = {
      status: 'ACTIVE',
      teamId: { not: null },
      team: { status: 'ACTIVE' },
    };

    if (!ctx.isProtected && !ctx.hasGlobalViewAll) {
      if (ctx.manageableProjectIds.length === 0) {
        return [];
      }
      where.id = { in: ctx.manageableProjectIds.map((id) => BigInt(id)) };
    }

    const projects = await this.prisma.project.findMany({
      where,
      include: {
        team: {
          include: {
            pm: { select: { id: true, fullName: true } },
          },
        },
      },
      orderBy: { name: 'asc' },
    });

    return projects.map((p) => ({
      id: Number(p.id),
      name: p.name,
      status: p.status,
      teamId: p.teamId !== null ? Number(p.teamId) : null,
      teamName: p.team?.name ?? null,
      pmId: p.team ? Number(p.team.pmId) : null,
      pmName: p.team?.pm.fullName ?? null,
    }));
  }

  async getEligibleAssignees(
    ctx: TaskAuthContext,
    projectId?: number | null,
  ): Promise<TaskUserRefDto[]> {
    if (projectId !== undefined && projectId !== null) {
      const project = await this.prisma.project.findUnique({
        where: { id: BigInt(projectId) },
        include: {
          team: {
            include: {
              pm: {
                include: { role: { select: { name: true } } },
              },
              members: {
                include: {
                  user: {
                    include: { role: { select: { name: true } } },
                  },
                },
              },
            },
          },
        },
      });

      if (!project || project.status !== 'ACTIVE' || !project.team || project.team.status !== 'ACTIVE') {
        return [];
      }

      const isProjectPm = project.team.pmId === ctx.actorId;
      const hasScoped =
        ctx.scopedDelegateProjectIds.includes(projectId) ||
        ctx.scopedManageProjectIds.includes(projectId);

      if (
        !ctx.isProtected &&
        !ctx.hasGlobalViewAll &&
        !isProjectPm &&
        !hasScoped
      ) {
        return [];
      }

      const map = new Map<string, TaskUserRefDto>();
      const pm = project.team.pm;
      const canAssignPm =
        ctx.isProtected ||
        ctx.effectiveSlugs.has(PERMISSIONS.TASKS_ASSIGN_TO_PM) ||
        isProjectPm;
      if (pm.status === UserStatus.ACTIVE && canAssignPm) {
        map.set(pm.id.toString(), TaskUserRefDto.fromEntity(pm));
      }

      const canAssignMembers =
        ctx.isProtected ||
        ctx.effectiveSlugs.has(PERMISSIONS.TASKS_ASSIGN_TO_MEMBER) ||
        ctx.effectiveSlugs.has(PERMISSIONS.TASKS_DELEGATE) ||
        ctx.effectiveSlugs.has(PERMISSIONS.TASKS_MANAGE_TEAM_TASKS) ||
        hasScoped;

      if (canAssignMembers) {
        for (const m of project.team.members) {
          if (m.user.status === UserStatus.ACTIVE) {
            map.set(m.user.id.toString(), TaskUserRefDto.fromEntity(m.user));
          }
        }
      }

      return Array.from(map.values()).sort((a, b) =>
        a.fullName.localeCompare(b.fullName),
      );
    }

    // General / Company Task assignees
    const canManageGeneral =
      ctx.isProtected ||
      ctx.effectiveSlugs.has(PERMISSIONS.TASKS_ASSIGN_GENERAL);
    const canAssignPmOrExec =
      ctx.isProtected ||
      ctx.effectiveSlugs.has(PERMISSIONS.TASKS_ASSIGN_TO_PM);
    const canAssignMember =
      ctx.isProtected ||
      ctx.effectiveSlugs.has(PERMISSIONS.TASKS_ASSIGN_TO_MEMBER);

    if (!canManageGeneral || (!canAssignPmOrExec && !canAssignMember)) {
      return [];
    }

    const users = await this.prisma.user.findMany({
      where: { status: UserStatus.ACTIVE },
      include: { role: { select: { name: true } } },
      orderBy: { fullName: 'asc' },
    });

    return users
      .filter((u) => {
        if (ctx.isProtected || u.id === ctx.actorId) return true;
        const isExecOrPm = PM_OR_EXECUTIVE_ROLE_NAMES.has(u.role.name);
        return isExecOrPm ? canAssignPmOrExec : canAssignMember;
      })
      .map((u) => TaskUserRefDto.fromEntity(u));
  }

  buildManagedTasksWhere(ctx: TaskAuthContext): Prisma.TaskWhereInput {
    if (ctx.isProtected || ctx.hasGlobalViewAll) {
      return {};
    }

    const orClauses: Prisma.TaskWhereInput[] = [
      { assignments: { some: { assignedById: ctx.actorId } } },
    ];

    if (ctx.effectiveSlugs.has(PERMISSIONS.TASKS_REVIEW_GENERAL)) {
      orClauses.push({ projectId: null });
    }

    if (ctx.manageableProjectIds.length > 0) {
      orClauses.push({
        projectId: { in: ctx.manageableProjectIds.map((id) => BigInt(id)) },
      });
    }

    return { OR: orClauses };
  }
}
