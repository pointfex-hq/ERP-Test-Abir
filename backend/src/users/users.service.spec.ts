import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { UsersService } from './users.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { UserStatus } from '../common/enums/user-status.enum';
import { PERMISSIONS } from '../common/enums/permission.enum';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator';

describe('UsersService', () => {
  let usersService: UsersService;
  let prisma: {
    user: {
      findFirst: jest.Mock;
      findUnique: jest.Mock;
      findMany: jest.Mock;
      count: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
    role: { findUnique: jest.Mock };
    team: { count: jest.Mock };
    teamMember: { count: jest.Mock };
    task: { count: jest.Mock };
    $transaction: jest.Mock;
  };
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
    permissions: [
      PERMISSIONS.PEOPLE_VIEW,
      PERMISSIONS.PEOPLE_CREATE,
      PERMISSIONS.PEOPLE_DELETE,
    ],
  };

  const otherAdminActor: AuthenticatedUser = {
    id: 2,
    fullName: 'CTO User',
    email: 'cto@pointfex.com',
    phone: null,
    profilePicture: null,
    roleId: 2,
    roleName: 'CTO',
    status: UserStatus.ACTIVE,
    isProtected: false,
    permissions: [PERMISSIONS.PEOPLE_UPDATE],
  };

  const protectedCeoEntity = {
    id: BigInt(1),
    fullName: 'Asaduzzaman Noor',
    email: 'noor@seu.edu.bd',
    password: 'hashed-password',
    phone: null,
    profilePicture: null,
    roleId: BigInt(1),
    status: UserStatus.ACTIVE,
    isProtected: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    role: { id: BigInt(1), name: 'CEO', description: 'CEO', isProtected: true },
  };

  beforeEach(() => {
    prisma = {
      user: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      role: {
        findUnique: jest.fn(),
      },
      team: { count: jest.fn().mockResolvedValue(0) },
      teamMember: { count: jest.fn().mockResolvedValue(0) },
      task: { count: jest.fn().mockResolvedValue(0) },
      $transaction: jest.fn(),
    };
    auditLogsService = { record: jest.fn().mockResolvedValue(undefined) };

    usersService = new UsersService(
      prisma as unknown as PrismaService,
      auditLogsService as unknown as AuditLogsService,
    );
  });

  it('creates a user, records PEOPLE:CREATE audit log, and omits password', async () => {
    prisma.user.findFirst.mockResolvedValue(null);
    prisma.role.findUnique.mockResolvedValue({
      id: BigInt(7),
      name: 'Developer',
      description: 'Dev',
      isProtected: false,
    });
    prisma.user.create.mockImplementation(async ({ data }) => ({
      id: BigInt(2),
      ...data,
      createdAt: new Date(),
      updatedAt: new Date(),
      role: { id: BigInt(7), name: 'Developer', description: 'Dev', isProtected: false },
    }));

    const result = await usersService.create(
      {
        fullName: 'Nadia Rahman',
        email: 'nadia@pointfex.com',
        password: 'Password123',
        roleId: 7,
      },
      ceoActor,
    );

    expect(result.id).toBe(2);
    expect((result as unknown as Record<string, unknown>).password).toBeUndefined();
    expect(auditLogsService.record).toHaveBeenCalledWith(
      expect.objectContaining({ module: 'PEOPLE', action: 'CREATE' }),
    );
  });

  it('allows protected CEO to update permitted fields (fullName, phone, profilePicture)', async () => {
    prisma.user.findUnique.mockResolvedValue(protectedCeoEntity);
    prisma.user.update.mockResolvedValue({
      ...protectedCeoEntity,
      fullName: 'Asaduzzaman Noor Updated',
      phone: '+8801711000000',
    });

    const updated = await usersService.update(
      1,
      { fullName: 'Asaduzzaman Noor Updated', phone: '+8801711000000' },
      ceoActor,
    );

    expect(updated.fullName).toBe('Asaduzzaman Noor Updated');
    expect(auditLogsService.record).toHaveBeenCalledWith(
      expect.objectContaining({
        module: 'PEOPLE',
        action: 'UPDATE',
        oldValues: expect.objectContaining({ fullName: 'Asaduzzaman Noor', phone: null }),
        newValues: expect.objectContaining({
          fullName: 'Asaduzzaman Noor Updated',
          phone: '+8801711000000',
        }),
      }),
    );
  });

  it('blocks protected CEO from changing email and records SECURITY audit log', async () => {
    prisma.user.findUnique.mockResolvedValue(protectedCeoEntity);

    await expect(
      usersService.update(1, { email: 'newceo@pointfex.com' }, ceoActor),
    ).rejects.toThrow(ForbiddenException);

    expect(auditLogsService.record).toHaveBeenCalledWith(
      expect.objectContaining({
        module: 'SECURITY',
        action: 'PROTECTED_ACTION_BLOCKED',
      }),
    );
  });

  it('blocks protected CEO from changing password via update profile', async () => {
    prisma.user.findUnique.mockResolvedValue(protectedCeoEntity);

    await expect(
      usersService.update(1, { password: 'NewPassword123' }, ceoActor),
    ).rejects.toThrow(ForbiddenException);
  });

  it('blocks another administrator from updating protected CEO profile', async () => {
    prisma.user.findUnique.mockResolvedValue(protectedCeoEntity);

    await expect(
      usersService.update(1, { fullName: 'Hijacked' }, otherAdminActor),
    ).rejects.toThrow(ForbiddenException);
  });

  it('blocks deleting, suspending, or changing role of protected CEO', async () => {
    prisma.user.findUnique.mockResolvedValue(protectedCeoEntity);
    prisma.role.findUnique.mockResolvedValue({
      id: BigInt(7),
      name: 'Developer',
      isProtected: false,
    });

    await expect(usersService.remove(1, ceoActor)).rejects.toThrow(ForbiddenException);
    await expect(
      usersService.updateStatus(1, { status: UserStatus.SUSPENDED }, ceoActor),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      usersService.updateRole(1, { roleId: 7 }, ceoActor),
    ).rejects.toThrow(ForbiddenException);
  });

  it('blocks assigning the protected CEO role to another user', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: BigInt(2),
      fullName: 'Dev',
      email: 'dev@pointfex.com',
      isProtected: false,
      roleId: BigInt(7),
      role: { id: BigInt(7), name: 'Developer', isProtected: false },
    });
    prisma.role.findUnique.mockResolvedValue({
      id: BigInt(1),
      name: 'CEO',
      isProtected: true,
    });

    await expect(
      usersService.updateRole(2, { roleId: 1 }, ceoActor),
    ).rejects.toThrow(ForbiddenException);
  });

  it('rejects duplicate email on create and missing roleId', async () => {
    prisma.user.findFirst.mockResolvedValue({ id: BigInt(5) });
    await expect(
      usersService.create(
        {
          fullName: 'Dup',
          email: 'noor@seu.edu.bd',
          password: 'Password123',
          roleId: 7,
        },
        ceoActor,
      ),
    ).rejects.toThrow(ConflictException);

    prisma.user.findFirst.mockResolvedValue(null);
    prisma.role.findUnique.mockResolvedValue(null);
    await expect(
      usersService.create(
        {
          fullName: 'Missing Role',
          email: 'new@pointfex.com',
          password: 'Password123',
          roleId: 999,
        },
        ceoActor,
      ),
    ).rejects.toThrow(NotFoundException);
  });
});
