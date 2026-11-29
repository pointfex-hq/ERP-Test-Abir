import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogsService } from '../../audit-logs/audit-logs.service';
import { PERMISSIONS } from '../../common/enums/permission.enum';
import { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { RequestContext } from '../../common/utils/request-context.util';
import {
  generateTxReference,
  NOTIFICATION_TYPES,
  roundBdt,
  WALLET_CREDIT_TYPES,
  WALLET_DEBIT_TYPES,
} from '../finance.constants';
import {
  CreateManualAdjustmentDto,
  CreatePmManualAdjustmentDto,
  ModifyManualAdjustmentDto,
  QueryAuditTransactionsDto,
  QueryPersonalWalletDto,
  RejectDecisionDto,
  ReviewDecisionDto,
} from '../dto/finance-requests.dto';
import { BudgetService } from './budget.service';
import { CompanyFundService } from './company-fund.service';
import { FinanceSettingsService } from './finance-settings.service';
import { NotificationsService } from './notifications.service';

@Injectable()
export class WalletAuditService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogsService: AuditLogsService,
    private readonly notificationsService: NotificationsService,
    @Optional() private readonly financeSettingsService?: FinanceSettingsService,
    @Optional() private readonly budgetService?: BudgetService,
    @Optional() private readonly companyFundService?: CompanyFundService,
  ) {}

  async getMyWallet(actor: AuthenticatedUser, query: QueryPersonalWalletDto) {
    const userId = BigInt(actor.id);

    await this.prisma.employeeWallet.upsert({
      where: { userId },
      update: {},
      create: { userId },
    });

    const walletTxTypes = [
      ...Array.from(WALLET_CREDIT_TYPES),
      ...Array.from(WALLET_DEBIT_TYPES),
      'ADJUSTMENT',
      'REVERSAL',
    ];

    const allUserTx = await this.prisma.financeTransaction.findMany({
      where: {
        employeeId: userId,
        txType: { in: walletTxTypes },
        status: 'COMPLETED',
      },
      select: { txType: true, direction: true, amount: true },
    });

    let totalEarned = 0;
    let totalBonus = 0;
    let totalPenalty = 0;
    let totalCredits = 0;
    let totalDebits = 0;

    for (const t of allUserTx) {
      const isDebit =
        t.direction === 'DEBIT' || WALLET_DEBIT_TYPES.has(t.txType);
      if (isDebit) {
        totalDebits += t.amount;
        if (t.txType === 'KPI_PENALTY' || t.txType === 'MANUAL_PENALTY') {
          totalPenalty += t.amount;
        }
      } else {
        totalCredits += t.amount;
        if (t.txType === 'SALARY' || t.txType === 'ADJUSTMENT') {
          totalEarned += t.amount;
        } else if (t.txType === 'KPI_BONUS' || t.txType === 'MANUAL_BONUS') {
          totalBonus += t.amount;
        }
      }
    }

    const currentBalance = roundBdt(totalCredits - totalDebits);

    const where: Prisma.FinanceTransactionWhereInput = {
      employeeId: userId,
      txType: query.txType ? query.txType : { in: walletTxTypes },
    };

    if (query.evaluationPeriodId) {
      where.evaluationPeriodId = BigInt(query.evaluationPeriodId);
    }
    if (query.fromDate || query.toDate) {
      where.createdAt = {
        ...(query.fromDate ? { gte: new Date(query.fromDate) } : {}),
        ...(query.toDate
          ? { lte: new Date(`${query.toDate}T23:59:59.999Z`) }
          : {}),
      };
    }

    const [transactions, salaryPolicy, finSettings] = await Promise.all([
      this.prisma.financeTransaction.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: 200,
        include: {
          team: { select: { id: true, name: true } },
          project: { select: { id: true, name: true } },
          evaluationPeriod: { select: { id: true, label: true } },
        },
      }),
      this.financeSettingsService
        ? this.financeSettingsService
            .resolveEmployeeCompensationPolicy(userId)
            .catch(() => null)
        : Promise.resolve(null),
      this.financeSettingsService && this.prisma.financeSettings?.findFirst
        ? this.prisma.financeSettings.findFirst().catch(() => null)
        : Promise.resolve(null),
    ]);

    return {
      summary: {
        currentBalance,
        totalEarned: roundBdt(totalEarned),
        totalPenalty: roundBdt(totalPenalty),
        totalBonus: roundBdt(totalBonus),
        spending: 0,
      },
      salaryDetails: salaryPolicy
        ? {
            roleName: salaryPolicy.roleName,
            weeklyBaseSalary: salaryPolicy.baseSalary,
            isOverride: salaryPolicy.isOverride,
            kpiBonusThreshold: salaryPolicy.kpiBonusThreshold,
            kpiBonusRatePerPoint: salaryPolicy.kpiBonusRatePerPoint,
            maxBonusPercent: salaryPolicy.maxBonusPercent,
            maxBonusAmount: salaryPolicy.maxBonusAmount,
            kpiPenaltyThreshold: salaryPolicy.kpiPenaltyThreshold,
            kpiPenaltyRatePerPoint: salaryPolicy.kpiPenaltyRatePerPoint,
            maxPenaltyPercent: salaryPolicy.maxPenaltyPercent,
            maxPenaltyAmount: salaryPolicy.maxPenaltyAmount,
            paymentFrequency: finSettings?.paymentFrequency ?? 'WEEKLY',
          }
        : undefined,
      transactions: transactions.map((tx) => {
        const isDebit =
          tx.direction === 'DEBIT' || WALLET_DEBIT_TYPES.has(tx.txType);
        return {
          id: Number(tx.id),
          txReference: tx.txReference,
          txType: tx.txType,
          direction: isDebit ? 'DEBIT' : 'CREDIT',
          amount: roundBdt(tx.amount),
          status: tx.status,
          description: tx.description,
          teamName: tx.team?.name ?? null,
          projectName: tx.project?.name ?? null,
          periodLabel: tx.evaluationPeriod?.label ?? null,
          createdAt: tx.createdAt,
        };
      }),
    };
  }

  async getAuditHistory(query: QueryAuditTransactionsDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 25;
    const skip = (page - 1) * limit;

    const where: Prisma.FinanceTransactionWhereInput = {};
    if (query.teamId) where.teamId = BigInt(query.teamId);
    if (query.projectId) where.projectId = BigInt(query.projectId);
    if (query.employeeId) where.employeeId = BigInt(query.employeeId);
    if (query.txType) where.txType = query.txType;
    if (query.evaluationPeriodId) {
      where.evaluationPeriodId = BigInt(query.evaluationPeriodId);
    }
    if (query.fromDate || query.toDate) {
      where.createdAt = {
        ...(query.fromDate ? { gte: new Date(query.fromDate) } : {}),
        ...(query.toDate
          ? { lte: new Date(`${query.toDate}T23:59:59.999Z`) }
          : {}),
      };
    }

    const [total, items] = await Promise.all([
      this.prisma.financeTransaction.count({ where }),
      this.prisma.financeTransaction.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include: {
          team: { select: { id: true, name: true } },
          project: { select: { id: true, name: true } },
          employee: { select: { id: true, fullName: true } },
          evaluationPeriod: { select: { id: true, label: true } },
          initiatedBy: { select: { id: true, fullName: true } },
          approvedBy: { select: { id: true, fullName: true } },
        },
      }),
    ]);

    return {
      data: items.map((tx) => ({
        id: Number(tx.id),
        txReference: tx.txReference,
        txType: tx.txType,
        direction: tx.direction,
        amount: roundBdt(tx.amount),
        sourceAccount: tx.sourceAccount,
        destinationAccount: tx.destinationAccount,
        team: tx.team ? { id: Number(tx.team.id), name: tx.team.name } : null,
        project: tx.project
          ? { id: Number(tx.project.id), name: tx.project.name }
          : null,
        employee: tx.employee
          ? { id: Number(tx.employee.id), fullName: tx.employee.fullName }
          : null,
        periodLabel: tx.evaluationPeriod?.label ?? null,
        description: tx.description,
        initiatedBy: tx.initiatedBy
          ? { id: Number(tx.initiatedBy.id), fullName: tx.initiatedBy.fullName }
          : null,
        approvedBy: tx.approvedBy
          ? { id: Number(tx.approvedBy.id), fullName: tx.approvedBy.fullName }
          : null,
        status: tx.status,
        createdAt: tx.createdAt,
      })),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async listManualAdjustments(filters?: {
    evaluationPeriodId?: number;
    status?: string;
    teamId?: number;
  }) {
    const where: Prisma.ManualAdjustmentWhereInput = {};
    if (filters?.evaluationPeriodId) {
      where.evaluationPeriodId = BigInt(filters.evaluationPeriodId);
    }
    if (filters?.status) {
      where.status = filters.status;
    }
    if (filters?.teamId) {
      where.teamId = BigInt(filters.teamId);
    }

    const items = await this.prisma.manualAdjustment.findMany({
      where: Object.keys(where).length > 0 ? where : undefined,
      orderBy: { createdAt: 'desc' },
      take: 150,
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            role: { select: { name: true } },
          },
        },
        team: { select: { id: true, name: true } },
        project: { select: { id: true, name: true } },
        evaluationPeriod: { select: { id: true, label: true } },
        issuedBy: {
          select: {
            id: true,
            fullName: true,
            role: { select: { name: true } },
          },
        },
        approvedBy: { select: { id: true, fullName: true } },
      },
    });

    return items.map((a) => ({
      id: Number(a.id),
      userId: Number(a.userId),
      employeeName: a.user.fullName,
      employeeRole: a.user.role.name,
      teamId: a.team ? Number(a.team.id) : null,
      teamName: a.team?.name ?? null,
      projectName: a.project?.name ?? null,
      adjustmentType: a.adjustmentType,
      category: a.category,
      amount: roundBdt(a.amount),
      reason: a.reason,
      status: a.status,
      applyTiming: a.applyTiming,
      periodLabel: a.evaluationPeriod?.label ?? null,
      issuedByName: a.issuedBy.fullName,
      issuedByRole: a.issuedBy.role.name,
      approvedByName: a.approvedBy?.fullName ?? null,
      reviewNote: a.reviewNote ?? null,
      createdAt: a.createdAt,
    }));
  }

  /**
   * Apply a manual bonus or penalty immediately between project budget and employee wallet.
   */
  private async applyImmediateAdjustmentInTx(
    tx: Prisma.TransactionClient,
    params: {
      userId: bigint;
      employeeName: string;
      teamId: bigint;
      teamName: string;
      projectId: bigint | null;
      projectName: string | null;
      adjustmentType: 'BONUS' | 'PENALTY';
      amount: number;
      reason: string;
      actorId: bigint;
      approvedById: bigint | null;
      periodLabel?: string | null;
    },
  ) {
    const activeBudget = await tx.budgetAllocation.findFirst({
      where: params.projectId
        ? { teamId: params.teamId, projectId: params.projectId, status: 'ACTIVE' }
        : { teamId: params.teamId, status: 'ACTIVE' },
      orderBy: { createdAt: 'desc' },
    });

    if (!activeBudget) {
      throw new BadRequestException(
        `No active budget allocated to "${params.projectName ?? params.teamName}". Please request budget from the CFO first.`,
      );
    }

    const wallet = await tx.employeeWallet.upsert({
      where: { userId: params.userId },
      update: {},
      create: { userId: params.userId },
    });

    const fund = this.companyFundService
      ? await this.companyFundService.ensureFundInTx(tx)
      : await tx.companyFund.findFirst();

    const amount = roundBdt(params.amount);
    const projectLabel = params.projectName ?? params.teamName;
    const prevSpent = roundBdt(activeBudget.spentAmount);

    if (params.adjustmentType === 'BONUS') {
      const remaining = roundBdt(activeBudget.allocatedAmount - prevSpent);
      if (remaining < amount) {
        throw new BadRequestException(
          `Insufficient remaining project budget for "${projectLabel}". Remaining: ৳${remaining.toLocaleString()}, bonus: ৳${amount.toLocaleString()}.`,
        );
      }

      const newSpent = roundBdt(prevSpent + amount);
      const upd = await tx.budgetAllocation.updateMany({
        where: { id: activeBudget.id, allocatedAmount: { gte: newSpent } },
        data: { spentAmount: newSpent },
      });
      if (upd.count === 0) {
        throw new BadRequestException('Project budget exhausted while applying bonus.');
      }

      await tx.budgetAdjustmentHistory.create({
        data: {
          budgetAllocationId: activeBudget.id,
          actionType: 'MANUAL_BONUS_RELEASE',
          amountDelta: -amount,
          previousAllocated: activeBudget.allocatedAmount,
          newAllocated: activeBudget.allocatedAmount,
          previousSpent: prevSpent,
          newSpent,
          reason: `Manual bonus to ${params.employeeName}: ${params.reason}`,
          actorId: params.actorId,
        },
      });

      await tx.employeeWallet.update({
        where: { userId: params.userId },
        data: {
          balance: { increment: amount },
          totalBonusesReceived: { increment: amount },
          totalEarnings: { increment: amount },
        },
      });

      if (fund) {
        await tx.companyFund.update({
          where: { id: fund.id },
          data: { totalBonusPaid: { increment: amount } },
        });
      }

      await tx.financeTransaction.create({
        data: {
          txReference: generateTxReference('BON'),
          txType: 'MANUAL_BONUS',
          direction: 'CREDIT',
          amount,
          sourceAccount: `Project Budget: ${projectLabel}`,
          destinationAccount: `Employee Wallet: ${params.employeeName}`,
          teamId: params.teamId,
          projectId: params.projectId,
          employeeId: params.userId,
          budgetAllocationId: activeBudget.id,
          status: 'COMPLETED',
          description: `Manual bonus (${params.teamName}): ${params.reason}`,
          initiatedById: params.actorId,
          approvedById: params.approvedById,
        },
      });
    } else {
      if (roundBdt(wallet.balance) < amount) {
        throw new BadRequestException(
          `${params.employeeName}'s wallet balance (৳${roundBdt(wallet.balance).toLocaleString()}) is lower than the requested immediate penalty (৳${amount.toLocaleString()}).`,
        );
      }

      const refundToBudget = roundBdt(Math.min(amount, prevSpent));
      const newSpent = roundBdt(prevSpent - refundToBudget);
      if (refundToBudget > 0) {
        await tx.budgetAllocation.update({
          where: { id: activeBudget.id },
          data: { spentAmount: newSpent },
        });
        await tx.budgetAdjustmentHistory.create({
          data: {
            budgetAllocationId: activeBudget.id,
            actionType: 'MANUAL_PENALTY_RECOVERY',
            amountDelta: refundToBudget,
            previousAllocated: activeBudget.allocatedAmount,
            newAllocated: activeBudget.allocatedAmount,
            previousSpent: prevSpent,
            newSpent,
            reason: `Manual penalty recovery from ${params.employeeName}: ${params.reason}`,
            actorId: params.actorId,
          },
        });
      }

      await tx.employeeWallet.update({
        where: { userId: params.userId },
        data: {
          balance: { decrement: amount },
          totalPenaltiesDeducted: { increment: amount },
        },
      });

      if (fund) {
        await tx.companyFund.update({
          where: { id: fund.id },
          data: { totalPenaltyDeducted: { increment: amount } },
        });
      }

      await tx.financeTransaction.create({
        data: {
          txReference: generateTxReference('PEN'),
          txType: 'MANUAL_PENALTY',
          direction: 'DEBIT',
          amount,
          sourceAccount: `Employee Wallet: ${params.employeeName}`,
          destinationAccount: `Project Budget: ${projectLabel}`,
          teamId: params.teamId,
          projectId: params.projectId,
          employeeId: params.userId,
          budgetAllocationId: activeBudget.id,
          status: 'COMPLETED',
          description: `Manual penalty (${params.teamName}): ${params.reason}`,
          initiatedById: params.actorId,
          approvedById: params.approvedById,
        },
      });
    }

    return activeBudget;
  }

  /**
   * PM issues a manual bonus or penalty anytime for a team member.
   * Immediately applied to wallet & project budget as PROVISIONAL so CFO can Accept or Modify later.
   */
  async issuePmManualAdjustment(
    teamIdNum: number,
    dto: CreatePmManualAdjustmentDto,
    actor: AuthenticatedUser,
    reqCtx?: RequestContext,
  ) {
    if (!this.budgetService) {
      throw new BadRequestException('Budget service is not initialized');
    }

    const team = await this.budgetService.assertCanAccessTeamBudget(
      BigInt(teamIdNum),
      actor,
    );
    if (team.status === 'DISSOLVED') {
      throw new BadRequestException(
        `Team "${team.name}" is dissolved and cannot issue bonuses or penalties.`,
      );
    }

    const project = team.projects[0] ?? null;
    if (!project || project.status === 'ARCHIVED') {
      throw new BadRequestException(
        `Team "${team.name}" must have an active project before issuing bonuses or penalties.`,
      );
    }

    const userId = BigInt(dto.userId);
    const isTeamMember =
      team.pmId === userId || team.members.some((m) => m.userId === userId);
    if (!isTeamMember) {
      throw new BadRequestException(
        `Selected employee is not a member of ${team.name}.`,
      );
    }

    const employee =
      team.pmId === userId
        ? team.pm
        : team.members.find((m) => m.userId === userId)!.user;

    const amount = roundBdt(dto.amount);
    if (amount <= 0) {
      throw new BadRequestException('Amount must exceed 0');
    }

    const currentPeriod = await this.prisma.evaluationPeriod.findFirst({
      orderBy: { startAt: 'desc' },
    });

    const created = await this.prisma.$transaction(async (tx) => {
      const activeBudget = await this.applyImmediateAdjustmentInTx(tx, {
        userId,
        employeeName: employee.fullName,
        teamId: team.id,
        teamName: team.name,
        projectId: project.id,
        projectName: project.name,
        adjustmentType: dto.adjustmentType,
        amount,
        reason: dto.reason.trim(),
        actorId: BigInt(actor.id),
        approvedById: null,
      });

      const adj = await tx.manualAdjustment.create({
        data: {
          userId,
          teamId: team.id,
          projectId: project.id,
          evaluationPeriodId: currentPeriod?.id ?? null,
          budgetAllocationId: activeBudget.id,
          adjustmentType: dto.adjustmentType,
          category:
            dto.category?.trim() ||
            (dto.adjustmentType === 'BONUS' ? 'PM Bonus' : 'PM Penalty'),
          amount,
          reason: dto.reason.trim(),
          status: 'PROVISIONAL',
          applyTiming: 'IMMEDIATE',
          issuedById: BigInt(actor.id),
        },
      });

      const cfoIds =
        await this.notificationsService.findRecipientIdsByPermissionInTx(
          tx,
          PERMISSIONS.FINANCE_MANAGE_BUDGETS,
          true,
        );

      await this.notificationsService.createManyInTx(tx, [
        {
          userId,
          type: NOTIFICATION_TYPES.MANUAL_ADJUSTMENT,
          title:
            dto.adjustmentType === 'BONUS'
              ? `Manual Bonus Credited: +৳${amount.toLocaleString()}`
              : `Manual Penalty Deducted: -৳${amount.toLocaleString()}`,
          message: `${actor.fullName} applied a manual ${dto.adjustmentType.toLowerCase()} in ${team.name} (${project.name}): ${dto.reason.trim()}`,
          link: '/finance?tab=my-wallet',
        },
        ...cfoIds
          .filter((cid) => cid !== BigInt(actor.id))
          .map((cid) => ({
            userId: cid,
            type: NOTIFICATION_TYPES.MANUAL_ADJUSTMENT,
            title: `PM ${dto.adjustmentType} Review Needed (৳${amount.toLocaleString()})`,
            message: `${actor.fullName} applied ${dto.adjustmentType === 'BONUS' ? '+' : '-'}৳${amount.toLocaleString()} for ${employee.fullName} (${team.name}). Accept or modify in Budget Allocation.`,
            link: '/finance?tab=allocations',
          })),
      ]);

      return adj;
    });

    await this.auditLogsService.record({
      userId: actor.id,
      userName: actor.fullName,
      userEmail: actor.email,
      userRole: actor.roleName,
      module: 'FINANCE',
      action: 'MANUAL_ADJUSTMENT_ISSUED',
      entityType: 'MANUAL_ADJUSTMENT',
      entityId: created.id.toString(),
      description: `PM applied immediate ${dto.adjustmentType.toLowerCase()} (৳${amount.toLocaleString()}) to ${employee.fullName} in ${team.name}: ${dto.reason.trim()}`,
      ipAddress: reqCtx?.ipAddress,
      userAgent: reqCtx?.userAgent,
    });

    return {
      id: Number(created.id),
      status: created.status,
      message: `${dto.adjustmentType === 'BONUS' ? 'Bonus (+' : 'Penalty (-'}৳${amount.toLocaleString()}) applied immediately to ${employee.fullName}'s wallet (pending CFO review).`,
    };
  }

  async createManualAdjustment(
    dto: CreateManualAdjustmentDto,
    actor: AuthenticatedUser,
    reqCtx?: RequestContext,
  ) {
    const userId = BigInt(dto.userId);
    const employee = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        fullName: true,
        managedTeams: {
          where: { status: 'ACTIVE' },
          include: {
            projects: {
              where: { status: 'ACTIVE' },
              orderBy: { createdAt: 'desc' },
              take: 1,
            },
          },
        },
        teamMemberships: {
          where: { team: { status: 'ACTIVE' } },
          include: {
            team: {
              include: {
                projects: {
                  where: { status: 'ACTIVE' },
                  orderBy: { createdAt: 'desc' },
                  take: 1,
                },
              },
            },
          },
        },
      },
    });
    if (!employee) {
      throw new NotFoundException(`Employee #${dto.userId} not found`);
    }

    const amount = roundBdt(dto.amount);
    if (amount <= 0) {
      throw new BadRequestException('Adjustment amount must exceed 0');
    }

    const applyTiming = dto.applyTiming ?? (dto.teamId ? 'IMMEDIATE' : 'NEXT_PAYROLL');
    let resolvedTeam: {
      id: bigint;
      name: string;
      project: { id: bigint; name: string } | null;
    } | null = null;

    if (dto.teamId) {
      const teamRec = await this.prisma.team.findUnique({
        where: { id: BigInt(dto.teamId) },
        include: {
          projects: {
            where: { status: 'ACTIVE' },
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
        },
      });
      if (!teamRec || teamRec.status !== 'ACTIVE') {
        throw new BadRequestException('Selected team is not active');
      }
      resolvedTeam = {
        id: teamRec.id,
        name: teamRec.name,
        project: teamRec.projects[0]
          ? { id: teamRec.projects[0].id, name: teamRec.projects[0].name }
          : null,
      };
    } else if (applyTiming === 'IMMEDIATE') {
      const candidate =
        employee.teamMemberships[0]?.team ?? employee.managedTeams[0] ?? null;
      if (candidate) {
        resolvedTeam = {
          id: candidate.id,
          name: candidate.name,
          project: candidate.projects[0]
            ? { id: candidate.projects[0].id, name: candidate.projects[0].name }
            : null,
        };
      }
    }

    if (applyTiming === 'IMMEDIATE' && (!resolvedTeam || !resolvedTeam.project)) {
      throw new BadRequestException(
        'An active team/project budget is required for immediate manual bonuses or penalties. Choose a team or apply to Next Payroll.',
      );
    }

    const settings = await this.prisma.financeSettings.findFirst();
    const autoApprove =
      Boolean(actor.isProtected) ||
      actor.roleName.trim().toUpperCase() === 'CFO' ||
      settings?.requireApprovalForManualAdjustments === false;

    const created = await this.prisma.$transaction(async (tx) => {
      let activeBudgetId: bigint | null = null;
      if (applyTiming === 'IMMEDIATE' && resolvedTeam) {
        const budget = await this.applyImmediateAdjustmentInTx(tx, {
          userId,
          employeeName: employee.fullName,
          teamId: resolvedTeam.id,
          teamName: resolvedTeam.name,
          projectId: resolvedTeam.project?.id ?? null,
          projectName: resolvedTeam.project?.name ?? null,
          adjustmentType: dto.adjustmentType,
          amount,
          reason: dto.reason.trim(),
          actorId: BigInt(actor.id),
          approvedById: BigInt(actor.id),
        });
        activeBudgetId = budget.id;
      }

      const adj = await tx.manualAdjustment.create({
        data: {
          userId,
          teamId: resolvedTeam?.id ?? null,
          projectId: resolvedTeam?.project?.id ?? null,
          evaluationPeriodId: dto.evaluationPeriodId
            ? BigInt(dto.evaluationPeriodId)
            : null,
          budgetAllocationId: activeBudgetId,
          adjustmentType: dto.adjustmentType,
          category:
            dto.category?.trim() ||
            (dto.adjustmentType === 'BONUS' ? 'Manual Bonus' : 'Manual Penalty'),
          amount,
          reason: dto.reason.trim(),
          status:
            applyTiming === 'IMMEDIATE'
              ? 'APPROVED'
              : autoApprove
                ? 'APPROVED'
                : 'PENDING',
          applyTiming,
          issuedById: BigInt(actor.id),
          approvedById:
            applyTiming === 'IMMEDIATE' || autoApprove ? BigInt(actor.id) : null,
          approvedAt:
            applyTiming === 'IMMEDIATE' || autoApprove ? new Date() : null,
        },
      });

      if (applyTiming === 'IMMEDIATE') {
        await this.notificationsService.createManyInTx(tx, [
          {
            userId,
            type: NOTIFICATION_TYPES.MANUAL_ADJUSTMENT,
            title:
              dto.adjustmentType === 'BONUS'
                ? `Manual Bonus Credited: +৳${amount.toLocaleString()}`
                : `Manual Penalty Deducted: -৳${amount.toLocaleString()}`,
            message: `${actor.fullName} applied an immediate ${dto.adjustmentType.toLowerCase()} (৳${amount.toLocaleString()}): ${dto.reason.trim()}`,
            link: '/finance?tab=my-wallet',
          },
        ]);
      }

      return adj;
    });

    await this.auditLogsService.record({
      userId: actor.id,
      userName: actor.fullName,
      userEmail: actor.email,
      userRole: actor.roleName,
      module: 'FINANCE',
      action: 'MANUAL_ADJUSTMENT_ISSUED',
      entityType: 'MANUAL_ADJUSTMENT',
      entityId: created.id.toString(),
      description: `Issued ${applyTiming.toLowerCase()} ${dto.adjustmentType.toLowerCase()} (৳${amount.toLocaleString()}) for ${employee.fullName}: ${dto.reason.trim()}`,
      ipAddress: reqCtx?.ipAddress,
      userAgent: reqCtx?.userAgent,
    });

    return {
      id: Number(created.id),
      status: created.status,
      message:
        applyTiming === 'IMMEDIATE'
          ? `${dto.adjustmentType === 'BONUS' ? 'Manual bonus' : 'Manual penalty'} (৳${amount.toLocaleString()}) applied immediately to ${employee.fullName}'s wallet.`
          : `${dto.adjustmentType === 'BONUS' ? 'Manual bonus' : 'Manual penalty'} ${autoApprove ? 'approved for next payroll' : 'submitted for approval'}`,
    };
  }

  async approveManualAdjustment(
    adjustmentId: number,
    dto: ReviewDecisionDto,
    actor: AuthenticatedUser,
    reqCtx?: RequestContext,
  ) {
    const id = BigInt(adjustmentId);
    const updated = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.manualAdjustment.findUnique({ where: { id } });
      if (!existing) {
        throw new NotFoundException(
          `Manual adjustment #${adjustmentId} not found`,
        );
      }
      if (existing.status !== 'PENDING' && existing.status !== 'PROVISIONAL') {
        throw new ConflictException(
          `Adjustment #${adjustmentId} is already ${existing.status.toLowerCase()}`,
        );
      }

      const res = await tx.manualAdjustment.updateMany({
        where: { id, status: { in: ['PENDING', 'PROVISIONAL'] } },
        data: {
          status: 'APPROVED',
          approvedById: BigInt(actor.id),
          approvedAt: new Date(),
          reviewNote: dto?.note?.trim() || 'Accepted by CFO',
        },
      });
      if (res.count === 0) {
        throw new ConflictException('Adjustment was already processed');
      }

      const recipientNotifications = [
        {
          userId: existing.userId,
          type: NOTIFICATION_TYPES.MANUAL_ADJUSTMENT,
          title: `Manual ${existing.adjustmentType} Accepted`,
          message: `Your manual ${existing.adjustmentType.toLowerCase()} of ৳${roundBdt(existing.amount).toLocaleString()} was verified & accepted by ${actor.fullName}.`,
          link: '/finance?tab=my-wallet',
        },
      ];
      if (existing.issuedById !== existing.userId) {
        recipientNotifications.push({
          userId: existing.issuedById,
          type: NOTIFICATION_TYPES.MANUAL_ADJUSTMENT,
          title: `Manual ${existing.adjustmentType} Accepted (#${adjustmentId})`,
          message: `${actor.fullName} accepted your ৳${roundBdt(existing.amount).toLocaleString()} ${existing.adjustmentType.toLowerCase()} adjustment.`,
          link: '/finance?tab=salary',
        });
      }

      await this.notificationsService.createManyInTx(tx, recipientNotifications);

      return existing;
    });

    await this.auditLogsService.record({
      userId: actor.id,
      userName: actor.fullName,
      userEmail: actor.email,
      userRole: actor.roleName,
      module: 'FINANCE',
      action: 'MANUAL_ADJUSTMENT_APPROVED',
      entityType: 'MANUAL_ADJUSTMENT',
      entityId: String(adjustmentId),
      description: `Accepted manual ${updated.adjustmentType.toLowerCase()} #${adjustmentId} (৳${roundBdt(updated.amount).toLocaleString()})`,
      ipAddress: reqCtx?.ipAddress,
      userAgent: reqCtx?.userAgent,
    });

    return { message: `Accepted manual adjustment #${adjustmentId}.` };
  }

  async modifyManualAdjustment(
    adjustmentId: number,
    dto: ModifyManualAdjustmentDto,
    actor: AuthenticatedUser,
    reqCtx?: RequestContext,
  ) {
    const id = BigInt(adjustmentId);
    const nextAmount = roundBdt(dto.amount);
    if (nextAmount < 0) {
      throw new BadRequestException('Modified amount must be 0 or greater');
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.manualAdjustment.findUnique({
        where: { id },
        include: {
          user: { select: { id: true, fullName: true } },
          team: { select: { id: true, name: true } },
          project: { select: { id: true, name: true } },
        },
      });
      if (!existing) {
        throw new NotFoundException(
          `Manual adjustment #${adjustmentId} not found`,
        );
      }
      if (existing.status !== 'PENDING' && existing.status !== 'PROVISIONAL') {
        throw new ConflictException(
          `Adjustment #${adjustmentId} is already ${existing.status.toLowerCase()}`,
        );
      }

      const claimed = await tx.manualAdjustment.updateMany({
        where: { id, status: { in: ['PENDING', 'PROVISIONAL'] } },
        data: {
          amount: nextAmount,
          status: 'APPROVED',
          approvedById: BigInt(actor.id),
          approvedAt: new Date(),
          reviewNote:
            dto.note?.trim() ||
            `Modified by CFO from ৳${roundBdt(existing.amount).toLocaleString()} to ৳${nextAmount.toLocaleString()}`,
        },
      });
      if (claimed.count === 0) {
        throw new ConflictException('Adjustment was already processed');
      }

      const delta = roundBdt(nextAmount - existing.amount);

      if (existing.applyTiming === 'IMMEDIATE' && delta !== 0) {
        const wallet = await tx.employeeWallet.upsert({
          where: { userId: existing.userId },
          update: {},
          create: { userId: existing.userId },
        });
        const budget = existing.budgetAllocationId
          ? await tx.budgetAllocation.findUnique({
              where: { id: existing.budgetAllocationId },
            })
          : null;
        const fund = this.companyFundService
          ? await this.companyFundService.ensureFundInTx(tx)
          : await tx.companyFund.findFirst();

        const isBonus = existing.adjustmentType === 'BONUS';
        const walletEffect = isBonus ? delta : -delta;

        if (walletEffect < 0 && roundBdt(wallet.balance + walletEffect) < 0) {
          throw new BadRequestException(
            `${existing.user.fullName}'s wallet balance (৳${roundBdt(wallet.balance).toLocaleString()}) is insufficient for this modification.`,
          );
        }

        if (budget) {
          const prevSpent = roundBdt(budget.spentAmount);
          const nextSpent = roundBdt(Math.max(0, prevSpent + walletEffect));
          if (walletEffect > 0 && nextSpent > roundBdt(budget.allocatedAmount)) {
            throw new BadRequestException(
              `Insufficient remaining project budget for this increase.`,
            );
          }
          await tx.budgetAllocation.update({
            where: { id: budget.id },
            data: { spentAmount: nextSpent },
          });
          await tx.budgetAdjustmentHistory.create({
            data: {
              budgetAllocationId: budget.id,
              actionType: 'CFO_ADJUSTMENT_REVISION',
              amountDelta: -walletEffect,
              previousAllocated: budget.allocatedAmount,
              newAllocated: budget.allocatedAmount,
              previousSpent: prevSpent,
              newSpent: nextSpent,
              reason: `CFO revised adjustment #${adjustmentId} from ৳${roundBdt(existing.amount).toLocaleString()} to ৳${nextAmount.toLocaleString()}`,
              actorId: BigInt(actor.id),
            },
          });
        }

        await tx.employeeWallet.update({
          where: { userId: existing.userId },
          data: {
            balance: roundBdt(wallet.balance + walletEffect),
            ...(isBonus
              ? {
                  totalBonusesReceived: roundBdt(
                    Math.max(0, wallet.totalBonusesReceived + delta),
                  ),
                  totalEarnings: roundBdt(
                    Math.max(0, wallet.totalEarnings + delta),
                  ),
                }
              : {
                  totalPenaltiesDeducted: roundBdt(
                    Math.max(0, wallet.totalPenaltiesDeducted + delta),
                  ),
                }),
          },
        });

        if (fund) {
          await tx.companyFund.update({
            where: { id: fund.id },
            data: isBonus
              ? { totalBonusPaid: roundBdt(Math.max(0, fund.totalBonusPaid + delta)) }
              : {
                  totalPenaltyDeducted: roundBdt(
                    Math.max(0, fund.totalPenaltyDeducted + delta),
                  ),
                },
          });
        }

        const projectLabel =
          existing.project?.name ?? existing.team?.name ?? 'Project Budget';
        await tx.financeTransaction.create({
          data: {
            txReference: generateTxReference('ADJ'),
            txType: walletEffect > 0 ? 'ADJUSTMENT' : 'REVERSAL',
            direction: walletEffect > 0 ? 'CREDIT' : 'DEBIT',
            amount: roundBdt(Math.abs(delta)),
            sourceAccount:
              walletEffect > 0
                ? `Project Budget: ${projectLabel}`
                : `Employee Wallet: ${existing.user.fullName}`,
            destinationAccount:
              walletEffect > 0
                ? `Employee Wallet: ${existing.user.fullName}`
                : `Project Budget: ${projectLabel}`,
            teamId: existing.teamId,
            projectId: existing.projectId,
            employeeId: existing.userId,
            evaluationPeriodId: existing.evaluationPeriodId,
            budgetAllocationId: existing.budgetAllocationId,
            status: 'COMPLETED',
            description: `CFO modified ${existing.adjustmentType.toLowerCase()} #${adjustmentId} from ৳${roundBdt(existing.amount).toLocaleString()} to ৳${nextAmount.toLocaleString()}${dto.note ? ` (${dto.note.trim()})` : ''}`,
            initiatedById: existing.issuedById,
            approvedById: BigInt(actor.id),
          },
        });
      }

      await this.notificationsService.createManyInTx(tx, [
        {
          userId: existing.userId,
          type: NOTIFICATION_TYPES.MANUAL_ADJUSTMENT,
          title: `Manual ${existing.adjustmentType} Revised to ৳${nextAmount.toLocaleString()}`,
          message: `CFO adjusted your manual ${existing.adjustmentType.toLowerCase()} from ৳${roundBdt(existing.amount).toLocaleString()} to ৳${nextAmount.toLocaleString()}.`,
          link: '/finance?tab=my-wallet',
        },
        ...(existing.issuedById !== existing.userId
          ? [
              {
                userId: existing.issuedById,
                type: NOTIFICATION_TYPES.MANUAL_ADJUSTMENT,
                title: `PM ${existing.adjustmentType} Modified (#${adjustmentId})`,
                message: `CFO updated ${existing.user.fullName}'s ${existing.adjustmentType.toLowerCase()} from ৳${roundBdt(existing.amount).toLocaleString()} to ৳${nextAmount.toLocaleString()}.`,
                link: '/finance?tab=salary',
              },
            ]
          : []),
      ]);

      return { existing, oldAmount: roundBdt(existing.amount), nextAmount };
    });

    await this.auditLogsService.record({
      userId: actor.id,
      userName: actor.fullName,
      userEmail: actor.email,
      userRole: actor.roleName,
      module: 'FINANCE',
      action: 'MANUAL_ADJUSTMENT_MODIFIED',
      entityType: 'MANUAL_ADJUSTMENT',
      entityId: String(adjustmentId),
      description: `Modified manual ${result.existing.adjustmentType.toLowerCase()} #${adjustmentId} from ৳${result.oldAmount.toLocaleString()} to ৳${result.nextAmount.toLocaleString()}`,
      ipAddress: reqCtx?.ipAddress,
      userAgent: reqCtx?.userAgent,
    });

    return {
      message: `Modified adjustment #${adjustmentId} from ৳${result.oldAmount.toLocaleString()} to ৳${result.nextAmount.toLocaleString()}.`,
    };
  }

  async rejectManualAdjustment(
    adjustmentId: number,
    dto: RejectDecisionDto,
    actor: AuthenticatedUser,
    reqCtx?: RequestContext,
  ) {
    const id = BigInt(adjustmentId);
    const existing = await this.prisma.manualAdjustment.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(`Manual adjustment #${adjustmentId} not found`);
    }
    if (existing.status !== 'PENDING') {
      throw new ConflictException(
        `Adjustment #${adjustmentId} is already ${existing.status.toLowerCase()}`,
      );
    }

    await this.prisma.manualAdjustment.update({
      where: { id },
      data: {
        status: 'REJECTED',
        approvedById: BigInt(actor.id),
        approvedAt: new Date(),
        reviewNote: dto.note.trim(),
      },
    });

    await this.auditLogsService.record({
      userId: actor.id,
      userName: actor.fullName,
      userEmail: actor.email,
      userRole: actor.roleName,
      module: 'FINANCE',
      action: 'UPDATE',
      entityType: 'MANUAL_ADJUSTMENT',
      entityId: String(adjustmentId),
      description: `Rejected manual adjustment #${adjustmentId}: ${dto.note.trim()}`,
      ipAddress: reqCtx?.ipAddress,
      userAgent: reqCtx?.userAgent,
    });

    return { message: `Rejected manual adjustment #${adjustmentId}` };
  }

  async getAuditFilterOptions() {
    const [teams, projects, employees, periods] = await Promise.all([
      this.prisma.team.findMany({
        orderBy: { name: 'asc' },
        select: {
          id: true,
          name: true,
          projects: {
            where: { status: 'ACTIVE' },
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: { id: true, name: true },
          },
          pm: {
            select: {
              id: true,
              fullName: true,
              role: { select: { name: true } },
            },
          },
          members: {
            select: {
              user: {
                select: {
                  id: true,
                  fullName: true,
                  role: { select: { name: true } },
                },
              },
            },
          },
        },
      }),
      this.prisma.project.findMany({
        orderBy: { name: 'asc' },
        select: { id: true, name: true, teamId: true, status: true },
      }),
      this.prisma.user.findMany({
        where: { status: 'ACTIVE' },
        orderBy: { fullName: 'asc' },
        select: {
          id: true,
          fullName: true,
          role: { select: { name: true } },
        },
      }),
      this.prisma.evaluationPeriod.findMany({
        orderBy: { startAt: 'desc' },
        select: { id: true, label: true, periodKey: true },
      }),
    ]);

    return {
      teams: teams.map((t) => {
        const memberMap = new Map<
          number,
          { id: number; fullName: string; roleName: string }
        >();
        memberMap.set(Number(t.pm.id), {
          id: Number(t.pm.id),
          fullName: t.pm.fullName,
          roleName: t.pm.role.name,
        });
        for (const m of t.members) {
          memberMap.set(Number(m.user.id), {
            id: Number(m.user.id),
            fullName: m.user.fullName,
            roleName: m.user.role.name,
          });
        }
        return {
          id: Number(t.id),
          name: t.name,
          projectName: t.projects[0]?.name ?? null,
          members: Array.from(memberMap.values()),
        };
      }),
      projects: projects.map((p) => ({
        id: Number(p.id),
        name: p.name,
        teamId: p.teamId ? Number(p.teamId) : null,
      })),
      employees: employees.map((e) => ({
        id: Number(e.id),
        fullName: e.fullName,
        roleName: e.role.name,
      })),
      periods: periods.map((p) => ({
        id: Number(p.id),
        label: p.label,
        periodKey: p.periodKey,
      })),
    };
  }
}
