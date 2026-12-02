import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  INestApplication,
  NotFoundException,
  ValidationPipe,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcrypt';
import { createHash } from 'crypto';
import * as request from 'supertest';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { AuthController } from '../auth/auth.controller';
import { AuthService } from '../auth/auth.service';
import { EmailService } from '../auth/email.service';
import { JwtStrategy } from '../auth/strategies/jwt.strategy';
import { TokenRevocationService } from '../auth/token-revocation.service';
import { AuthorizationService } from '../authorization/authorization.service';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import { PERMISSIONS } from '../common/enums/permission.enum';
import { UserStatus } from '../common/enums/user-status.enum';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { PrismaService } from '../prisma/prisma.service';
import { InvitationsController } from './invitations.controller';
import {
  InvitationsService,
  summarizeEmployeeInvitation,
} from './invitations.service';

describe('InvitationsService & HTTP Integration', () => {
  const adminActor: AuthenticatedUser = {
    id: 2,
    fullName: 'Soyebuzaman Naim',
    email: '2023200000066@seu.edu.bd',
    phone: null,
    profilePicture: null,
    roleId: 2,
    roleName: 'CHRO',
    status: UserStatus.ACTIVE,
    isProtected: false,
    permissions: [PERMISSIONS.PEOPLE_VIEW, PERMISSIONS.PEOPLE_UPDATE],
  };

  let app: INestApplication;
  let invitationsService: InvitationsService;
  let authService: AuthService;
  let emailService: { sendEmployeeInvitation: jest.Mock; sendPasswordResetOtp: jest.Mock };
  let auditLogsService: { record: jest.Mock };
  let authorizationService: {
    getEffectivePermissions: jest.Mock;
    hasAllPermissions: jest.Mock;
  };
  let usersDb: Array<Record<string, any>>;
  let invitationDb: Array<Record<string, any>>;

  beforeEach(async () => {
    process.env.JWT_SECRET = 'invite-test-jwt-secret';
    process.env.FRONTEND_URL = 'https://erp-v0.pointfex.com';
    process.env.INVITATION_EXPIRY_HOURS = '24';
    process.env.INVITATION_RESEND_COOLDOWN_SECONDS = '10';

    const existingHash = await bcrypt.hash('ExistingPass123', 4);
    usersDb = [
      {
        id: BigInt(1),
        fullName: 'Asaduzzaman Noor',
        email: 'noor@seu.edu.bd',
        studentId: null,
        password: existingHash,
        tokenVersion: 1,
        phone: null,
        profilePicture: null,
        roleId: BigInt(1),
        status: UserStatus.ACTIVE,
        isProtected: true,
        createdAt: new Date(),
        updatedAt: new Date(),
        role: { id: BigInt(1), name: 'CEO', description: 'CEO', isProtected: true },
      },
      {
        id: BigInt(2),
        fullName: 'Soyebuzaman Naim',
        email: '2023200000066@seu.edu.bd',
        studentId: '2023200000066',
        password: existingHash,
        tokenVersion: 1,
        phone: null,
        profilePicture: null,
        roleId: BigInt(2),
        status: UserStatus.ACTIVE,
        isProtected: false,
        createdAt: new Date(),
        updatedAt: new Date(),
        role: { id: BigInt(2), name: 'CHRO', description: 'CHRO', isProtected: false },
      },
      {
        id: BigInt(3),
        fullName: 'A.R.M Abir Hasan',
        email: '2023100000176@seu.edu.bd',
        studentId: '2023100000176',
        password: existingHash,
        tokenVersion: 1,
        phone: null,
        profilePicture: null,
        roleId: BigInt(3),
        status: UserStatus.ACTIVE,
        isProtected: false,
        createdAt: new Date(),
        updatedAt: new Date(),
        role: { id: BigInt(3), name: 'CTO', description: 'CTO', isProtected: false },
      },
      {
        id: BigInt(4),
        fullName: 'Inactive Dev',
        email: '2023100000999@seu.edu.bd',
        studentId: '2023100000999',
        password: existingHash,
        tokenVersion: 1,
        phone: null,
        profilePicture: null,
        roleId: BigInt(6),
        status: UserStatus.INACTIVE,
        isProtected: false,
        createdAt: new Date(),
        updatedAt: new Date(),
        role: { id: BigInt(6), name: 'Developer', description: 'Dev', isProtected: false },
      },
      {
        id: BigInt(5),
        fullName: 'Normal Dev',
        email: '2023100000454@seu.edu.bd',
        studentId: '2023100000454',
        password: existingHash,
        tokenVersion: 1,
        phone: null,
        profilePicture: null,
        roleId: BigInt(6),
        status: UserStatus.ACTIVE,
        isProtected: false,
        createdAt: new Date(),
        updatedAt: new Date(),
        role: { id: BigInt(6), name: 'Developer', description: 'Dev', isProtected: false },
      },
    ];
    invitationDb = [];

    const prismaMock: Record<string, any> = {
      user: {
        findUnique: jest.fn(async ({ where }: any) => {
          return usersDb.find((u) => u.id === where.id) ?? null;
        }),
        findFirst: jest.fn(async ({ where }: any) => {
          if (where?.email?.equals) {
            return (
              usersDb.find(
                (u) => u.email.toLowerCase() === where.email.equals.toLowerCase(),
              ) ?? null
            );
          }
          if (where?.OR) {
            for (const c of where.OR) {
              if (c.studentId) {
                const hit = usersDb.find((u) => u.studentId === c.studentId);
                if (hit) return hit;
              }
              if (c.email?.equals) {
                const hit = usersDb.find(
                  (u) => u.email.toLowerCase() === c.email.equals.toLowerCase(),
                );
                if (hit) return hit;
              }
            }
          }
          return null;
        }),
        update: jest.fn(async ({ where, data }: any) => {
          const user = usersDb.find((u) => u.id === where.id);
          if (!user) throw new Error('User not found');
          if (data.password) user.password = data.password;
          if (data.tokenVersion?.increment) {
            user.tokenVersion += data.tokenVersion.increment;
          }
          return user;
        }),
      },
      employeeInvitation: {
        findFirst: jest.fn(async ({ where }: any) => {
          const rows = invitationDb.filter((inv) => inv.userId === where.userId);
          return rows[rows.length - 1] ?? null;
        }),
        findUnique: jest.fn(async ({ where, include }: any) => {
          const inv =
            where.tokenHash !== undefined
              ? invitationDb.find((r) => r.tokenHash === where.tokenHash)
              : invitationDb.find((r) => r.id === where.id);
          if (!inv) return null;
          if (include?.user) {
            const user = usersDb.find((u) => u.id === inv.userId);
            return { ...inv, user };
          }
          return inv;
        }),
        create: jest.fn(async ({ data }: any) => {
          const row = {
            id: BigInt(invitationDb.length + 1),
            userId: data.userId,
            tokenHash: data.tokenHash,
            expiresAt: data.expiresAt,
            acceptedAt: null,
            revokedAt: null,
            invitedById: data.invitedById,
            createdAt: new Date(),
          };
          invitationDb.push(row);
          return row;
        }),
        updateMany: jest.fn(async ({ where, data }: any) => {
          let count = 0;
          for (const inv of invitationDb) {
            if (where.id && inv.id !== where.id) continue;
            if (where.userId && inv.userId !== where.userId) continue;
            if (where.acceptedAt === null && inv.acceptedAt !== null) continue;
            if (where.revokedAt === null && inv.revokedAt !== null) continue;
            if (where.expiresAt?.gt && inv.expiresAt <= where.expiresAt.gt) continue;
            Object.assign(inv, data);
            count++;
          }
          return { count };
        }),
      },
      passwordResetOtp: { findFirst: jest.fn(), create: jest.fn(), updateMany: jest.fn() },
      oAuthExchangeCode: { findUnique: jest.fn(), create: jest.fn(), updateMany: jest.fn() },
      $transaction: jest.fn(async (cb: (tx: any) => Promise<unknown>) =>
        cb(prismaMock),
      ),
    };

    emailService = {
      sendEmployeeInvitation: jest.fn().mockResolvedValue(undefined),
      sendPasswordResetOtp: jest.fn().mockResolvedValue(undefined),
    };
    auditLogsService = { record: jest.fn().mockResolvedValue(undefined) };
    authorizationService = {
      getEffectivePermissions: jest.fn(async (userId: number | bigint) => {
        if (Number(userId) === 2) {
          return [PERMISSIONS.PEOPLE_VIEW, PERMISSIONS.PEOPLE_UPDATE];
        }
        return [PERMISSIONS.PEOPLE_VIEW, PERMISSIONS.TASKS_VIEW];
      }),
      hasAllPermissions: jest.fn().mockResolvedValue(true),
    };

    const moduleRef = await Test.createTestingModule({
      imports: [
        PassportModule.register({ defaultStrategy: 'jwt' }),
        JwtModule.register({
          secret: process.env.JWT_SECRET,
          signOptions: { expiresIn: '1h' },
        }),
      ],
      controllers: [InvitationsController, AuthController],
      providers: [
        InvitationsService,
        AuthService,
        JwtStrategy,
        TokenRevocationService,
        Reflector,
        PermissionsGuard,
        { provide: PrismaService, useValue: prismaMock },
        {
          provide: ConfigService,
          useValue: {
            getOrThrow: (key: string) => process.env[key],
            get: (key: string) => process.env[key],
          },
        },
        { provide: EmailService, useValue: emailService },
        { provide: AuditLogsService, useValue: auditLogsService },
        { provide: AuthorizationService, useValue: authorizationService },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();

    invitationsService = moduleRef.get(InvitationsService);
    authService = moduleRef.get(AuthService);
  });

  afterEach(async () => {
    await app.close();
  });

  it('sends invitation to active employee registered email, stores hashed token, accepts, and unlocks Student ID login', async () => {
    const summary = await invitationsService.sendOrResendInvitation(
      3,
      adminActor,
      false,
    );

    expect(summary.invitationStatus).toBe('PENDING');
    expect(emailService.sendEmployeeInvitation).toHaveBeenCalledWith(
      expect.objectContaining({
        to: '2023100000176@seu.edu.bd',
        recipientName: 'A.R.M Abir Hasan',
        expiresInHours: 24,
      }),
    );

    const emailCall = emailService.sendEmployeeInvitation.mock.calls[0][0];
    const rawToken = new URL(emailCall.invitationUrl).searchParams.get('token')!;
    expect(rawToken).toBeTruthy();

    // Stored hash must not equal raw token
    const expectedHash = createHash('sha256').update(rawToken).digest('hex');
    expect(invitationDb).toHaveLength(1);
    expect(invitationDb[0].tokenHash).toBe(expectedHash);
    expect(invitationDb[0].tokenHash).not.toBe(rawToken);

    // Raw token never logged in audit logs
    for (const call of auditLogsService.record.mock.calls) {
      const serialized = JSON.stringify(call[0], (_k, v) =>
        typeof v === 'bigint' ? v.toString() : v,
      );
      expect(serialized).not.toContain(rawToken);
    }

    // Step 1: Validate token via GET /api/invitations/accept?token=...
    const validateRes = await request(app.getHttpServer())
      .get('/api/invitations/accept')
      .query({ token: rawToken })
      .expect(200);

    expect(validateRes.body.valid).toBe(true);
    expect(validateRes.body.employee).toEqual({
      fullName: 'A.R.M Abir Hasan',
      email: '2023100000176@seu.edu.bd',
      studentId: '2023100000176',
      roleName: 'CTO',
    });

    // Step 2: Accept invitation & set new ERP password via POST /api/invitations/accept
    await request(app.getHttpServer())
      .post('/api/invitations/accept')
      .send({ token: rawToken, newPassword: 'InvitedNewPass123' })
      .expect(200);

    // Email, studentId, role, status remain unchanged
    const updatedUser = usersDb.find((u) => u.id === BigInt(3))!;
    expect(updatedUser.email).toBe('2023100000176@seu.edu.bd');
    expect(updatedUser.studentId).toBe('2023100000176');
    expect(updatedUser.roleId).toBe(BigInt(3));
    expect(updatedUser.status).toBe(UserStatus.ACTIVE);

    // Reused token rejected
    await request(app.getHttpServer())
      .post('/api/invitations/accept')
      .send({ token: rawToken, newPassword: 'AnotherPass123' })
      .expect(400);

    // New password works via Student ID login; old password rejected
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ studentId: '2023100000176', password: 'ExistingPass123' })
      .expect(401);

    const loginRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ studentId: '2023100000176', password: 'InvitedNewPass123' })
      .expect(200);

    expect(loginRes.body.accessToken).toBeTruthy();
    expect(loginRes.body.user.permissions).toEqual(['people.view', 'tasks.view']);

    // Resend rejected once invitation has already been accepted
    await expect(
      invitationsService.sendOrResendInvitation(3, adminActor, true),
    ).rejects.toThrow(ConflictException);
  });

  it('rejects invitations for nonexistent, inactive, or protected CEO employees', async () => {
    await expect(
      invitationsService.sendOrResendInvitation(999, adminActor, false),
    ).rejects.toThrow(NotFoundException);

    await expect(
      invitationsService.sendOrResendInvitation(4, adminActor, false),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      invitationsService.sendOrResendInvitation(1, adminActor, false),
    ).rejects.toThrow(ForbiddenException);

    expect(emailService.sendEmployeeInvitation).not.toHaveBeenCalled();
  });

  it('does not create pending invitation when Resend email delivery fails', async () => {
    emailService.sendEmployeeInvitation.mockRejectedValueOnce(
      new BadGatewayException('Failed to send email via Resend: invalid domain'),
    );

    await expect(
      invitationsService.sendOrResendInvitation(3, adminActor, false),
    ).rejects.toThrow(BadGatewayException);

    expect(invitationDb).toHaveLength(0);
  });

  it('rejects expired and revoked invitations and invalidates previous token upon resend', async () => {
    await invitationsService.sendOrResendInvitation(3, adminActor, false);
    const token1 = new URL(
      emailService.sendEmployeeInvitation.mock.calls[0][0].invitationUrl,
    ).searchParams.get('token')!;

    // Simulate cooldown passed so resend succeeds
    invitationDb[0].createdAt = new Date(Date.now() - 120_000);
    (invitationsService as any).targetCooldowns.delete(3);

    await invitationsService.sendOrResendInvitation(3, adminActor, true);
    const token2 = new URL(
      emailService.sendEmployeeInvitation.mock.calls[1][0].invitationUrl,
    ).searchParams.get('token')!;

    expect(token2).not.toBe(token1);
    expect(invitationDb[0].revokedAt).not.toBeNull();

    // Old token invalidated after resend
    await expect(
      invitationsService.validateInvitationToken(token1),
    ).rejects.toThrow(BadRequestException);

    // Revoke active token2 -> rejected
    await invitationsService.revokeInvitation(3, adminActor);
    await expect(
      invitationsService.validateInvitationToken(token2),
    ).rejects.toThrow(/revoked/);

    // Allow new invitation after revoke
    (invitationsService as any).targetCooldowns.delete(3);
    invitationDb[1].createdAt = new Date(Date.now() - 120_000);
    await invitationsService.sendOrResendInvitation(3, adminActor, false);
    const token3 = new URL(
      emailService.sendEmployeeInvitation.mock.calls[2][0].invitationUrl,
    ).searchParams.get('token')!;

    // Mark token3 expired -> rejected
    invitationDb[2].expiresAt = new Date(Date.now() - 1000);
    expect(
      summarizeEmployeeInvitation(invitationDb[2] as any).invitationStatus,
    ).toBe('EXPIRED');
    await expect(
      invitationsService.acceptInvitation({
        token: token3,
        newPassword: 'ValidPassword123',
      }),
    ).rejects.toThrow(/expired/);
  });

  it('rejects invitation acceptance if target employee was deactivated after invite was sent', async () => {
    await invitationsService.sendOrResendInvitation(3, adminActor, false);
    const token = new URL(
      emailService.sendEmployeeInvitation.mock.calls[0][0].invitationUrl,
    ).searchParams.get('token')!;

    usersDb.find((u) => u.id === BigInt(3))!.status = UserStatus.INACTIVE;

    await expect(
      invitationsService.acceptInvitation({
        token,
        newPassword: 'ValidPassword123',
      }),
    ).rejects.toThrow(ForbiddenException);

    // Inactive employee login also rejected
    await expect(
      authService.login({
        studentId: '2023100000176',
        password: 'ExistingPass123',
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('enforces RBAC: unauthorized employee (Developer without people.create/update) receives 403 Forbidden', async () => {
    const devLogin = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ studentId: '2023100000454', password: 'ExistingPass123' })
      .expect(200);

    await request(app.getHttpServer())
      .post('/api/invitations/3/send')
      .set('Authorization', `Bearer ${devLogin.body.accessToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .post('/api/invitations/3/revoke')
      .set('Authorization', `Bearer ${devLogin.body.accessToken}`)
      .expect(403);

    expect(emailService.sendEmployeeInvitation).not.toHaveBeenCalled();

    // Authorized CHRO succeeds over HTTP
    const chroLogin = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ studentId: '2023200000066', password: 'ExistingPass123' })
      .expect(200);

    const sendRes = await request(app.getHttpServer())
      .post('/api/invitations/3/send')
      .set('Authorization', `Bearer ${chroLogin.body.accessToken}`)
      .expect(200);

    expect(sendRes.body.invitationStatus).toBe('PENDING');
  });
});
