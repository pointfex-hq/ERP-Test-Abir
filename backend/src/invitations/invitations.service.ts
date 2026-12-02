import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EmployeeInvitation } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { createHash, randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { EmailService } from '../auth/email.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import { UserStatus } from '../common/enums/user-status.enum';
import { RequestContext } from '../common/utils/request-context.util';
import { getEnvConfig } from '../config/env.config';
import { AcceptInvitationDto } from './dto/accept-invitation.dto';

export type InvitationStatus =
  | 'NEVER_INVITED'
  | 'PENDING'
  | 'ACCEPTED'
  | 'EXPIRED'
  | 'REVOKED';

export interface InvitationSummary {
  invitationStatus: InvitationStatus;
  invitationSentAt: Date | null;
  invitationExpiresAt: Date | null;
  invitationAcceptedAt: Date | null;
  invitationRevokedAt: Date | null;
}

export interface InvitationValidationResponse {
  valid: boolean;
  employee: {
    fullName: string;
    email: string;
    studentId: string | null;
    roleName: string;
  };
  expiresAt: Date;
}

const ADMIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_ADMIN_INVITES_PER_WINDOW = 25;
const MAX_PUBLIC_VERIFY_PER_IP = 30;

export function summarizeEmployeeInvitation(
  invitation?: EmployeeInvitation | null,
): InvitationSummary {
  if (!invitation) {
    return {
      invitationStatus: 'NEVER_INVITED',
      invitationSentAt: null,
      invitationExpiresAt: null,
      invitationAcceptedAt: null,
      invitationRevokedAt: null,
    };
  }

  let status: InvitationStatus;
  if (invitation.acceptedAt) {
    status = 'ACCEPTED';
  } else if (invitation.revokedAt) {
    status = 'REVOKED';
  } else if (invitation.expiresAt <= new Date()) {
    status = 'EXPIRED';
  } else {
    status = 'PENDING';
  }

  return {
    invitationStatus: status,
    invitationSentAt: invitation.createdAt,
    invitationExpiresAt: invitation.expiresAt,
    invitationAcceptedAt: invitation.acceptedAt ?? null,
    invitationRevokedAt: invitation.revokedAt ?? null,
  };
}

@Injectable()
export class InvitationsService {
  private readonly adminRateBuckets = new Map<string, number[]>();
  private readonly publicRateBuckets = new Map<string, number[]>();
  private readonly targetCooldowns = new Map<number, number>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly emailService: EmailService,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  private hashToken(rawToken: string): string {
    return createHash('sha256').update(rawToken.trim()).digest('hex');
  }

  private enforceWindow(
    bucket: Map<string, number[]>,
    key: string,
    maxHits: number,
    message: string,
  ): void {
    const now = Date.now();
    const cutoff = now - ADMIN_WINDOW_MS;
    const recent = (bucket.get(key) ?? []).filter((ts) => ts > cutoff);
    if (recent.length >= maxHits) {
      bucket.set(key, recent);
      throw new HttpException(message, HttpStatus.TOO_MANY_REQUESTS);
    }
    recent.push(now);
    bucket.set(key, recent);
  }

  async sendOrResendInvitation(
    targetUserId: number,
    actor: AuthenticatedUser,
    isResend: boolean,
    ctx?: RequestContext,
  ): Promise<InvitationSummary> {
    const env = getEnvConfig();
    this.enforceWindow(
      this.adminRateBuckets,
      `actor:${actor.id}`,
      MAX_ADMIN_INVITES_PER_WINDOW,
      'Too many invitation requests sent recently. Please wait a few minutes.',
    );

    const nowMs = Date.now();
    const cooldownMs = env.invitationResendCooldownSeconds * 1000;

    const user = await this.prisma.user.findUnique({
      where: { id: BigInt(targetUserId) },
      include: { role: true },
    });

    if (!user) {
      throw new NotFoundException(`Employee with ID ${targetUserId} not found`);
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
        description: `Blocked invitation attempt for protected CEO account (${user.email})`,
        ipAddress: ctx?.ipAddress,
        userAgent: ctx?.userAgent,
      });
      throw new ForbiddenException(
        'Invitations cannot be sent for the protected CEO account.',
      );
    }

    if (user.status !== UserStatus.ACTIVE) {
      throw new ForbiddenException(
        `Cannot send invitation to ${user.status.toLowerCase()} employee account.`,
      );
    }

    const latestInvitation = await this.prisma.employeeInvitation.findFirst({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
    });

    if (latestInvitation?.acceptedAt) {
      throw new ConflictException(
        'This employee has already accepted their invitation.',
      );
    }

    const lastSentMs = this.targetCooldowns.get(targetUserId);
    if (lastSentMs && nowMs - lastSentMs < cooldownMs) {
      const waitSeconds = Math.ceil((cooldownMs - (nowMs - lastSentMs)) / 1000);
      throw new HttpException(
        `Please wait ${waitSeconds}s before sending another invitation to this employee.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    if (
      latestInvitation &&
      !latestInvitation.revokedAt &&
      nowMs - latestInvitation.createdAt.getTime() < cooldownMs
    ) {
      const waitSeconds = Math.ceil(
        (cooldownMs - (nowMs - latestInvitation.createdAt.getTime())) / 1000,
      );
      throw new HttpException(
        `Please wait ${waitSeconds}s before sending another invitation to this employee.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const rawToken = randomBytes(32).toString('hex');
    const tokenHash = this.hashToken(rawToken);
    const now = new Date();
    const expiresAt = new Date(
      nowMs + env.invitationExpiryHours * 60 * 60 * 1000,
    );
    const invitationUrl = `${env.frontendUrl}/accept-invitation?token=${encodeURIComponent(rawToken)}`;

    // Send email before recording invitation so failed delivery never creates a pending invite.
    await this.emailService.sendEmployeeInvitation({
      to: user.email,
      recipientName: user.fullName,
      invitationUrl,
      expiresInHours: env.invitationExpiryHours,
    });

    this.targetCooldowns.set(targetUserId, nowMs);

    const created = await this.prisma.$transaction(async (tx) => {
      await tx.employeeInvitation.updateMany({
        where: {
          userId: user.id,
          acceptedAt: null,
          revokedAt: null,
        },
        data: { revokedAt: now },
      });

      return tx.employeeInvitation.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt,
          invitedById: BigInt(actor.id),
        },
      });
    });

    await this.auditLogsService.record({
      userId: actor.id,
      userName: actor.fullName,
      userEmail: actor.email,
      userRole: actor.roleName,
      module: 'INVITATIONS',
      action: isResend ? 'INVITATION_RESENT' : 'INVITATION_SENT',
      entityType: 'EmployeeInvitation',
      entityId: created.id,
      description: `${isResend ? 'Resent' : 'Sent'} ERP invitation to ${user.fullName} (${user.email})`,
      newValues: {
        recipientId: Number(user.id),
        recipientEmail: user.email,
        expiresAt: created.expiresAt.toISOString(),
      },
      ipAddress: ctx?.ipAddress,
      userAgent: ctx?.userAgent,
    });

    return summarizeEmployeeInvitation(created);
  }

  async revokeInvitation(
    targetUserId: number,
    actor: AuthenticatedUser,
    ctx?: RequestContext,
  ): Promise<InvitationSummary> {
    const user = await this.prisma.user.findUnique({
      where: { id: BigInt(targetUserId) },
    });

    if (!user) {
      throw new NotFoundException(`Employee with ID ${targetUserId} not found`);
    }

    if (user.isProtected) {
      throw new ForbiddenException(
        'Protected CEO account does not have invitations to revoke.',
      );
    }

    const latest = await this.prisma.employeeInvitation.findFirst({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
    });

    if (!latest || latest.acceptedAt || latest.revokedAt) {
      throw new BadRequestException(
        'No pending invitation exists for this employee.',
      );
    }

    const now = new Date();
    await this.prisma.employeeInvitation.updateMany({
      where: {
        userId: user.id,
        acceptedAt: null,
        revokedAt: null,
      },
      data: { revokedAt: now },
    });

    const updated = await this.prisma.employeeInvitation.findUnique({
      where: { id: latest.id },
    });

    await this.auditLogsService.record({
      userId: actor.id,
      userName: actor.fullName,
      userEmail: actor.email,
      userRole: actor.roleName,
      module: 'INVITATIONS',
      action: 'INVITATION_REVOKED',
      entityType: 'EmployeeInvitation',
      entityId: latest.id,
      description: `Revoked pending ERP invitation for ${user.fullName} (${user.email})`,
      ipAddress: ctx?.ipAddress,
      userAgent: ctx?.userAgent,
    });

    return summarizeEmployeeInvitation(updated);
  }

  private async loadValidInvitationForToken(rawToken: string) {
    if (!rawToken || rawToken.trim().length < 16) {
      throw new BadRequestException('Invalid invitation token.');
    }

    const tokenHash = this.hashToken(rawToken);
    const invitation = await this.prisma.employeeInvitation.findUnique({
      where: { tokenHash },
      include: {
        user: {
          include: { role: true },
        },
      },
    });

    if (!invitation) {
      throw new BadRequestException('Invitation link is invalid.');
    }

    if (invitation.revokedAt) {
      throw new BadRequestException('This invitation has been revoked.');
    }

    if (invitation.acceptedAt) {
      throw new BadRequestException(
        'This invitation has already been accepted.',
      );
    }

    if (invitation.expiresAt <= new Date()) {
      throw new BadRequestException(
        'This invitation link has expired. Please ask your administrator to resend an invitation.',
      );
    }

    if (invitation.user.isProtected) {
      throw new ForbiddenException(
        'Protected CEO account cannot use invitation acceptance.',
      );
    }

    if (invitation.user.status !== UserStatus.ACTIVE) {
      throw new ForbiddenException(
        'Your ERP account is not active. Please contact your administrator.',
      );
    }

    return invitation;
  }

  async validateInvitationToken(
    rawToken: string,
    ctx?: RequestContext,
  ): Promise<InvitationValidationResponse> {
    this.enforceWindow(
      this.publicRateBuckets,
      `verify:${(ctx?.ipAddress || 'unknown').toLowerCase()}`,
      MAX_PUBLIC_VERIFY_PER_IP,
      'Too many invitation validation attempts. Please try again later.',
    );

    const invitation = await this.loadValidInvitationForToken(rawToken);
    return {
      valid: true,
      employee: {
        fullName: invitation.user.fullName,
        email: invitation.user.email,
        studentId: invitation.user.studentId ?? null,
        roleName: invitation.user.role.name,
      },
      expiresAt: invitation.expiresAt,
    };
  }

  async acceptInvitation(
    dto: AcceptInvitationDto,
    ctx?: RequestContext,
  ): Promise<{ message: string }> {
    this.enforceWindow(
      this.publicRateBuckets,
      `accept:${(ctx?.ipAddress || 'unknown').toLowerCase()}`,
      MAX_PUBLIC_VERIFY_PER_IP,
      'Too many invitation acceptance attempts. Please try again later.',
    );

    const invitation = await this.loadValidInvitationForToken(dto.token);
    const hashedPassword = await bcrypt.hash(dto.newPassword, 12);
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      const consumed = await tx.employeeInvitation.updateMany({
        where: {
          id: invitation.id,
          acceptedAt: null,
          revokedAt: null,
          expiresAt: { gt: now },
        },
        data: { acceptedAt: now },
      });

      if (consumed.count !== 1) {
        throw new BadRequestException(
          'This invitation is no longer valid or has already been used.',
        );
      }

      await tx.user.update({
        where: { id: invitation.user.id },
        data: {
          password: hashedPassword,
          tokenVersion: { increment: 1 },
        },
      });
    });

    await this.auditLogsService.record({
      userId: Number(invitation.user.id),
      userName: invitation.user.fullName,
      userEmail: invitation.user.email,
      userRole: invitation.user.role.name,
      module: 'INVITATIONS',
      action: 'INVITATION_ACCEPTED',
      entityType: 'EmployeeInvitation',
      entityId: invitation.id,
      description: `${invitation.user.fullName} accepted their invitation and activated ERP password`,
      ipAddress: ctx?.ipAddress,
      userAgent: ctx?.userAgent,
    });

    return {
      message:
        'Your ERP password has been set successfully. You can now sign in with your Student ID or Google account.',
    };
  }
}
