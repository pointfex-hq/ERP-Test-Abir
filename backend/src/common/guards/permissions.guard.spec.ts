import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PermissionsGuard } from './permissions.guard';
import { AuthorizationService } from '../../authorization/authorization.service';
import { AuditLogsService } from '../../audit-logs/audit-logs.service';
import { PERMISSIONS } from '../enums/permission.enum';

describe('PermissionsGuard', () => {
  let guard: PermissionsGuard;
  let reflector: { getAllAndOverride: jest.Mock };
  let authorizationService: { hasAllPermissions: jest.Mock };
  let auditLogsService: { record: jest.Mock };

  const makeContext = (id: number, roleName: string): ExecutionContext =>
    ({
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({
          method: 'GET',
          originalUrl: '/api/audit-logs',
          headers: { 'user-agent': 'jest-test' },
          ip: '127.0.0.1',
          user: {
            id,
            fullName: 'Test User',
            email: 'test@pointfex.com',
            roleName,
          },
        }),
      }),
    }) as unknown as ExecutionContext;

  beforeEach(() => {
    reflector = { getAllAndOverride: jest.fn() };
    authorizationService = { hasAllPermissions: jest.fn() };
    auditLogsService = { record: jest.fn().mockResolvedValue(undefined) };
    guard = new PermissionsGuard(
      reflector as unknown as Reflector,
      authorizationService as unknown as AuthorizationService,
      auditLogsService as unknown as AuditLogsService,
    );
  });

  it('allows access when AuthorizationService grants the required permission', async () => {
    reflector.getAllAndOverride.mockReturnValue([PERMISSIONS.AUDIT_LOGS_VIEW]);
    authorizationService.hasAllPermissions.mockResolvedValue(true);

    await expect(guard.canActivate(makeContext(1, 'CEO'))).resolves.toBe(true);
    expect(auditLogsService.record).not.toHaveBeenCalled();
  });

  it('blocks unauthorized user and records SECURITY:UNAUTHORIZED_ACCESS audit log', async () => {
    reflector.getAllAndOverride.mockReturnValue([PERMISSIONS.AUDIT_LOGS_VIEW]);
    authorizationService.hasAllPermissions.mockResolvedValue(false);

    await expect(guard.canActivate(makeContext(2, 'CTO'))).rejects.toThrow(
      ForbiddenException,
    );
    expect(auditLogsService.record).toHaveBeenCalledWith(
      expect.objectContaining({
        module: 'SECURITY',
        action: 'UNAUTHORIZED_ACCESS',
      }),
    );
  });
});
