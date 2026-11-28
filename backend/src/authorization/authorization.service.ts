import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UserStatus } from '../common/enums/user-status.enum';

@Injectable()
export class AuthorizationService {
  constructor(private readonly prisma: PrismaService) {}

  async hasPermission(
    userId: number | bigint,
    permissionSlug: string,
  ): Promise<boolean> {
    return this.hasAllPermissions(userId, [permissionSlug]);
  }

  async hasAllPermissions(
    userId: number | bigint,
    permissionSlugs: string[],
  ): Promise<boolean> {
    if (permissionSlugs.length === 0) {
      return true;
    }

    const user = await this.prisma.user.findUnique({
      where: { id: BigInt(userId) },
      select: {
        id: true,
        roleId: true,
        status: true,
        isProtected: true,
      },
    });

    if (!user || user.status !== UserStatus.ACTIVE) {
      return false;
    }

    // Controlled system-level exception: protected CEO retains immutable authority
    if (user.isProtected) {
      return true;
    }

    const now = new Date();
    const targetPerms = await this.prisma.permission.findMany({
      where: {
        slug: { in: permissionSlugs },
        isActive: true,
      },
      select: { id: true, slug: true },
    });

    if (targetPerms.length !== permissionSlugs.length) {
      return false;
    }

    const targetIds = targetPerms.map((p) => p.id);

    const [roleGrants, userGrants] = await Promise.all([
      this.prisma.rolePermission.findMany({
        where: {
          roleId: user.roleId,
          permissionId: { in: targetIds },
        },
        select: { permissionId: true },
      }),
      this.prisma.userPermission.findMany({
        where: {
          userId: user.id,
          permissionId: { in: targetIds },
          OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        },
        select: { permissionId: true },
      }),
    ]);

    const grantedIds = new Set<string>([
      ...roleGrants.map((g) => g.permissionId.toString()),
      ...userGrants.map((g) => g.permissionId.toString()),
    ]);

    return targetIds.every((id) => grantedIds.has(id.toString()));
  }

  async getEffectivePermissions(userId: number | bigint): Promise<string[]> {
    const user = await this.prisma.user.findUnique({
      where: { id: BigInt(userId) },
      select: {
        id: true,
        roleId: true,
        status: true,
        isProtected: true,
      },
    });

    if (!user || user.status !== UserStatus.ACTIVE) {
      return [];
    }

    if (user.isProtected) {
      const allActive = await this.prisma.permission.findMany({
        where: { isActive: true },
        select: { slug: true },
        orderBy: { id: 'asc' },
      });
      return allActive.map((p) => p.slug);
    }

    const now = new Date();
    const [rolePerms, userPerms] = await Promise.all([
      this.prisma.rolePermission.findMany({
        where: {
          roleId: user.roleId,
          permission: { isActive: true },
        },
        select: { permission: { select: { slug: true } } },
      }),
      this.prisma.userPermission.findMany({
        where: {
          userId: user.id,
          permission: { isActive: true },
          OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        },
        select: { permission: { select: { slug: true } } },
      }),
    ]);

    const slugSet = new Set<string>([
      ...rolePerms.map((rp) => rp.permission.slug),
      ...userPerms.map((up) => up.permission.slug),
    ]);

    return Array.from(slugSet).sort();
  }

  /**
   * Checks whether the user holds a permission globally (role or unscoped user grant)
   * OR scoped specifically to the given projectId (active and unexpired).
   */
  async hasScopedPermission(
    userId: number | bigint,
    permissionSlug: string,
    projectId: number | bigint | null,
  ): Promise<boolean> {
    const user = await this.prisma.user.findUnique({
      where: { id: BigInt(userId) },
      select: {
        id: true,
        roleId: true,
        status: true,
        isProtected: true,
      },
    });

    if (!user || user.status !== UserStatus.ACTIVE) {
      return false;
    }

    if (user.isProtected) {
      return true;
    }

    const perm = await this.prisma.permission.findUnique({
      where: { slug: permissionSlug },
      select: { id: true, isActive: true },
    });
    if (!perm || !perm.isActive) {
      return false;
    }

    const roleGrant = await this.prisma.rolePermission.findFirst({
      where: { roleId: user.roleId, permissionId: perm.id },
      select: { id: true },
    });
    if (roleGrant) {
      return true;
    }

    const now = new Date();
    const userGrant = await this.prisma.userPermission.findFirst({
      where: {
        userId: user.id,
        permissionId: perm.id,
        AND: [
          { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
          projectId !== null
            ? { OR: [{ projectId: null }, { projectId: BigInt(projectId) }] }
            : { projectId: null },
        ],
      },
      select: { id: true },
    });

    return Boolean(userGrant);
  }

  /**
   * Returns 'ALL' if the user holds the permission via role or global grant,
   * or an array of projectIds for which the user has an active scoped grant.
   */
  async getScopedProjectIds(
    userId: number | bigint,
    permissionSlug: string,
  ): Promise<'ALL' | number[]> {
    const user = await this.prisma.user.findUnique({
      where: { id: BigInt(userId) },
      select: {
        id: true,
        roleId: true,
        status: true,
        isProtected: true,
      },
    });

    if (!user || user.status !== UserStatus.ACTIVE) {
      return [];
    }

    if (user.isProtected) {
      return 'ALL';
    }

    const perm = await this.prisma.permission.findUnique({
      where: { slug: permissionSlug },
      select: { id: true, isActive: true },
    });
    if (!perm || !perm.isActive) {
      return [];
    }

    const roleGrant = await this.prisma.rolePermission.findFirst({
      where: { roleId: user.roleId, permissionId: perm.id },
      select: { id: true },
    });
    if (roleGrant) {
      return 'ALL';
    }

    const now = new Date();
    const userGrants = await this.prisma.userPermission.findMany({
      where: {
        userId: user.id,
        permissionId: perm.id,
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
      select: { projectId: true },
    });

    if (userGrants.some((g) => g.projectId === null)) {
      return 'ALL';
    }

    return Array.from(
      new Set(
        userGrants
          .map((g) => g.projectId)
          .filter((pid): pid is bigint => pid !== null)
          .map((pid) => Number(pid)),
      ),
    );
  }
}
