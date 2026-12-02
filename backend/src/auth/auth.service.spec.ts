import {
  ForbiddenException,
  HttpException,
  HttpStatus,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { createHmac } from 'crypto';
import { AuthService } from './auth.service';
import { PrismaService } from '../prisma/prisma.service';
import { TokenRevocationService } from './token-revocation.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { AuthorizationService } from '../authorization/authorization.service';
import { EmailService } from './email.service';
import { JwtStrategy } from './strategies/jwt.strategy';
import { UserStatus } from '../common/enums/user-status.enum';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator';

describe('AuthService', () => {
  let authService: AuthService;
  let prisma: {
    user: { findFirst: jest.Mock; findUnique: jest.Mock; update: jest.Mock };
    passwordResetOtp: {
      findFirst: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
    };
    oAuthExchangeCode: {
      findUnique: jest.Mock;
      create: jest.Mock;
      updateMany: jest.Mock;
    };
    $transaction: jest.Mock;
  };
  let jwtService: { signAsync: jest.Mock; decode: jest.Mock; verifyAsync: jest.Mock };
  let tokenRevocationService: TokenRevocationService;
  let auditLogsService: { record: jest.Mock };
  let authorizationService: { getEffectivePermissions: jest.Mock };
  let emailService: { sendPasswordResetOtp: jest.Mock };

  beforeEach(() => {
    process.env.JWT_SECRET = 'test-jwt-secret-key';
    process.env.OTP_SECRET = 'test-otp-secret-key';
    process.env.GOOGLE_CLIENT_ID = 'test-google-client-id';
    process.env.GOOGLE_CLIENT_SECRET = 'test-google-client-secret';
    process.env.GOOGLE_CALLBACK_URL = 'http://localhost:3000/api/auth/google/callback';
    process.env.FRONTEND_URL = 'http://localhost:5173';

    prisma = {
      user: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      passwordResetOtp: {
        findFirst: jest.fn(),
        create: jest.fn().mockResolvedValue({ id: BigInt(1) }),
        update: jest.fn().mockResolvedValue({ id: BigInt(1) }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      oAuthExchangeCode: {
        findUnique: jest.fn(),
        create: jest.fn().mockResolvedValue({ id: BigInt(1) }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      $transaction: jest.fn(async (cb: (tx: typeof prisma) => unknown) =>
        cb(prisma),
      ),
    };
    jwtService = {
      signAsync: jest.fn().mockResolvedValue('signed.jwt.token'),
      decode: jest.fn(),
      verifyAsync: jest.fn().mockResolvedValue({ purpose: 'google_oauth_state' }),
    };
    tokenRevocationService = new TokenRevocationService();
    auditLogsService = { record: jest.fn().mockResolvedValue(undefined) };
    authorizationService = {
      getEffectivePermissions: jest
        .fn()
        .mockResolvedValue(['people.view', 'tasks.view']),
    };
    emailService = {
      sendPasswordResetOtp: jest.fn().mockResolvedValue(undefined),
    };

    authService = new AuthService(
      prisma as unknown as PrismaService,
      jwtService as unknown as JwtService,
      tokenRevocationService,
      auditLogsService as unknown as AuditLogsService,
      authorizationService as unknown as AuthorizationService,
      emailService as unknown as EmailService,
    );
  });

  const makeUser = (overrides: Record<string, unknown> = {}) => ({
    id: BigInt(3),
    fullName: 'A.R.M Abir Hasan',
    email: '2023100000176@seu.edu.bd',
    studentId: '2023100000176',
    password: 'hashed-password',
    tokenVersion: 1,
    phone: null,
    profilePicture: null,
    roleId: BigInt(3),
    status: UserStatus.ACTIVE,
    isProtected: false,
    createdAt: new Date(),
    updatedAt: new Date(),
    role: {
      id: BigInt(3),
      name: 'CTO',
      description: 'Chief Technology Officer',
      isProtected: false,
    },
    ...overrides,
  });

  // ---------------------------------------------------------------------------
  // Email + Student ID Password Login
  // ---------------------------------------------------------------------------
  it('authenticates an ACTIVE user via email, records LOGIN audit log, and preserves permissions', async () => {
    const passwordHash = await bcrypt.hash('12345678', 4);
    prisma.user.findFirst.mockResolvedValue(
      makeUser({
        id: BigInt(1),
        fullName: 'Asaduzzaman Noor',
        email: 'noor@seu.edu.bd',
        studentId: null,
        password: passwordHash,
        isProtected: true,
        role: { id: BigInt(1), name: 'CEO', description: 'Chief Executive Officer', isProtected: true },
      }),
    );

    const result = await authService.login({
      email: 'noor@seu.edu.bd',
      password: '12345678',
    });

    expect(result.accessToken).toBe('signed.jwt.token');
    expect(result.user.isProtected).toBe(true);
    expect(result.user.permissions).toEqual(['people.view', 'tasks.view']);
    expect((result.user as unknown as Record<string, unknown>).password).toBeUndefined();
    expect(auditLogsService.record).toHaveBeenCalledWith(
      expect.objectContaining({ module: 'AUTH', action: 'LOGIN' }),
    );
  });

  it('Scenario 6: authenticates an ACTIVE user with valid Student ID and ERP password', async () => {
    const passwordHash = await bcrypt.hash('erpPass123', 4);
    prisma.user.findFirst.mockResolvedValue(makeUser({ password: passwordHash }));

    const result = await authService.login({
      studentId: '2023100000176',
      password: 'erpPass123',
    });

    expect(result.accessToken).toBe('signed.jwt.token');
    expect(result.user.studentId).toBe('2023100000176');
    expect(result.user.permissions).toEqual(['people.view', 'tasks.view']);
    expect(jwtService.signAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        sub: '3',
        email: '2023100000176@seu.edu.bd',
        tokenVersion: 1,
      }),
    );
  });

  it('Scenario 7: rejects incorrect password for Student ID login and records LOGIN_FAILED', async () => {
    const passwordHash = await bcrypt.hash('correct-pass', 4);
    prisma.user.findFirst.mockResolvedValue(makeUser({ password: passwordHash }));

    await expect(
      authService.login({
        studentId: '2023100000176',
        password: 'wrong-password',
      }),
    ).rejects.toThrow(UnauthorizedException);

    expect(auditLogsService.record).toHaveBeenCalledWith(
      expect.objectContaining({ module: 'AUTH', action: 'LOGIN_FAILED' }),
    );
  });

  it('Scenario 8: rejects invalid / unknown Student ID', async () => {
    prisma.user.findFirst.mockResolvedValue(null);

    await expect(
      authService.login({
        studentId: '9999999999999',
        password: 'any-password',
      }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('Scenario 5a: rejects INACTIVE user via password login', async () => {
    const passwordHash = await bcrypt.hash('12345678', 4);
    prisma.user.findFirst.mockResolvedValue(
      makeUser({ password: passwordHash, status: UserStatus.INACTIVE }),
    );

    await expect(
      authService.login({
        studentId: '2023100000176',
        password: '12345678',
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  // ---------------------------------------------------------------------------
  // Google OAuth Authentication
  // ---------------------------------------------------------------------------
  it('Scenario 1: authenticates registered active @seu.edu.bd Google account via authorization code exchange without altering ERP password', async () => {
    const erpUser = makeUser({ password: 'existing-bcrypt-password-hash' });
    prisma.user.findFirst.mockResolvedValue(erpUser);

    const fakeClient = {
      getToken: jest.fn().mockResolvedValue({ tokens: { id_token: 'fake-id-token' } }),
      verifyIdToken: jest.fn().mockResolvedValue({
        getPayload: () => ({
          email: '2023100000176@seu.edu.bd',
          email_verified: true,
          hd: 'seu.edu.bd',
        }),
      }),
    };
    jest
      .spyOn(authService as unknown as { createGoogleOAuthClient: () => unknown }, 'createGoogleOAuthClient')
      .mockReturnValue(fakeClient);

    const callbackResult = await authService.handleGoogleCallback({
      code: 'google-auth-code',
      state: 'signed-state-jwt',
    });

    expect(callbackResult.redirectUrl).toContain('http://localhost:5173/login?oauth_code=');
    const createdCall = prisma.oAuthExchangeCode.create.mock.calls[0][0];
    const urlCode = new URL(callbackResult.redirectUrl).searchParams.get('oauth_code')!;

    prisma.oAuthExchangeCode.findUnique.mockResolvedValue({
      id: BigInt(1),
      userId: erpUser.id,
      codeHash: createdCall.data.codeHash,
      expiresAt: new Date(Date.now() + 60_000),
      usedAt: null,
      user: erpUser,
    });

    const loginRes = await authService.exchangeGoogleCode({ code: urlCode });
    expect(loginRes.accessToken).toBe('signed.jwt.token');
    expect(loginRes.user.email).toBe('2023100000176@seu.edu.bd');
    expect(loginRes.user.permissions).toEqual(['people.view', 'tasks.view']);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('Scenario 2: rejects unregistered @seu.edu.bd Google account (does not auto-create)', async () => {
    prisma.user.findFirst.mockResolvedValue(null);

    await expect(
      authService.verifyGoogleTokenPayloadAndMatchUser({
        email: 'unregistered@seu.edu.bd',
        email_verified: true,
        hd: 'seu.edu.bd',
      }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('Scenario 3: rejects non-SEU Google account even if hd hint were spoofed', async () => {
    await expect(
      authService.verifyGoogleTokenPayloadAndMatchUser({
        email: 'outsider@gmail.com',
        email_verified: true,
        hd: 'seu.edu.bd',
      }),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      authService.verifyGoogleTokenPayloadAndMatchUser({
        email: 'user@fake.seu.edu.bd',
        email_verified: true,
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('Scenario 4: rejects unverified Google email', async () => {
    await expect(
      authService.verifyGoogleTokenPayloadAndMatchUser({
        email: '2023100000176@seu.edu.bd',
        email_verified: false,
      }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('Scenario 5b: rejects INACTIVE ERP account on Google OAuth login', async () => {
    prisma.user.findFirst.mockResolvedValue(
      makeUser({ status: UserStatus.INACTIVE }),
    );

    await expect(
      authService.verifyGoogleTokenPayloadAndMatchUser({
        email: '2023100000176@seu.edu.bd',
        email_verified: true,
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  // ---------------------------------------------------------------------------
  // Email OTP Forgot Password & Security Controls
  // ---------------------------------------------------------------------------
  it('Scenarios 9, 14 & 15: sends OTP to registered email, verifies OTP, resets password, invalidates sessions, and old password fails', async () => {
    const oldHash = await bcrypt.hash('OldPassword123', 4);
    const activeUser = makeUser({ password: oldHash, tokenVersion: 1 });
    prisma.user.findFirst.mockResolvedValue(activeUser);
    prisma.passwordResetOtp.findFirst.mockResolvedValueOnce(null);

    // 1. Request OTP
    const reqRes = await authService.requestOtpPasswordReset(
      { studentId: '2023100000176' },
      { ipAddress: '10.0.0.1', userAgent: null },
    );
    expect(reqRes.message).toContain('6-digit verification code');
    expect(emailService.sendPasswordResetOtp).toHaveBeenCalledWith(
      expect.objectContaining({
        to: '2023100000176@seu.edu.bd',
        expiresInMinutes: 5,
      }),
    );

    const sentOtp = emailService.sendPasswordResetOtp.mock.calls[0][0].otp as string;
    expect(sentOtp).toMatch(/^\d{6}$/);
    const storedOtpHash = prisma.passwordResetOtp.create.mock.calls[0][0].data.otpHash;
    // OTP must be hashed, never plaintext
    expect(storedOtpHash).not.toBe(sentOtp);

    // 2. Verify OTP
    prisma.passwordResetOtp.findFirst.mockResolvedValueOnce({
      id: BigInt(10),
      userId: activeUser.id,
      otpHash: storedOtpHash,
      resetTokenHash: null,
      attempts: 0,
      expiresAt: new Date(Date.now() + 5 * 60_000),
      verifiedAt: null,
      usedAt: null,
      createdAt: new Date(),
    });

    const verifyRes = await authService.verifyOtp(
      { studentId: '2023100000176', otp: sentOtp },
      { ipAddress: '10.0.0.1', userAgent: null },
    );
    expect(verifyRes.verified).toBe(true);
    expect(verifyRes.resetToken).toBeTruthy();

    const storedResetTokenHash =
      prisma.passwordResetOtp.updateMany.mock.calls[1][0].data.resetTokenHash;

    // 3. Reset password
    prisma.passwordResetOtp.findFirst.mockResolvedValueOnce({
      id: BigInt(10),
      userId: activeUser.id,
      otpHash: storedOtpHash,
      resetTokenHash: storedResetTokenHash,
      attempts: 0,
      expiresAt: new Date(Date.now() + 5 * 60_000),
      verifiedAt: new Date(),
      usedAt: null,
      createdAt: new Date(),
    });

    let updatedPasswordHash = '';
    prisma.user.update.mockImplementation(async ({ data }) => {
      updatedPasswordHash = data.password;
      return { ...activeUser, password: data.password, tokenVersion: 2 };
    });

    const resetRes = await authService.resetPasswordWithOtp(
      {
        studentId: '2023100000176',
        resetToken: verifyRes.resetToken,
        newPassword: 'BrandNewPassword123',
      },
      { ipAddress: '10.0.0.1', userAgent: null },
    );
    expect(resetRes.message).toContain('Password reset successfully');
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          tokenVersion: { increment: 1 },
        }),
      }),
    );

    // 4. Verify new password works & old password fails
    prisma.user.findFirst.mockResolvedValue(
      makeUser({ password: updatedPasswordHash, tokenVersion: 2 }),
    );
    await expect(
      authService.login({ studentId: '2023100000176', password: 'OldPassword123' }),
    ).rejects.toThrow(UnauthorizedException);

    const newLogin = await authService.login({
      studentId: '2023100000176',
      password: 'BrandNewPassword123',
    });
    expect(newLogin.accessToken).toBe('signed.jwt.token');

    // 5. Old JWT tokenVersion (1) rejected after reset bumped tokenVersion to 2
    const strategy = new JwtStrategy(
      { getOrThrow: () => 'test-jwt-secret-key' } as unknown as ConfigService,
      prisma as unknown as PrismaService,
      tokenRevocationService,
      authorizationService as unknown as AuthorizationService,
    );
    prisma.user.findUnique.mockResolvedValue(
      makeUser({ password: updatedPasswordHash, tokenVersion: 2 }),
    );
    await expect(
      strategy.validate({
        sub: '3',
        email: '2023100000176@seu.edu.bd',
        roleId: 3,
        roleName: 'CTO',
        tokenVersion: 1,
        jti: 'old-jti',
      }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('Scenario 10: rejects expired OTP', async () => {
    const user = makeUser();
    prisma.user.findFirst.mockResolvedValue(user);
    const otpHash = createHmac('sha256', 'test-otp-secret-key')
      .update(`otp:${user.id.toString()}:123456`)
      .digest('hex');

    prisma.passwordResetOtp.findFirst.mockResolvedValue({
      id: BigInt(11),
      userId: user.id,
      otpHash,
      attempts: 0,
      expiresAt: new Date(Date.now() - 1000),
      verifiedAt: null,
      usedAt: null,
    });

    await expect(
      authService.verifyOtp({ studentId: '2023100000176', otp: '123456' }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('Scenario 11 & 13: increments attempts on incorrect OTP, locks on 5th attempt, and enforces rate limits', async () => {
    const user = makeUser();
    prisma.user.findFirst.mockResolvedValue(user);
    const validHash = createHmac('sha256', 'test-otp-secret-key')
      .update(`otp:${user.id.toString()}:654321`)
      .digest('hex');

    prisma.passwordResetOtp.findFirst.mockResolvedValue({
      id: BigInt(12),
      userId: user.id,
      otpHash: validHash,
      attempts: 4,
      expiresAt: new Date(Date.now() + 60_000),
      verifiedAt: null,
      usedAt: null,
    });

    await expect(
      authService.verifyOtp(
        { studentId: '2023100000176', otp: '000000' },
        { ipAddress: '10.0.0.2', userAgent: null },
      ),
    ).rejects.toThrow(UnauthorizedException);

    // 5th wrong attempt marks OTP usedAt so it cannot be tried again
    expect(prisma.passwordResetOtp.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          attempts: 5,
          usedAt: expect.any(Date),
        }),
      }),
    );

    // Resend cooldown prevents rapid repeat OTP requests for the same Student ID
    prisma.passwordResetOtp.findFirst.mockResolvedValue(null);
    await authService.requestOtpPasswordReset(
      { studentId: '2023100000176' },
      { ipAddress: '10.0.0.98', userAgent: null },
    );
    await expect(
      authService.requestOtpPasswordReset(
        { studentId: '2023100000176' },
        { ipAddress: '10.0.0.98', userAgent: null },
      ),
    ).rejects.toThrow(/Please wait/);

    // Sliding window per-IP limit allows 5 requests and rejects the 6th with 429
    for (let i = 1; i <= 5; i++) {
      await authService.requestOtpPasswordReset(
        { studentId: `202310000010${i}` },
        { ipAddress: '10.0.0.99', userAgent: null },
      );
    }
    try {
      await authService.requestOtpPasswordReset(
        { studentId: '2023100000999' },
        { ipAddress: '10.0.0.99', userAgent: null },
      );
      throw new Error('Expected 429 rate limit');
    } catch (err) {
      expect(err).toBeInstanceOf(HttpException);
      expect((err as HttpException).getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
    }
  });

  it('Scenario 12: rejects reused OTP or reused resetToken', async () => {
    const user = makeUser();
    prisma.user.findFirst.mockResolvedValue(user);
    prisma.passwordResetOtp.findFirst.mockResolvedValue(null);

    await expect(
      authService.verifyOtp({ studentId: '2023100000176', otp: '654321' }),
    ).rejects.toThrow(UnauthorizedException);

    await expect(
      authService.resetPasswordWithOtp({
        studentId: '2023100000176',
        resetToken: 'already-used-token',
        newPassword: 'AnotherPassword123',
      }),
    ).rejects.toThrow(UnauthorizedException);
  });

  // ---------------------------------------------------------------------------
  // Protected CEO, Logout & Profile Safeguards
  // ---------------------------------------------------------------------------
  it('Scenario 17: blocks protected CEO password change and OTP recovery while returning uniform generic message', async () => {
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

    const ceoEntity = makeUser({
      id: BigInt(1),
      fullName: 'Asaduzzaman Noor',
      email: 'noor@seu.edu.bd',
      studentId: null,
      isProtected: true,
      role: { id: BigInt(1), name: 'CEO', isProtected: true },
    });

    prisma.user.findUnique.mockResolvedValue(ceoEntity);
    await expect(
      authService.changePassword(ceoActor, {
        currentPassword: '12345678',
        newPassword: 'NewPassword123',
      }),
    ).rejects.toThrow(ForbiddenException);

    prisma.user.findFirst.mockResolvedValue(ceoEntity);
    const otpReq = await authService.requestOtpPasswordReset(
      { studentId: '1' },
      { ipAddress: '10.0.0.55', userAgent: null },
    );
    expect(otpReq.message).toContain('6-digit verification code');
    expect(emailService.sendPasswordResetOtp).not.toHaveBeenCalled();

    await expect(
      authService.resetPasswordWithOtp({
        studentId: '1',
        otp: '123456',
        newPassword: 'NewPassword123',
      }),
    ).rejects.toThrow(ForbiddenException);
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

    prisma.user.findUnique.mockResolvedValue(
      makeUser({
        id: BigInt(3),
        fullName: 'Dev User',
        email: 'dev@pointfex.com',
        roleId: BigInt(7),
        role: { id: BigInt(7), name: 'Developer', description: 'Dev', isProtected: false },
      }),
    );

    prisma.user.update.mockResolvedValue(
      makeUser({
        id: BigInt(3),
        fullName: 'Dev Updated',
        email: 'dev@pointfex.com',
        phone: '+8801711111111',
        profilePicture: 'https://example.com/avatar.png',
        roleId: BigInt(7),
        role: { id: BigInt(7), name: 'Developer', description: 'Dev', isProtected: false },
      }),
    );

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
