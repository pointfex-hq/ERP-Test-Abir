import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogsService } from '../../audit-logs/audit-logs.service';
import { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { RequestContext } from '../../common/utils/request-context.util';
import { roundBdt } from '../finance.constants';
import {
  UpdateFinanceSettingsDto,
  UpsertSalaryOverrideDto,
} from '../dto/finance-requests.dto';

export const DEFAULT_ROLE_WEEKLY_SALARIES: Record<string, number> = {
  CEO: 6000,
  CTO: 5000,
  CFO: 5000,
  CHRO: 5000,
  CPO: 5000,
  'Project Manager': 3500,
  'Assistant Project Manager': 3000,
  Developer: 2500,
};

export interface ResolvedCompensationPolicy {
  roleName: string;
  baseSalary: number;
  isOverride: boolean;
  kpiBonusThreshold: number;
  kpiBonusRatePerPoint: number;
  maxBonusPercent: number | null;
  maxBonusAmount: number | null;
  kpiPenaltyThreshold: number;
  kpiPenaltyRatePerPoint: number;
  maxPenaltyPercent: number | null;
  maxPenaltyAmount: number | null;
}

@Injectable()
export class FinanceSettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  async ensureInitialized() {
    let settings = await this.prisma.financeSettings.findFirst();
    if (!settings) {
      settings = await this.prisma.financeSettings.create({ data: {} });
    }

    const roles = await this.prisma.role.findMany({
      orderBy: { id: 'asc' },
      include: { roleCompensationRule: true },
    });

    for (const r of roles) {
      if (!r.roleCompensationRule) {
        const defaultSalary =
          DEFAULT_ROLE_WEEKLY_SALARIES[r.name] ??
          settings.defaultWeeklyBaseSalary;
        await this.prisma.roleCompensationRule.create({
          data: {
            roleId: r.id,
            weeklyBaseSalary: defaultSalary,
          },
        });
      }
    }

    return settings;
  }

  async getSettings() {
    const settings = await this.ensureInitialized();
    const [roles, overrides] = await Promise.all([
      this.prisma.role.findMany({
        orderBy: { id: 'asc' },
        include: { roleCompensationRule: true },
      }),
      this.prisma.employeeSalaryOverride.findMany({
        orderBy: { updatedAt: 'desc' },
        include: {
          user: {
            select: {
              id: true,
              fullName: true,
              email: true,
              profilePicture: true,
              role: { select: { name: true } },
            },
          },
          updatedBy: { select: { id: true, fullName: true } },
        },
      }),
    ]);

    return {
      settings: {
        id: Number(settings.id),
        defaultWeeklyBaseSalary: roundBdt(settings.defaultWeeklyBaseSalary),
        kpiBonusThreshold: settings.kpiBonusThreshold,
        kpiBonusRatePerPoint: settings.kpiBonusRatePerPoint,
        maxBonusPercent: settings.maxBonusPercent,
        maxBonusAmount: settings.maxBonusAmount,
        kpiPenaltyThreshold: settings.kpiPenaltyThreshold,
        kpiPenaltyRatePerPoint: settings.kpiPenaltyRatePerPoint,
        maxPenaltyPercent: settings.maxPenaltyPercent,
        maxPenaltyAmount: settings.maxPenaltyAmount,
        paymentFrequency: settings.paymentFrequency,
        requireCeoApprovalForMajorChanges:
          settings.requireCeoApprovalForMajorChanges,
        requireCeoApprovalForCLevelSalaries:
          settings.requireCeoApprovalForCLevelSalaries,
        requireApprovalForManualAdjustments:
          settings.requireApprovalForManualAdjustments,
        requireApprovalForKpiPenalties: settings.requireApprovalForKpiPenalties,
        updatedAt: settings.updatedAt,
      },
      roleRules: roles.map((r) => {
        const rule = r.roleCompensationRule;
        const hasCustomRule = Boolean(
          rule &&
            (rule.kpiBonusThreshold !== null ||
              rule.kpiBonusRatePerPoint !== null ||
              rule.maxBonusPercent !== null ||
              rule.maxBonusAmount !== null ||
              rule.kpiPenaltyThreshold !== null ||
              rule.kpiPenaltyRatePerPoint !== null ||
              rule.maxPenaltyPercent !== null ||
              rule.maxPenaltyAmount !== null),
        );
        return {
          roleId: Number(r.id),
          roleName: r.name,
          weeklyBaseSalary: roundBdt(
            rule?.weeklyBaseSalary ??
              DEFAULT_ROLE_WEEKLY_SALARIES[r.name] ??
              settings.defaultWeeklyBaseSalary,
          ),
          kpiBonusThreshold: rule?.kpiBonusThreshold ?? null,
          kpiBonusRatePerPoint: rule?.kpiBonusRatePerPoint ?? null,
          maxBonusPercent: rule?.maxBonusPercent ?? null,
          maxBonusAmount: rule?.maxBonusAmount ?? null,
          kpiPenaltyThreshold: rule?.kpiPenaltyThreshold ?? null,
          kpiPenaltyRatePerPoint: rule?.kpiPenaltyRatePerPoint ?? null,
          maxPenaltyPercent: rule?.maxPenaltyPercent ?? null,
          maxPenaltyAmount: rule?.maxPenaltyAmount ?? null,
          hasCustomRule,
        };
      }),
      salaryOverrides: overrides.map((ov) => ({
        id: Number(ov.id),
        userId: Number(ov.userId),
        user: {
          id: Number(ov.user.id),
          fullName: ov.user.fullName,
          email: ov.user.email,
          profilePicture: ov.user.profilePicture,
          roleName: ov.user.role.name,
        },
        weeklyBaseSalary: roundBdt(ov.weeklyBaseSalary),
        reason: ov.reason,
        status: ov.status,
        updatedBy: ov.updatedBy
          ? { id: Number(ov.updatedBy.id), fullName: ov.updatedBy.fullName }
          : null,
        updatedAt: ov.updatedAt,
      })),
    };
  }

  async updateSettings(
    dto: UpdateFinanceSettingsDto,
    actor: AuthenticatedUser,
    reqCtx?: RequestContext,
  ) {
    if (dto.kpiPenaltyThreshold > dto.kpiBonusThreshold) {
      throw new BadRequestException(
        'KPI penalty threshold cannot be greater than KPI bonus threshold',
      );
    }

    const existing = await this.ensureInitialized();

    await this.prisma.$transaction(async (tx) => {
      await tx.financeSettings.update({
        where: { id: existing.id },
        data: {
          defaultWeeklyBaseSalary: roundBdt(dto.defaultWeeklyBaseSalary),
          kpiBonusThreshold: dto.kpiBonusThreshold,
          kpiBonusRatePerPoint: dto.kpiBonusRatePerPoint,
          maxBonusPercent: dto.maxBonusPercent ?? null,
          maxBonusAmount:
            dto.maxBonusAmount !== undefined && dto.maxBonusAmount !== null
              ? roundBdt(dto.maxBonusAmount)
              : null,
          kpiPenaltyThreshold: dto.kpiPenaltyThreshold,
          kpiPenaltyRatePerPoint: dto.kpiPenaltyRatePerPoint,
          maxPenaltyPercent: dto.maxPenaltyPercent ?? null,
          maxPenaltyAmount:
            dto.maxPenaltyAmount !== undefined && dto.maxPenaltyAmount !== null
              ? roundBdt(dto.maxPenaltyAmount)
              : null,
          paymentFrequency: dto.paymentFrequency ?? existing.paymentFrequency,
          requireCeoApprovalForMajorChanges:
            dto.requireCeoApprovalForMajorChanges ??
            existing.requireCeoApprovalForMajorChanges,
          requireCeoApprovalForCLevelSalaries:
            dto.requireCeoApprovalForCLevelSalaries ??
            existing.requireCeoApprovalForCLevelSalaries,
          requireApprovalForManualAdjustments:
            dto.requireApprovalForManualAdjustments ??
            existing.requireApprovalForManualAdjustments,
          requireApprovalForKpiPenalties:
            dto.requireApprovalForKpiPenalties ??
            existing.requireApprovalForKpiPenalties,
          updatedById: BigInt(actor.id),
        },
      });

      if (dto.roleRules && dto.roleRules.length > 0) {
        for (const rr of dto.roleRules) {
          await tx.roleCompensationRule.upsert({
            where: { roleId: BigInt(rr.roleId) },
            update: {
              weeklyBaseSalary: roundBdt(rr.weeklyBaseSalary),
              kpiBonusThreshold: rr.kpiBonusThreshold ?? null,
              kpiBonusRatePerPoint: rr.kpiBonusRatePerPoint ?? null,
              maxBonusPercent: rr.maxBonusPercent ?? null,
              maxBonusAmount:
                rr.maxBonusAmount !== undefined && rr.maxBonusAmount !== null
                  ? roundBdt(rr.maxBonusAmount)
                  : null,
              kpiPenaltyThreshold: rr.kpiPenaltyThreshold ?? null,
              kpiPenaltyRatePerPoint: rr.kpiPenaltyRatePerPoint ?? null,
              maxPenaltyPercent: rr.maxPenaltyPercent ?? null,
              maxPenaltyAmount:
                rr.maxPenaltyAmount !== undefined && rr.maxPenaltyAmount !== null
                  ? roundBdt(rr.maxPenaltyAmount)
                  : null,
              updatedById: BigInt(actor.id),
            },
            create: {
              roleId: BigInt(rr.roleId),
              weeklyBaseSalary: roundBdt(rr.weeklyBaseSalary),
              kpiBonusThreshold: rr.kpiBonusThreshold ?? null,
              kpiBonusRatePerPoint: rr.kpiBonusRatePerPoint ?? null,
              maxBonusPercent: rr.maxBonusPercent ?? null,
              maxBonusAmount:
                rr.maxBonusAmount !== undefined && rr.maxBonusAmount !== null
                  ? roundBdt(rr.maxBonusAmount)
                  : null,
              kpiPenaltyThreshold: rr.kpiPenaltyThreshold ?? null,
              kpiPenaltyRatePerPoint: rr.kpiPenaltyRatePerPoint ?? null,
              maxPenaltyPercent: rr.maxPenaltyPercent ?? null,
              maxPenaltyAmount:
                rr.maxPenaltyAmount !== undefined && rr.maxPenaltyAmount !== null
                  ? roundBdt(rr.maxPenaltyAmount)
                  : null,
              updatedById: BigInt(actor.id),
            },
          });
        }
      }
    });

    await this.auditLogsService.record({
      userId: actor.id,
      userName: actor.fullName,
      userEmail: actor.email,
      userRole: actor.roleName,
      module: 'FINANCE',
      action: 'POLICY_UPDATED',
      entityType: 'FINANCE_SETTINGS',
      entityId: existing.id.toString(),
      description: `Updated Finance Settings (Bonus > ${dto.kpiBonusThreshold} @ ${dto.kpiBonusRatePerPoint}%/pt, Penalty < ${dto.kpiPenaltyThreshold} @ ${dto.kpiPenaltyRatePerPoint}%/pt)`,
      ipAddress: reqCtx?.ipAddress,
      userAgent: reqCtx?.userAgent,
    });

    return this.getSettings();
  }

  async upsertSalaryOverride(
    dto: UpsertSalaryOverrideDto,
    actor: AuthenticatedUser,
    reqCtx?: RequestContext,
  ) {
    const userId = BigInt(dto.userId);
    const employee = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, fullName: true },
    });
    if (!employee) {
      throw new NotFoundException(`Employee #${dto.userId} not found`);
    }

    const salary = roundBdt(dto.weeklyBaseSalary);
    await this.prisma.employeeSalaryOverride.upsert({
      where: { userId },
      update: {
        weeklyBaseSalary: salary,
        reason: dto.reason?.trim() || null,
        status: 'APPROVED',
        updatedById: BigInt(actor.id),
        approvedById: BigInt(actor.id),
      },
      create: {
        userId,
        weeklyBaseSalary: salary,
        reason: dto.reason?.trim() || null,
        status: 'APPROVED',
        updatedById: BigInt(actor.id),
        approvedById: BigInt(actor.id),
      },
    });

    await this.auditLogsService.record({
      userId: actor.id,
      userName: actor.fullName,
      userEmail: actor.email,
      userRole: actor.roleName,
      module: 'FINANCE',
      action: 'SALARY_UPDATED',
      entityType: 'EMPLOYEE_SALARY_OVERRIDE',
      entityId: String(dto.userId),
      description: `Set individual weekly base salary override of ৳${salary.toLocaleString()} for ${employee.fullName}`,
      ipAddress: reqCtx?.ipAddress,
      userAgent: reqCtx?.userAgent,
    });

    return this.getSettings();
  }

  async removeSalaryOverride(
    userIdNum: number,
    actor: AuthenticatedUser,
    reqCtx?: RequestContext,
  ) {
    const userId = BigInt(userIdNum);
    const existing = await this.prisma.employeeSalaryOverride.findUnique({
      where: { userId },
      include: { user: { select: { fullName: true } } },
    });
    if (!existing) {
      throw new NotFoundException(
        `No salary override found for employee #${userIdNum}`,
      );
    }

    await this.prisma.employeeSalaryOverride.delete({ where: { userId } });

    await this.auditLogsService.record({
      userId: actor.id,
      userName: actor.fullName,
      userEmail: actor.email,
      userRole: actor.roleName,
      module: 'FINANCE',
      action: 'SALARY_UPDATED',
      entityType: 'EMPLOYEE_SALARY_OVERRIDE',
      entityId: String(userIdNum),
      description: `Removed individual weekly salary override for ${existing.user.fullName}`,
      ipAddress: reqCtx?.ipAddress,
      userAgent: reqCtx?.userAgent,
    });

    return this.getSettings();
  }

  async resolveEmployeeCompensationPolicy(
    userId: bigint,
  ): Promise<ResolvedCompensationPolicy> {
    const settings = await this.ensureInitialized();
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        role: {
          include: { roleCompensationRule: true },
        },
        salaryOverride: true,
      },
    });

    if (!user) {
      throw new NotFoundException(`Employee #${userId.toString()} not found`);
    }

    const rule = user.role.roleCompensationRule;
    const roleSalary =
      rule?.weeklyBaseSalary ??
      DEFAULT_ROLE_WEEKLY_SALARIES[user.role.name] ??
      settings.defaultWeeklyBaseSalary;
    const override =
      user.salaryOverride && user.salaryOverride.status === 'APPROVED'
        ? user.salaryOverride
        : null;

    return {
      roleName: user.role.name,
      baseSalary: roundBdt(override ? override.weeklyBaseSalary : roleSalary),
      isOverride: Boolean(override),
      kpiBonusThreshold:
        rule?.kpiBonusThreshold ?? settings.kpiBonusThreshold,
      kpiBonusRatePerPoint:
        rule?.kpiBonusRatePerPoint ?? settings.kpiBonusRatePerPoint,
      maxBonusPercent: rule?.maxBonusPercent ?? settings.maxBonusPercent,
      maxBonusAmount: rule?.maxBonusAmount ?? settings.maxBonusAmount,
      kpiPenaltyThreshold:
        rule?.kpiPenaltyThreshold ?? settings.kpiPenaltyThreshold,
      kpiPenaltyRatePerPoint:
        rule?.kpiPenaltyRatePerPoint ?? settings.kpiPenaltyRatePerPoint,
      maxPenaltyPercent: rule?.maxPenaltyPercent ?? settings.maxPenaltyPercent,
      maxPenaltyAmount: rule?.maxPenaltyAmount ?? settings.maxPenaltyAmount,
    };
  }

  computeKpiBonusAndPenalty(
    baseSalary: number,
    kpiScore: number | null,
    kpiStatus: string,
    policy: ResolvedCompensationPolicy,
  ): { kpiBonusAmount: number; kpiPenaltyAmount: number } {
    if (kpiStatus !== 'AVAILABLE' || kpiScore === null || baseSalary <= 0) {
      return { kpiBonusAmount: 0, kpiPenaltyAmount: 0 };
    }

    let kpiBonusAmount = 0;
    let kpiPenaltyAmount = 0;

    if (kpiScore > policy.kpiBonusThreshold) {
      const excessPoints = kpiScore - policy.kpiBonusThreshold;
      let percent = excessPoints * policy.kpiBonusRatePerPoint;
      if (policy.maxBonusPercent !== null && policy.maxBonusPercent !== undefined) {
        percent = Math.min(percent, policy.maxBonusPercent);
      }
      kpiBonusAmount = baseSalary * (percent / 100);
      if (policy.maxBonusAmount !== null && policy.maxBonusAmount !== undefined) {
        kpiBonusAmount = Math.min(kpiBonusAmount, policy.maxBonusAmount);
      }
    } else if (kpiScore < policy.kpiPenaltyThreshold) {
      const deficitPoints = policy.kpiPenaltyThreshold - kpiScore;
      let percent = deficitPoints * policy.kpiPenaltyRatePerPoint;
      if (
        policy.maxPenaltyPercent !== null &&
        policy.maxPenaltyPercent !== undefined
      ) {
        percent = Math.min(percent, policy.maxPenaltyPercent);
      }
      kpiPenaltyAmount = baseSalary * (percent / 100);
      if (
        policy.maxPenaltyAmount !== null &&
        policy.maxPenaltyAmount !== undefined
      ) {
        kpiPenaltyAmount = Math.min(kpiPenaltyAmount, policy.maxPenaltyAmount);
      }
      kpiPenaltyAmount = Math.min(kpiPenaltyAmount, baseSalary);
    }

    return {
      kpiBonusAmount: roundBdt(Math.max(0, kpiBonusAmount)),
      kpiPenaltyAmount: roundBdt(Math.max(0, kpiPenaltyAmount)),
    };
  }
}
