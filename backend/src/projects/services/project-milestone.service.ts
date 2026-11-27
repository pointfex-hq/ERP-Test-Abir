import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogsService } from '../../audit-logs/audit-logs.service';
import { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { RequestContext } from '../../common/utils/request-context.util';
import { CreateProjectMilestoneDto } from '../dto/create-project-milestone.dto';
import { UpdateProjectMilestoneDto } from '../dto/update-project-milestone.dto';
import { ProjectMilestoneDto } from '../dto/project-response.dto';

@Injectable()
export class ProjectMilestoneService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  async list(projectId: number): Promise<ProjectMilestoneDto[]> {
    const project = await this.prisma.project.findUnique({
      where: { id: BigInt(projectId) },
      select: { id: true },
    });
    if (!project) {
      throw new NotFoundException(`Project #${projectId} was not found`);
    }

    const milestones = await this.prisma.projectMilestone.findMany({
      where: { projectId: project.id },
      include: {
        createdBy: { select: { id: true, fullName: true } },
      },
      orderBy: [{ dueDate: 'asc' }, { id: 'asc' }],
    });

    return milestones.map((m) => ProjectMilestoneDto.fromEntity(m));
  }

  async create(
    projectId: number,
    dto: CreateProjectMilestoneDto,
    actor: AuthenticatedUser,
    ctx: RequestContext,
  ): Promise<ProjectMilestoneDto> {
    const project = await this.prisma.project.findUnique({
      where: { id: BigInt(projectId) },
      select: { id: true, name: true, status: true },
    });
    if (!project) {
      throw new NotFoundException(`Project #${projectId} was not found`);
    }
    if (project.status === 'ARCHIVED') {
      throw new BadRequestException(
        'Archived projects are read-only. Restore the project first to add milestones.',
      );
    }

    const status = dto.status ?? 'PENDING';
    const completedAt = status === 'COMPLETED' ? new Date() : null;

    const created = await this.prisma.projectMilestone.create({
      data: {
        projectId: project.id,
        title: dto.title,
        description: dto.description ?? null,
        dueDate: new Date(dto.dueDate),
        status,
        completedAt,
        createdById: BigInt(actor.id),
      },
      include: {
        createdBy: { select: { id: true, fullName: true } },
      },
    });

    await this.auditLogsService.record({
      userId: actor.id,
      userName: actor.fullName,
      userEmail: actor.email,
      userRole: actor.roleName,
      module: 'PROJECTS',
      action: 'MILESTONE_CREATED',
      entityType: 'PROJECT',
      entityId: String(project.id),
      description: `Created milestone "${created.title}" (${created.status}) for project "${project.name}"`,
      newValues: {
        milestoneId: Number(created.id),
        title: created.title,
        dueDate: created.dueDate,
        status: created.status,
      },
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });

    return ProjectMilestoneDto.fromEntity(created);
  }

  async update(
    projectId: number,
    milestoneId: number,
    dto: UpdateProjectMilestoneDto,
    actor: AuthenticatedUser,
    ctx: RequestContext,
  ): Promise<ProjectMilestoneDto> {
    const existing = await this.prisma.projectMilestone.findFirst({
      where: {
        id: BigInt(milestoneId),
        projectId: BigInt(projectId),
      },
      include: {
        project: { select: { id: true, name: true, status: true } },
      },
    });

    if (!existing) {
      throw new NotFoundException(
        `Milestone #${milestoneId} was not found on project #${projectId}`,
      );
    }
    if (existing.project.status === 'ARCHIVED') {
      throw new BadRequestException(
        'Archived projects are read-only. Restore the project first to update milestones.',
      );
    }

    let nextCompletedAt: Date | null | undefined;
    if (dto.status !== undefined && dto.status !== existing.status) {
      nextCompletedAt = dto.status === 'COMPLETED' ? new Date() : null;
    }

    const updated = await this.prisma.projectMilestone.update({
      where: { id: existing.id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description }
          : {}),
        ...(dto.dueDate !== undefined ? { dueDate: new Date(dto.dueDate) } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(nextCompletedAt !== undefined
          ? { completedAt: nextCompletedAt }
          : {}),
      },
      include: {
        createdBy: { select: { id: true, fullName: true } },
      },
    });

    await this.auditLogsService.record({
      userId: actor.id,
      userName: actor.fullName,
      userEmail: actor.email,
      userRole: actor.roleName,
      module: 'PROJECTS',
      action: 'MILESTONE_UPDATED',
      entityType: 'PROJECT',
      entityId: String(existing.project.id),
      description: `Updated milestone "${updated.title}" (${updated.status}) on project "${existing.project.name}"`,
      oldValues: {
        title: existing.title,
        dueDate: existing.dueDate,
        status: existing.status,
        completedAt: existing.completedAt,
      },
      newValues: {
        title: updated.title,
        dueDate: updated.dueDate,
        status: updated.status,
        completedAt: updated.completedAt,
      },
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });

    return ProjectMilestoneDto.fromEntity(updated);
  }

  async remove(
    projectId: number,
    milestoneId: number,
    actor: AuthenticatedUser,
    ctx: RequestContext,
  ): Promise<{ message: string }> {
    const existing = await this.prisma.projectMilestone.findFirst({
      where: {
        id: BigInt(milestoneId),
        projectId: BigInt(projectId),
      },
      include: {
        project: { select: { id: true, name: true, status: true } },
      },
    });

    if (!existing) {
      throw new NotFoundException(
        `Milestone #${milestoneId} was not found on project #${projectId}`,
      );
    }
    if (existing.project.status === 'ARCHIVED') {
      throw new BadRequestException(
        'Archived projects are read-only. Restore the project first to update milestones.',
      );
    }

    await this.prisma.projectMilestone.delete({
      where: { id: existing.id },
    });

    await this.auditLogsService.record({
      userId: actor.id,
      userName: actor.fullName,
      userEmail: actor.email,
      userRole: actor.roleName,
      module: 'PROJECTS',
      action: 'MILESTONE_DELETED',
      entityType: 'PROJECT',
      entityId: String(existing.project.id),
      description: `Deleted milestone "${existing.title}" from project "${existing.project.name}"`,
      oldValues: {
        milestoneId: Number(existing.id),
        title: existing.title,
        dueDate: existing.dueDate,
        status: existing.status,
      },
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });

    return {
      message: `Milestone "${existing.title}" deleted successfully`,
    };
  }
}
