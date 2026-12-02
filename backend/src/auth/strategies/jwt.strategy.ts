import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../../prisma/prisma.service';
import { UserStatus } from '../../common/enums/user-status.enum';
import { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { TokenRevocationService } from '../token-revocation.service';
import { AuthorizationService } from '../../authorization/authorization.service';

export interface JwtPayload {
  sub: string;
  email: string;
  roleId: number;
  roleName: string;
  tokenVersion?: number;
  jti: string;
  exp?: number;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    configService: ConfigService,
    private readonly prisma: PrismaService,
    private readonly tokenRevocationService: TokenRevocationService,
    private readonly authorizationService: AuthorizationService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.getOrThrow<string>('JWT_SECRET'),
    });
  }

  async validate(payload: JwtPayload): Promise<AuthenticatedUser> {
    if (this.tokenRevocationService.isRevoked(payload.jti)) {
      throw new UnauthorizedException('Session has been logged out');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: BigInt(payload.sub) },
      include: { role: true },
    });

    if (!user) {
      throw new UnauthorizedException('Account no longer exists');
    }

    if ((payload.tokenVersion ?? 1) !== (user.tokenVersion ?? 1)) {
      throw new UnauthorizedException(
        'Session has been invalidated. Please sign in again.',
      );
    }

    if (user.status === UserStatus.INACTIVE) {
      throw new ForbiddenException(
        'Your account is inactive. Please contact the administrator.',
      );
    }

    if (user.status === UserStatus.SUSPENDED) {
      throw new ForbiddenException(
        'Your account has been suspended. Please contact the administrator.',
      );
    }

    const permissions = await this.authorizationService.getEffectivePermissions(
      user.id,
    );

    return {
      id: Number(user.id),
      fullName: user.fullName,
      email: user.email,
      phone: user.phone ?? null,
      profilePicture: user.profilePicture ?? null,
      roleId: Number(user.roleId),
      roleName: user.role.name,
      status: user.status as UserStatus,
      isProtected: user.isProtected,
      permissions,
    };
  }
}
