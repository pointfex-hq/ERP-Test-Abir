import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { RequestContext } from '../../common/utils/request-context.util';
import { PERMISSIONS } from '../../common/enums/permission.enum';
import { UserStatus } from '../../common/enums/user-status.enum';
import {
  assertValidTaskHttpUrl,
  DELEGATABLE_TASK_PERMISSIONS,
} from '../dto/task.constants';
import {
  CreateTaskAttachmentDto,
  CreateTaskCommentDto,
  GrantTaskDelegationDto,
  UpdateTaskCommentDto,
} from '../dto/task-requests.dto';
import {
  TaskAttachmentDto,
  TaskCommentDto,
  TaskDelegationGrantDto,
  TaskUserRefDto,
} from '../dto/task-response.dto';
import {
  TaskAccessShape,
  TaskAuthorizationService,
} from './task-authorization.service';

@Injectable()
export class TaskCollaborationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly taskAuth: TaskAuthorizationService,
  ) {}

  private async loadTaskAccessShape(taskId: number): Promise<TaskAccessShape> {
    const task = await this.prisma.task.findUnique({
      where: { id: BigInt(taskId) },
      select: {
        id: true,
        projectId: true,
        assignedToId: true,
        status: true,
        project: {
          select: {
            id: true,
            status: true,
            teamId: true,
            team: { select: { id: true, status: true, pmId: true } },
            teamSnapshot: { select: { pmId: true } },
          },
        },
        assignments: {
          select: {
            assignedById: true,
            assignedToId: true,
            isCurrent: true,
          },
        },
      },
    });

    if (!task) {
      throw new NotFoundException(`Task #${taskId} not found`);
    }
    return task;
  }

  // ==================== Comments ====================

  async listComments(
    taskId: number,
    actor: AuthenticatedUser,
  ): Promise<TaskCommentDto[]> {
    const [task, ctx] = await Promise.all([
      this.loadTaskAccessShape(taskId),
      this.taskAuth.getAuthContext(actor),
    ]);

    if (!this.taskAuth.canAccessTask(task, ctx)) {
      throw new ForbiddenException('You are not authorized to view this task');
    }

    const comments = await this.prisma.taskComment.findMany({
      where: { taskId: task.id },
      include: {
        user: {
          include: { role: { select: { name: true } } },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    return comments.map((c) => TaskCommentDto.fromEntity(c));
  }

  async addComment(
    taskId: number,
    dto: CreateTaskCommentDto,
    actor: AuthenticatedUser,
    reqCtx?: RequestContext,
  ): Promise<TaskCommentDto> {
    const [task, ctx] = await Promise.all([
      this.loadTaskAccessShape(taskId),
      this.taskAuth.getAuthContext(actor),
    ]);

    if (!this.taskAuth.canAccessTask(task, ctx)) {
      throw new ForbiddenException(
        'You are not authorized to comment on this task',
      );
    }

    if (
      !ctx.isProtected &&
      !ctx.effectiveSlugs.has(PERMISSIONS.TASKS_MANAGE_COMMENTS)
    ) {
      throw new ForbiddenException(
        'You do not have permission to post task comments',
      );
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const comment = await tx.taskComment.create({
        data: {
          taskId: task.id,
          userId: ctx.actorId,
          content: dto.content,
        },
        include: {
          user: { include: { role: { select: { name: true } } } },
        },
      });

      await tx.auditLog.create({
        data: {
          userId: ctx.actorId,
          userName: actor.fullName,
          userEmail: actor.email,
          userRole: actor.roleName,
          module: 'TASKS',
          action: 'COMMENT_ADDED',
          entityType: 'Task',
          entityId: String(task.id),
          description: `${actor.fullName} added a comment on task #${taskId}`,
          newValues: { commentId: Number(comment.id) },
          ipAddress: reqCtx?.ipAddress ?? null,
          userAgent: reqCtx?.userAgent ?? null,
        },
      });

      return comment;
    });

    return TaskCommentDto.fromEntity(created);
  }

  async updateComment(
    taskId: number,
    commentId: number,
    dto: UpdateTaskCommentDto,
    actor: AuthenticatedUser,
    reqCtx?: RequestContext,
  ): Promise<TaskCommentDto> {
    const [task, ctx] = await Promise.all([
      this.loadTaskAccessShape(taskId),
      this.taskAuth.getAuthContext(actor),
    ]);

    if (!this.taskAuth.canAccessTask(task, ctx)) {
      throw new ForbiddenException('You are not authorized to access this task');
    }

    const existing = await this.prisma.taskComment.findFirst({
      where: { id: BigInt(commentId), taskId: task.id },
    });

    if (!existing) {
      throw new NotFoundException(`Comment #${commentId} not found`);
    }

    if (!ctx.isProtected && existing.userId !== ctx.actorId) {
      throw new ForbiddenException('You can only edit your own comments');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const comment = await tx.taskComment.update({
        where: { id: existing.id },
        data: { content: dto.content },
        include: {
          user: { include: { role: { select: { name: true } } } },
        },
      });

      await tx.auditLog.create({
        data: {
          userId: ctx.actorId,
          userName: actor.fullName,
          userEmail: actor.email,
          userRole: actor.roleName,
          module: 'TASKS',
          action: 'COMMENT_UPDATED',
          entityType: 'Task',
          entityId: String(task.id),
          description: `${actor.fullName} updated comment #${commentId} on task #${taskId}`,
          ipAddress: reqCtx?.ipAddress ?? null,
          userAgent: reqCtx?.userAgent ?? null,
        },
      });

      return comment;
    });

    return TaskCommentDto.fromEntity(updated);
  }

  async deleteComment(
    taskId: number,
    commentId: number,
    actor: AuthenticatedUser,
    reqCtx?: RequestContext,
  ): Promise<{ message: string }> {
    const [task, ctx] = await Promise.all([
      this.loadTaskAccessShape(taskId),
      this.taskAuth.getAuthContext(actor),
    ]);

    if (!this.taskAuth.canAccessTask(task, ctx)) {
      throw new ForbiddenException('You are not authorized to access this task');
    }

    const existing = await this.prisma.taskComment.findFirst({
      where: { id: BigInt(commentId), taskId: task.id },
    });

    if (!existing) {
      throw new NotFoundException(`Comment #${commentId} not found`);
    }

    const isProjectPm =
      task.project?.team?.pmId === ctx.actorId ||
      task.project?.teamSnapshot?.pmId === ctx.actorId;
    if (
      !ctx.isProtected &&
      existing.userId !== ctx.actorId &&
      !isProjectPm &&
      !ctx.hasGlobalViewAll
    ) {
      throw new ForbiddenException('You can only delete your own comments');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.taskComment.delete({ where: { id: existing.id } });

      await tx.auditLog.create({
        data: {
          userId: ctx.actorId,
          userName: actor.fullName,
          userEmail: actor.email,
          userRole: actor.roleName,
          module: 'TASKS',
          action: 'COMMENT_DELETED',
          entityType: 'Task',
          entityId: String(task.id),
          description: `${actor.fullName} deleted comment #${commentId} on task #${taskId}`,
          ipAddress: reqCtx?.ipAddress ?? null,
          userAgent: reqCtx?.userAgent ?? null,
        },
      });
    });

    return { message: 'Comment deleted' };
  }

  // ==================== Attachments ====================

  async listAttachments(
    taskId: number,
    actor: AuthenticatedUser,
  ): Promise<TaskAttachmentDto[]> {
    const [task, ctx] = await Promise.all([
      this.loadTaskAccessShape(taskId),
      this.taskAuth.getAuthContext(actor),
    ]);

    if (!this.taskAuth.canAccessTask(task, ctx)) {
      throw new ForbiddenException('You are not authorized to view this task');
    }

    const attachments = await this.prisma.taskAttachment.findMany({
      where: { taskId: task.id },
      include: {
        uploadedBy: { include: { role: { select: { name: true } } } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return attachments.map((a) => TaskAttachmentDto.fromEntity(a));
  }

  async addAttachment(
    taskId: number,
    dto: CreateTaskAttachmentDto,
    actor: AuthenticatedUser,
    reqCtx?: RequestContext,
  ): Promise<TaskAttachmentDto> {
    assertValidTaskHttpUrl(dto.fileUrl);

    const [task, ctx] = await Promise.all([
      this.loadTaskAccessShape(taskId),
      this.taskAuth.getAuthContext(actor),
    ]);

    if (!this.taskAuth.canAccessTask(task, ctx)) {
      throw new ForbiddenException(
        'You are not authorized to attach resources to this task',
      );
    }

    if (
      !ctx.isProtected &&
      !ctx.effectiveSlugs.has(PERMISSIONS.TASKS_MANAGE_ATTACHMENTS)
    ) {
      throw new ForbiddenException(
        'You do not have permission to add task attachments',
      );
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const attachment = await tx.taskAttachment.create({
        data: {
          taskId: task.id,
          uploadedById: ctx.actorId,
          fileName: dto.fileName,
          fileUrl: dto.fileUrl,
          fileType: dto.fileType ?? 'LINK',
          fileSize: dto.fileSize ?? null,
        },
        include: {
          uploadedBy: { include: { role: { select: { name: true } } } },
        },
      });

      await tx.auditLog.create({
        data: {
          userId: ctx.actorId,
          userName: actor.fullName,
          userEmail: actor.email,
          userRole: actor.roleName,
          module: 'TASKS',
          action: 'ATTACHMENT_ADDED',
          entityType: 'Task',
          entityId: String(task.id),
          description: `${actor.fullName} attached "${dto.fileName}" to task #${taskId}`,
          newValues: {
            attachmentId: Number(attachment.id),
            fileName: dto.fileName,
            fileType: attachment.fileType,
          },
          ipAddress: reqCtx?.ipAddress ?? null,
          userAgent: reqCtx?.userAgent ?? null,
        },
      });

      return attachment;
    });

    return TaskAttachmentDto.fromEntity(created);
  }

  async deleteAttachment(
    taskId: number,
    attachmentId: number,
    actor: AuthenticatedUser,
    reqCtx?: RequestContext,
  ): Promise<{ message: string }> {
    const [task, ctx] = await Promise.all([
      this.loadTaskAccessShape(taskId),
      this.taskAuth.getAuthContext(actor),
    ]);

    if (!this.taskAuth.canAccessTask(task, ctx)) {
      throw new ForbiddenException('You are not authorized to access this task');
    }

    const existing = await this.prisma.taskAttachment.findFirst({
      where: { id: BigInt(attachmentId), taskId: task.id },
    });

    if (!existing) {
      throw new NotFoundException(`Attachment #${attachmentId} not found`);
    }

    const isProjectPm =
      task.project?.team?.pmId === ctx.actorId ||
      task.project?.teamSnapshot?.pmId === ctx.actorId;
    if (
      !ctx.isProtected &&
      existing.uploadedById !== ctx.actorId &&
      !isProjectPm &&
      !ctx.hasGlobalViewAll
    ) {
      throw new ForbiddenException(
        'You can only remove attachments you uploaded',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.taskAttachment.delete({ where: { id: existing.id } });

      await tx.auditLog.create({
        data: {
          userId: ctx.actorId,
          userName: actor.fullName,
          userEmail: actor.email,
          userRole: actor.roleName,
          module: 'TASKS',
          action: 'ATTACHMENT_REMOVED',
          entityType: 'Task',
          entityId: String(task.id),
          description: `${actor.fullName} removed attachment "${existing.fileName}" from task #${taskId}`,
          oldValues: {
            fileName: existing.fileName,
            fileUrl: existing.fileUrl,
          },
          ipAddress: reqCtx?.ipAddress ?? null,
          userAgent: reqCtx?.userAgent ?? null,
        },
      });
    });

    return { message: 'Attachment removed' };
  }

  // ==================== Scoped Project Delegation Grants ====================

  async listDelegations(
    actor: AuthenticatedUser,
    projectId?: number,
  ): Promise<TaskDelegationGrantDto[]> {
    const ctx = await this.taskAuth.getAuthContext(actor);
    const now = new Date();

    const grants = await this.prisma.userPermission.findMany({
      where: {
        projectId:
          projectId !== undefined ? BigInt(projectId) : { not: null },
        permission: {
          slug: { in: [...DELEGATABLE_TASK_PERMISSIONS] },
        },
        ...(ctx.isProtected || ctx.hasGlobalViewAll
          ? {}
          : {
              OR: [
                { project: { team: { pmId: ctx.actorId } } },
                { grantedBy: ctx.actorId },
                { userId: ctx.actorId },
              ],
            }),
      },
      include: {
        user: { include: { role: { select: { name: true } } } },
        granter: { include: { role: { select: { name: true } } } },
        permission: { select: { slug: true, name: true } },
        project: { select: { id: true, name: true } },
      },
      orderBy: { grantedAt: 'desc' },
    });

    return grants
      .filter((g) => g.project !== null)
      .map((g) => ({
        id: Number(g.id),
        userId: Number(g.userId),
        user: TaskUserRefDto.fromEntity(g.user),
        projectId: Number(g.project!.id),
        projectName: g.project!.name,
        permissionSlug: g.permission.slug,
        permissionName: g.permission.name,
        grantedBy: g.granter ? TaskUserRefDto.fromEntity(g.granter) : null,
        grantedAt: g.grantedAt,
        expiresAt: g.expiresAt,
        reason: g.reason,
        isExpired: g.expiresAt !== null && g.expiresAt <= now,
      }));
  }

  async grantDelegation(
    dto: GrantTaskDelegationDto,
    actor: AuthenticatedUser,
    reqCtx?: RequestContext,
  ): Promise<TaskDelegationGrantDto> {
    const ctx = await this.taskAuth.getAuthContext(actor);

    if (dto.userId === actor.id) {
      throw new ForbiddenException(
        'You cannot grant delegation permissions to yourself',
      );
    }

    const project = await this.prisma.project.findUnique({
      where: { id: BigInt(dto.projectId) },
      include: {
        team: {
          include: {
            members: { select: { userId: true } },
          },
        },
      },
    });

    if (!project) {
      throw new NotFoundException(`Project #${dto.projectId} not found`);
    }

    if (project.status !== 'ACTIVE' || !project.team || project.team.status !== 'ACTIVE') {
      throw new BadRequestException(
        'Delegation grants can only be issued on active projects with an active team',
      );
    }

    const isProjectPm = project.team.pmId === ctx.actorId;
    const canIssueGrant =
      ctx.isProtected ||
      ctx.effectiveSlugs.has(PERMISSIONS.PERMISSIONS_MANAGE_INDIVIDUAL_ASSIGNMENTS) ||
      (isProjectPm &&
        (ctx.effectiveSlugs.has(PERMISSIONS.TASKS_DELEGATE) ||
          ctx.effectiveSlugs.has(PERMISSIONS.TASKS_MANAGE_TEAM_TASKS)));

    if (!canIssueGrant) {
      throw new ForbiddenException(
        `Only the assigned Project Manager of "${project.name}" or authorized executives may issue project-scoped delegation grants`,
      );
    }

    const targetUser = await this.prisma.user.findUnique({
      where: { id: BigInt(dto.userId) },
      include: { role: { select: { name: true } } },
    });

    if (!targetUser || targetUser.status !== UserStatus.ACTIVE) {
      throw new BadRequestException(
        'Target employee must be an active user account',
      );
    }

    if (targetUser.isProtected) {
      throw new ForbiddenException(
        'Cannot issue delegation grants to the protected CEO account',
      );
    }

    const isTeamMember = project.team.members.some(
      (m) => m.userId === targetUser.id,
    );
    if (!isTeamMember) {
      throw new BadRequestException(
        `${targetUser.fullName} must be a regular member of "${project.name}"'s assigned team (${project.team.name})`,
      );
    }

    const perm = await this.prisma.permission.findUnique({
      where: { slug: dto.permissionSlug },
    });
    if (!perm || !perm.isActive) {
      throw new NotFoundException(
        `Active permission "${dto.permissionSlug}" not found`,
      );
    }

    const now = new Date();
    let expiresAtDate: Date | null = null;
    if (dto.expiresAt) {
      expiresAtDate = new Date(dto.expiresAt);
      if (Number.isNaN(expiresAtDate.getTime()) || expiresAtDate <= now) {
        throw new BadRequestException(
          'Expiration date and time must be in the future',
        );
      }
    }

    const existing = await this.prisma.userPermission.findFirst({
      where: {
        userId: targetUser.id,
        permissionId: perm.id,
        projectId: project.id,
      },
    });

    if (existing && (existing.expiresAt === null || existing.expiresAt > now)) {
      throw new ConflictException(
        `${targetUser.fullName} already has an active "${perm.slug}" grant on "${project.name}"`,
      );
    }

    const saved = await this.prisma.$transaction(async (tx) => {
      const grant = existing
        ? await tx.userPermission.update({
            where: { id: existing.id },
            data: {
              grantedBy: ctx.actorId,
              grantedAt: now,
              expiresAt: expiresAtDate,
              reason: dto.reason,
            },
            include: {
              user: { include: { role: { select: { name: true } } } },
              granter: { include: { role: { select: { name: true } } } },
              permission: { select: { slug: true, name: true } },
              project: { select: { id: true, name: true } },
            },
          })
        : await tx.userPermission.create({
            data: {
              userId: targetUser.id,
              permissionId: perm.id,
              projectId: project.id,
              grantedBy: ctx.actorId,
              grantedAt: now,
              expiresAt: expiresAtDate,
              reason: dto.reason,
            },
            include: {
              user: { include: { role: { select: { name: true } } } },
              granter: { include: { role: { select: { name: true } } } },
              permission: { select: { slug: true, name: true } },
              project: { select: { id: true, name: true } },
            },
          });

      await tx.auditLog.create({
        data: {
          userId: ctx.actorId,
          userName: actor.fullName,
          userEmail: actor.email,
          userRole: actor.roleName,
          module: 'TASKS',
          action: 'DELEGATION_GRANTED',
          entityType: 'UserPermission',
          entityId: String(grant.id),
          description: `Granted project-scoped "${perm.slug}" on "${project.name}" to ${targetUser.fullName}`,
          newValues: {
            targetUserId: Number(targetUser.id),
            projectId: Number(project.id),
            permissionSlug: perm.slug,
            expiresAt: expiresAtDate?.toISOString() ?? null,
            reason: dto.reason,
          },
          ipAddress: reqCtx?.ipAddress ?? null,
          userAgent: reqCtx?.userAgent ?? null,
        },
      });

      return grant;
    });

    return {
      id: Number(saved.id),
      userId: Number(saved.userId),
      user: TaskUserRefDto.fromEntity(saved.user),
      projectId: Number(saved.project!.id),
      projectName: saved.project!.name,
      permissionSlug: saved.permission.slug,
      permissionName: saved.permission.name,
      grantedBy: saved.granter ? TaskUserRefDto.fromEntity(saved.granter) : null,
      grantedAt: saved.grantedAt,
      expiresAt: saved.expiresAt,
      reason: saved.reason,
      isExpired: false,
    };
  }

  async revokeDelegation(
    grantId: number,
    actor: AuthenticatedUser,
    reqCtx?: RequestContext,
  ): Promise<{ message: string }> {
    const ctx = await this.taskAuth.getAuthContext(actor);

    const grant = await this.prisma.userPermission.findUnique({
      where: { id: BigInt(grantId) },
      include: {
        user: { select: { id: true, fullName: true } },
        permission: { select: { slug: true } },
        project: {
          include: { team: { select: { pmId: true } } },
        },
      },
    });

    if (!grant || grant.projectId === null) {
      throw new NotFoundException(
        `Project-scoped delegation grant #${grantId} not found`,
      );
    }

    const isProjectPm = grant.project?.team?.pmId === ctx.actorId;
    if (
      !ctx.isProtected &&
      grant.grantedBy !== ctx.actorId &&
      !isProjectPm &&
      !ctx.effectiveSlugs.has(
        PERMISSIONS.PERMISSIONS_MANAGE_INDIVIDUAL_ASSIGNMENTS,
      )
    ) {
      throw new ForbiddenException(
        'You are not authorized to revoke this project delegation grant',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.userPermission.delete({ where: { id: grant.id } });

      await tx.auditLog.create({
        data: {
          userId: ctx.actorId,
          userName: actor.fullName,
          userEmail: actor.email,
          userRole: actor.roleName,
          module: 'TASKS',
          action: 'DELEGATION_REVOKED',
          entityType: 'UserPermission',
          entityId: String(grant.id),
          description: `Revoked project-scoped "${grant.permission.slug}" on "${grant.project?.name ?? ''}" from ${grant.user.fullName}`,
          ipAddress: reqCtx?.ipAddress ?? null,
          userAgent: reqCtx?.userAgent ?? null,
        },
      });
    });

    return {
      message: `Revoked "${grant.permission.slug}" from ${grant.user.fullName}`,
    };
  }
}
