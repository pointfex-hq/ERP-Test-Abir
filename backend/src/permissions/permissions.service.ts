import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import { RequestContext } from '../common/utils/request-context.util';
import { UserStatus } from '../common/enums/user-status.enum';
import { UpdateRolePermissionsDto } from './dto/update-role-permissions.dto';
import { BulkUpdatePermissionMatrixDto } from './dto/bulk-update-permission-matrix.dto';
import { GrantIndividualPermissionDto } from './dto/grant-individual-permission.dto';
import { BulkGrantIndividualPermissionsDto } from './dto/bulk-grant-individual-permissions.dto';

export interface RoleSummaryRef {
  id: number;
  name: string;
  isProtected: boolean;
}

export interface IndividualGrantResponse {
  id: number;
  userId: number;
  user: {
    id: number;
    fullName: string;
    email: string;
    status: string;
    role: RoleSummaryRef;
  };
  permissionId: number;
  permission: {
    id: number;
    name: string;
    slug: string;
    moduleName: string;
    moduleSlug: string;
  };
  grantedBy: number | null;
  granter: {
    id: number;
    fullName: string;
    email: string;
  } | null;
  grantedAt: Date;
  expiresAt: Date | null;
  reason: string;
  isExpired: boolean;
}

const NAVBAR_MODULE_ORDER = [
  'people',
  'teams',
  'projects',
  'roles_permissions',
  'tasks',
  'performance',
  'audit_logs',
];

function sortModulesByNavbarOrder<T extends { slug: string; id: bigint | number }>(
  modules: T[],
): T[] {
  return [...modules].sort((a, b) => {
    const idxA = NAVBAR_MODULE_ORDER.indexOf(a.slug);
    const idxB = NAVBAR_MODULE_ORDER.indexOf(b.slug);
    const rankA = idxA === -1 ? Number.MAX_SAFE_INTEGER : idxA;
    const rankB = idxB === -1 ? Number.MAX_SAFE_INTEGER : idxB;
    if (rankA !== rankB) return rankA - rankB;
    return Number(a.id) - Number(b.id);
  });
}

@Injectable()
export class PermissionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  private async assertProtectedCeoActor(
    actor: AuthenticatedUser,
    actionDescription: string,
    ctx?: RequestContext,
  ): Promise<void> {
    if (!actor.isProtected) {
      await this.auditLogsService.record({
        userId: actor.id,
        userName: actor.fullName,
        userEmail: actor.email,
        userRole: actor.roleName,
        module: 'SECURITY',
        action: 'UNAUTHORIZED_ACCESS',
        description: `Rejected non-protected account (${actor.email}) attempting: ${actionDescription}`,
        ipAddress: ctx?.ipAddress,
        userAgent: ctx?.userAgent,
      });
      throw new ForbiddenException(
        'Only the protected CEO account may manage role or individual permission assignments',
      );
    }
  }

  async getModules() {
    const modules = await this.prisma.module.findMany({
      where: {
        permissions: {
          some: { isActive: true },
        },
      },
      orderBy: { id: 'asc' },
      include: {
        _count: { select: { permissions: { where: { isActive: true } } } },
      },
    });

    return sortModulesByNavbarOrder(modules).map((m) => ({
      id: Number(m.id),
      name: m.name,
      slug: m.slug,
      description: m.description ?? null,
      permissionCount: m._count.permissions,
      createdAt: m.createdAt,
    }));
  }

  async getPermissionsGroupedByModule() {
    const now = new Date();
    const modules = await this.prisma.module.findMany({
      where: {
        permissions: {
          some: { isActive: true },
        },
      },
      orderBy: { id: 'asc' },
      include: {
        permissions: {
          where: { isActive: true },
          orderBy: { id: 'asc' },
          include: {
            rolePermissions: {
              include: {
                role: {
                  select: { id: true, name: true, isProtected: true },
                },
              },
              orderBy: { roleId: 'asc' },
            },
            userPermissions: {
              include: {
                user: {
                  select: {
                    id: true,
                    fullName: true,
                    email: true,
                    status: true,
                    role: {
                      select: { id: true, name: true, isProtected: true },
                    },
                  },
                },
                granter: {
                  select: { id: true, fullName: true, email: true },
                },
              },
              orderBy: { grantedAt: 'desc' },
            },
          },
        },
      },
    });

    return sortModulesByNavbarOrder(modules).map((mod) => ({
      id: Number(mod.id),
      name: mod.name,
      slug: mod.slug,
      description: mod.description ?? null,
      permissions: mod.permissions.map((perm) => ({
        id: Number(perm.id),
        moduleId: Number(perm.moduleId),
        name: perm.name,
        slug: perm.slug,
        description: perm.description ?? null,
        isActive: perm.isActive,
        roles: perm.rolePermissions.map((rp) => ({
          id: Number(rp.role.id),
          name: rp.role.name,
          isProtected: rp.role.isProtected,
        })),
        individualGrants: perm.userPermissions.map((up) => ({
          id: Number(up.id),
          userId: Number(up.user.id),
          user: {
            id: Number(up.user.id),
            fullName: up.user.fullName,
            email: up.user.email,
            status: up.user.status,
            role: {
              id: Number(up.user.role.id),
              name: up.user.role.name,
              isProtected: up.user.role.isProtected,
            },
          },
          permissionId: Number(perm.id),
          grantedBy: up.grantedBy !== null ? Number(up.grantedBy) : null,
          granter: up.granter
            ? {
                id: Number(up.granter.id),
                fullName: up.granter.fullName,
                email: up.granter.email,
              }
            : null,
          grantedAt: up.grantedAt,
          expiresAt: up.expiresAt,
          reason: up.reason,
          isExpired: up.expiresAt !== null && up.expiresAt <= now,
        })),
      })),
    }));
  }

  async getPermissionById(id: number) {
    const now = new Date();
    const perm = await this.prisma.permission.findUnique({
      where: { id: BigInt(id) },
      include: {
        module: true,
        rolePermissions: {
          include: {
            role: { select: { id: true, name: true, isProtected: true } },
          },
        },
        userPermissions: {
          include: {
            user: {
              select: {
                id: true,
                fullName: true,
                email: true,
                status: true,
                role: { select: { id: true, name: true, isProtected: true } },
              },
            },
            granter: { select: { id: true, fullName: true, email: true } },
          },
        },
      },
    });

    if (!perm) {
      throw new NotFoundException(`Permission with ID ${id} not found`);
    }

    return {
      id: Number(perm.id),
      moduleId: Number(perm.moduleId),
      module: {
        id: Number(perm.module.id),
        name: perm.module.name,
        slug: perm.module.slug,
      },
      name: perm.name,
      slug: perm.slug,
      description: perm.description ?? null,
      isActive: perm.isActive,
      roles: perm.rolePermissions.map((rp) => ({
        id: Number(rp.role.id),
        name: rp.role.name,
        isProtected: rp.role.isProtected,
      })),
      individualGrants: perm.userPermissions.map((up) => ({
        id: Number(up.id),
        userId: Number(up.user.id),
        user: {
          id: Number(up.user.id),
          fullName: up.user.fullName,
          email: up.user.email,
          status: up.user.status,
          role: {
            id: Number(up.user.role.id),
            name: up.user.role.name,
            isProtected: up.user.role.isProtected,
          },
        },
        grantedAt: up.grantedAt,
        expiresAt: up.expiresAt,
        reason: up.reason,
        isExpired: up.expiresAt !== null && up.expiresAt <= now,
      })),
    };
  }

  async getRolePermissions(roleId: number) {
    const role = await this.prisma.role.findUnique({
      where: { id: BigInt(roleId) },
      include: {
        rolePermissions: {
          include: {
            permission: {
              include: { module: true },
            },
          },
          orderBy: { permissionId: 'asc' },
        },
      },
    });

    if (!role) {
      throw new NotFoundException(`Role with ID ${roleId} not found`);
    }

    return {
      role: {
        id: Number(role.id),
        name: role.name,
        description: role.description ?? null,
        isProtected: role.isProtected,
      },
      permissions: role.rolePermissions.map((rp) => ({
        id: Number(rp.permission.id),
        name: rp.permission.name,
        slug: rp.permission.slug,
        moduleName: rp.permission.module.name,
        moduleSlug: rp.permission.module.slug,
      })),
    };
  }

  async updateRolePermissions(
    roleId: number,
    dto: UpdateRolePermissionsDto,
    actor: AuthenticatedUser,
    ctx?: RequestContext,
  ) {
    await this.assertProtectedCeoActor(
      actor,
      `update permissions for role #${roleId}`,
      ctx,
    );

    const role = await this.prisma.role.findUnique({
      where: { id: BigInt(roleId) },
      include: {
        rolePermissions: {
          include: { permission: true },
        },
      },
    });

    if (!role) {
      throw new NotFoundException(`Role with ID ${roleId} not found`);
    }

    const targetPerms = await this.prisma.permission.findMany({
      where: {
        id: { in: dto.permissionIds.map((id) => BigInt(id)) },
        isActive: true,
      },
    });

    if (targetPerms.length !== dto.permissionIds.length) {
      throw new BadRequestException(
        'One or more specified permissions do not exist or are inactive',
      );
    }

    const currentIds = new Set(
      role.rolePermissions.map((rp) => rp.permissionId.toString()),
    );
    const nextIds = new Set(targetPerms.map((p) => p.id.toString()));

    if (role.isProtected) {
      for (const existing of role.rolePermissions) {
        if (!nextIds.has(existing.permissionId.toString())) {
          await this.auditLogsService.record({
            userId: actor.id,
            userName: actor.fullName,
            userEmail: actor.email,
            userRole: actor.roleName,
            module: 'SECURITY',
            action: 'PROTECTED_ACTION_BLOCKED',
            entityType: 'Role',
            entityId: role.id,
            description: `Blocked attempt to strip essential permission (${existing.permission.slug}) from protected role "${role.name}"`,
            ipAddress: ctx?.ipAddress,
            userAgent: ctx?.userAgent,
          });
          throw new ForbiddenException(
            `Essential permissions cannot be removed from the protected "${role.name}" role`,
          );
        }
      }
    }

    const toAdd = targetPerms.filter((p) => !currentIds.has(p.id.toString()));
    const toRemove = role.rolePermissions.filter(
      (rp) => !nextIds.has(rp.permissionId.toString()),
    );

    const previousSlugs = role.rolePermissions
      .map((rp) => rp.permission.slug)
      .sort();
    const nextSlugs = targetPerms.map((p) => p.slug).sort();

    await this.prisma.$transaction(async (tx) => {
      if (toRemove.length > 0) {
        await tx.rolePermission.deleteMany({
          where: {
            roleId: role.id,
            permissionId: { in: toRemove.map((r) => r.permissionId) },
          },
        });
      }

      if (toAdd.length > 0) {
        await tx.rolePermission.createMany({
          data: toAdd.map((p) => ({
            roleId: role.id,
            permissionId: p.id,
          })),
          skipDuplicates: true,
        });
      }

      if (toAdd.length > 0 || toRemove.length > 0) {
        await tx.auditLog.create({
          data: {
            userId: BigInt(actor.id),
            userName: actor.fullName,
            userEmail: actor.email,
            userRole: actor.roleName,
            module: 'ROLES_PERMISSIONS',
            action: 'ROLE_PERMISSIONS_UPDATED',
            entityType: 'Role',
            entityId: String(role.id),
            description: `Updated permissions for role "${role.name}" (+${toAdd.length}, -${toRemove.length})`,
            oldValues: {
              roleName: role.name,
              permissions: previousSlugs,
            },
            newValues: {
              roleName: role.name,
              permissions: nextSlugs,
              added: toAdd.map((p) => p.slug),
              removed: toRemove.map((r) => r.permission.slug),
            },
            ipAddress: ctx?.ipAddress ?? null,
            userAgent: ctx?.userAgent ?? null,
          },
        });
      }
    });

    return this.getRolePermissions(roleId);
  }

  async bulkUpdateMatrix(
    dto: BulkUpdatePermissionMatrixDto,
    actor: AuthenticatedUser,
    ctx?: RequestContext,
  ) {
    await this.assertProtectedCeoActor(
      actor,
      'bulk update role permission assignments',
      ctx,
    );

    const permissionIds = dto.assignments.map((a) => BigInt(a.permissionId));
    const requestedRoleIds = Array.from(
      new Set(dto.assignments.flatMap((a) => a.roleIds)),
    ).map((id) => BigInt(id));

    const [permissions, roles, existingAssignments] = await Promise.all([
      this.prisma.permission.findMany({
        where: { id: { in: permissionIds }, isActive: true },
      }),
      this.prisma.role.findMany({
        where: { id: { in: requestedRoleIds } },
      }),
      this.prisma.rolePermission.findMany({
        where: { permissionId: { in: permissionIds } },
        include: {
          role: { select: { id: true, name: true, isProtected: true } },
          permission: { select: { id: true, slug: true, name: true } },
        },
      }),
    ]);

    if (permissions.length !== new Set(permissionIds.map(String)).size) {
      throw new BadRequestException(
        'One or more specified permissions are invalid or inactive',
      );
    }

    if (roles.length !== requestedRoleIds.length) {
      throw new BadRequestException(
        'One or more specified designations/roles do not exist',
      );
    }

    const allRoles = await this.prisma.role.findMany({
      select: { id: true, name: true, isProtected: true },
    });
    const roleMap = new Map(allRoles.map((r) => [r.id.toString(), r]));
    const permMap = new Map(permissions.map((p) => [p.id.toString(), p]));

    const opsToAdd: { roleId: bigint; permissionId: bigint }[] = [];
    const opsToRemove: { roleId: bigint; permissionId: bigint }[] = [];
    const auditChanges: {
      permissionSlug: string;
      permissionId: string;
      previousRoles: string[];
      newRoles: string[];
      addedRoles: string[];
      removedRoles: string[];
    }[] = [];

    for (const item of dto.assignments) {
      const permKey = String(item.permissionId);
      const perm = permMap.get(permKey);
      if (!perm) continue;

      const currentForPerm = existingAssignments.filter(
        (ea) => ea.permissionId.toString() === permKey,
      );
      const currentRoleSet = new Set(
        currentForPerm.map((ea) => ea.roleId.toString()),
      );
      const nextRoleSet = new Set(item.roleIds.map(String));

      // Guard protected CEO role privileges
      for (const existing of currentForPerm) {
        if (existing.role.isProtected && !nextRoleSet.has(existing.roleId.toString())) {
          await this.auditLogsService.record({
            userId: actor.id,
            userName: actor.fullName,
            userEmail: actor.email,
            userRole: actor.roleName,
            module: 'SECURITY',
            action: 'PROTECTED_ACTION_BLOCKED',
            entityType: 'RolePermission',
            entityId: perm.id,
            description: `Blocked attempt to remove protected "${existing.role.name}" access from permission "${perm.slug}"`,
            ipAddress: ctx?.ipAddress,
            userAgent: ctx?.userAgent,
          });
          throw new ForbiddenException(
            `Essential privileges for the protected "${existing.role.name}" role cannot be removed`,
          );
        }
      }

      const addedForPerm: string[] = [];
      const removedForPerm: string[] = [];

      for (const rIdStr of nextRoleSet) {
        if (!currentRoleSet.has(rIdStr)) {
          opsToAdd.push({ roleId: BigInt(rIdStr), permissionId: perm.id });
          addedForPerm.push(roleMap.get(rIdStr)?.name ?? rIdStr);
        }
      }

      for (const rIdStr of currentRoleSet) {
        if (!nextRoleSet.has(rIdStr)) {
          opsToRemove.push({ roleId: BigInt(rIdStr), permissionId: perm.id });
          removedForPerm.push(roleMap.get(rIdStr)?.name ?? rIdStr);
        }
      }

      if (addedForPerm.length > 0 || removedForPerm.length > 0) {
        auditChanges.push({
          permissionSlug: perm.slug,
          permissionId: permKey,
          previousRoles: currentForPerm.map((c) => c.role.name).sort(),
          newRoles: Array.from(nextRoleSet)
            .map((id) => roleMap.get(id)?.name ?? id)
            .sort(),
          addedRoles: addedForPerm,
          removedRoles: removedForPerm,
        });
      }
    }

    if (auditChanges.length > 0) {
      await this.prisma.$transaction(async (tx) => {
        for (const rem of opsToRemove) {
          await tx.rolePermission.delete({
            where: {
              roleId_permissionId: {
                roleId: rem.roleId,
                permissionId: rem.permissionId,
              },
            },
          });
        }

        if (opsToAdd.length > 0) {
          await tx.rolePermission.createMany({
            data: opsToAdd,
            skipDuplicates: true,
          });
        }

        for (const change of auditChanges) {
          const action =
            change.addedRoles.length > 0 && change.removedRoles.length === 0
              ? 'PERMISSION_ASSIGNED'
              : change.removedRoles.length > 0 && change.addedRoles.length === 0
                ? 'PERMISSION_REVOKED'
                : 'ROLE_PERMISSIONS_UPDATED';

          await tx.auditLog.create({
            data: {
              userId: BigInt(actor.id),
              userName: actor.fullName,
              userEmail: actor.email,
              userRole: actor.roleName,
              module: 'ROLES_PERMISSIONS',
              action,
              entityType: 'Permission',
              entityId: change.permissionId,
              description: `Updated role assignments for permission "${change.permissionSlug}" (added: ${change.addedRoles.join(', ') || 'none'}; removed: ${change.removedRoles.join(', ') || 'none'})`,
              oldValues: {
                permissionSlug: change.permissionSlug,
                roles: change.previousRoles,
              },
              newValues: {
                permissionSlug: change.permissionSlug,
                roles: change.newRoles,
              },
              ipAddress: ctx?.ipAddress ?? null,
              userAgent: ctx?.userAgent ?? null,
            },
          });
        }
      });
    }

    return {
      updatedCount: auditChanges.length,
      modules: await this.getPermissionsGroupedByModule(),
    };
  }

  async getUserPermissions(userId: number) {
    const now = new Date();
    const user = await this.prisma.user.findUnique({
      where: { id: BigInt(userId) },
      include: {
        role: {
          include: {
            rolePermissions: {
              include: { permission: { include: { module: true } } },
            },
          },
        },
        userPermissions: {
          include: {
            permission: { include: { module: true } },
            granter: { select: { id: true, fullName: true, email: true } },
          },
          orderBy: { grantedAt: 'desc' },
        },
      },
    });

    if (!user) {
      throw new NotFoundException(`User with ID ${userId} not found`);
    }

    const rolePerms = user.role.rolePermissions.map((rp) => ({
      id: Number(rp.permission.id),
      name: rp.permission.name,
      slug: rp.permission.slug,
      moduleName: rp.permission.module.name,
    }));

    const individualGrants = user.userPermissions.map((up) => ({
      id: Number(up.id),
      permissionId: Number(up.permissionId),
      permissionName: up.permission.name,
      permissionSlug: up.permission.slug,
      moduleName: up.permission.module.name,
      grantedAt: up.grantedAt,
      expiresAt: up.expiresAt,
      reason: up.reason,
      isExpired: up.expiresAt !== null && up.expiresAt <= now,
      granter: up.granter
        ? {
            id: Number(up.granter.id),
            fullName: up.granter.fullName,
            email: up.granter.email,
          }
        : null,
    }));

    const effectiveSet = new Set<string>(rolePerms.map((p) => p.slug));
    for (const grant of individualGrants) {
      if (!grant.isExpired) {
        effectiveSet.add(grant.permissionSlug);
      }
    }

    return {
      user: {
        id: Number(user.id),
        fullName: user.fullName,
        email: user.email,
        status: user.status,
        isProtected: user.isProtected,
        role: {
          id: Number(user.role.id),
          name: user.role.name,
          isProtected: user.role.isProtected,
        },
      },
      rolePermissions: rolePerms,
      individualGrants,
      effectivePermissions: Array.from(effectiveSet).sort(),
    };
  }

  async getIndividualGrants(statusFilter?: 'active' | 'expired' | 'all') {
    const now = new Date();
    const grants = await this.prisma.userPermission.findMany({
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
            status: true,
            role: { select: { id: true, name: true, isProtected: true } },
          },
        },
        permission: {
          include: {
            module: { select: { name: true, slug: true } },
          },
        },
        granter: { select: { id: true, fullName: true, email: true } },
      },
      orderBy: { grantedAt: 'desc' },
    });

    const mapped: IndividualGrantResponse[] = grants.map((up) => ({
      id: Number(up.id),
      userId: Number(up.user.id),
      user: {
        id: Number(up.user.id),
        fullName: up.user.fullName,
        email: up.user.email,
        status: up.user.status,
        role: {
          id: Number(up.user.role.id),
          name: up.user.role.name,
          isProtected: up.user.role.isProtected,
        },
      },
      permissionId: Number(up.permissionId),
      permission: {
        id: Number(up.permission.id),
        name: up.permission.name,
        slug: up.permission.slug,
        moduleName: up.permission.module.name,
        moduleSlug: up.permission.module.slug,
      },
      grantedBy: up.grantedBy !== null ? Number(up.grantedBy) : null,
      granter: up.granter
        ? {
            id: Number(up.granter.id),
            fullName: up.granter.fullName,
            email: up.granter.email,
          }
        : null,
      grantedAt: up.grantedAt,
      expiresAt: up.expiresAt,
      reason: up.reason,
      isExpired: up.expiresAt !== null && up.expiresAt <= now,
    }));

    if (statusFilter === 'active') {
      return mapped.filter((g) => !g.isExpired);
    }
    if (statusFilter === 'expired') {
      return mapped.filter((g) => g.isExpired);
    }
    return mapped;
  }

  async searchAssignableUsers(search?: string) {
    const users = await this.prisma.user.findMany({
      where: {
        status: UserStatus.ACTIVE,
        isProtected: false,
        ...(search
          ? {
              OR: [
                { fullName: { contains: search, mode: 'insensitive' } },
                { email: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        role: {
          select: { id: true, name: true, isProtected: true },
        },
      },
      orderBy: { fullName: 'asc' },
      take: 25,
    });

    return users.map((u) => ({
      id: Number(u.id),
      fullName: u.fullName,
      email: u.email,
      role: {
        id: Number(u.role.id),
        name: u.role.name,
        isProtected: u.role.isProtected,
      },
    }));
  }

  async grantIndividualPermission(
    dto: GrantIndividualPermissionDto,
    actor: AuthenticatedUser,
    ctx?: RequestContext,
  ): Promise<IndividualGrantResponse> {
    await this.assertProtectedCeoActor(
      actor,
      `grant individual permission #${dto.permissionId} to user #${dto.userId}`,
      ctx,
    );

    if (dto.userId === actor.id) {
      await this.auditLogsService.record({
        userId: actor.id,
        userName: actor.fullName,
        userEmail: actor.email,
        userRole: actor.roleName,
        module: 'SECURITY',
        action: 'PROTECTED_ACTION_BLOCKED',
        entityType: 'User',
        entityId: actor.id,
        description: `Blocked self-permission grant attempt by ${actor.email}`,
        ipAddress: ctx?.ipAddress,
        userAgent: ctx?.userAgent,
      });
      throw new ForbiddenException(
        'Users cannot grant individual permissions to themselves',
      );
    }

    const targetUser = await this.prisma.user.findUnique({
      where: { id: BigInt(dto.userId) },
      include: { role: true },
    });

    if (!targetUser) {
      throw new NotFoundException(`User with ID ${dto.userId} not found`);
    }

    if (targetUser.isProtected) {
      await this.auditLogsService.record({
        userId: actor.id,
        userName: actor.fullName,
        userEmail: actor.email,
        userRole: actor.roleName,
        module: 'SECURITY',
        action: 'PROTECTED_ACTION_BLOCKED',
        entityType: 'User',
        entityId: targetUser.id,
        description: `Blocked attempt to assign individual grant to protected CEO account (${targetUser.email})`,
        ipAddress: ctx?.ipAddress,
        userAgent: ctx?.userAgent,
      });
      throw new ForbiddenException(
        'Individual grants cannot be applied to the protected CEO account',
      );
    }

    if (targetUser.status !== UserStatus.ACTIVE) {
      await this.auditLogsService.record({
        userId: actor.id,
        userName: actor.fullName,
        userEmail: actor.email,
        userRole: actor.roleName,
        module: 'SECURITY',
        action: 'UNAUTHORIZED_ACCESS',
        entityType: 'User',
        entityId: targetUser.id,
        description: `Blocked permission grant to ${targetUser.status} account (${targetUser.email})`,
        ipAddress: ctx?.ipAddress,
        userAgent: ctx?.userAgent,
      });
      throw new BadRequestException(
        `Cannot grant permissions to an account with status ${targetUser.status}`,
      );
    }

    const permission = await this.prisma.permission.findUnique({
      where: { id: BigInt(dto.permissionId) },
      include: { module: true },
    });

    if (!permission || !permission.isActive) {
      throw new NotFoundException(
        `Active permission with ID ${dto.permissionId} not found`,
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
        permissionId: permission.id,
        projectId: null,
      },
    });

    if (existing && (existing.expiresAt === null || existing.expiresAt > now)) {
      throw new ConflictException(
        `${targetUser.fullName} already has an active individual grant for "${permission.slug}"`,
      );
    }

    const saved = await this.prisma.$transaction(async (tx) => {
      const grant = existing
        ? await tx.userPermission.update({
            where: { id: existing.id },
            data: {
              grantedBy: BigInt(actor.id),
              grantedAt: now,
              expiresAt: expiresAtDate,
              reason: dto.reason,
            },
            include: {
              user: {
                select: {
                  id: true,
                  fullName: true,
                  email: true,
                  status: true,
                  role: { select: { id: true, name: true, isProtected: true } },
                },
              },
              permission: {
                include: { module: { select: { name: true, slug: true } } },
              },
              granter: { select: { id: true, fullName: true, email: true } },
            },
          })
        : await tx.userPermission.create({
            data: {
              userId: targetUser.id,
              permissionId: permission.id,
              grantedBy: BigInt(actor.id),
              grantedAt: now,
              expiresAt: expiresAtDate,
              reason: dto.reason,
            },
            include: {
              user: {
                select: {
                  id: true,
                  fullName: true,
                  email: true,
                  status: true,
                  role: { select: { id: true, name: true, isProtected: true } },
                },
              },
              permission: {
                include: { module: { select: { name: true, slug: true } } },
              },
              granter: { select: { id: true, fullName: true, email: true } },
            },
          });

      const isTemporary = expiresAtDate !== null;
      await tx.auditLog.create({
        data: {
          userId: BigInt(actor.id),
          userName: actor.fullName,
          userEmail: actor.email,
          userRole: actor.roleName,
          module: 'ROLES_PERMISSIONS',
          action: isTemporary
            ? 'TEMPORARY_PERMISSION_GRANTED'
            : 'PERMISSION_GRANTED',
          entityType: 'UserPermission',
          entityId: String(grant.id),
          description: `Granted ${isTemporary ? 'temporary' : 'permanent'} permission "${permission.slug}" to ${targetUser.fullName} (${targetUser.email})`,
          oldValues: existing
            ? {
                expiredGrantId: Number(existing.id),
                previousExpiresAt: existing.expiresAt?.toISOString() ?? null,
              }
            : undefined,
          newValues: {
            targetUserId: Number(targetUser.id),
            targetUserEmail: targetUser.email,
            targetUserRole: targetUser.role.name,
            permissionSlug: permission.slug,
            expiresAt: expiresAtDate?.toISOString() ?? null,
            reason: dto.reason,
          },
          ipAddress: ctx?.ipAddress ?? null,
          userAgent: ctx?.userAgent ?? null,
        },
      });

      return grant;
    });

    return {
      id: Number(saved.id),
      userId: Number(saved.user.id),
      user: {
        id: Number(saved.user.id),
        fullName: saved.user.fullName,
        email: saved.user.email,
        status: saved.user.status,
        role: {
          id: Number(saved.user.role.id),
          name: saved.user.role.name,
          isProtected: saved.user.role.isProtected,
        },
      },
      permissionId: Number(saved.permissionId),
      permission: {
        id: Number(saved.permission.id),
        name: saved.permission.name,
        slug: saved.permission.slug,
        moduleName: saved.permission.module.name,
        moduleSlug: saved.permission.module.slug,
      },
      grantedBy: saved.grantedBy !== null ? Number(saved.grantedBy) : null,
      granter: saved.granter
        ? {
            id: Number(saved.granter.id),
            fullName: saved.granter.fullName,
            email: saved.granter.email,
          }
        : null,
      grantedAt: saved.grantedAt,
      expiresAt: saved.expiresAt,
      reason: saved.reason,
      isExpired: false,
    };
  }

  async bulkGrantIndividualPermissions(
    dto: BulkGrantIndividualPermissionsDto,
    actor: AuthenticatedUser,
    ctx?: RequestContext,
  ): Promise<{ grantedCount: number; skippedActiveCount: number }> {
    await this.assertProtectedCeoActor(
      actor,
      `bulk grant individual permissions to user #${dto.userId}`,
      ctx,
    );

    if (dto.userId === actor.id) {
      await this.auditLogsService.record({
        userId: actor.id,
        userName: actor.fullName,
        userEmail: actor.email,
        userRole: actor.roleName,
        module: 'SECURITY',
        action: 'PROTECTED_ACTION_BLOCKED',
        entityType: 'User',
        entityId: actor.id,
        description: `Blocked self-permission bulk grant attempt by ${actor.email}`,
        ipAddress: ctx?.ipAddress,
        userAgent: ctx?.userAgent,
      });
      throw new ForbiddenException(
        'Users cannot grant individual permissions to themselves',
      );
    }

    const targetUser = await this.prisma.user.findUnique({
      where: { id: BigInt(dto.userId) },
      include: { role: true },
    });

    if (!targetUser) {
      throw new NotFoundException(`User with ID ${dto.userId} not found`);
    }

    if (targetUser.isProtected) {
      throw new ForbiddenException(
        'Individual grants cannot be applied to the protected CEO account',
      );
    }

    if (targetUser.status !== UserStatus.ACTIVE) {
      throw new BadRequestException(
        `Cannot grant permissions to an account with status ${targetUser.status}`,
      );
    }

    const perms = await this.prisma.permission.findMany({
      where: {
        id: { in: dto.permissionIds.map((id) => BigInt(id)) },
        isActive: true,
      },
    });

    if (perms.length !== dto.permissionIds.length) {
      throw new BadRequestException(
        'One or more specified permissions do not exist or are inactive',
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

    const existingGrants = await this.prisma.userPermission.findMany({
      where: {
        userId: targetUser.id,
        permissionId: { in: perms.map((p) => p.id) },
        projectId: null,
      },
    });
    const existingMap = new Map(
      existingGrants.map((g) => [g.permissionId.toString(), g]),
    );

    const toGrant = perms.filter((p) => {
      const ex = existingMap.get(p.id.toString());
      return !ex || (ex.expiresAt !== null && ex.expiresAt <= now);
    });

    const skippedActiveCount = perms.length - toGrant.length;
    if (toGrant.length === 0) {
      return { grantedCount: 0, skippedActiveCount };
    }

    const isTemporary = expiresAtDate !== null;

    await this.prisma.$transaction(async (tx) => {
      for (const perm of toGrant) {
        const ex = existingMap.get(perm.id.toString());
        const grant = ex
          ? await tx.userPermission.update({
              where: { id: ex.id },
              data: {
                grantedBy: BigInt(actor.id),
                grantedAt: now,
                expiresAt: expiresAtDate,
                reason: dto.reason,
              },
            })
          : await tx.userPermission.create({
              data: {
                userId: targetUser.id,
                permissionId: perm.id,
                grantedBy: BigInt(actor.id),
                grantedAt: now,
                expiresAt: expiresAtDate,
                reason: dto.reason,
              },
            });

        await tx.auditLog.create({
          data: {
            userId: BigInt(actor.id),
            userName: actor.fullName,
            userEmail: actor.email,
            userRole: actor.roleName,
            module: 'ROLES_PERMISSIONS',
            action: isTemporary
              ? 'TEMPORARY_PERMISSION_GRANTED'
              : 'PERMISSION_GRANTED',
            entityType: 'UserPermission',
            entityId: String(grant.id),
            description: `Granted ${isTemporary ? 'temporary' : 'permanent'} permission "${perm.slug}" to ${targetUser.fullName} (${targetUser.email})`,
            newValues: {
              targetUserId: Number(targetUser.id),
              targetUserEmail: targetUser.email,
              targetUserRole: targetUser.role.name,
              permissionSlug: perm.slug,
              expiresAt: expiresAtDate?.toISOString() ?? null,
              reason: dto.reason,
            },
            ipAddress: ctx?.ipAddress ?? null,
            userAgent: ctx?.userAgent ?? null,
          },
        });
      }
    });

    return { grantedCount: toGrant.length, skippedActiveCount };
  }

  async revokeIndividualPermission(
    grantId: number,
    actor: AuthenticatedUser,
    ctx?: RequestContext,
  ): Promise<{ message: string }> {
    await this.assertProtectedCeoActor(
      actor,
      `revoke individual permission grant #${grantId}`,
      ctx,
    );

    const grant = await this.prisma.userPermission.findUnique({
      where: { id: BigInt(grantId) },
      include: {
        user: { include: { role: true } },
        permission: true,
      },
    });

    if (!grant) {
      throw new NotFoundException(
        `Individual permission grant #${grantId} not found`,
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.userPermission.delete({
        where: { id: grant.id },
      });

      await tx.auditLog.create({
        data: {
          userId: BigInt(actor.id),
          userName: actor.fullName,
          userEmail: actor.email,
          userRole: actor.roleName,
          module: 'ROLES_PERMISSIONS',
          action: 'PERMISSION_REVOKED',
          entityType: 'UserPermission',
          entityId: String(grant.id),
          description: `Revoked individual permission "${grant.permission.slug}" from ${grant.user.fullName} (${grant.user.email})`,
          oldValues: {
            targetUserId: Number(grant.user.id),
            targetUserEmail: grant.user.email,
            targetUserRole: grant.user.role.name,
            permissionSlug: grant.permission.slug,
            expiresAt: grant.expiresAt?.toISOString() ?? null,
            reason: grant.reason,
          },
          newValues: { revoked: true },
          ipAddress: ctx?.ipAddress ?? null,
          userAgent: ctx?.userAgent ?? null,
        },
      });
    });

    return {
      message: `Revoked "${grant.permission.slug}" from ${grant.user.fullName}`,
    };
  }
}
