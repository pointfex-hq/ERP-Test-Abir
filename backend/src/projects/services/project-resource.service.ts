import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogsService } from '../../audit-logs/audit-logs.service';
import { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { RequestContext } from '../../common/utils/request-context.util';
import { CreateProjectResourceDto } from '../dto/create-project-resource.dto';
import { UpdateProjectResourceDto } from '../dto/update-project-resource.dto';
import { ProjectResourceDto } from '../dto/project-response.dto';
import { assertValidHttpUrl } from '../dto/project.constants';

@Injectable()
export class ProjectResourceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  private validateUrlOrThrow(url: string): string {
    try {
      return assertValidHttpUrl(url);
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'Invalid resource URL',
      );
    }
  }

  async list(projectId: number): Promise<ProjectResourceDto[]> {
    const project = await this.prisma.project.findUnique({
      where: { id: BigInt(projectId) },
      select: { id: true },
    });
    if (!project) {
      throw new NotFoundException(`Project #${projectId} was not found`);
    }

    const resources = await this.prisma.projectResource.findMany({
      where: { projectId: project.id },
      include: {
        createdBy: { select: { id: true, fullName: true } },
      },
      orderBy: [{ resourceType: 'asc' }, { createdAt: 'desc' }],
    });

    return resources.map((r) => ProjectResourceDto.fromEntity(r));
  }

  async add(
    projectId: number,
    dto: CreateProjectResourceDto,
    actor: AuthenticatedUser,
    ctx: RequestContext,
  ): Promise<ProjectResourceDto> {
    const project = await this.prisma.project.findUnique({
      where: { id: BigInt(projectId) },
      select: { id: true, name: true, status: true },
    });
    if (!project) {
      throw new NotFoundException(`Project #${projectId} was not found`);
    }
    if (project.status === 'ARCHIVED') {
      throw new BadRequestException(
        'Archived projects are read-only. Restore the project first to add resources.',
      );
    }

    const cleanUrl = this.validateUrlOrThrow(dto.url);

    const created = await this.prisma.projectResource.create({
      data: {
        projectId: project.id,
        resourceType: dto.resourceType,
        displayName: dto.displayName,
        url: cleanUrl,
        description: dto.description ?? null,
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
      action: 'RESOURCE_ADDED',
      entityType: 'PROJECT',
      entityId: String(project.id),
      description: `Added ${dto.resourceType} resource "${created.displayName}" to project "${project.name}"`,
      newValues: {
        resourceId: Number(created.id),
        resourceType: created.resourceType,
        displayName: created.displayName,
        url: created.url,
      },
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });

    return ProjectResourceDto.fromEntity(created);
  }

  async update(
    projectId: number,
    resourceId: number,
    dto: UpdateProjectResourceDto,
    actor: AuthenticatedUser,
    ctx: RequestContext,
  ): Promise<ProjectResourceDto> {
    const existing = await this.prisma.projectResource.findFirst({
      where: {
        id: BigInt(resourceId),
        projectId: BigInt(projectId),
      },
      include: {
        project: { select: { id: true, name: true, status: true } },
      },
    });

    if (!existing) {
      throw new NotFoundException(
        `Resource #${resourceId} was not found on project #${projectId}`,
      );
    }
    if (existing.project.status === 'ARCHIVED') {
      throw new BadRequestException(
        'Archived projects are read-only. Restore the project first to update resources.',
      );
    }

    const cleanUrl =
      dto.url !== undefined ? this.validateUrlOrThrow(dto.url) : undefined;

    const updated = await this.prisma.projectResource.update({
      where: { id: existing.id },
      data: {
        ...(dto.resourceType !== undefined
          ? { resourceType: dto.resourceType }
          : {}),
        ...(dto.displayName !== undefined
          ? { displayName: dto.displayName }
          : {}),
        ...(cleanUrl !== undefined ? { url: cleanUrl } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description }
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
      action: 'RESOURCE_UPDATED',
      entityType: 'PROJECT',
      entityId: String(existing.project.id),
      description: `Updated resource "${updated.displayName}" on project "${existing.project.name}"`,
      oldValues: {
        resourceType: existing.resourceType,
        displayName: existing.displayName,
        url: existing.url,
        description: existing.description,
      },
      newValues: {
        resourceType: updated.resourceType,
        displayName: updated.displayName,
        url: updated.url,
        description: updated.description,
      },
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });

    return ProjectResourceDto.fromEntity(updated);
  }

  async remove(
    projectId: number,
    resourceId: number,
    actor: AuthenticatedUser,
    ctx: RequestContext,
  ): Promise<{ message: string }> {
    const existing = await this.prisma.projectResource.findFirst({
      where: {
        id: BigInt(resourceId),
        projectId: BigInt(projectId),
      },
      include: {
        project: { select: { id: true, name: true, status: true } },
      },
    });

    if (!existing) {
      throw new NotFoundException(
        `Resource #${resourceId} was not found on project #${projectId}`,
      );
    }
    if (existing.project.status === 'ARCHIVED') {
      throw new BadRequestException(
        'Archived projects are read-only. Restore the project first to update resources.',
      );
    }

    await this.prisma.projectResource.delete({
      where: { id: existing.id },
    });

    await this.auditLogsService.record({
      userId: actor.id,
      userName: actor.fullName,
      userEmail: actor.email,
      userRole: actor.roleName,
      module: 'PROJECTS',
      action: 'RESOURCE_REMOVED',
      entityType: 'PROJECT',
      entityId: String(existing.project.id),
      description: `Removed resource "${existing.displayName}" (${existing.resourceType}) from project "${existing.project.name}"`,
      oldValues: {
        resourceId: Number(existing.id),
        resourceType: existing.resourceType,
        displayName: existing.displayName,
        url: existing.url,
      },
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });

    return {
      message: `Resource "${existing.displayName}" removed successfully`,
    };
  }
}
