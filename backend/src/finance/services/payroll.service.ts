import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogsService } from '../../audit-logs/audit-logs.service';
import { EvaluationPeriodService } from '../../performance/services/evaluation-period.service';
import { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { RequestContext } from '../../common/utils/request-context.util';
import {
  generateTxReference,
  NOTIFICATION_TYPES,
  roundBdt,
} from '../finance.constants';
import { PrepareTeamPayrollDto } from '../dto/finance-requests.dto';
import { BudgetService } from './budget.service';
import { CompanyFundService } from './company-fund.service';
import { FinanceSettingsService } from './finance-settings.service';
import { NotificationsService } from './notifications.service';

@Injectable()
export class PayrollService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogsService: AuditLogsService,
    private readonly evaluationPeriodService: EvaluationPeriodService,
    private readonly budgetService: BudgetService,
    private readonly companyFundService: CompanyFundService,
    private readonly financeSettingsService: FinanceSettingsService,
    private readonly notificationsService: NotificationsService,
  ) {}

  private buildTeamRosterUsers(
    team: Awaited<ReturnType<BudgetService['assertCanAccessTeamBudget']>>,
  ) {
    const map = new Map<
      string,
      {
        id: bigint;
        fullName: string;
        email: string;
        profilePicture: string | null;
        roleId: bigint;
        roleName: string;
        isPm: boolean;
      }
    >();

    map.set(team.pm.id.toString(), {
      id: team.pm.id,
      fullName: team.pm.fullName,
      email: team.pm.email,
      profilePicture: team.pm.profilePicture,
      roleId: team.pm.role.id,
      roleName: team.pm.role.name,
      isPm: true,
    });

    for (const m of team.members) {
      if (!map.has(m.user.id.toString())) {
        map.set(m.user.id.toString(), {
          id: m.user.id,
          fullName: m.user.fullName,
          email: m.user.email,
          profilePicture: m.user.profilePicture,
          roleId: m.user.role.id,
          roleName: m.user.role.name,
          isPm: false,
        });
      }
    }

    return Array.from(map.values());
  }

  async getTeamSalaryWorkspace(
    teamIdNum: number,
    evaluationPeriodIdParam?: number,
    actor?: AuthenticatedUser,
  ) {
    if (!actor) {
      throw new BadRequestException('Authenticated user is required');
    }

    const team = await this.budgetService.assertCanAccessTeamBudget(
      BigInt(teamIdNum),
      actor,
    );
    const periods = await this.evaluationPeriodService.listPeriods();
    const targetPeriod = evaluationPeriodIdParam
      ? periods.find((p) => p.id === evaluationPeriodIdParam)
      : periods[0];

    if (!targetPeriod) {
      throw new NotFoundException('Evaluation period not found');
    }

    const periodId = BigInt(targetPeriod.id);
    const project = team.projects[0] ?? null;

    const [settingsData, existingRun, activeBudget, previousPayrolls, teamManualAdjustments] =
      await Promise.all([
        this.financeSettingsService.getSettings(),
        this.prisma.payrollRun.findUnique({
          where: {
            teamId_evaluationPeriodId: {
              teamId: team.id,
              evaluationPeriodId: periodId,
            },
          },
          include: {
            items: {
              include: {
                user: {
                  select: {
                    id: true,
                    fullName: true,
                    email: true,
                    profilePicture: true,
                  },
                },
              },
              orderBy: { id: 'asc' },
            },
            preparedBy: { select: { id: true, fullName: true } },
            approvedBy: { select: { id: true, fullName: true } },
          },
        }),
        this.prisma.budgetAllocation.findFirst({
          where: project
            ? { teamId: team.id, projectId: project.id, status: 'ACTIVE' }
            : { teamId: team.id, project: { status: 'ACTIVE' }, status: 'ACTIVE' },
          include: { developerCommitments: true },
          orderBy: { createdAt: 'desc' },
        }),
        this.prisma.payrollRun.findMany({
          where: { teamId: team.id, status: 'COMPLETED' },
          orderBy: { processedAt: 'desc' },
          take: 15,
          include: {
            evaluationPeriod: { select: { id: true, label: true } },
            approvedBy: { select: { id: true, fullName: true } },
            items: { select: { id: true } },
          },
        }),
        this.prisma.manualAdjustment.findMany({
          where: { teamId: team.id },
          orderBy: { createdAt: 'desc' },
          take: 30,
          include: {
            user: { select: { id: true, fullName: true } },
            issuedBy: { select: { id: true, fullName: true } },
            approvedBy: { select: { id: true, fullName: true } },
          },
        }),
      ]);

    const rosterBase = this.buildTeamRosterUsers(team);
    const budgetMetrics = this.budgetService.computeProjectBudgetMetrics(
      activeBudget,
      activeBudget?.developerCommitments ?? [],
    );

    const employeeIds = rosterBase.map((r) => r.id);
    const [weeklyKpis, squadKpis, approvedAdjustments] = await Promise.all([
      this.prisma.employeeWeeklyKpi.findMany({
        where: {
          userId: { in: employeeIds },
          evaluationPeriodId: periodId,
        },
      }),
      this.prisma.squadWeeklyKpi.findMany({
        where: {
          userId: { in: employeeIds },
          teamId: team.id,
          evaluationPeriodId: periodId,
        },
      }),
      this.prisma.manualAdjustment.findMany({
        where: {
          userId: { in: employeeIds },
          evaluationPeriodId: periodId,
          status: 'APPROVED',
          applyTiming: 'NEXT_PAYROLL',
          payrollItemId: null,
        },
      }),
    ]);

    const kpiByUserId = new Map(weeklyKpis.map((k) => [k.userId.toString(), k]));
    const squadKpiByUserId = new Map(
      squadKpis.map((k) => [k.userId.toString(), k]),
    );

    const previewItems = await Promise.all(
      rosterBase.map(async (member) => {
        const policy =
          await this.financeSettingsService.resolveEmployeeCompensationPolicy(
            member.id,
          );
        const kpi = kpiByUserId.get(member.id.toString());
        const squadKpi = squadKpiByUserId.get(member.id.toString());
        const kpiScore = kpi?.finalKpi ?? null;
        const kpiStatus = kpi?.status ?? 'N_A';

        const { kpiBonusAmount, kpiPenaltyAmount } =
          this.financeSettingsService.computeKpiBonusAndPenalty(
            policy.baseSalary,
            kpiScore,
            kpiStatus,
            policy,
          );

        const userAdjustments = approvedAdjustments.filter(
          (a) => a.userId === member.id,
        );
        const manualBonusAmount = roundBdt(
          userAdjustments
            .filter((a) => a.adjustmentType === 'BONUS')
            .reduce((acc, a) => acc + a.amount, 0),
        );
        const manualPenaltyAmount = roundBdt(
          userAdjustments
            .filter((a) => a.adjustmentType === 'PENALTY')
            .reduce((acc, a) => acc + a.amount, 0),
        );

        const netEarnings = roundBdt(
          Math.max(
            0,
            policy.baseSalary +
              kpiBonusAmount -
              kpiPenaltyAmount +
              manualBonusAmount -
              manualPenaltyAmount,
          ),
        );

        return {
          userId: Number(member.id),
          fullName: member.fullName,
          email: member.email,
          profilePicture: member.profilePicture,
          isPm: member.isPm,
          roleName: policy.roleName,
          defaultRoleSalary:
            settingsData.roleRules.find((r) => r.roleName === policy.roleName)
              ?.weeklyBaseSalary ?? settingsData.settings.defaultWeeklyBaseSalary,
          baseSalary: policy.baseSalary,
          isOverride: policy.isOverride,
          kpiScore,
          squadKpiScore: squadKpi?.rawKpi ?? null,
          kpiStatus,
          kpiBonusAmount,
          kpiPenaltyAmount,
          manualBonusAmount,
          manualPenaltyAmount,
          netEarnings,
          appliedRuleSummary: {
            kpiBonusThreshold: policy.kpiBonusThreshold,
            kpiBonusRatePerPoint: policy.kpiBonusRatePerPoint,
            kpiPenaltyThreshold: policy.kpiPenaltyThreshold,
            kpiPenaltyRatePerPoint: policy.kpiPenaltyRatePerPoint,
          },
        };
      }),
    );

    const previewTotalPayout = roundBdt(
      previewItems.reduce((acc, i) => acc + i.netEarnings, 0),
    );

    return {
      team: {
        id: Number(team.id),
        name: team.name,
        pmId: Number(team.pm.id),
        pmName: team.pm.fullName,
      },
      project: project
        ? { id: Number(project.id), name: project.name }
        : null,
      period: targetPeriod,
      periods,
      budgetSummary: budgetMetrics,
      financeRules: settingsData.settings,
      previewMembers: previewItems,
      previewTotalPayout,
      payrollRun: existingRun
        ? {
            id: Number(existingRun.id),
            status: existingRun.status,
            roundLabel: existingRun.roundLabel,
            totalBaseSalary: roundBdt(existingRun.totalBaseSalary),
            totalKpiBonus: roundBdt(existingRun.totalKpiBonus),
            totalManualBonus: roundBdt(existingRun.totalManualBonus),
            totalKpiPenalty: roundBdt(existingRun.totalKpiPenalty),
            totalManualPenalty: roundBdt(existingRun.totalManualPenalty),
            totalNetPayout: roundBdt(existingRun.totalNetPayout),
            preparedByName: existingRun.preparedBy?.fullName ?? null,
            approvedByName: existingRun.approvedBy?.fullName ?? null,
            processedAt: existingRun.processedAt,
            items: existingRun.items.map((it) => ({
              id: Number(it.id),
              userId: Number(it.userId),
              fullName: it.user.fullName,
              email: it.user.email,
              profilePicture: it.user.profilePicture,
              roleName: it.roleNameSnapshot,
              baseSalary: roundBdt(it.baseSalarySnapshot),
              kpiScore: it.kpiScoreSnapshot,
              squadKpiScore: it.squadKpiScore,
              kpiStatus: it.kpiStatusSnapshot,
              kpiBonusAmount: roundBdt(it.kpiBonusAmount),
              kpiPenaltyAmount: roundBdt(it.kpiPenaltyAmount),
              manualBonusAmount: roundBdt(it.manualBonusAmount),
              manualPenaltyAmount: roundBdt(it.manualPenaltyAmount),
              netEarnings: roundBdt(it.netEarnings),
              status: it.status,
              paidAt: it.paidAt,
            })),
          }
        : null,
      previousPayrolls: previousPayrolls.map((pr) => ({
        id: Number(pr.id),
        periodLabel: pr.evaluationPeriod.label,
        employeeCount: pr.items.length,
        totalBaseSalary: roundBdt(pr.totalBaseSalary),
        totalKpiBonus: roundBdt(pr.totalKpiBonus),
        totalKpiPenalty: roundBdt(pr.totalKpiPenalty),
        totalNetPayout: roundBdt(pr.totalNetPayout),
        approvedByName: pr.approvedBy?.fullName ?? null,
        processedAt: pr.processedAt,
      })),
      manualAdjustments: teamManualAdjustments.map((a) => ({
        id: Number(a.id),
        userId: Number(a.userId),
        employeeName: a.user.fullName,
        adjustmentType: a.adjustmentType,
        category: a.category,
        amount: roundBdt(a.amount),
        reason: a.reason,
        status: a.status,
        applyTiming: a.applyTiming,
        issuedByName: a.issuedBy.fullName,
        approvedByName: a.approvedBy?.fullName ?? null,
        reviewNote: a.reviewNote,
        createdAt: a.createdAt,
      })),
    };
  }

  async getPendingPayrollPopupsForPm(actor: AuthenticatedUser) {
    const actorId = BigInt(actor.id);
    const currentPeriod =
      await this.evaluationPeriodService.ensurePeriodForDate(new Date());

    const managedTeams = await this.prisma.team.findMany({
      where: {
        status: 'ACTIVE',
        pmId: actorId,
        projects: { some: { status: 'ACTIVE' } },
      },
      orderBy: { name: 'asc' },
      include: {
        projects: {
          where: { status: 'ACTIVE' },
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { id: true, name: true },
        },
        payrollRuns: {
          where: { evaluationPeriodId: currentPeriod.id },
          include: { items: true },
        },
      },
    });

    const popups: Array<{
      teamId: number;
      teamName: string;
      projectName: string | null;
      periodId: number;
      periodLabel: string;
      payrollRunId: number | null;
      status: string;
      employeeCount: number;
      estimatedTotalPayout: number;
    }> = [];

    for (const t of managedTeams) {
      const existing = t.payrollRuns[0] ?? null;
      if (existing && existing.status === 'COMPLETED') {
        continue;
      }

      if (existing) {
        popups.push({
          teamId: Number(t.id),
          teamName: t.name,
          projectName: t.projects[0]?.name ?? null,
          periodId: Number(currentPeriod.id),
          periodLabel: currentPeriod.label,
          payrollRunId: Number(existing.id),
          status: existing.status,
          employeeCount: existing.items.length,
          estimatedTotalPayout: roundBdt(existing.totalNetPayout),
        });
      } else {
        const preview = await this.getTeamSalaryWorkspace(
          Number(t.id),
          Number(currentPeriod.id),
          actor,
        );
        popups.push({
          teamId: Number(t.id),
          teamName: t.name,
          projectName: t.projects[0]?.name ?? null,
          periodId: Number(currentPeriod.id),
          periodLabel: currentPeriod.label,
          payrollRunId: null,
          status: 'READY_TO_PREPARE',
          employeeCount: preview.previewMembers.length,
          estimatedTotalPayout: preview.previewTotalPayout,
        });
      }
    }

    return popups;
  }

  async prepareTeamPayroll(
    dto: PrepareTeamPayrollDto,
    actor: AuthenticatedUser,
    reqCtx?: RequestContext,
  ) {
    const team = await this.budgetService.assertCanAccessTeamBudget(
      BigInt(dto.teamId),
      actor,
    );
    if (team.status === 'DISSOLVED') {
      throw new BadRequestException(
        `Team "${team.name}" is dissolved and cannot prepare payroll`,
      );
    }
    const periodId = BigInt(dto.evaluationPeriodId);
    const period = await this.prisma.evaluationPeriod.findUnique({
      where: { id: periodId },
    });
    if (!period) {
      throw new NotFoundException(
        `Evaluation period #${dto.evaluationPeriodId} not found`,
      );
    }

    const existing = await this.prisma.payrollRun.findUnique({
      where: {
        teamId_evaluationPeriodId: {
          teamId: team.id,
          evaluationPeriodId: periodId,
        },
      },
    });

    if (existing && existing.status === 'COMPLETED') {
      throw new ConflictException(
        `Weekly payroll for ${team.name} (${period.label}) has already been completed`,
      );
    }

    const workspace = await this.getTeamSalaryWorkspace(
      dto.teamId,
      dto.evaluationPeriodId,
      actor,
    );

    const project = team.projects[0] ?? null;
    if (!project || project.status === 'ARCHIVED') {
      throw new BadRequestException(
        `Team "${team.name}" has no active project (archived projects cannot prepare payroll)`,
      );
    }
    const activeBudget = await this.prisma.budgetAllocation.findFirst({
      where: { teamId: team.id, projectId: project.id, status: 'ACTIVE' },
      orderBy: { createdAt: 'desc' },
    });

    const totals = workspace.previewMembers.reduce(
      (acc, m) => {
        acc.base += m.baseSalary;
        acc.kpiBonus += m.kpiBonusAmount;
        acc.manualBonus += m.manualBonusAmount;
        acc.kpiPenalty += m.kpiPenaltyAmount;
        acc.manualPenalty += m.manualPenaltyAmount;
        acc.net += m.netEarnings;
        return acc;
      },
      {
        base: 0,
        kpiBonus: 0,
        manualBonus: 0,
        kpiPenalty: 0,
        manualPenalty: 0,
        net: 0,
      },
    );

    const runId = await this.prisma.$transaction(async (tx) => {
      let run;
      if (existing) {
        await tx.payrollItem.deleteMany({ where: { payrollRunId: existing.id } });
        run = await tx.payrollRun.update({
          where: { id: existing.id },
          data: {
            projectId: project?.id ?? null,
            budgetAllocationId: activeBudget?.id ?? null,
            roundLabel: period.label,
            status: 'READY',
            totalBaseSalary: roundBdt(totals.base),
            totalKpiBonus: roundBdt(totals.kpiBonus),
            totalManualBonus: roundBdt(totals.manualBonus),
            totalKpiPenalty: roundBdt(totals.kpiPenalty),
            totalManualPenalty: roundBdt(totals.manualPenalty),
            totalNetPayout: roundBdt(totals.net),
            preparedById: BigInt(actor.id),
          },
        });
      } else {
        run = await tx.payrollRun.create({
          data: {
            teamId: team.id,
            projectId: project?.id ?? null,
            budgetAllocationId: activeBudget?.id ?? null,
            evaluationPeriodId: periodId,
            roundLabel: period.label,
            status: 'READY',
            totalBaseSalary: roundBdt(totals.base),
            totalKpiBonus: roundBdt(totals.kpiBonus),
            totalManualBonus: roundBdt(totals.manualBonus),
            totalKpiPenalty: roundBdt(totals.kpiPenalty),
            totalManualPenalty: roundBdt(totals.manualPenalty),
            totalNetPayout: roundBdt(totals.net),
            preparedById: BigInt(actor.id),
          },
        });
      }

      for (const m of workspace.previewMembers) {
        await tx.payrollItem.create({
          data: {
            payrollRunId: run.id,
            userId: BigInt(m.userId),
            teamId: team.id,
            evaluationPeriodId: periodId,
            budgetAllocationId: activeBudget?.id ?? null,
            roleNameSnapshot: m.roleName,
            baseSalarySnapshot: m.baseSalary,
            kpiScoreSnapshot: m.kpiScore,
            squadKpiScore: m.squadKpiScore,
            kpiStatusSnapshot: m.kpiStatus,
            kpiBonusAmount: m.kpiBonusAmount,
            kpiPenaltyAmount: m.kpiPenaltyAmount,
            manualBonusAmount: m.manualBonusAmount,
            manualPenaltyAmount: m.manualPenaltyAmount,
            netEarnings: m.netEarnings,
            ruleSnapshot: m.appliedRuleSummary,
            status: 'PENDING',
          },
        });
      }

      await this.notificationsService.createManyInTx(tx, [
        {
          userId: team.pmId,
          type: NOTIFICATION_TYPES.PAYROLL_READY,
          title: `Payroll Ready: ${team.name} (${period.label})`,
          message: `Weekly payroll for ${workspace.previewMembers.length} team member(s) totaling ৳${roundBdt(totals.net).toLocaleString()} is ready for review & approval.`,
          link: `/finance?tab=salary&teamId=${team.id.toString()}`,
          metadata: {
            payrollRunId: Number(run.id),
            teamId: Number(team.id),
            evaluationPeriodId: Number(periodId),
          },
        },
      ]);

      return run.id;
    });

    await this.auditLogsService.record({
      userId: actor.id,
      userName: actor.fullName,
      userEmail: actor.email,
      userRole: actor.roleName,
      module: 'FINANCE',
      action: 'PAYROLL_PREPARED',
      entityType: 'PAYROLL_RUN',
      entityId: runId.toString(),
      description: `Prepared weekly payroll for ${team.name} (${period.label}) totaling ৳${roundBdt(totals.net).toLocaleString()}`,
      ipAddress: reqCtx?.ipAddress,
      userAgent: reqCtx?.userAgent,
    });

    return this.getTeamSalaryWorkspace(
      dto.teamId,
      dto.evaluationPeriodId,
      actor,
    );
  }

  async approveAndProcessPayroll(
    payrollRunId: number,
    actor: AuthenticatedUser,
    reqCtx?: RequestContext,
  ) {
    const runId = BigInt(payrollRunId);
    const runMeta = await this.prisma.payrollRun.findUnique({
      where: { id: runId },
      include: {
        team: { select: { id: true, name: true, pmId: true, status: true } },
        project: { select: { id: true, name: true, status: true } },
        evaluationPeriod: { select: { id: true, label: true } },
      },
    });
    if (!runMeta || !runMeta.teamId) {
      throw new NotFoundException(`Payroll run #${payrollRunId} not found`);
    }
    if (runMeta.team?.status === 'DISSOLVED') {
      throw new BadRequestException('Cannot process payroll for a dissolved team');
    }
    if (runMeta.project?.status === 'ARCHIVED') {
      throw new BadRequestException(
        `Cannot process payroll for archived project "${runMeta.project.name}"`,
      );
    }

    await this.budgetService.assertCanAccessTeamBudget(runMeta.teamId, actor);

    const summary = await this.prisma.$transaction(async (tx) => {
      const run = await tx.payrollRun.findUnique({
        where: { id: runId },
        include: {
          items: {
            include: {
              user: { select: { id: true, fullName: true } },
            },
          },
        },
      });
      if (!run) {
        throw new NotFoundException(`Payroll run #${payrollRunId} not found`);
      }
      if (run.status === 'COMPLETED') {
        throw new ConflictException(
          `Payroll run #${payrollRunId} has already been completed (duplicate processing prevented)`,
        );
      }

      const activeBudget = await tx.budgetAllocation.findFirst({
        where: run.projectId
          ? { teamId: run.teamId!, projectId: run.projectId, status: 'ACTIVE' }
          : { teamId: run.teamId!, status: 'ACTIVE' },
        include: { developerCommitments: true },
        orderBy: { createdAt: 'desc' },
      });

      if (!activeBudget) {
        throw new BadRequestException(
          `No active project budget allocated to ${runMeta.project?.name ?? runMeta.team?.name}. Please request budget from the CFO first.`,
        );
      }

      const totalNetPayout = roundBdt(
        run.items.reduce((acc, it) => acc + it.netEarnings, 0),
      );

      if (
        roundBdt(activeBudget.spentAmount + totalNetPayout) >
        roundBdt(activeBudget.allocatedAmount)
      ) {
        const shortfall = roundBdt(
          activeBudget.spentAmount + totalNetPayout - activeBudget.allocatedAmount,
        );
        throw new BadRequestException(
          `Insufficient project budget for "${runMeta.project?.name ?? runMeta.team?.name}". Payroll requires ৳${totalNetPayout.toLocaleString()}, shortfall is ৳${shortfall.toLocaleString()}. Please request additional budget from the CFO.`,
        );
      }
      const commitmentByUser = new Map(
        activeBudget.developerCommitments.map((c) => [c.userId.toString(), c]),
      );

      const completedCount = await tx.payrollRun.updateMany({
        where: { id: run.id, status: { not: 'COMPLETED' } },
        data: {
          status: 'COMPLETED',
          approvedById: BigInt(actor.id),
          approvedAt: new Date(),
          processedById: BigInt(actor.id),
          processedAt: new Date(),
        },
      });
      if (completedCount.count === 0) {
        throw new ConflictException(
          `Payroll run #${payrollRunId} was already completed`,
        );
      }

      const previousSpent = roundBdt(activeBudget.spentAmount);
      const newSpent = roundBdt(previousSpent + totalNetPayout);

      const budgetUpdate = await tx.budgetAllocation.updateMany({
        where: {
          id: activeBudget.id,
          allocatedAmount: { gte: newSpent },
        },
        data: {
          spentAmount: newSpent,
        },
      });
      if (budgetUpdate.count === 0) {
        throw new BadRequestException(
          'Project budget exhausted while processing payroll. Please request additional budget.',
        );
      }

      const fund = await this.companyFundService.ensureFundInTx(tx);
      let fundSalaryDelta = 0;
      let fundBonusDelta = 0;
      let fundPenaltyDelta = 0;

      const projectLabel = runMeta.project?.name ?? runMeta.team?.name ?? 'Project';
      const periodLabel = runMeta.evaluationPeriod.label;

      for (const item of run.items) {
        await tx.payrollItem.update({
          where: { id: item.id },
          data: {
            budgetAllocationId: activeBudget.id,
            status: 'PAID',
            paidAt: new Date(),
            paidById: BigInt(actor.id),
          },
        });

        await tx.manualAdjustment.updateMany({
          where: {
            userId: item.userId,
            evaluationPeriodId: run.evaluationPeriodId,
            status: 'APPROVED',
            applyTiming: 'NEXT_PAYROLL',
            payrollItemId: null,
          },
          data: {
            payrollItemId: item.id,
            budgetAllocationId: activeBudget.id,
          },
        });

        const prevC = commitmentByUser.get(item.userId.toString());
        const nextPaid = roundBdt((prevC?.paidAmount ?? 0) + item.netEarnings);
        const nextCommitted = roundBdt(
          Math.max(prevC?.committedAmount ?? 0, nextPaid),
        );
        await tx.developerBudgetCommitment.upsert({
          where: {
            budgetAllocationId_userId: {
              budgetAllocationId: activeBudget.id,
              userId: item.userId,
            },
          },
          update: {
            paidAmount: nextPaid,
            committedAmount: nextCommitted,
            updatedById: BigInt(actor.id),
          },
          create: {
            budgetAllocationId: activeBudget.id,
            userId: item.userId,
            committedAmount: nextCommitted,
            paidAmount: nextPaid,
            updatedById: BigInt(actor.id),
          },
        });

        const totalCreditsRaw = roundBdt(
          item.baseSalarySnapshot + item.kpiBonusAmount + item.manualBonusAmount,
        );
        const totalDebitsRaw = roundBdt(
          item.kpiPenaltyAmount + item.manualPenaltyAmount,
        );
        const effectiveDebits = Math.min(totalCreditsRaw, totalDebitsRaw);
        const penaltyScale =
          totalDebitsRaw > 0 && effectiveDebits < totalDebitsRaw
            ? effectiveDebits / totalDebitsRaw
            : 1;
        const appliedKpiPenalty = roundBdt(item.kpiPenaltyAmount * penaltyScale);
        const appliedManualPenalty = roundBdt(
          effectiveDebits - appliedKpiPenalty,
        );

        await tx.employeeWallet.upsert({
          where: { userId: item.userId },
          update: {
            balance: { increment: item.netEarnings },
            totalSalaryReceived: { increment: item.baseSalarySnapshot },
            totalBonusesReceived: {
              increment: roundBdt(item.kpiBonusAmount + item.manualBonusAmount),
            },
            totalPenaltiesDeducted: { increment: effectiveDebits },
            totalEarnings: { increment: totalCreditsRaw },
          },
          create: {
            userId: item.userId,
            balance: item.netEarnings,
            totalSalaryReceived: item.baseSalarySnapshot,
            totalBonusesReceived: roundBdt(
              item.kpiBonusAmount + item.manualBonusAmount,
            ),
            totalPenaltiesDeducted: effectiveDebits,
            totalEarnings: totalCreditsRaw,
          },
        });

        fundSalaryDelta += item.baseSalarySnapshot;
        fundBonusDelta += item.kpiBonusAmount + item.manualBonusAmount;
        fundPenaltyDelta += effectiveDebits;

        const createLedgerTx = (
          txType: string,
          direction: 'CREDIT' | 'DEBIT',
          amount: number,
          desc: string,
        ) =>
          tx.financeTransaction.create({
            data: {
              txReference: generateTxReference('PAY'),
              txType,
              direction,
              amount: roundBdt(amount),
              sourceAccount:
                direction === 'CREDIT'
                  ? `Project Budget: ${projectLabel}`
                  : `Employee Wallet: ${item.user.fullName}`,
              destinationAccount:
                direction === 'CREDIT'
                  ? `Employee Wallet: ${item.user.fullName}`
                  : `Project Budget: ${projectLabel}`,
              teamId: run.teamId,
              projectId: run.projectId,
              employeeId: item.userId,
              evaluationPeriodId: run.evaluationPeriodId,
              budgetAllocationId: activeBudget.id,
              payrollItemId: item.id,
              status: 'COMPLETED',
              description: desc,
              initiatedById: BigInt(actor.id),
              approvedById: BigInt(actor.id),
            },
          });

        if (item.baseSalarySnapshot > 0) {
          await createLedgerTx(
            'SALARY',
            'CREDIT',
            item.baseSalarySnapshot,
            `Weekly salary (${periodLabel}) from ${projectLabel}`,
          );
        }
        if (item.kpiBonusAmount > 0) {
          await createLedgerTx(
            'KPI_BONUS',
            'CREDIT',
            item.kpiBonusAmount,
            `KPI bonus (KPI ${item.kpiScoreSnapshot ?? '—'}) for ${periodLabel}`,
          );
        }
        if (item.manualBonusAmount > 0) {
          await createLedgerTx(
            'MANUAL_BONUS',
            'CREDIT',
            item.manualBonusAmount,
            `Approved manual bonus for ${periodLabel}`,
          );
        }
        if (appliedKpiPenalty > 0) {
          await createLedgerTx(
            'KPI_PENALTY',
            'DEBIT',
            appliedKpiPenalty,
            `KPI penalty (KPI ${item.kpiScoreSnapshot ?? '—'}) for ${periodLabel}`,
          );
        }
        if (appliedManualPenalty > 0) {
          await createLedgerTx(
            'MANUAL_PENALTY',
            'DEBIT',
            appliedManualPenalty,
            `Approved manual penalty for ${periodLabel}`,
          );
        }

        await this.notificationsService.createManyInTx(tx, [
          {
            userId: item.userId,
            type: NOTIFICATION_TYPES.PAYROLL_COMPLETED,
            title: `Salary Paid: +৳${item.netEarnings.toLocaleString()}`,
            message: `Your weekly payroll (${periodLabel}) from ${projectLabel} has been credited to your wallet.`,
            link: '/finance?tab=my-wallet',
            metadata: {
              payrollItemId: Number(item.id),
              netEarnings: item.netEarnings,
            },
          },
        ]);
      }

      await tx.budgetAdjustmentHistory.create({
        data: {
          budgetAllocationId: activeBudget.id,
          actionType: 'PAYROLL_RELEASE',
          amountDelta: -totalNetPayout,
          previousAllocated: activeBudget.allocatedAmount,
          newAllocated: activeBudget.allocatedAmount,
          previousSpent,
          newSpent,
          reason: `Weekly payroll completed for ${runMeta.team?.name} (${periodLabel}): ${run.items.length} employee(s)`,
          actorId: BigInt(actor.id),
        },
      });

      await tx.companyFund.update({
        where: { id: fund.id },
        data: {
          totalSalaryPaid: { increment: roundBdt(fundSalaryDelta) },
          totalBonusPaid: { increment: roundBdt(fundBonusDelta) },
          totalPenaltyDeducted: { increment: roundBdt(fundPenaltyDelta) },
        },
      });

      return {
        totalNetPayout,
        employeeCount: run.items.length,
        teamName: runMeta.team?.name ?? 'Team',
        periodLabel,
        remainingProjectBudget: roundBdt(activeBudget.allocatedAmount - newSpent),
      };
    });

    await this.auditLogsService.record({
      userId: actor.id,
      userName: actor.fullName,
      userEmail: actor.email,
      userRole: actor.roleName,
      module: 'FINANCE',
      action: 'PAYROLL_PROCESSED',
      entityType: 'PAYROLL_RUN',
      entityId: String(payrollRunId),
      description: `Approved & released weekly payroll for ${summary.teamName} (${summary.periodLabel}) totaling ৳${summary.totalNetPayout.toLocaleString()} to ${summary.employeeCount} wallet(s)`,
      ipAddress: reqCtx?.ipAddress,
      userAgent: reqCtx?.userAgent,
    });

    return {
      message: `Payroll completed! Released ৳${summary.totalNetPayout.toLocaleString()} across ${summary.employeeCount} employee wallet(s).`,
      ...summary,
    };
  }
}
