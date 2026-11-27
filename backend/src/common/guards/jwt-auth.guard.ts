import {
  ExecutionContext,
  Injectable,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Request } from 'express';
import { AuditLogsService } from '../../audit-logs/audit-logs.service';
import { extractRequestContext } from '../utils/request-context.util';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(
    @Optional() private readonly auditLogsService?: AuditLogsService,
  ) {
    super();
  }

  handleRequest<TUser = unknown>(
    err: unknown,
    user: TUser,
    info: unknown,
    context?: ExecutionContext,
  ): TUser {
    if (err) {
      if (context && this.auditLogsService) {
        const request = context.switchToHttp().getRequest<Request>();
        const ctx = extractRequestContext(request);
        const msg = err instanceof Error ? err.message : 'Unauthorized';
        void this.auditLogsService.record({
          module: 'SECURITY',
          action: 'UNAUTHORIZED_ACCESS',
          description: `Rejected access to ${request.method} ${request.originalUrl}: ${msg}`,
          ipAddress: ctx.ipAddress,
          userAgent: ctx.userAgent,
        });
      }
      throw err;
    }

    if (!user) {
      const message =
        info && typeof info === 'object' && 'message' in info
          ? String((info as { message: string }).message)
          : 'Authentication required';

      if (context && this.auditLogsService) {
        const request = context.switchToHttp().getRequest<Request>();
        const ctx = extractRequestContext(request);
        void this.auditLogsService.record({
          module: 'SECURITY',
          action: 'UNAUTHORIZED_ACCESS',
          description: `Unauthenticated request rejected on ${request.method} ${request.originalUrl}: ${message}`,
          ipAddress: ctx.ipAddress,
          userAgent: ctx.userAgent,
        });
      }

      throw new UnauthorizedException(message);
    }

    return user;
  }
}
