import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { PasswordRecoveryDto } from './dto/password-recovery.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { UserStatus } from '../common/enums/user-status.enum';
import { UserResponseDto } from '../users/dto/user-response.dto';
import { TokenRevocationService } from './token-revocation.service';
import { JwtPayload } from './strategies/jwt.strategy';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { AuthorizationService } from '../authorization/authorization.service';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import { RequestContext } from '../common/utils/request-context.util';

export interface LoginResponse {
  accessToken: string;
  user: UserResponseDto;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly tokenRevocationService: TokenRevocationService,
    private readonly auditLogsService: AuditLogsService,
    private readonly authorizationService: AuthorizationService,
  ) {}

  async login(dto: LoginDto, ctx?: RequestContext): Promise<LoginResponse> {
    const user = await this.prisma.user.findFirst({
      where: { email: { equals: dto.email, mode: 'insensitive' } },
      include: { role: true },
    });

    if (!user) {
      await this.auditLogsService.record({
        userEmail: dto.email,
        module: 'AUTH',
        action: 'LOGIN_FAILED',
        entityType: 'User',
        description: `Failed login attempt for unknown email ${dto.email}`,
        ipAddress: ctx?.ipAddress,
        userAgent: ctx?.userAgent,
      });
      throw new UnauthorizedException('Invalid email or password');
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
        description: `Failed login attempt (invalid password) for ${user.email}`,
        ipAddress: ctx?.ipAddress,
        userAgent: ctx?.userAgent,
      });
      throw new UnauthorizedException('Invalid email or password');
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
        description: `Blocked login attempt for inactive account ${user.email}`,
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
        description: `Blocked login attempt for suspended account ${user.email}`,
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
      description: `${user.fullName} signed in`,
      ipAddress: ctx?.ipAddress,
      userAgent: ctx?.userAgent,
    });

    return {
      accessToken,
      user: UserResponseDto.fromEntity(user, permissions),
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
      data: { password: hashedPassword },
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
