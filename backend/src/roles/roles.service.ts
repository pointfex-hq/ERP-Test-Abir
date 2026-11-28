import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateRoleDto } from './dto/create-role.dto';
import { UpdateRoleDto } from './dto/update-role.dto';
import { RoleResponseDto } from './dto/role-response.dto';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { RequestContext } from '../common/utils/request-context.util';

@Injectable()
export class RolesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  async create(
    dto: CreateRoleDto,
    actor: AuthenticatedUser,
    ctx?: RequestContext,
  ): Promise<RoleResponseDto> {
    const existing = await this.prisma.role.findFirst({
      where: { name: { equals: dto.name, mode: 'insensitive' } },
    });

    if (existing) {
      throw new ConflictException(`Role "${dto.name}" already exists`);
    }

    const role = await this.prisma.role.create({
      data: {
        name: dto.name,
        description: dto.description ?? null,
        isProtected: false,
      },
      include: { _count: { select: { users: true } } },
    });

    await this.auditLogsService.record({
      userId: actor.id,
      userName: actor.fullName,
      userEmail: actor.email,
      userRole: actor.roleName,
      module: 'ROLES',
      action: 'CREATE',
      entityType: 'Role',
      entityId: role.id,
      description: `Created role "${role.name}"`,
      newValues: {
        name: role.name,
        description: role.description,
      },
      ipAddress: ctx?.ipAddress,
      userAgent: ctx?.userAgent,
    });

    return RoleResponseDto.fromEntity(role);
  }

  async findAll(): Promise<RoleResponseDto[]> {
    const roles = await this.prisma.role.findMany({
      orderBy: { id: 'asc' },
      include: { _count: { select: { users: true } } },
    });

    return roles.map((role) => RoleResponseDto.fromEntity(role));
  }

  async findOne(id: number): Promise<RoleResponseDto> {
    const role = await this.prisma.role.findUnique({
      where: { id: BigInt(id) },
      include: { _count: { select: { users: true } } },
    });

    if (!role) {
      throw new NotFoundException(`Role with ID ${id} not found`);
    }

    return RoleResponseDto.fromEntity(role);
  }

  async update(
    id: number,
    dto: UpdateRoleDto,
    actor: AuthenticatedUser,
    ctx?: RequestContext,
  ): Promise<RoleResponseDto> {
    const existing = await this.prisma.role.findUnique({
      where: { id: BigInt(id) },
    });

    if (!existing) {
      throw new NotFoundException(`Role with ID ${id} not found`);
    }

    if (
      (existing.isProtected || existing.name.toLowerCase() === 'ceo') &&
      dto.name &&
      dto.name.trim().toLowerCase() !== existing.name.toLowerCase()
    ) {
      await this.auditLogsService.record({
        userId: actor.id,
        userName: actor.fullName,
        userEmail: actor.email,
        userRole: actor.roleName,
        module: 'SECURITY',
        action: 'PROTECTED_ACTION_BLOCKED',
        entityType: 'Role',
        entityId: existing.id,
        description: `Blocked attempt by ${actor.email} to rename protected role "${existing.name}" to "${dto.name}"`,
        ipAddress: ctx?.ipAddress,
        userAgent: ctx?.userAgent,
      });
      throw new ForbiddenException('The protected CEO role cannot be renamed');
    }

    if (dto.name) {
      const duplicate = await this.prisma.role.findFirst({
        where: {
          id: { not: BigInt(id) },
          name: { equals: dto.name, mode: 'insensitive' },
        },
      });
      if (duplicate) {
        throw new ConflictException(`Role "${dto.name}" already exists`);
      }
    }

    const updated = await this.prisma.role.update({
      where: { id: BigInt(id) },
      data: {
        ...(!existing.isProtected && dto.name !== undefined
          ? { name: dto.name }
          : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
      },
      include: { _count: { select: { users: true } } },
    });

    const oldValues: Record<string, unknown> = {};
    const newValues: Record<string, unknown> = {};
    if (existing.name !== updated.name) {
      oldValues.name = existing.name;
      newValues.name = updated.name;
    }
    if ((existing.description ?? null) !== (updated.description ?? null)) {
      oldValues.description = existing.description ?? null;
      newValues.description = updated.description ?? null;
    }

    if (Object.keys(newValues).length > 0) {
      await this.auditLogsService.record({
        userId: actor.id,
        userName: actor.fullName,
        userEmail: actor.email,
        userRole: actor.roleName,
        module: 'ROLES',
        action: 'UPDATE',
        entityType: 'Role',
        entityId: updated.id,
        description: `Updated role "${updated.name}"`,
        oldValues,
        newValues,
        ipAddress: ctx?.ipAddress,
        userAgent: ctx?.userAgent,
      });
    }

    return RoleResponseDto.fromEntity(updated);
  }

  async remove(
    id: number,
    actor: AuthenticatedUser,
    ctx?: RequestContext,
    force = false,
  ): Promise<{ message: string }> {
    const existing = await this.prisma.role.findUnique({
      where: { id: BigInt(id) },
      include: { _count: { select: { users: true } } },
    });

    if (!existing) {
      throw new NotFoundException(`Role with ID ${id} not found`);
    }

    if (existing.isProtected || existing.name.toLowerCase() === 'ceo') {
      await this.auditLogsService.record({
        userId: actor.id,
        userName: actor.fullName,
        userEmail: actor.email,
        userRole: actor.roleName,
        module: 'SECURITY',
        action: 'PROTECTED_ACTION_BLOCKED',
        entityType: 'Role',
        entityId: existing.id,
        description: `Blocked attempt by ${actor.email} to delete protected role "${existing.name}"`,
        ipAddress: ctx?.ipAddress,
        userAgent: ctx?.userAgent,
      });
      throw new ForbiddenException('The protected CEO role cannot be deleted');
    }

    if (existing._count.users > 0 && !force) {
      throw new ConflictException(
        `Cannot delete role "${existing.name}" because it is assigned to ${existing._count.users} user(s).`,
      );
    }

    await this.prisma.$transaction(async (tx) => {
      if (existing._count.users > 0) {
        const fallbackRole = await tx.role.findFirst({
          where: {
            id: { not: existing.id },
            isProtected: false,
          },
          orderBy: { id: 'desc' },
        });
        if (!fallbackRole) {
          throw new ConflictException(
            'No fallback non-protected role is available to reassign affected users',
          );
        }
        await tx.user.updateMany({
          where: { roleId: existing.id },
          data: { roleId: fallbackRole.id },
        });
      }

      await tx.role.delete({
        where: { id: BigInt(id) },
      });
    });

    await this.auditLogsService.record({
      userId: actor.id,
      userName: actor.fullName,
      userEmail: actor.email,
      userRole: actor.roleName,
      module: 'ROLES',
      action: 'DELETE',
      entityType: 'Role',
      entityId: existing.id,
      description: force
        ? `Force deleted role "${existing.name}" (${existing._count.users} user(s) reassigned)`
        : `Deleted unused role "${existing.name}"`,
      oldValues: {
        name: existing.name,
        description: existing.description,
        reassignedUsers: existing._count.users,
        forced: force,
      },
      ipAddress: ctx?.ipAddress,
      userAgent: ctx?.userAgent,
    });

    return { message: `Role "${existing.name}" deleted successfully` };
  }
}
