import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import * as bcrypt from 'bcrypt';
import * as request from 'supertest';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { EmailService } from './email.service';
import { TokenRevocationService } from './token-revocation.service';
import { JwtStrategy } from './strategies/jwt.strategy';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { AuthorizationService } from '../authorization/authorization.service';
import { UserStatus } from '../common/enums/user-status.enum';

describe('Auth HTTP Integration (Supertest + ValidationPipe + JwtStrategy)', () => {
  let app: INestApplication;
  let userRecord: {
    id: bigint;
    fullName: string;
    email: string;
    studentId: string;
    password: string;
    tokenVersion: number;
    phone: string | null;
    profilePicture: string | null;
    roleId: bigint;
    status: UserStatus;
    isProtected: boolean;
    createdAt: Date;
    updatedAt: Date;
    role: { id: bigint; name: string; description: string; isProtected: boolean };
  };
  let otpRows: Array<{
    id: bigint;
    userId: bigint;
    otpHash: string;
    resetTokenHash: string | null;
    attempts: number;
    expiresAt: Date;
    verifiedAt: Date | null;
    usedAt: Date | null;
    createdAt: Date;
  }>;
  let lastSentOtp = '';

  beforeEach(async () => {
    process.env.JWT_SECRET = 'integration-test-jwt-secret';
    process.env.OTP_SECRET = 'integration-test-otp-secret';
    process.env.GOOGLE_CLIENT_ID = 'test-client-id';
    process.env.GOOGLE_CLIENT_SECRET = 'test-client-secret';
    process.env.GOOGLE_CALLBACK_URL = 'http://localhost:3000/api/auth/google/callback';
    process.env.FRONTEND_URL = 'http://localhost:5173';

    otpRows = [];
    lastSentOtp = '';
    const initialHash = await bcrypt.hash('InitialPass123', 4);
    userRecord = {
      id: BigInt(3),
      fullName: 'A.R.M Abir Hasan',
      email: '2023100000176@seu.edu.bd',
      studentId: '2023100000176',
      password: initialHash,
      tokenVersion: 1,
      phone: null,
      profilePicture: null,
      roleId: BigInt(3),
      status: UserStatus.ACTIVE,
      isProtected: false,
      createdAt: new Date(),
      updatedAt: new Date(),
      role: { id: BigInt(3), name: 'CTO', description: 'CTO', isProtected: false },
    };

    const prismaMock: Record<string, any> = {
      user: {
        findFirst: jest.fn(async ({ where }: any) => {
          const matchEmail = where?.email?.equals?.toLowerCase();
          const matchId = where?.studentId;
          const orList = where?.OR as Array<any> | undefined;
          if (matchEmail) {
            return matchEmail === userRecord.email.toLowerCase() ? userRecord : null;
          }
          if (matchId) {
            return matchId === userRecord.studentId ? userRecord : null;
          }
          if (orList) {
            for (const clause of orList) {
              if (clause.studentId && clause.studentId === userRecord.studentId) {
                return userRecord;
              }
              if (
                clause.email?.equals &&
                clause.email.equals.toLowerCase() === userRecord.email.toLowerCase()
              ) {
                return userRecord;
              }
            }
          }
          return null;
        }),
        findUnique: jest.fn(async ({ where }: any) => {
          if (where?.id === userRecord.id) return userRecord;
          return null;
        }),
        update: jest.fn(async ({ data }: any) => {
          if (data.password) userRecord.password = data.password;
          if (data.tokenVersion?.increment) {
            userRecord.tokenVersion += data.tokenVersion.increment;
          }
          return userRecord;
        }),
      },
      passwordResetOtp: {
        findFirst: jest.fn(async ({ where }: any) => {
          const matching = otpRows.filter((row) => {
            if (where.userId && row.userId !== where.userId) return false;
            if (where.usedAt === null && row.usedAt !== null) return false;
            if (where.verifiedAt === null && row.verifiedAt !== null) return false;
            return true;
          });
          return matching[matching.length - 1] ?? null;
        }),
        create: jest.fn(async ({ data }: any) => {
          const row = {
            id: BigInt(otpRows.length + 1),
            userId: data.userId,
            otpHash: data.otpHash,
            resetTokenHash: null,
            attempts: 0,
            expiresAt: data.expiresAt,
            verifiedAt: null,
            usedAt: null,
            createdAt: new Date(),
          };
          otpRows.push(row);
          return row;
        }),
        update: jest.fn(async ({ where, data }: any) => {
          const row = otpRows.find((r) => r.id === where.id);
          if (row) Object.assign(row, data);
          return row;
        }),
        updateMany: jest.fn(async ({ where, data }: any) => {
          let count = 0;
          for (const row of otpRows) {
            if (where.id && row.id !== where.id) continue;
            if (where.userId && row.userId !== where.userId) continue;
            if (where.usedAt === null && row.usedAt !== null) continue;
            if (where.verifiedAt === null && row.verifiedAt !== null) continue;
            if (where.expiresAt?.gt && row.expiresAt <= where.expiresAt.gt) continue;
            if (where.attempts?.lt && row.attempts >= where.attempts.lt) continue;
            Object.assign(row, data);
            count++;
          }
          return { count };
        }),
      },
      oAuthExchangeCode: {
        findUnique: jest.fn(),
        create: jest.fn(),
        updateMany: jest.fn(),
      },
      $transaction: jest.fn(async (cb: (tx: any) => Promise<unknown>) =>
        cb(prismaMock),
      ),
    };

    const moduleRef = await Test.createTestingModule({
      imports: [
        PassportModule.register({ defaultStrategy: 'jwt' }),
        JwtModule.register({
          secret: process.env.JWT_SECRET,
          signOptions: { expiresIn: '1h' },
        }),
      ],
      controllers: [AuthController],
      providers: [
        AuthService,
        JwtStrategy,
        TokenRevocationService,
        { provide: PrismaService, useValue: prismaMock },
        {
          provide: ConfigService,
          useValue: {
            getOrThrow: (key: string) => process.env[key],
            get: (key: string) => process.env[key],
          },
        },
        {
          provide: AuditLogsService,
          useValue: { record: jest.fn().mockResolvedValue(undefined) },
        },
        {
          provide: AuthorizationService,
          useValue: {
            getEffectivePermissions: jest
              .fn()
              .mockResolvedValue(['people.view', 'finance.view_wallet']),
          },
        },
        {
          provide: EmailService,
          useValue: {
            sendPasswordResetOtp: jest.fn(async ({ otp }: { otp: string }) => {
              lastSentOtp = otp;
            }),
          },
        },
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
  });

  afterEach(async () => {
    await app.close();
  });

  it('completes Student ID login -> GET /api/auth/me -> OTP forgot-password reset -> invalidates prior JWT & old password', async () => {
    // 1. Login by Student ID
    const loginRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ studentId: '2023100000176', password: 'InitialPass123' })
      .expect(200);

    const oldToken = loginRes.body.accessToken as string;
    expect(oldToken).toBeTruthy();
    expect(loginRes.body.user.permissions).toEqual([
      'people.view',
      'finance.view_wallet',
    ]);

    // 2. Old JWT passes /api/auth/me before reset
    await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${oldToken}`)
      .expect(200);

    // 3. Request OTP
    await request(app.getHttpServer())
      .post('/api/auth/forgot-password/request')
      .send({ studentId: '2023100000176' })
      .expect(200);
    expect(lastSentOtp).toMatch(/^\d{6}$/);

    // 4. Verify OTP
    const verifyRes = await request(app.getHttpServer())
      .post('/api/auth/forgot-password/verify')
      .send({ studentId: '2023100000176', otp: lastSentOtp })
      .expect(200);
    expect(verifyRes.body.verified).toBe(true);
    const resetToken = verifyRes.body.resetToken as string;

    // 5. Reusing verified 6-digit OTP fails
    await request(app.getHttpServer())
      .post('/api/auth/forgot-password/verify')
      .send({ studentId: '2023100000176', otp: lastSentOtp })
      .expect(401);

    // 6. Reset Password
    await request(app.getHttpServer())
      .post('/api/auth/forgot-password/reset')
      .send({
        studentId: '2023100000176',
        resetToken,
        newPassword: 'UpdatedPassword99',
      })
      .expect(200);

    // 7. Reusing resetToken fails
    await request(app.getHttpServer())
      .post('/api/auth/forgot-password/reset')
      .send({
        studentId: '2023100000176',
        resetToken,
        newPassword: 'UpdatedPassword999',
      })
      .expect(401);

    // 8. Previous JWT session invalidated after password reset
    await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${oldToken}`)
      .expect(401);

    // 9. Old password fails, new password succeeds
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ studentId: '2023100000176', password: 'InitialPass123' })
      .expect(401);

    const newLogin = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ studentId: '2023100000176', password: 'UpdatedPassword99' })
      .expect(200);
    expect(newLogin.body.accessToken).toBeTruthy();
  });

  it('redirects GET /api/auth/google to accounts.google.com with signed state and seu.edu.bd hint', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/auth/google')
      .expect(302);

    const location = res.headers.location as string;
    expect(location).toContain('https://accounts.google.com/o/oauth2/v2/auth');
    expect(location).toContain('hd=seu.edu.bd');
    expect(location).toContain('response_type=code');
    expect(location).toContain('state=');
  });
});
