import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UpdateUserRoleDto } from './dto/update-user-role.dto';
import { UpdateUserStatusDto } from './dto/update-user-status.dto';
import { QueryUsersDto } from './dto/query-users.dto';
import { UserResponseDto } from './dto/user-response.dto';
import { UserStatus } from '../common/enums/user-status.enum';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { RequestContext } from '../common/utils/request-context.util';
import {
  InvitationSummary,
  summarizeEmployeeInvitation,
} from '../invitations/invitations.service';

export interface UserStats {
  totalUsers: number;
  activeUsers: number;
  inactiveUsers: number;
  suspendedUsers: number;
}

export interface PaginatedUsersResponse {
  data: UserResponseDto[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
  stats: UserStats;
}

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  private async logBlockedProtectedAction(
    actor: AuthenticatedUser,
    targetId: number | bigint,
    description: string,
    ctx?: RequestContext,
  ): Promise<void> {
    await this.auditLogsService.record({
      userId: actor.id,
      userName: actor.fullName,
      userEmail: actor.email,
      userRole: actor.roleName,
      module: 'SECURITY',
      action: 'PROTECTED_ACTION_BLOCKED',
      entityType: 'User',
      entityId: targetId,
      description,
      ipAddress: ctx?.ipAddress,
      userAgent: ctx?.userAgent,
    });
  }

  async create(
    dto: CreateUserDto,
    actor: AuthenticatedUser,
    ctx?: RequestContext,
  ): Promise<UserResponseDto> {
    const existingEmail = await this.prisma.user.findFirst({
      where: { email: { equals: dto.email, mode: 'insensitive' } },
    });

    if (existingEmail) {
      throw new ConflictException(`Email "${dto.email}" is already in use`);
    }

    const role = await this.prisma.role.findUnique({
      where: { id: BigInt(dto.roleId) },
    });

    if (!role) {
      throw new NotFoundException(`Role with ID ${dto.roleId} not found`);
    }

    if (role.isProtected) {
      await this.logBlockedProtectedAction(
        actor,
        role.id,
        `Blocked attempt by ${actor.email} to create a new account with the protected ${role.name} role`,
        ctx,
      );
      throw new ForbiddenException(
        `The protected ${role.name} role cannot be assigned to new accounts`,
      );
    }

    const derivedStudentId = (() => {
      if (dto.studentId !== undefined) return dto.studentId || null;
      const m = /^([0-9]+)@seu\.edu\.bd$/i.exec(dto.email.trim());
      return m ? m[1] : null;
    })();

    if (derivedStudentId) {
      const existingStudent = await this.prisma.user.findFirst({
        where: { studentId: derivedStudentId },
      });
      if (existingStudent) {
        throw new ConflictException(
          `Student ID "${derivedStudentId}" is already in use`,
        );
      }
    }

    const hashedPassword = await bcrypt.hash(dto.password, 12);

    const created = await this.prisma.user.create({
      data: {
        fullName: dto.fullName,
        email: dto.email,
        studentId: derivedStudentId,
        password: hashedPassword,
        phone: dto.phone ?? null,
        profilePicture: dto.profilePicture ?? null,
        roleId: role.id,
        status: dto.status ?? UserStatus.ACTIVE,
        isProtected: false,
      },
      include: { role: true },
    });

    await this.auditLogsService.record({
      userId: actor.id,
      userName: actor.fullName,
      userEmail: actor.email,
      userRole: actor.roleName,
      module: 'PEOPLE',
      action: 'CREATE',
      entityType: 'User',
      entityId: created.id,
      description: `Created user ${created.fullName} (${created.email}) with role ${created.role.name}`,
      newValues: {
        fullName: created.fullName,
        email: created.email,
        phone: created.phone,
        profilePicture: created.profilePicture,
        roleId: Number(created.roleId),
        roleName: created.role.name,
        status: created.status,
      },
      ipAddress: ctx?.ipAddress,
      userAgent: ctx?.userAgent,
    });

    return UserResponseDto.fromEntity(created);
  }

  private async loadInvitationSummaries(
    userIds: bigint[],
  ): Promise<Map<string, InvitationSummary>> {
    const map = new Map<string, InvitationSummary>();
    if (
      userIds.length === 0 ||
      !this.prisma.employeeInvitation ||
      typeof this.prisma.employeeInvitation.findMany !== 'function'
    ) {
      return map;
    }

    const latestRows = await this.prisma.employeeInvitation.findMany({
      where: { userId: { in: userIds } },
      orderBy: { createdAt: 'desc' },
      distinct: ['userId'],
    });

    for (const row of latestRows) {
      map.set(row.userId.toString(), summarizeEmployeeInvitation(row));
    }
    return map;
  }

  async findAll(query: QueryUsersDto): Promise<PaginatedUsersResponse> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const skip = (page - 1) * limit;

    const where: Prisma.UserWhereInput = {};

    if (query.search) {
      where.OR = [
        { fullName: { contains: query.search, mode: 'insensitive' } },
        { email: { contains: query.search, mode: 'insensitive' } },
        { studentId: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    if (query.roleId) {
      where.roleId = BigInt(query.roleId);
    }

    if (query.status) {
      where.status = query.status;
    }

    const [
      users,
      total,
      totalUsers,
      activeUsers,
      inactiveUsers,
      suspendedUsers,
    ] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        include: { role: true },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.user.count({ where }),
      this.prisma.user.count(),
      this.prisma.user.count({ where: { status: UserStatus.ACTIVE } }),
      this.prisma.user.count({ where: { status: UserStatus.INACTIVE } }),
      this.prisma.user.count({ where: { status: UserStatus.SUSPENDED } }),
    ]);

    const invitationMap = await this.loadInvitationSummaries(
      users.map((u) => u.id),
    );

    return {
      data: users.map((user) =>
        UserResponseDto.fromEntity(
          user,
          undefined,
          invitationMap.get(user.id.toString()) ?? summarizeEmployeeInvitation(null),
        ),
      ),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
      stats: {
        totalUsers,
        activeUsers,
        inactiveUsers,
        suspendedUsers,
      },
    };
  }

  async findOne(id: number): Promise<UserResponseDto> {
    const user = await this.prisma.user.findUnique({
      where: { id: BigInt(id) },
      include: { role: true },
    });

    if (!user) {
      throw new NotFoundException(`User with ID ${id} not found`);
    }

    const invitationMap = await this.loadInvitationSummaries([user.id]);
    return UserResponseDto.fromEntity(
      user,
      undefined,
      invitationMap.get(user.id.toString()) ?? summarizeEmployeeInvitation(null),
    );
  }

  async update(
    id: number,
    dto: UpdateUserDto,
    actor: AuthenticatedUser,
    ctx?: RequestContext,
  ): Promise<UserResponseDto> {
    const existing = await this.prisma.user.findUnique({
      where: { id: BigInt(id) },
      include: { role: true },
    });

    if (!existing) {
      throw new NotFoundException(`User with ID ${id} not found`);
    }

    if (existing.isProtected) {
      if (actor.id !== Number(existing.id)) {
        await this.logBlockedProtectedAction(
          actor,
          existing.id,
          `Blocked attempt by ${actor.email} to modify protected CEO account (${existing.email})`,
          ctx,
        );
        throw new ForbiddenException(
          'Other administrators cannot modify the protected CEO account',
        );
      }

      if (
        dto.email !== undefined &&
        dto.email.trim().toLowerCase() !== existing.email.toLowerCase()
      ) {
        await this.logBlockedProtectedAction(
          actor,
          existing.id,
          `Blocked attempt to modify protected CEO email (${existing.email})`,
          ctx,
        );
        throw new ForbiddenException(
          'Protected CEO email address cannot be modified',
        );
      }

      if (dto.password !== undefined && dto.password.length > 0) {
        await this.logBlockedProtectedAction(
          actor,
          existing.id,
          `Blocked attempt to modify protected CEO password (${existing.email}) through normal account settings`,
          ctx,
        );
        throw new ForbiddenException(
          'Protected CEO password cannot be modified through normal account settings',
        );
      }
    }

    if (dto.email && dto.email.toLowerCase() !== existing.email.toLowerCase()) {
      const duplicateEmail = await this.prisma.user.findFirst({
        where: {
          id: { not: BigInt(id) },
          email: { equals: dto.email, mode: 'insensitive' },
        },
      });

      if (duplicateEmail) {
        throw new ConflictException(`Email "${dto.email}" is already in use`);
      }
    }

    const nextEmail = !existing.isProtected && dto.email !== undefined ? dto.email : existing.email;
    const nextStudentId = (() => {
      if (existing.isProtected) return undefined;
      if (dto.studentId !== undefined) return dto.studentId || null;
      if (dto.email !== undefined) {
        const m = /^([0-9]+)@seu\.edu\.bd$/i.exec(nextEmail.trim());
        return m ? m[1] : existing.studentId;
      }
      return undefined;
    })();

    if (nextStudentId && nextStudentId !== existing.studentId) {
      const duplicateStudent = await this.prisma.user.findFirst({
        where: {
          id: { not: BigInt(id) },
          studentId: nextStudentId,
        },
      });
      if (duplicateStudent) {
        throw new ConflictException(
          `Student ID "${nextStudentId}" is already in use`,
        );
      }
    }

    const hashedPassword =
      dto.password && !existing.isProtected
        ? await bcrypt.hash(dto.password, 12)
        : undefined;

    const updated = await this.prisma.user.update({
      where: { id: BigInt(id) },
      data: {
        ...(dto.fullName !== undefined ? { fullName: dto.fullName } : {}),
        ...(!existing.isProtected && dto.email !== undefined
          ? { email: dto.email }
          : {}),
        ...(nextStudentId !== undefined ? { studentId: nextStudentId } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone } : {}),
        ...(dto.profilePicture !== undefined
          ? { profilePicture: dto.profilePicture }
          : {}),
        ...(hashedPassword !== undefined
          ? { password: hashedPassword, tokenVersion: { increment: 1 } }
          : {}),
      },
      include: { role: true },
    });

    const oldValues: Record<string, unknown> = {};
    const newValues: Record<string, unknown> = {};

    if (existing.fullName !== updated.fullName) {
      oldValues.fullName = existing.fullName;
      newValues.fullName = updated.fullName;
    }
    if (existing.email !== updated.email) {
      oldValues.email = existing.email;
      newValues.email = updated.email;
    }
    if ((existing.phone ?? null) !== (updated.phone ?? null)) {
      oldValues.phone = existing.phone ?? null;
      newValues.phone = updated.phone ?? null;
    }
    if ((existing.profilePicture ?? null) !== (updated.profilePicture ?? null)) {
      oldValues.profilePicture = existing.profilePicture ?? null;
      newValues.profilePicture = updated.profilePicture ?? null;
    }
    if (hashedPassword) {
      oldValues.passwordReset = false;
      newValues.passwordReset = true;
    }

    if (Object.keys(newValues).length > 0) {
      await this.auditLogsService.record({
        userId: actor.id,
        userName: actor.fullName,
        userEmail: actor.email,
        userRole: actor.roleName,
        module: 'PEOPLE',
        action: 'UPDATE',
        entityType: 'User',
        entityId: updated.id,
        description: `Updated profile for ${updated.fullName} (${updated.email})`,
        oldValues,
        newValues,
        ipAddress: ctx?.ipAddress,
        userAgent: ctx?.userAgent,
      });
    }

    return UserResponseDto.fromEntity(updated);
  }

  async updateRole(
    id: number,
    dto: UpdateUserRoleDto,
    actor: AuthenticatedUser,
    ctx?: RequestContext,
  ): Promise<UserResponseDto> {
    const user = await this.prisma.user.findUnique({
      where: { id: BigInt(id) },
      include: { role: true },
    });

    if (!user) {
      throw new NotFoundException(`User with ID ${id} not found`);
    }

    const targetRole = await this.prisma.role.findUnique({
      where: { id: BigInt(dto.roleId) },
    });

    if (!targetRole) {
      throw new NotFoundException(`Role with ID ${dto.roleId} not found`);
    }

    if (user.isProtected) {
      await this.logBlockedProtectedAction(
        actor,
        user.id,
        `Blocked attempt by ${actor.email} to change protected CEO (${user.email}) role to ${targetRole.name}`,
        ctx,
      );
      throw new ForbiddenException(
        'The protected CEO account cannot be reassigned to a different role',
      );
    }

    if (targetRole.isProtected) {
      await this.logBlockedProtectedAction(
        actor,
        user.id,
        `Blocked attempt by ${actor.email} to assign protected ${targetRole.name} role to ${user.email}`,
        ctx,
      );
      throw new ForbiddenException(
        `The protected ${targetRole.name} role cannot be assigned to another user`,
      );
    }

    if (actor.id === id && targetRole.name.toLowerCase() !== 'ceo') {
      await this.logBlockedProtectedAction(
        actor,
        user.id,
        `Blocked self-demotion attempt by ${actor.email}`,
        ctx,
      );
      throw new ForbiddenException('You cannot demote your own CEO role');
    }

    const updated = await this.prisma.user.update({
      where: { id: BigInt(id) },
      data: { roleId: targetRole.id },
      include: { role: true },
    });

    if (Number(user.roleId) !== Number(targetRole.id)) {
      await this.auditLogsService.record({
        userId: actor.id,
        userName: actor.fullName,
        userEmail: actor.email,
        userRole: actor.roleName,
        module: 'PEOPLE',
        action: 'ROLE_CHANGE',
        entityType: 'User',
        entityId: updated.id,
        description: `Changed role for ${updated.fullName} from ${user.role.name} to ${targetRole.name}`,
        oldValues: {
          roleId: Number(user.roleId),
          roleName: user.role.name,
        },
        newValues: {
          roleId: Number(targetRole.id),
          roleName: targetRole.name,
        },
        ipAddress: ctx?.ipAddress,
        userAgent: ctx?.userAgent,
      });
    }

    return UserResponseDto.fromEntity(updated);
  }

  async updateStatus(
    id: number,
    dto: UpdateUserStatusDto,
    actor: AuthenticatedUser,
    ctx?: RequestContext,
  ): Promise<UserResponseDto> {
    const user = await this.prisma.user.findUnique({
      where: { id: BigInt(id) },
      include: { role: true },
    });

    if (!user) {
      throw new NotFoundException(`User with ID ${id} not found`);
    }

    if (user.isProtected) {
      await this.logBlockedProtectedAction(
        actor,
        user.id,
        `Blocked attempt by ${actor.email} to change protected CEO (${user.email}) status to ${dto.status}`,
        ctx,
      );
      throw new ForbiddenException(
        'The protected CEO account status cannot be modified',
      );
    }

    if (actor.id === id && dto.status !== UserStatus.ACTIVE) {
      await this.logBlockedProtectedAction(
        actor,
        user.id,
        `Blocked self-status change attempt (${dto.status}) by ${actor.email}`,
        ctx,
      );
      throw new ForbiddenException(
        'You cannot deactivate or suspend your own account',
      );
    }

    const updated = await this.prisma.user.update({
      where: { id: BigInt(id) },
      data: { status: dto.status },
      include: { role: true },
    });

    if (user.status !== dto.status) {
      const verb =
        dto.status === UserStatus.ACTIVE
          ? 'Activated'
          : dto.status === UserStatus.INACTIVE
            ? 'Deactivated'
            : 'Suspended';

      await this.auditLogsService.record({
        userId: actor.id,
        userName: actor.fullName,
        userEmail: actor.email,
        userRole: actor.roleName,
        module: 'PEOPLE',
        action: 'STATUS_CHANGE',
        entityType: 'User',
        entityId: updated.id,
        description: `${verb} account for ${updated.fullName} (${updated.email})`,
        oldValues: { status: user.status },
        newValues: { status: dto.status },
        ipAddress: ctx?.ipAddress,
        userAgent: ctx?.userAgent,
      });
    }

    return UserResponseDto.fromEntity(updated);
  }

  async remove(
    id: number,
    actor: AuthenticatedUser,
    ctx?: RequestContext,
    force = false,
  ): Promise<{ message: string }> {
    const user = await this.prisma.user.findUnique({
      where: { id: BigInt(id) },
      include: { role: true },
    });

    if (!user) {
      throw new NotFoundException(`User with ID ${id} not found`);
    }

    if (user.isProtected) {
      await this.logBlockedProtectedAction(
        actor,
        user.id,
        `Blocked attempt by ${actor.email} to delete protected CEO account (${user.email})`,
        ctx,
      );
      throw new ForbiddenException('The protected CEO account cannot be deleted');
    }

    if (actor.id === id) {
      await this.logBlockedProtectedAction(
        actor,
        user.id,
        `Blocked self-deletion attempt by ${actor.email}`,
        ctx,
      );
      throw new ForbiddenException('You cannot delete your own account');
    }

    const [managedTeamsCount, membershipsCount, assignedTasksCount] =
      await Promise.all([
        this.prisma.team.count({ where: { pmId: user.id } }),
        this.prisma.teamMember.count({ where: { userId: user.id } }),
        this.prisma.task.count({ where: { assignedToId: user.id } }),
      ]);

    const blockers: string[] = [];
    if (managedTeamsCount > 0) {
      blockers.push(`leads ${managedTeamsCount} team(s) as PM`);
    }
    if (membershipsCount > 0) {
      blockers.push(`belongs to ${membershipsCount} team(s)`);
    }
    if (assignedTasksCount > 0) {
      blockers.push(`has ${assignedTasksCount} assigned task(s)`);
    }

    if (blockers.length > 0 && !force) {
      throw new ConflictException(
        `Cannot delete "${user.fullName}" because this employee ${blockers.join(', ')}.`,
      );
    }

    await this.prisma.$transaction(async (tx) => {
      if (force) {
        const managedTeams = await tx.team.findMany({
          where: { pmId: user.id },
          select: { id: true },
        });
        if (managedTeams.length > 0) {
          const teamIds = managedTeams.map((t) => t.id);
          await tx.project.updateMany({
            where: { teamId: { in: teamIds } },
            data: { teamId: null },
          });
          await tx.team.deleteMany({
            where: { id: { in: teamIds } },
          });
        }

        await tx.teamMember.deleteMany({ where: { userId: user.id } });
        await tx.taskComment.deleteMany({ where: { userId: user.id } });
        await tx.taskAttachment.deleteMany({ where: { uploadedById: user.id } });
        await tx.task.deleteMany({ where: { assignedToId: user.id } });
        await tx.taskAssignment.deleteMany({
          where: {
            OR: [{ assignedById: user.id }, { assignedToId: user.id }],
          },
        });
      }

      await tx.user.delete({
        where: { id: BigInt(id) },
      });
    });

    await this.auditLogsService.record({
      userId: actor.id,
      userName: actor.fullName,
      userEmail: actor.email,
      userRole: actor.roleName,
      module: 'PEOPLE',
      action: 'DELETE',
      entityType: 'User',
      entityId: user.id,
      description: force
        ? `Force deleted user ${user.fullName} (${user.email})`
        : `Deleted user ${user.fullName} (${user.email})`,
      oldValues: {
        fullName: user.fullName,
        email: user.email,
        phone: user.phone,
        roleName: user.role.name,
        status: user.status,
        forced: force,
      },
      ipAddress: ctx?.ipAddress,
      userAgent: ctx?.userAgent,
    });

    return { message: `User "${user.fullName}" deleted successfully` };
  }
}
