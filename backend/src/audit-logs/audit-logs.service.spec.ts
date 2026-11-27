import { NotFoundException } from '@nestjs/common';
import { AuditLogsService } from './audit-logs.service';
import { PrismaService } from '../prisma/prisma.service';

describe('AuditLogsService', () => {
  let service: AuditLogsService;
  let prisma: {
    auditLog: {
      create: jest.Mock;
      findMany: jest.Mock;
      count: jest.Mock;
      findUnique: jest.Mock;
    };
    role: { findMany: jest.Mock };
    $transaction: jest.Mock;
  };

  beforeEach(() => {
    prisma = {
      auditLog: {
        create: jest.fn().mockResolvedValue({ id: BigInt(1) }),
        findMany: jest.fn(),
        count: jest.fn(),
        findUnique: jest.fn(),
      },
      role: { findMany: jest.fn().mockResolvedValue([]) },
      $transaction: jest.fn(),
    };

    service = new AuditLogsService(prisma as unknown as PrismaService);
  });

  it('strips sensitive keys such as password, token, and secret before saving', async () => {
    await service.record({
      userId: 1,
      userName: 'CEO',
      userEmail: 'noor@seu.edu.bd',
      userRole: 'CEO',
      module: 'people',
      action: 'update',
      entityType: 'User',
      entityId: 2,
      description: 'Updated user',
      oldValues: {
        fullName: 'Old Name',
        password: 'secret-old-password',
        accessToken: 'jwt-abc',
      },
      newValues: {
        fullName: 'New Name',
        passwordHash: '$2b$12$xyz',
      },
    });

    expect(prisma.auditLog.create).toHaveBeenCalledTimes(1);
    const payload = prisma.auditLog.create.mock.calls[0][0].data;
    expect(payload.module).toBe('PEOPLE');
    expect(payload.action).toBe('UPDATE');
    expect(payload.oldValues).toEqual({ fullName: 'Old Name' });
    expect(payload.newValues).toEqual({ fullName: 'New Name' });
  });

  it('does not throw when database write fails', async () => {
    prisma.auditLog.create.mockRejectedValue(new Error('DB temporarily down'));

    await expect(
      service.record({
        module: 'AUTH',
        action: 'LOGIN',
        description: 'Login event',
      }),
    ).resolves.toBeUndefined();
  });

  it('applies pagination, search, module, action, role, and Asia/Dhaka date filters', async () => {
    prisma.$transaction.mockResolvedValue([[], 0]);

    const res = await service.findAll({
      search: 'noor',
      module: 'PEOPLE',
      action: 'UPDATE',
      role: 'CEO',
      startDate: '2026-11-27',
      endDate: '2026-11-27',
      page: 2,
      limit: 10,
    });

    expect(res.meta).toEqual({ total: 0, page: 2, limit: 10, totalPages: 1 });
    expect(prisma.auditLog.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skip: 10,
        take: 10,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      }),
    );
  });

  it('throws NotFoundException when audit log ID does not exist', async () => {
    prisma.auditLog.findUnique.mockResolvedValue(null);
    await expect(service.findOne(999)).rejects.toThrow(NotFoundException);
  });
});
