import { ConflictException, ForbiddenException } from '@nestjs/common';
import { RolesService } from './roles.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import { UserStatus } from '../common/enums/user-status.enum';

describe('RolesService', () => {
  let rolesService: RolesService;
  let prisma: {
    role: {
      findFirst: jest.Mock;
      findUnique: jest.Mock;
      findMany: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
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
    permissions: [],
  };

  beforeEach(() => {
    prisma = {
      role: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      $transaction: jest.fn(async (cb: any) => cb(prisma)),
    };
    auditLogsService = { record: jest.fn().mockResolvedValue(undefined) };
    rolesService = new RolesService(
      prisma as unknown as PrismaService,
      auditLogsService as unknown as AuditLogsService,
    );
  });

  it('creates a new role and records ROLES:CREATE audit log', async () => {
    prisma.role.findFirst.mockResolvedValue(null);
    prisma.role.create.mockResolvedValue({
      id: BigInt(8),
      name: 'QA Engineer',
      description: 'Quality Assurance',
      isProtected: false,
      createdAt: new Date(),
      updatedAt: new Date(),
      _count: { users: 0 },
    });

    const role = await rolesService.create(
      { name: 'QA Engineer', description: 'Quality Assurance' },
      ceoActor,
    );

    expect(role.id).toBe(8);
    expect(role.name).toBe('QA Engineer');
    expect(auditLogsService.record).toHaveBeenCalledWith(
      expect.objectContaining({ module: 'ROLES', action: 'CREATE' }),
    );
  });

  it('prevents creating a duplicate role name', async () => {
    prisma.role.findFirst.mockResolvedValue({ id: BigInt(7), name: 'Developer' });

    await expect(
      rolesService.create({ name: 'developer', description: 'Dup' }, ceoActor),
    ).rejects.toThrow(ConflictException);
  });

  it('prevents deleting a role assigned to users', async () => {
    prisma.role.findUnique.mockResolvedValue({
      id: BigInt(7),
      name: 'Developer',
      isProtected: false,
      _count: { users: 3 },
    });

    await expect(rolesService.remove(7, ceoActor)).rejects.toThrow(
      ConflictException,
    );
  });

  it('prevents deleting or renaming the protected CEO role and logs SECURITY block', async () => {
    prisma.role.findUnique.mockResolvedValue({
      id: BigInt(1),
      name: 'CEO',
      isProtected: true,
      _count: { users: 1 },
    });

    await expect(rolesService.remove(1, ceoActor)).rejects.toThrow(
      ForbiddenException,
    );
    await expect(
      rolesService.update(1, { name: 'Renamed' }, ceoActor),
    ).rejects.toThrow(ForbiddenException);
    expect(auditLogsService.record).toHaveBeenCalledWith(
      expect.objectContaining({
        module: 'SECURITY',
        action: 'PROTECTED_ACTION_BLOCKED',
      }),
    );
  });

  it('deletes an unassigned non-protected role and records ROLES:DELETE audit log', async () => {
    prisma.role.findUnique.mockResolvedValue({
      id: BigInt(8),
      name: 'QA Engineer',
      description: 'QA',
      isProtected: false,
      _count: { users: 0 },
    });
    prisma.role.delete.mockResolvedValue({ id: BigInt(8) });

    const res = await rolesService.remove(8, ceoActor);
    expect(res.message).toContain('deleted successfully');
    expect(auditLogsService.record).toHaveBeenCalledWith(
      expect.objectContaining({ module: 'ROLES', action: 'DELETE' }),
    );
  });
});
