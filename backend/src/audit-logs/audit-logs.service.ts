import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditAction, AuditModule, AUDIT_ACTIONS, AUDIT_MODULES } from './audit-logs.constants';
import {
  AuditLogResponseDto,
  AuditLogSummaryDto,
} from './dto/audit-log-response.dto';
import { QueryAuditLogsDto } from './dto/query-audit-logs.dto';

export interface CreateAuditLogInput {
  userId?: number | null;
  userName?: string | null;
  userEmail?: string | null;
  userRole?: string | null;
  module: AuditModule | string;
  action: AuditAction | string;
  entityType?: string | null;
  entityId?: string | number | bigint | null;
  description: string;
  oldValues?: Record<string, unknown> | null;
  newValues?: Record<string, unknown> | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}

export interface PaginatedAuditLogsResponse {
  data: AuditLogSummaryDto[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

const SENSITIVE_KEY_PATTERN =
  /password|token|secret|hash|jwt|authorization|cookie|credential/i;

function sanitizeJsonValue(value: unknown): unknown {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value === 'bigint') {
    return value.toString();
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeJsonValue(item));
  }
  if (typeof value === 'object') {
    const clean: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        continue;
      }
      if (val !== undefined) {
        clean[key] = sanitizeJsonValue(val);
      }
    }
    return clean;
  }
  return value;
}

function parseDhakaDateBound(dateStr: string, endOfDay: boolean): Date {
  // If YYYY-MM-DD, interpret in Asia/Dhaka (+06:00)
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const timeSuffix = endOfDay ? 'T23:59:59.999+06:00' : 'T00:00:00.000+06:00';
    return new Date(`${dateStr}${timeSuffix}`);
  }
  return new Date(dateStr);
}

@Injectable()
export class AuditLogsService {
  private readonly logger = new Logger(AuditLogsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async record(input: CreateAuditLogInput): Promise<void> {
    try {
      const sanitizedOld = input.oldValues
        ? (sanitizeJsonValue(input.oldValues) as Prisma.InputJsonValue)
        : undefined;
      const sanitizedNew = input.newValues
        ? (sanitizeJsonValue(input.newValues) as Prisma.InputJsonValue)
        : undefined;

      await this.prisma.auditLog.create({
        data: {
          userId:
            input.userId !== undefined && input.userId !== null
              ? BigInt(input.userId)
              : null,
          userName: input.userName ? input.userName.slice(0, 100) : null,
          userEmail: input.userEmail
            ? input.userEmail.trim().toLowerCase().slice(0, 150)
            : null,
          userRole: input.userRole ? input.userRole.slice(0, 100) : null,
          module: input.module.toUpperCase().slice(0, 50),
          action: input.action.toUpperCase().slice(0, 50),
          entityType: input.entityType ? input.entityType.slice(0, 50) : null,
          entityId:
            input.entityId !== undefined && input.entityId !== null
              ? String(input.entityId).slice(0, 100)
              : null,
          description: input.description,
          ...(sanitizedOld !== undefined ? { oldValues: sanitizedOld } : {}),
          ...(sanitizedNew !== undefined ? { newValues: sanitizedNew } : {}),
          ipAddress: input.ipAddress ? input.ipAddress.slice(0, 64) : null,
          userAgent: input.userAgent ? input.userAgent.slice(0, 500) : null,
        },
      });
    } catch (error) {
      // Never interrupt normal operations if audit logging fails
      this.logger.error(
        `Failed to record audit log (${input.module}:${input.action})`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  async findAll(query: QueryAuditLogsDto): Promise<PaginatedAuditLogsResponse> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 15;
    const skip = (page - 1) * limit;

    const where: Prisma.AuditLogWhereInput = {};

    if (query.search) {
      where.OR = [
        { userName: { contains: query.search, mode: 'insensitive' } },
        { userEmail: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    if (query.module) {
      where.module = query.module;
    }

    if (query.action) {
      where.action = query.action;
    }

    if (query.role) {
      where.userRole = { equals: query.role, mode: 'insensitive' };
    }

    if (query.startDate || query.endDate) {
      where.createdAt = {};
      if (query.startDate) {
        where.createdAt.gte = parseDhakaDateBound(query.startDate, false);
      }
      if (query.endDate) {
        where.createdAt.lte = parseDhakaDateBound(query.endDate, true);
      }
    }

    const [logs, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip,
        take: limit,
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return {
      data: logs.map((log) => AuditLogSummaryDto.fromEntity(log)),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async findOne(id: number): Promise<AuditLogResponseDto> {
    const log = await this.prisma.auditLog.findUnique({
      where: { id: BigInt(id) },
    });

    if (!log) {
      throw new NotFoundException(`Audit log entry #${id} not found`);
    }

    return AuditLogResponseDto.fromEntity(log);
  }

  async getFilterOptions(): Promise<{
    modules: readonly string[];
    actions: readonly string[];
    roles: string[];
  }> {
    const [distinctRoles, systemRoles] = await Promise.all([
      this.prisma.auditLog.findMany({
        where: { userRole: { not: null } },
        distinct: ['userRole'],
        select: { userRole: true },
        orderBy: { userRole: 'asc' },
      }),
      this.prisma.role.findMany({
        select: { name: true },
        orderBy: { id: 'asc' },
      }),
    ]);

    const roleSet = new Set<string>();
    for (const r of systemRoles) roleSet.add(r.name);
    for (const r of distinctRoles) {
      if (r.userRole) roleSet.add(r.userRole);
    }

    return {
      modules: AUDIT_MODULES,
      actions: AUDIT_ACTIONS,
      roles: Array.from(roleSet),
    };
  }
}
