import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service';
import { PrismaService } from '../prisma/prisma.service';
import { TokenRevocationService } from './token-revocation.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { AuthorizationService } from '../authorization/authorization.service';
import { UserStatus } from '../common/enums/user-status.enum';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator';

describe('AuthService', () => {
  let authService: AuthService;
  let prisma: {
    user: { findFirst: jest.Mock; findUnique: jest.Mock; update: jest.Mock };
  };
  let jwtService: { signAsync: jest.Mock; decode: jest.Mock };
  let tokenRevocationService: TokenRevocationService;
  let auditLogsService: { record: jest.Mock };
  let authorizationService: { getEffectivePermissions: jest.Mock };

  beforeEach(() => {
    prisma = {
      user: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
      },
    };
    jwtService = {
      signAsync: jest.fn().mockResolvedValue('signed.jwt.token'),
      decode: jest.fn(),
    };
    tokenRevocationService = new TokenRevocationService();
    auditLogsService = { record: jest.fn().mockResolvedValue(undefined) };
    authorizationService = {
      getEffectivePermissions: jest.fn().mockResolvedValue(['people.view']),
    };

    authService = new AuthService(
      prisma as unknown as PrismaService,
      jwtService as unknown as JwtService,
      tokenRevocationService,
      auditLogsService as unknown as AuditLogsService,
      authorizationService as unknown as AuthorizationService,
    );
  });

  it('authenticates an ACTIVE user, records LOGIN audit log, and excludes password hash', async () => {
    const passwordHash = await bcrypt.hash('12345678', 4);
    prisma.user.findFirst.mockResolvedValue({
      id: BigInt(1),
      fullName: 'Asaduzzaman Noor',
      email: 'noor@seu.edu.bd',
      password: passwordHash,
      phone: null,
      profilePicture: null,
      roleId: BigInt(1),
      status: UserStatus.ACTIVE,
      isProtected: true,
      createdAt: new Date(),
      updatedAt: new Date(),
      role: {
        id: BigInt(1),
        name: 'CEO',
        description: 'Chief Executive Officer',
        isProtected: true,
      },
    });

    const result = await authService.login({
      email: 'noor@seu.edu.bd',
      password: '12345678',
    });

    expect(result.accessToken).toBe('signed.jwt.token');
    expect(result.user.isProtected).toBe(true);
    expect((result.user as unknown as Record<string, unknown>).password).toBeUndefined();
    expect(auditLogsService.record).toHaveBeenCalledWith(
      expect.objectContaining({ module: 'AUTH', action: 'LOGIN' }),
    );
  });

  it('records LOGIN_FAILED audit log and rejects invalid password', async () => {
    const passwordHash = await bcrypt.hash('correct-pass', 4);
    prisma.user.findFirst.mockResolvedValue({
      id: BigInt(2),
      fullName: 'Test User',
      email: 'user@pointfex.com',
      password: passwordHash,
      roleId: BigInt(2),
      status: UserStatus.ACTIVE,
      isProtected: false,
      role: { id: BigInt(2), name: 'Developer', description: null, isProtected: false },
    });

    await expect(
      authService.login({ email: 'user@pointfex.com', password: 'wrong-password' }),
    ).rejects.toThrow(UnauthorizedException);

    expect(auditLogsService.record).toHaveBeenCalledWith(
      expect.objectContaining({ module: 'AUTH', action: 'LOGIN_FAILED' }),
    );
  });

  it('rejects INACTIVE user and records LOGIN_FAILED audit log', async () => {
    const passwordHash = await bcrypt.hash('12345678', 4);
    prisma.user.findFirst.mockResolvedValue({
      id: BigInt(2),
      fullName: 'Inactive User',
      email: 'inactive@pointfex.com',
      password: passwordHash,
      roleId: BigInt(2),
      status: UserStatus.INACTIVE,
      isProtected: false,
      role: { id: BigInt(2), name: 'Developer', description: null, isProtected: false },
    });

    await expect(
      authService.login({ email: 'inactive@pointfex.com', password: '12345678' }),
    ).rejects.toThrow(ForbiddenException);

    expect(auditLogsService.record).toHaveBeenCalledWith(
      expect.objectContaining({ module: 'AUTH', action: 'LOGIN_FAILED' }),
    );
  });

  it('blocks protected CEO password change via normal settings and logs SECURITY event', async () => {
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

    prisma.user.findUnique.mockResolvedValue({
      id: BigInt(1),
      fullName: 'Asaduzzaman Noor',
      email: 'noor@seu.edu.bd',
      password: 'hashed-password',
      isProtected: true,
      role: { id: BigInt(1), name: 'CEO', isProtected: true },
    });

    await expect(
      authService.changePassword(ceoActor, {
        currentPassword: '12345678',
        newPassword: 'NewPassword123',
      }),
    ).rejects.toThrow(ForbiddenException);

    expect(auditLogsService.record).toHaveBeenCalledWith(
      expect.objectContaining({
        module: 'SECURITY',
        action: 'PROTECTED_ACTION_BLOCKED',
      }),
    );
  });

  it('revokes JWT jti and records LOGOUT audit log', async () => {
    jwtService.decode.mockReturnValue({
      jti: 'token-uuid-123',
      exp: Math.floor(Date.now() / 1000) + 3600,
    });

    const response = await authService.logout('dummy.jwt.token', {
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
    });

    expect(response.message).toBe('Logged out successfully');
    expect(tokenRevocationService.isRevoked('token-uuid-123')).toBe(true);
    expect(auditLogsService.record).toHaveBeenCalledWith(
      expect.objectContaining({ module: 'AUTH', action: 'LOGOUT' }),
    );
  });

  it('updates own permitted profile fields (fullName, phone, profilePicture) and logs PEOPLE:UPDATE', async () => {
    const actor: AuthenticatedUser = {
      id: 3,
      fullName: 'Dev User',
      email: 'dev@pointfex.com',
      phone: null,
      profilePicture: null,
      roleId: 7,
      roleName: 'Developer',
      status: UserStatus.ACTIVE,
      isProtected: false,
      permissions: [],
    };

    prisma.user.findUnique.mockResolvedValue({
      id: BigInt(3),
      fullName: 'Dev User',
      email: 'dev@pointfex.com',
      phone: null,
      profilePicture: null,
      roleId: BigInt(7),
      status: UserStatus.ACTIVE,
      isProtected: false,
      createdAt: new Date(),
      updatedAt: new Date(),
      role: { id: BigInt(7), name: 'Developer', description: 'Dev', isProtected: false },
    });

    prisma.user.update.mockResolvedValue({
      id: BigInt(3),
      fullName: 'Dev Updated',
      email: 'dev@pointfex.com',
      phone: '+8801711111111',
      profilePicture: 'https://example.com/avatar.png',
      roleId: BigInt(7),
      status: UserStatus.ACTIVE,
      isProtected: false,
      createdAt: new Date(),
      updatedAt: new Date(),
      role: { id: BigInt(7), name: 'Developer', description: 'Dev', isProtected: false },
    });

    const updated = await authService.updateOwnProfile(actor, {
      fullName: 'Dev Updated',
      phone: '+8801711111111',
      profilePicture: 'https://example.com/avatar.png',
    });

    expect(updated.fullName).toBe('Dev Updated');
    expect(updated.profilePicture).toBe('https://example.com/avatar.png');
    expect(auditLogsService.record).toHaveBeenCalledWith(
      expect.objectContaining({
        module: 'PEOPLE',
        action: 'UPDATE',
      }),
    );
  });
});
