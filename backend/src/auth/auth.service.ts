import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Optional,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Role, User } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import {
  createHmac,
  randomBytes,
  randomInt,
  randomUUID,
  timingSafeEqual,
} from 'crypto';
import { OAuth2Client, TokenPayload } from 'google-auth-library';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { PasswordRecoveryDto } from './dto/password-recovery.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { ForgotPasswordRequestDto } from './dto/forgot-password-request.dto';
import { VerifyOtpDto } from './dto/verify-otp.dto';
import { ResetPasswordOtpDto } from './dto/reset-password-otp.dto';
import { GoogleExchangeDto } from './dto/google-exchange.dto';
import { UserStatus } from '../common/enums/user-status.enum';
import { UserResponseDto } from '../users/dto/user-response.dto';
import { TokenRevocationService } from './token-revocation.service';
import { JwtPayload } from './strategies/jwt.strategy';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { AuthorizationService } from '../authorization/authorization.service';
import { EmailService } from './email.service';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import { RequestContext } from '../common/utils/request-context.util';
import { getEnvConfig } from '../config/env.config';

export interface LoginResponse {
  accessToken: string;
  user: UserResponseDto;
}

type UserWithRole = User & { role: Role };

const SEU_ALLOWED_DOMAIN = 'seu.edu.bd';
const RATE_WINDOW_MS = 15 * 60 * 1000;
const MAX_OTP_REQUESTS_PER_IP = 5;
const MAX_OTP_VERIFIES_PER_IP = 10;
const GENERIC_OTP_SENT_MESSAGE =
  'If an active account matches that Student ID, a 6-digit verification code has been sent to its registered email address.';
const GENERIC_OTP_INVALID_MESSAGE = 'Invalid or expired verification code.';

@Injectable()
export class AuthService {
  private readonly otpRequestIpHits = new Map<string, number[]>();
  private readonly otpVerifyIpHits = new Map<string, number[]>();
  private readonly otpStudentCooldowns = new Map<string, number>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly tokenRevocationService: TokenRevocationService,
    private readonly auditLogsService: AuditLogsService,
    private readonly authorizationService: AuthorizationService,
    @Optional() private readonly emailService?: EmailService,
  ) {}

  private hashSecret(scope: string, rawValue: string): string {
    const secret = getEnvConfig().otpSecret || 'pointfex-fallback-secret';
    return createHmac('sha256', secret)
      .update(`${scope}:${rawValue}`)
      .digest('hex');
  }

  private constantTimeMatches(expectedHex: string, actualHex: string): boolean {
    const a = Buffer.from(expectedHex, 'utf8');
    const b = Buffer.from(actualHex, 'utf8');
    if (a.length !== b.length) {
      return false;
    }
    return timingSafeEqual(a, b);
  }

  private getClientIpKey(ctx?: RequestContext): string {
    return (ctx?.ipAddress || 'unknown').trim().toLowerCase();
  }

  private enforceSlidingWindow(
    bucket: Map<string, number[]>,
    key: string,
    maxHits: number,
    message: string,
  ): void {
    const now = Date.now();
    const cutoff = now - RATE_WINDOW_MS;
    const recent = (bucket.get(key) ?? []).filter((ts) => ts > cutoff);
    if (recent.length >= maxHits) {
      bucket.set(key, recent);
      throw new HttpException(message, HttpStatus.TOO_MANY_REQUESTS);
    }
    recent.push(now);
    bucket.set(key, recent);
  }

  private async ensureActiveAndIssueSession(
    user: UserWithRole,
    ctx?: RequestContext,
    loginMethod: 'password' | 'student_id' | 'google' = 'password',
  ): Promise<LoginResponse> {
    if (user.status === UserStatus.INACTIVE) {
      await this.auditLogsService.record({
        userId: Number(user.id),
        userName: user.fullName,
        userEmail: user.email,
        userRole: user.role.name,
        module: 'AUTH',
        action: 'LOGIN_FAILED',
        entityType: 'User',
        entityId: user.id,
        description: `Blocked ${loginMethod} login attempt for inactive account ${user.email}`,
        ipAddress: ctx?.ipAddress,
        userAgent: ctx?.userAgent,
      });
      throw new ForbiddenException(
        'Your account is inactive. Please contact the administrator.',
      );
    }

    if (user.status === UserStatus.SUSPENDED) {
      await this.auditLogsService.record({
        userId: Number(user.id),
        userName: user.fullName,
        userEmail: user.email,
        userRole: user.role.name,
        module: 'AUTH',
        action: 'LOGIN_FAILED',
        entityType: 'User',
        entityId: user.id,
        description: `Blocked ${loginMethod} login attempt for suspended account ${user.email}`,
        ipAddress: ctx?.ipAddress,
        userAgent: ctx?.userAgent,
      });
      throw new ForbiddenException(
        'Your account has been suspended. Please contact the administrator.',
      );
    }

    const payload: JwtPayload = {
      sub: String(user.id),
      email: user.email,
      roleId: Number(user.roleId),
      roleName: user.role.name,
      tokenVersion: user.tokenVersion ?? 1,
      jti: randomUUID(),
    };

    const accessToken = await this.jwtService.signAsync(payload);
    const permissions = await this.authorizationService.getEffectivePermissions(
      user.id,
    );

    await this.auditLogsService.record({
      userId: Number(user.id),
      userName: user.fullName,
      userEmail: user.email,
      userRole: user.role.name,
      module: 'AUTH',
      action: 'LOGIN',
      entityType: 'User',
      entityId: user.id,
      description: `${user.fullName} signed in via ${loginMethod}`,
      ipAddress: ctx?.ipAddress,
      userAgent: ctx?.userAgent,
    });

    return {
      accessToken,
      user: UserResponseDto.fromEntity(user, permissions),
    };
  }

  private async findUserByStudentId(
    studentId: string,
  ): Promise<UserWithRole | null> {
    const normalized = studentId.trim();
    if (!normalized) {
      return null;
    }

    const isDigitsOnly = /^[0-9]+$/.test(normalized);
    return this.prisma.user.findFirst({
      where: isDigitsOnly
        ? {
            OR: [
              { studentId: normalized },
              { email: { equals: `${normalized}@${SEU_ALLOWED_DOMAIN}`, mode: 'insensitive' } },
            ],
          }
        : { studentId: normalized },
      include: { role: true },
    });
  }

  async login(dto: LoginDto, ctx?: RequestContext): Promise<LoginResponse> {
    const trimmedStudentId = dto.studentId?.trim();
    const trimmedEmail = dto.email?.trim().toLowerCase();

    let user: UserWithRole | null = null;
    let invalidMessage = 'Invalid email or password';
    let loginMethod: 'password' | 'student_id' = 'password';

    if (trimmedStudentId) {
      loginMethod = 'student_id';
      invalidMessage = 'Invalid Student ID or password';
      user = await this.findUserByStudentId(trimmedStudentId);
    } else if (trimmedEmail) {
      user = await this.prisma.user.findFirst({
        where: { email: { equals: trimmedEmail, mode: 'insensitive' } },
        include: { role: true },
      });
    } else {
      throw new BadRequestException('Email or Student ID is required');
    }

    if (!user) {
      await this.auditLogsService.record({
        userEmail: trimmedEmail ?? (trimmedStudentId ? `${trimmedStudentId}@${SEU_ALLOWED_DOMAIN}` : null),
        module: 'AUTH',
        action: 'LOGIN_FAILED',
        entityType: 'User',
        description: trimmedStudentId
          ? `Failed login attempt for unknown Student ID ${trimmedStudentId}`
          : `Failed login attempt for unknown email ${trimmedEmail}`,
        ipAddress: ctx?.ipAddress,
        userAgent: ctx?.userAgent,
      });
      throw new UnauthorizedException(invalidMessage);
    }

    const passwordMatches = await bcrypt.compare(dto.password, user.password);
    if (!passwordMatches) {
      await this.auditLogsService.record({
        userId: Number(user.id),
        userName: user.fullName,
        userEmail: user.email,
        userRole: user.role.name,
        module: 'AUTH',
        action: 'LOGIN_FAILED',
        entityType: 'User',
        entityId: user.id,
        description: `Failed ${loginMethod} login attempt (invalid password) for ${user.email}`,
        ipAddress: ctx?.ipAddress,
        userAgent: ctx?.userAgent,
      });
      throw new UnauthorizedException(invalidMessage);
    }

    return this.ensureActiveAndIssueSession(user, ctx, loginMethod);
  }

  protected createGoogleOAuthClient(): OAuth2Client {
    const env = getEnvConfig();
    if (!env.googleClientId || !env.googleClientSecret) {
      throw new ServiceUnavailableException(
        'Google Sign-In is not configured on this server.',
      );
    }
    return new OAuth2Client(
      env.googleClientId,
      env.googleClientSecret,
      env.googleCallbackUrl,
    );
  }

  async getGoogleAuthUrl(): Promise<string> {
    const client = this.createGoogleOAuthClient();
    const state = await this.jwtService.signAsync(
      { purpose: 'google_oauth_state', nonce: randomUUID() },
      { expiresIn: '10m' },
    );

    return client.generateAuthUrl({
      access_type: 'online',
      scope: ['openid', 'email', 'profile'],
      prompt: 'select_account',
      hd: SEU_ALLOWED_DOMAIN,
      state,
    });
  }

  async verifyGoogleTokenPayloadAndMatchUser(
    payload: Partial<TokenPayload> | undefined,
    ctx?: RequestContext,
  ): Promise<UserWithRole> {
    const email = (payload?.email || '').trim().toLowerCase();
    if (!email || payload?.email_verified !== true) {
      await this.auditLogsService.record({
        userEmail: email || null,
        module: 'AUTH',
        action: 'LOGIN_FAILED',
        entityType: 'User',
        description: `Blocked unverified Google email login attempt (${email || 'missing email'})`,
        ipAddress: ctx?.ipAddress,
        userAgent: ctx?.userAgent,
      });
      throw new UnauthorizedException('Google email address is not verified.');
    }

    const atIndex = email.lastIndexOf('@');
    const domain = atIndex !== -1 ? email.slice(atIndex + 1) : '';
    if (domain !== SEU_ALLOWED_DOMAIN) {
      await this.auditLogsService.record({
        userEmail: email,
        module: 'AUTH',
        action: 'LOGIN_FAILED',
        entityType: 'User',
        description: `Blocked non-SEU Google OAuth login attempt (${email})`,
        ipAddress: ctx?.ipAddress,
        userAgent: ctx?.userAgent,
      });
      throw new ForbiddenException(
        'Only verified @seu.edu.bd Google accounts are allowed.',
      );
    }

    const user = await this.prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
      include: { role: true },
    });

    if (!user) {
      await this.auditLogsService.record({
        userEmail: email,
        module: 'AUTH',
        action: 'LOGIN_FAILED',
        entityType: 'User',
        description: `Blocked unregistered @seu.edu.bd Google OAuth login (${email})`,
        ipAddress: ctx?.ipAddress,
        userAgent: ctx?.userAgent,
      });
      throw new UnauthorizedException(
        'Your @seu.edu.bd account is not registered in Pointfex ERP. Contact your administrator.',
      );
    }

    if (user.status === UserStatus.INACTIVE) {
      await this.auditLogsService.record({
        userId: Number(user.id),
        userName: user.fullName,
        userEmail: user.email,
        userRole: user.role.name,
        module: 'AUTH',
        action: 'LOGIN_FAILED',
        entityType: 'User',
        entityId: user.id,
        description: `Blocked Google OAuth login for inactive account ${user.email}`,
        ipAddress: ctx?.ipAddress,
        userAgent: ctx?.userAgent,
      });
      throw new ForbiddenException(
        'Your account is inactive. Please contact the administrator.',
      );
    }

    if (user.status === UserStatus.SUSPENDED) {
      await this.auditLogsService.record({
        userId: Number(user.id),
        userName: user.fullName,
        userEmail: user.email,
        userRole: user.role.name,
        module: 'AUTH',
        action: 'LOGIN_FAILED',
        entityType: 'User',
        entityId: user.id,
        description: `Blocked Google OAuth login for suspended account ${user.email}`,
        ipAddress: ctx?.ipAddress,
        userAgent: ctx?.userAgent,
      });
      throw new ForbiddenException(
        'Your account has been suspended. Please contact the administrator.',
      );
    }

    return user;
  }

  async handleGoogleCallback(
    params: { code?: string; state?: string; error?: string },
    ctx?: RequestContext,
  ): Promise<{ redirectUrl: string }> {
    const env = getEnvConfig();
    const buildErrorRedirect = (msg: string) => ({
      redirectUrl: `${env.frontendUrl}/login?oauth_error=${encodeURIComponent(msg)}`,
    });

    if (params.error) {
      return buildErrorRedirect('Google sign-in was cancelled or denied.');
    }

    if (!params.code || !params.state) {
      return buildErrorRedirect('Missing Google authorization response parameters.');
    }

    try {
      const decodedState = await this.jwtService.verifyAsync<{
        purpose?: string;
      }>(params.state);
      if (decodedState?.purpose !== 'google_oauth_state') {
        return buildErrorRedirect('Invalid OAuth state. Please try signing in again.');
      }
    } catch {
      return buildErrorRedirect('OAuth sign-in session expired. Please try again.');
    }

    try {
      const client = this.createGoogleOAuthClient();
      const { tokens } = await client.getToken(params.code);
      if (!tokens.id_token) {
        return buildErrorRedirect('Google did not return a valid identity token.');
      }

      const ticket = await client.verifyIdToken({
        idToken: tokens.id_token,
        audience: env.googleClientId,
      });
      const user = await this.verifyGoogleTokenPayloadAndMatchUser(
        ticket.getPayload(),
        ctx,
      );

      const rawExchangeCode = randomBytes(32).toString('hex');
      const codeHash = this.hashSecret('oauth_exchange', rawExchangeCode);
      const expiresAt = new Date(Date.now() + 60 * 1000);

      await this.prisma.oAuthExchangeCode.create({
        data: {
          userId: user.id,
          codeHash,
          expiresAt,
        },
      });

      return {
        redirectUrl: `${env.frontendUrl}/login?oauth_code=${encodeURIComponent(rawExchangeCode)}`,
      };
    } catch (error) {
      if (error instanceof HttpException) {
        return buildErrorRedirect(error.message);
      }
      return buildErrorRedirect('Google authentication failed. Please try again.');
    }
  }

  async exchangeGoogleCode(
    dto: GoogleExchangeDto,
    ctx?: RequestContext,
  ): Promise<LoginResponse> {
    const codeHash = this.hashSecret('oauth_exchange', dto.code);
    const now = new Date();

    const record = await this.prisma.oAuthExchangeCode.findUnique({
      where: { codeHash },
      include: { user: { include: { role: true } } },
    });

    if (!record || record.usedAt !== null || record.expiresAt <= now) {
      throw new UnauthorizedException(
        'Google sign-in code is invalid or expired. Please try again.',
      );
    }

    const consumed = await this.prisma.oAuthExchangeCode.updateMany({
      where: {
        id: record.id,
        usedAt: null,
        expiresAt: { gt: now },
      },
      data: { usedAt: now },
    });

    if (consumed.count !== 1) {
      throw new UnauthorizedException(
        'Google sign-in code has already been used. Please try again.',
      );
    }

    return this.ensureActiveAndIssueSession(record.user, ctx, 'google');
  }

  async requestOtpPasswordReset(
    dto: ForgotPasswordRequestDto,
    ctx?: RequestContext,
  ): Promise<{ message: string }> {
    const env = getEnvConfig();
    const ipKey = this.getClientIpKey(ctx);
    const normalizedId = dto.studentId.trim();

    this.enforceSlidingWindow(
      this.otpRequestIpHits,
      ipKey,
      MAX_OTP_REQUESTS_PER_IP,
      'Too many password reset requests. Please try again in a few minutes.',
    );

    const nowMs = Date.now();
    const cooldownMs = env.otpResendCooldownSeconds * 1000;
    const lastRequestedAt = this.otpStudentCooldowns.get(normalizedId);
    if (lastRequestedAt && nowMs - lastRequestedAt < cooldownMs) {
      const waitSeconds = Math.ceil((cooldownMs - (nowMs - lastRequestedAt)) / 1000);
      throw new HttpException(
        `Please wait ${waitSeconds}s before requesting another verification code.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    this.otpStudentCooldowns.set(normalizedId, nowMs);

    const user = await this.findUserByStudentId(normalizedId);

    if (!user) {
      await this.auditLogsService.record({
        module: 'AUTH',
        action: 'PASSWORD_RECOVERY_ATTEMPT',
        entityType: 'User',
        description: `OTP password recovery requested for unrecognized Student ID (${normalizedId})`,
        ipAddress: ctx?.ipAddress,
        userAgent: ctx?.userAgent,
      });
      return { message: GENERIC_OTP_SENT_MESSAGE };
    }

    if (user.isProtected) {
      await this.auditLogsService.record({
        userId: Number(user.id),
        userName: user.fullName,
        userEmail: user.email,
        userRole: user.role.name,
        module: 'SECURITY',
        action: 'PROTECTED_ACTION_BLOCKED',
        entityType: 'User',
        entityId: user.id,
        description: `Blocked OTP password reset request on protected CEO account (${user.email})`,
        ipAddress: ctx?.ipAddress,
        userAgent: ctx?.userAgent,
      });
      return { message: GENERIC_OTP_SENT_MESSAGE };
    }

    if (user.status !== UserStatus.ACTIVE) {
      await this.auditLogsService.record({
        userId: Number(user.id),
        userName: user.fullName,
        userEmail: user.email,
        userRole: user.role.name,
        module: 'AUTH',
        action: 'PASSWORD_RECOVERY_ATTEMPT',
        entityType: 'User',
        entityId: user.id,
        description: `OTP password recovery ignored for ${user.status} account (${user.email})`,
        ipAddress: ctx?.ipAddress,
        userAgent: ctx?.userAgent,
      });
      return { message: GENERIC_OTP_SENT_MESSAGE };
    }

    const latestOtp = await this.prisma.passwordResetOtp.findFirst({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
    });
    if (latestOtp && nowMs - latestOtp.createdAt.getTime() < cooldownMs) {
      return { message: GENERIC_OTP_SENT_MESSAGE };
    }

    const now = new Date();
    const otp = String(randomInt(100000, 1000000));
    const otpHash = this.hashSecret(`otp:${user.id.toString()}`, otp);
    const expiresAt = new Date(nowMs + env.otpExpiryMinutes * 60 * 1000);

    await this.prisma.passwordResetOtp.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { usedAt: now },
    });

    await this.prisma.passwordResetOtp.create({
      data: {
        userId: user.id,
        otpHash,
        expiresAt,
      },
    });

    if (this.emailService) {
      await this.emailService.sendPasswordResetOtp({
        to: user.email,
        recipientName: user.fullName,
        otp,
        expiresInMinutes: env.otpExpiryMinutes,
      });
    }

    await this.auditLogsService.record({
      userId: Number(user.id),
      userName: user.fullName,
      userEmail: user.email,
      userRole: user.role.name,
      module: 'AUTH',
      action: 'PASSWORD_RECOVERY_ATTEMPT',
      entityType: 'User',
      entityId: user.id,
      description: `Sent password reset OTP to registered email for Student ID ${normalizedId}`,
      ipAddress: ctx?.ipAddress,
      userAgent: ctx?.userAgent,
    });

    return { message: GENERIC_OTP_SENT_MESSAGE };
  }

  async verifyOtp(
    dto: VerifyOtpDto,
    ctx?: RequestContext,
  ): Promise<{ verified: boolean; resetToken: string; message: string }> {
    const env = getEnvConfig();
    this.enforceSlidingWindow(
      this.otpVerifyIpHits,
      this.getClientIpKey(ctx),
      MAX_OTP_VERIFIES_PER_IP,
      'Too many verification attempts. Please try again later.',
    );

    const normalizedId = dto.studentId.trim();
    const user = await this.findUserByStudentId(normalizedId);

    if (!user || user.isProtected || user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException(GENERIC_OTP_INVALID_MESSAGE);
    }

    const now = new Date();
    const record = await this.prisma.passwordResetOtp.findFirst({
      where: {
        userId: user.id,
        usedAt: null,
        verifiedAt: null,
      },
      orderBy: { createdAt: 'desc' },
    });

    if (
      !record ||
      record.expiresAt <= now ||
      record.attempts >= env.otpMaxAttempts
    ) {
      throw new UnauthorizedException(GENERIC_OTP_INVALID_MESSAGE);
    }

    const candidateHash = this.hashSecret(`otp:${user.id.toString()}`, dto.otp);
    if (!this.constantTimeMatches(record.otpHash, candidateHash)) {
      const nextAttempts = record.attempts + 1;
      await this.prisma.passwordResetOtp.update({
        where: { id: record.id },
        data: {
          attempts: nextAttempts,
          ...(nextAttempts >= env.otpMaxAttempts ? { usedAt: now } : {}),
        },
      });
      throw new UnauthorizedException(GENERIC_OTP_INVALID_MESSAGE);
    }

    const resetToken = randomBytes(32).toString('hex');
    const resetTokenHash = this.hashSecret(
      `reset:${user.id.toString()}`,
      resetToken,
    );

    const marked = await this.prisma.passwordResetOtp.updateMany({
      where: {
        id: record.id,
        verifiedAt: null,
        usedAt: null,
        expiresAt: { gt: now },
        attempts: { lt: env.otpMaxAttempts },
      },
      data: {
        verifiedAt: now,
        resetTokenHash,
      },
    });

    if (marked.count !== 1) {
      throw new UnauthorizedException(GENERIC_OTP_INVALID_MESSAGE);
    }

    return {
      verified: true,
      resetToken,
      message: 'Verification code accepted. Please set your new password.',
    };
  }

  async resetPasswordWithOtp(
    dto: ResetPasswordOtpDto,
    ctx?: RequestContext,
  ): Promise<{ message: string }> {
    const env = getEnvConfig();
    this.enforceSlidingWindow(
      this.otpVerifyIpHits,
      this.getClientIpKey(ctx),
      MAX_OTP_VERIFIES_PER_IP,
      'Too many password reset attempts. Please try again later.',
    );

    const normalizedId = dto.studentId.trim();
    const user = await this.findUserByStudentId(normalizedId);

    if (!user) {
      throw new UnauthorizedException(GENERIC_OTP_INVALID_MESSAGE);
    }

    if (user.isProtected) {
      await this.auditLogsService.record({
        userId: Number(user.id),
        userName: user.fullName,
        userEmail: user.email,
        userRole: user.role.name,
        module: 'SECURITY',
        action: 'PROTECTED_ACTION_BLOCKED',
        entityType: 'User',
        entityId: user.id,
        description: `Blocked OTP password reset completion on protected CEO account (${user.email})`,
        ipAddress: ctx?.ipAddress,
        userAgent: ctx?.userAgent,
      });
      throw new ForbiddenException(
        'Protected CEO password cannot be changed through self-service reset.',
      );
    }

    if (user.status !== UserStatus.ACTIVE) {
      throw new ForbiddenException(
        'Inactive or suspended accounts cannot reset passwords.',
      );
    }

    const now = new Date();
    const record = await this.prisma.passwordResetOtp.findFirst({
      where: {
        userId: user.id,
        usedAt: null,
      },
      orderBy: { createdAt: 'desc' },
    });

    if (
      !record ||
      record.expiresAt <= now ||
      record.attempts >= env.otpMaxAttempts
    ) {
      throw new UnauthorizedException(GENERIC_OTP_INVALID_MESSAGE);
    }

    if (dto.resetToken) {
      if (!record.verifiedAt || !record.resetTokenHash) {
        throw new UnauthorizedException(GENERIC_OTP_INVALID_MESSAGE);
      }
      const tokenHash = this.hashSecret(
        `reset:${user.id.toString()}`,
        dto.resetToken,
      );
      if (!this.constantTimeMatches(record.resetTokenHash, tokenHash)) {
        throw new UnauthorizedException(GENERIC_OTP_INVALID_MESSAGE);
      }
    } else if (dto.otp) {
      if (record.verifiedAt !== null) {
        throw new UnauthorizedException(GENERIC_OTP_INVALID_MESSAGE);
      }
      const otpHash = this.hashSecret(`otp:${user.id.toString()}`, dto.otp);
      if (!this.constantTimeMatches(record.otpHash, otpHash)) {
        const nextAttempts = record.attempts + 1;
        await this.prisma.passwordResetOtp.update({
          where: { id: record.id },
          data: {
            attempts: nextAttempts,
            ...(nextAttempts >= env.otpMaxAttempts ? { usedAt: now } : {}),
          },
        });
        throw new UnauthorizedException(GENERIC_OTP_INVALID_MESSAGE);
      }
    } else {
      throw new BadRequestException(
        'Verification code or reset token is required.',
      );
    }

    const hashedPassword = await bcrypt.hash(dto.newPassword, 12);

    await this.prisma.$transaction(async (tx) => {
      const consumed = await tx.passwordResetOtp.updateMany({
        where: {
          id: record.id,
          usedAt: null,
          expiresAt: { gt: now },
        },
        data: {
          usedAt: now,
          ...(record.verifiedAt ? {} : { verifiedAt: now }),
        },
      });

      if (consumed.count !== 1) {
        throw new UnauthorizedException(GENERIC_OTP_INVALID_MESSAGE);
      }

      await tx.user.update({
        where: { id: user.id },
        data: {
          password: hashedPassword,
          tokenVersion: { increment: 1 },
        },
      });
    });

    await this.auditLogsService.record({
      userId: Number(user.id),
      userName: user.fullName,
      userEmail: user.email,
      userRole: user.role.name,
      module: 'AUTH',
      action: 'PASSWORD_CHANGE',
      entityType: 'User',
      entityId: user.id,
      description: `${user.fullName} reset their ERP password via email OTP`,
      ipAddress: ctx?.ipAddress,
      userAgent: ctx?.userAgent,
    });

    return {
      message: 'Password reset successfully. Please sign in with your new password.',
    };
  }

  async logout(
    rawToken?: string,
    actor?: AuthenticatedUser,
    ctx?: RequestContext,
  ): Promise<{ message: string }> {
    if (rawToken) {
      try {
        const decoded = this.jwtService.decode(rawToken) as JwtPayload | null;
        if (decoded?.jti) {
          const expMs = decoded.exp ? decoded.exp * 1000 : undefined;
          this.tokenRevocationService.revoke(decoded.jti, expMs);
        }
      } catch {
        // Ignore malformed token on logout; client clears token either way
      }
    }

    if (actor) {
      await this.auditLogsService.record({
        userId: actor.id,
        userName: actor.fullName,
        userEmail: actor.email,
        userRole: actor.roleName,
        module: 'AUTH',
        action: 'LOGOUT',
        entityType: 'User',
        entityId: actor.id,
        description: `${actor.fullName} signed out`,
        ipAddress: ctx?.ipAddress,
        userAgent: ctx?.userAgent,
      });
    }

    return { message: 'Logged out successfully' };
  }

  async getProfile(userId: number): Promise<UserResponseDto> {
    const user = await this.prisma.user.findUnique({
      where: { id: BigInt(userId) },
      include: { role: true },
    });

    if (!user) {
      throw new UnauthorizedException('Account no longer exists');
    }

    const permissions = await this.authorizationService.getEffectivePermissions(
      user.id,
    );

    return UserResponseDto.fromEntity(user, permissions);
  }

  async updateOwnProfile(
    actor: AuthenticatedUser,
    dto: UpdateProfileDto,
    ctx?: RequestContext,
  ): Promise<UserResponseDto> {
    const existing = await this.prisma.user.findUnique({
      where: { id: BigInt(actor.id) },
      include: { role: true },
    });

    if (!existing) {
      throw new UnauthorizedException('Account no longer exists');
    }

    const updated = await this.prisma.user.update({
      where: { id: existing.id },
      data: {
        ...(dto.fullName !== undefined ? { fullName: dto.fullName } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone } : {}),
        ...(dto.profilePicture !== undefined
          ? { profilePicture: dto.profilePicture }
          : {}),
      },
      include: { role: true },
    });

    const oldValues: Record<string, unknown> = {};
    const newValues: Record<string, unknown> = {};

    if (existing.fullName !== updated.fullName) {
      oldValues.fullName = existing.fullName;
      newValues.fullName = updated.fullName;
    }
    if ((existing.phone ?? null) !== (updated.phone ?? null)) {
      oldValues.phone = existing.phone ?? null;
      newValues.phone = updated.phone ?? null;
    }
    if ((existing.profilePicture ?? null) !== (updated.profilePicture ?? null)) {
      oldValues.profilePicture = existing.profilePicture ?? null;
      newValues.profilePicture = updated.profilePicture ?? null;
    }

    if (Object.keys(newValues).length > 0) {
      await this.auditLogsService.record({
        userId: actor.id,
        userName: updated.fullName,
        userEmail: updated.email,
        userRole: updated.role.name,
        module: 'PEOPLE',
        action: 'UPDATE',
        entityType: 'User',
        entityId: updated.id,
        description: `${updated.fullName} updated their personal profile`,
        oldValues,
        newValues,
        ipAddress: ctx?.ipAddress,
        userAgent: ctx?.userAgent,
      });
    }

    const permissions = await this.authorizationService.getEffectivePermissions(
      updated.id,
    );

    return UserResponseDto.fromEntity(updated, permissions);
  }

  async changePassword(
    actor: AuthenticatedUser,
    dto: ChangePasswordDto,
    ctx?: RequestContext,
  ): Promise<{ message: string }> {
    const user = await this.prisma.user.findUnique({
      where: { id: BigInt(actor.id) },
      include: { role: true },
    });

    if (!user) {
      throw new UnauthorizedException('Account no longer exists');
    }

    if (user.isProtected) {
      await this.auditLogsService.record({
        userId: actor.id,
        userName: actor.fullName,
        userEmail: actor.email,
        userRole: actor.roleName,
        module: 'SECURITY',
        action: 'PROTECTED_ACTION_BLOCKED',
        entityType: 'User',
        entityId: user.id,
        description: `Blocked password change attempt on protected CEO account (${user.email}) via normal account settings`,
        ipAddress: ctx?.ipAddress,
        userAgent: ctx?.userAgent,
      });
      throw new ForbiddenException(
        'Protected CEO password cannot be changed through normal account settings. Use the documented out-of-band emergency recovery procedure.',
      );
    }

    const matches = await bcrypt.compare(dto.currentPassword, user.password);
    if (!matches) {
      await this.auditLogsService.record({
        userId: actor.id,
        userName: actor.fullName,
        userEmail: actor.email,
        userRole: actor.roleName,
        module: 'AUTH',
        action: 'PASSWORD_CHANGE',
        entityType: 'User',
        entityId: user.id,
        description: `Failed password change attempt (incorrect current password) for ${user.email}`,
        ipAddress: ctx?.ipAddress,
        userAgent: ctx?.userAgent,
      });
      throw new UnauthorizedException('Current password is incorrect');
    }

    const hashedPassword = await bcrypt.hash(dto.newPassword, 12);
    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        password: hashedPassword,
        tokenVersion: { increment: 1 },
      },
    });

    await this.auditLogsService.record({
      userId: actor.id,
      userName: actor.fullName,
      userEmail: actor.email,
      userRole: actor.roleName,
      module: 'AUTH',
      action: 'PASSWORD_CHANGE',
      entityType: 'User',
      entityId: user.id,
      description: `${user.fullName} changed their account password`,
      ipAddress: ctx?.ipAddress,
      userAgent: ctx?.userAgent,
    });

    return { message: 'Password updated successfully' };
  }

  async requestPasswordRecovery(
    dto: PasswordRecoveryDto,
    ctx?: RequestContext,
  ): Promise<{ message: string }> {
    const user = await this.prisma.user.findFirst({
      where: { email: { equals: dto.email, mode: 'insensitive' } },
      include: { role: true },
    });

    if (user?.isProtected) {
      await this.auditLogsService.record({
        userId: Number(user.id),
        userName: user.fullName,
        userEmail: user.email,
        userRole: user.role.name,
        module: 'SECURITY',
        action: 'PASSWORD_RECOVERY_ATTEMPT',
        entityType: 'User',
        entityId: user.id,
        description: `Password recovery attempted for protected CEO account (${user.email}); public/self-service reset denied`,
        ipAddress: ctx?.ipAddress,
        userAgent: ctx?.userAgent,
      });
    } else {
      await this.auditLogsService.record({
        userId: user ? Number(user.id) : null,
        userName: user?.fullName ?? null,
        userEmail: dto.email,
        userRole: user?.role.name ?? null,
        module: 'AUTH',
        action: 'PASSWORD_RECOVERY_ATTEMPT',
        entityType: 'User',
        entityId: user ? user.id : null,
        description: `Password recovery requested for ${dto.email} (requires administrator assistance)`,
        ipAddress: ctx?.ipAddress,
        userAgent: ctx?.userAgent,
      });
    }

    return {
      message:
        'Password recovery requests are logged and must be handled by an authorized administrator or documented out-of-band recovery procedure.',
    };
  }
}
