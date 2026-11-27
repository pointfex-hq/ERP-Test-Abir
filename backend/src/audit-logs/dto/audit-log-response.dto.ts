import { AuditLog } from '@prisma/client';

export class AuditLogResponseDto {
  id!: number;
  userId!: number | null;
  userName!: string | null;
  userEmail!: string | null;
  userRole!: string | null;
  module!: string;
  action!: string;
  entityType!: string | null;
  entityId!: string | null;
  description!: string;
  oldValues!: unknown;
  newValues!: unknown;
  ipAddress!: string | null;
  userAgent!: string | null;
  createdAt!: Date;

  static fromEntity(log: AuditLog): AuditLogResponseDto {
    return {
      id: Number(log.id),
      userId: log.userId !== null ? Number(log.userId) : null,
      userName: log.userName ?? null,
      userEmail: log.userEmail ?? null,
      userRole: log.userRole ?? null,
      module: log.module,
      action: log.action,
      entityType: log.entityType ?? null,
      entityId: log.entityId ?? null,
      description: log.description,
      oldValues: log.oldValues ?? null,
      newValues: log.newValues ?? null,
      ipAddress: log.ipAddress ?? null,
      userAgent: log.userAgent ?? null,
      createdAt: log.createdAt,
    };
  }
}

export class AuditLogSummaryDto {
  id!: number;
  userId!: number | null;
  userName!: string | null;
  userEmail!: string | null;
  userRole!: string | null;
  module!: string;
  action!: string;
  entityType!: string | null;
  entityId!: string | null;
  description!: string;
  createdAt!: Date;

  static fromEntity(log: AuditLog): AuditLogSummaryDto {
    return {
      id: Number(log.id),
      userId: log.userId !== null ? Number(log.userId) : null,
      userName: log.userName ?? null,
      userEmail: log.userEmail ?? null,
      userRole: log.userRole ?? null,
      module: log.module,
      action: log.action,
      entityType: log.entityType ?? null,
      entityId: log.entityId ?? null,
      description: log.description,
      createdAt: log.createdAt,
    };
  }
}
