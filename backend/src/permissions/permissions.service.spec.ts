import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { PermissionsService } from './permissions.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import { UserStatus } from '../common/enums/user-status.enum';

describe('PermissionsService', () => {
  let service: PermissionsService;
  let prisma: any;
  let auditLogsService: { record: jest.Mock };

  const ceoActor: AuthenticatedUser = {
    id: 1,
    fullName: 'Asaduzzaman Noor',
    email: 'noor@seu.edu.bd',
    phone: null,
    profilePicture: null,
    roleId: 1,
    roleName: 'CEO',
    status: UserStatus.ACTIVE,
    isProtected: true,
    permissions: [],
  };

  const ctoActor: AuthenticatedUser = {
    ...ceoActor,
    id: 2,
    fullName: 'CTO User',
    email: 'cto@pointfex.com',
    roleId: 2,
    roleName: 'CTO',
    isProtected: false,
  };

  beforeEach(() => {
    prisma = {
      role: { findUnique: jest.fn(), findMany: jest.fn() },
      permission: { findUnique: jest.fn(), findMany: jest.fn() },
      rolePermission: {
        findMany: jest.fn(),
        createMany: jest.fn(),
        deleteMany: jest.fn(),
        delete: jest.fn(),
      },
      user: { findUnique: jest.fn(), findMany: jest.fn() },
      userPermission: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      auditLog: { create: jest.fn() },
      $transaction: jest.fn(async (cb: any) => cb(prisma)),
    };
    auditLogsService = { record: jest.fn().mockResolvedValue(undefined) };
    service = new PermissionsService(
      prisma as PrismaService,
      auditLogsService as unknown as AuditLogsService,
    );
  });

  it('blocks non-protected user from managing role permissions and logs SECURITY event', async () => {
    await expect(
      service.updateRolePermissions(2, { permissionIds: [1] }, ctoActor),
    ).rejects.toThrow(ForbiddenException);

    expect(auditLogsService.record).toHaveBeenCalledWith(
      expect.objectContaining({
        module: 'SECURITY',
        action: 'UNAUTHORIZED_ACCESS',
      }),
    );
  });

  it('blocks stripping permissions from protected CEO role', async () => {
    prisma.role.findUnique.mockResolvedValue({
      id: BigInt(1),
      name: 'CEO',
      isProtected: true,
      rolePermissions: [
        {
          permissionId: BigInt(1),
          permission: { id: BigInt(1), slug: 'people.view' },
        },
      ],
    });
    prisma.permission.findMany.mockResolvedValue([]);

    await expect(
      service.updateRolePermissions(1, { permissionIds: [] }, ceoActor),
    ).rejects.toThrow(ForbiddenException);

    expect(auditLogsService.record).toHaveBeenCalledWith(
      expect.objectContaining({
        module: 'SECURITY',
        action: 'PROTECTED_ACTION_BLOCKED',
      }),
    );
  });

  it('blocks self-granting individual permissions', async () => {
    await expect(
      service.grantIndividualPermission(
        { userId: 1, permissionId: 1, reason: 'Self grant test' },
        ceoActor,
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('blocks granting individual permissions to suspended/inactive accounts', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: BigInt(5),
      fullName: 'Suspended Dev',
      email: 'susp@pointfex.com',
      status: UserStatus.SUSPENDED,
      isProtected: false,
      role: { id: BigInt(7), name: 'Developer', isProtected: false },
    });

    await expect(
      service.grantIndividualPermission(
        { userId: 5, permissionId: 1, reason: 'Temporary help' },
        ceoActor,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('prevents duplicate active individual grants for the same user and permission', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: BigInt(5),
      fullName: 'Active Dev',
      email: 'dev@pointfex.com',
      status: UserStatus.ACTIVE,
      isProtected: false,
      role: { id: BigInt(7), name: 'Developer', isProtected: false },
    });
    prisma.permission.findUnique.mockResolvedValue({
      id: BigInt(2),
      slug: 'people.create',
      name: 'Create People',
      isActive: true,
      module: { name: 'People', slug: 'people' },
    });
    prisma.userPermission.findFirst.mockResolvedValue({
      id: BigInt(99),
      expiresAt: null,
    });

    await expect(
      service.grantIndividualPermission(
        { userId: 5, permissionId: 2, reason: 'Duplicate grant' },
        ceoActor,
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('rejects past expiration timestamps for temporary individual grants', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: BigInt(5),
      fullName: 'Active Dev',
      email: 'dev@pointfex.com',
      status: UserStatus.ACTIVE,
      isProtected: false,
      role: { id: BigInt(7), name: 'Developer', isProtected: false },
    });
    prisma.permission.findUnique.mockResolvedValue({
      id: BigInt(2),
      slug: 'people.create',
      name: 'Create People',
      isActive: true,
      module: { name: 'People', slug: 'people' },
    });

    await expect(
      service.grantIndividualPermission(
        {
          userId: 5,
          permissionId: 2,
          expiresAt: '2020-01-01T00:00:00.000Z',
          reason: 'Expired date test',
        },
        ceoActor,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('blocks self-grant in bulkGrantIndividualPermissions', async () => {
    await expect(
      service.bulkGrantIndividualPermissions(
        {
          userId: 1,
          permissionIds: [1, 2],
          reason: 'Bulk self grant test',
        },
        ceoActor,
      ),
    ).rejects.toThrow(ForbiddenException);
  });
});
