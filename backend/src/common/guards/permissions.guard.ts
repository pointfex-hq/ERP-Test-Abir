import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import {
  ANY_PERMISSIONS_KEY,
  PERMISSIONS_KEY,
} from '../decorators/permissions.decorator';
import { AuthenticatedUser } from '../decorators/current-user.decorator';
import { AuthorizationService } from '../../authorization/authorization.service';
import { AuditLogsService } from '../../audit-logs/audit-logs.service';
import { extractRequestContext } from '../utils/request-context.util';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly authorizationService: AuthorizationService,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredPermissions = this.reflector.getAllAndOverride<string[]>(
      PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );
    const anyPermissions = this.reflector.getAllAndOverride<string[]>(
      ANY_PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (
      (!requiredPermissions || requiredPermissions.length === 0) &&
      (!anyPermissions || anyPermissions.length === 0)
    ) {
      return true;
    }

    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthenticatedUser }>();
    const user = request.user;

    if (!user || !user.id) {
      const ctx = extractRequestContext(request);
      void this.auditLogsService.record({
        module: 'SECURITY',
        action: 'UNAUTHORIZED_ACCESS',
        description: `Rejected unauthenticated access to ${request.method} ${request.originalUrl}`,
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
      });
      throw new ForbiddenException('Access denied: missing user context');
    }

    let allowed = true;
    if (requiredPermissions && requiredPermissions.length > 0) {
      allowed = await this.authorizationService.hasAllPermissions(
        user.id,
        requiredPermissions,
      );
    } else if (anyPermissions && anyPermissions.length > 0) {
      const effective = await this.authorizationService.getEffectivePermissions(
        user.id,
      );
      const effectiveSet = new Set(effective);
      allowed = anyPermissions.some((perm) => effectiveSet.has(perm));
    }

    if (!allowed) {
      const ctx = extractRequestContext(request);
      const missingLabel =
        requiredPermissions && requiredPermissions.length > 0
          ? requiredPermissions.join(', ')
          : `any of: ${anyPermissions?.join(', ') ?? ''}`;
      void this.auditLogsService.record({
        userId: user.id,
        userName: user.fullName,
        userEmail: user.email,
        userRole: user.roleName,
        module: 'SECURITY',
        action: 'UNAUTHORIZED_ACCESS',
        description: `Rejected unauthorized ${request.method} ${request.originalUrl} (missing permissions: ${missingLabel})`,
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
      });
      throw new ForbiddenException(
        'You do not have permission to perform this action',
      );
    }

    return true;
  }
}
