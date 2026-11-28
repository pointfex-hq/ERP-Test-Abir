import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthorizationService } from '../../authorization/authorization.service';
import { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { PERMISSIONS } from '../../common/enums/permission.enum';
import { RequestContext } from '../../common/utils/request-context.util';
import { clamp0To100, round2 } from '../performance.constants';
import {
  CreateDisciplinaryActionDto,
  QueryPerformanceDto,
} from '../dto/performance-requests.dto';
import { WeeklyKpiService } from './weekly-kpi.service';

@Injectable()
export class DisciplinaryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authorizationService: AuthorizationService,
    private readonly weeklyKpiService: WeeklyKpiService,
  ) {}

  async issueDeduction(
    dto: CreateDisciplinaryActionDto,
    actor: AuthenticatedUser,
    reqCtx?: RequestContext,
  ) {
    const effectiveSlugs = new Set(
      await this.authorizationService.getEffectivePermissions(actor.id),
    );
    const roleUpper = actor.roleName.trim().toUpperCase();
    const isAuthorizedRole =
      Boolean(actor.isProtected) || roleUpper === 'CEO' || roleUpper === 'CHRO';
    const hasPerm =
      Boolean(actor.isProtected) ||
      effectiveSlugs.has(PERMISSIONS.PERFORMANCE_MANAGE_DISCIPLINARY_ACTIONS);

    if (!hasPerm || !isAuthorizedRole) {
      throw new ForbiddenException(
        'Only CEO or CHRO with disciplinary authority may issue KPI deductions',
      );
    }

    const userId = BigInt(dto.userId);
    const periodId = BigInt(dto.evaluationPeriodId);
    const actorId = BigInt(actor.id);

    const [employee, period] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, fullName: true, role: { select: { name: true } } },
      }),
      this.prisma.evaluationPeriod.findUnique({ where: { id: periodId } }),
    ]);

    if (!employee) {
      throw new NotFoundException(`Employee #${dto.userId} not found`);
    }
    if (!period) {
      throw new NotFoundException(
        `Evaluation period #${dto.evaluationPeriodId} not found`,
      );
    }

    const created = await this.prisma.$transaction(async (tx) => {
      // Ensure KPI snapshot exists and is up to date before deducting
      const weeklyKpi =
        await this.weeklyKpiService.recalculateEmployeeAndSquadKpiInTx(
          tx,
          userId,
          periodId,
        );

      if (
        !weeklyKpi ||
        weeklyKpi.status !== 'AVAILABLE' ||
        weeklyKpi.finalKpi === null ||
        weeklyKpi.preDeductionKpi === null
      ) {
        throw new BadRequestException(
          `Cannot issue disciplinary deduction for ${employee.fullName} in "${period.label}" because weekly KPI status is ${weeklyKpi?.status ?? 'N_A'}`,
        );
      }

      const previousKpi = weeklyKpi.finalKpi;
      const newDeductionTotal = round2(
        weeklyKpi.deductionTotal + dto.deductionPoints,
      );
      const updatedKpi = clamp0To100(
        round2(weeklyKpi.preDeductionKpi - newDeductionTotal),
      );

      const action = await tx.disciplinaryAction.create({
        data: {
          userId,
          evaluationPeriodId: periodId,
          deductionPoints: dto.deductionPoints,
          reason: dto.reason,
          authorizedById: actorId,
          previousKpi,
          updatedKpi,
        },
      });

      await tx.employeeWeeklyKpi.update({
        where: { id: weeklyKpi.id },
        data: {
          deductionTotal: newDeductionTotal,
          finalKpi: updatedKpi,
          calculatedAt: new Date(),
        },
      });

      await tx.kpiHistoryEntry.create({
        data: {
          userId,
          evaluationPeriodId: periodId,
          eventType: 'DISCIPLINARY_DEDUCTION',
          previousScore: previousKpi,
          updatedScore: updatedKpi,
          scoreDelta: round2(updatedKpi - previousKpi),
          reason: dto.reason,
          authorizedById: actorId,
        },
      });

      await tx.auditLog.create({
        data: {
          userId: actorId,
          userName: actor.fullName,
          userEmail: actor.email,
          userRole: actor.roleName,
          module: 'PERFORMANCE',
          action: 'DISCIPLINARY_DEDUCTION_ISSUED',
          entityType: 'DisciplinaryAction',
          entityId: String(action.id),
          description: `Issued -${dto.deductionPoints} percentage-point KPI deduction to ${employee.fullName} for ${period.label} (${previousKpi} -> ${updatedKpi}): ${dto.reason}`,
          oldValues: { finalKpi: previousKpi, deductionTotal: weeklyKpi.deductionTotal },
          newValues: {
            finalKpi: updatedKpi,
            deductionPoints: dto.deductionPoints,
            deductionTotal: newDeductionTotal,
            reason: dto.reason,
          },
          ipAddress: reqCtx?.ipAddress ?? null,
          userAgent: reqCtx?.userAgent ?? null,
        },
      });

      return action;
    });

    return {
      id: Number(created.id),
      userId: Number(created.userId),
      evaluationPeriodId: Number(created.evaluationPeriodId),
      deductionPoints: created.deductionPoints,
      reason: created.reason,
      previousKpi: created.previousKpi,
      updatedKpi: created.updatedKpi,
      createdAt: created.createdAt,
    };
  }

  async listDisciplinaryActions(
    query: QueryPerformanceDto,
    actor: AuthenticatedUser,
  ) {
    const effectiveSlugs = new Set(
      await this.authorizationService.getEffectivePermissions(actor.id),
    );
    const canViewAll =
      Boolean(actor.isProtected) ||
      effectiveSlugs.has(PERMISSIONS.PERFORMANCE_VIEW_ALL) ||
      effectiveSlugs.has(PERMISSIONS.PERFORMANCE_MANAGE_DISCIPLINARY_ACTIONS);

    const targetUserId = canViewAll && query.userId ? query.userId : actor.id;
    if (!canViewAll && query.userId && query.userId !== actor.id) {
      throw new ForbiddenException(
        'You can only view your own disciplinary KPI records',
      );
    }

    const actions = await this.prisma.disciplinaryAction.findMany({
      where: {
        ...(canViewAll && !query.userId
          ? {}
          : { userId: BigInt(targetUserId) }),
        ...(query.evaluationPeriodId
          ? { evaluationPeriodId: BigInt(query.evaluationPeriodId) }
          : {}),
      },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            role: { select: { name: true } },
          },
        },
        evaluationPeriod: true,
        authorizedBy: {
          select: {
            id: true,
            fullName: true,
            role: { select: { name: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return actions.map((a) => ({
      id: Number(a.id),
      user: {
        id: Number(a.user.id),
        fullName: a.user.fullName,
        roleName: a.user.role.name,
      },
      evaluationPeriod: {
        id: Number(a.evaluationPeriod.id),
        periodKey: a.evaluationPeriod.periodKey,
        label: a.evaluationPeriod.label,
      },
      deductionPoints: a.deductionPoints,
      reason: a.reason,
      previousKpi: a.previousKpi,
      updatedKpi: a.updatedKpi,
      authorizedBy: a.authorizedBy
        ? {
            id: Number(a.authorizedBy.id),
            fullName: a.authorizedBy.fullName,
            roleName: a.authorizedBy.role.name,
          }
        : null,
      createdAt: a.createdAt,
    }));
  }
}
