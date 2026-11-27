import { AuthorizationService } from './authorization.service';
import { PrismaService } from '../prisma/prisma.service';
import { UserStatus } from '../common/enums/user-status.enum';

describe('AuthorizationService', () => {
  let service: AuthorizationService;
  let prisma: {
    user: { findUnique: jest.Mock };
    permission: { findMany: jest.Mock };
    rolePermission: { findMany: jest.Mock };
    userPermission: { findMany: jest.Mock };
  };

  beforeEach(() => {
    prisma = {
      user: { findUnique: jest.fn() },
      permission: { findMany: jest.fn() },
      rolePermission: { findMany: jest.fn() },
      userPermission: { findMany: jest.fn() },
    };
    service = new AuthorizationService(prisma as unknown as PrismaService);
  });

  it('grants immutable authority to protected CEO independent of role_permissions rows', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: BigInt(1),
      roleId: BigInt(1),
      status: UserStatus.ACTIVE,
      isProtected: true,
    });

    const allowed = await service.hasPermission(1, 'roles.delete');
    expect(allowed).toBe(true);
    expect(prisma.rolePermission.findMany).not.toHaveBeenCalled();
  });

  it('denies access immediately when user is SUSPENDED or INACTIVE', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: BigInt(2),
      roleId: BigInt(2),
      status: UserStatus.SUSPENDED,
      isProtected: false,
    });

    expect(await service.hasPermission(2, 'people.view')).toBe(false);
  });

  it('grants access via role-based permission OR active individual grant', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: BigInt(3),
      roleId: BigInt(7),
      status: UserStatus.ACTIVE,
      isProtected: false,
    });
    prisma.permission.findMany.mockResolvedValue([
      { id: BigInt(10), slug: 'people.create' },
    ]);
    // Role has no permissions, but active individual grant exists
    prisma.rolePermission.findMany.mockResolvedValue([]);
    prisma.userPermission.findMany.mockResolvedValue([
      { permissionId: BigInt(10) },
    ]);

    expect(await service.hasPermission(3, 'people.create')).toBe(true);
  });

  it('denies access when neither role nor unexpired individual grant exists', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: BigInt(3),
      roleId: BigInt(7),
      status: UserStatus.ACTIVE,
      isProtected: false,
    });
    prisma.permission.findMany.mockResolvedValue([
      { id: BigInt(10), slug: 'people.create' },
    ]);
    prisma.rolePermission.findMany.mockResolvedValue([]);
    prisma.userPermission.findMany.mockResolvedValue([]);

    expect(await service.hasPermission(3, 'people.create')).toBe(false);
  });

  it('computes effective permissions as union of role and active individual grants', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: BigInt(3),
      roleId: BigInt(2),
      status: UserStatus.ACTIVE,
      isProtected: false,
    });
    prisma.rolePermission.findMany.mockResolvedValue([
      { permission: { slug: 'people.view' } },
      { permission: { slug: 'roles.view' } },
    ]);
    prisma.userPermission.findMany.mockResolvedValue([
      { permission: { slug: 'people.create' } },
      { permission: { slug: 'people.view' } },
    ]);

    const effective = await service.getEffectivePermissions(3);
    expect(effective).toEqual(['people.create', 'people.view', 'roles.view']);
  });
});
