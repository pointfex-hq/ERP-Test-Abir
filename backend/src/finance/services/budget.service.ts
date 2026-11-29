import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthorizationService } from '../../authorization/authorization.service';
import { AuditLogsService } from '../../audit-logs/audit-logs.service';
import { PERMISSIONS } from '../../common/enums/permission.enum';
import { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { RequestContext } from '../../common/utils/request-context.util';
import {
  generateTxReference,
  NOTIFICATION_TYPES,
  roundBdt,
  WALLET_DEBIT_TYPES,
} from '../finance.constants';
import {
  AllocateProjectBudgetDto,
  CreateProjectBudgetRequestDto,
  RejectDecisionDto,
  ReviewDecisionDto,
  SetDeveloperCommitmentDto,
} from '../dto/finance-requests.dto';
import { CompanyFundService } from './company-fund.service';
import { FinanceSettingsService } from './finance-settings.service';
import { NotificationsService } from './notifications.service';

@Injectable()
export class BudgetService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authorizationService: AuthorizationService,
    private readonly auditLogsService: AuditLogsService,
    private readonly companyFundService: CompanyFundService,
    private readonly financeSettingsService: FinanceSettingsService,
    private readonly notificationsService: NotificationsService,
  ) {}

  computeProjectBudgetMetrics(
    allocation: { allocatedAmount: number; spentAmount: number } | null | undefined,
    commitments: Array<{ committedAmount: number; paidAmount: number }>,
  ) {
    const authorizedBudget = roundBdt(allocation?.allocatedAmount ?? 0);
    const allocatedToDevelopers = roundBdt(
      commitments.reduce((acc, c) => acc + c.committedAmount, 0),
    );
    const releasedPaid = roundBdt(allocation?.spentAmount ?? 0);
    const unpaidCommitments = roundBdt(
      commitments.reduce(
        (acc, c) => acc + Math.max(0, c.committedAmount - c.paidAmount),
        0,
      ),
    );
    const remainingReserve = roundBdt(
      Math.max(0, authorizedBudget - allocatedToDevelopers),
    );
    const availableToRelease = roundBdt(
      Math.max(0, authorizedBudget - releasedPaid - unpaidCommitments),
    );

    return {
      authorizedBudget,
      allocatedToDevelopers,
      releasedPaid,
      remainingReserve,
      unpaidCommitments,
      availableToRelease,
    };
  }

  async assertCanAccessTeamBudget(teamId: bigint, actor: AuthenticatedUser) {
    const team = await this.prisma.team.findUnique({
      where: { id: teamId },
      include: {
        pm: {
          select: {
            id: true,
            fullName: true,
            email: true,
            profilePicture: true,
            role: { select: { id: true, name: true } },
          },
        },
        members: {
          include: {
            user: {
              select: {
                id: true,
                fullName: true,
                email: true,
                profilePicture: true,
                role: { select: { id: true, name: true } },
              },
            },
          },
          orderBy: { joinedAt: 'asc' },
        },
        projects: {
          where: { status: 'ACTIVE' },
          orderBy: { createdAt: 'desc' },
          select: { id: true, name: true, status: true },
        },
      },
    });

    if (!team) {
      throw new NotFoundException(`Team #${teamId.toString()} not found`);
    }

    if (actor.isProtected) {
      return team;
    }

    const perms = await this.authorizationService.getEffectivePermissions(
      actor.id,
    );
    const isBudgetAdmin = perms.includes(PERMISSIONS.FINANCE_MANAGE_BUDGETS);
    if (isBudgetAdmin) {
      return team;
    }

    if (team.pmId === BigInt(actor.id)) {
      return team;
    }

    const isApmMember =
      actor.roleName.trim().toLowerCase() === 'assistant project manager' &&
      team.members.some((m) => m.userId === BigInt(actor.id));
    if (isApmMember) {
      return team;
    }

    throw new ForbiddenException(
      'You are only authorized to access budgets and payroll for teams assigned to you.',
    );
  }

  async listMyManagedTeams(actor: AuthenticatedUser) {
    const actorId = BigInt(actor.id);
    const pmTeams = await this.prisma.team.findMany({
      where: { status: 'ACTIVE', pmId: actorId },
      orderBy: { name: 'asc' },
      include: {
        projects: {
          where: { status: 'ACTIVE' },
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { id: true, name: true },
        },
      },
    });

    let teams = pmTeams;

    if (teams.length === 0 && !actor.isProtected) {
      if (actor.roleName.trim().toLowerCase() === 'assistant project manager') {
        teams = await this.prisma.team.findMany({
          where: {
            status: 'ACTIVE',
            members: { some: { userId: actorId } },
          },
          orderBy: { name: 'asc' },
          include: {
            projects: {
              where: { status: 'ACTIVE' },
              orderBy: { createdAt: 'desc' },
              take: 1,
              select: { id: true, name: true },
            },
          },
        });
      }
    }

    if (teams.length === 0 && actor.isProtected) {
      teams = await this.prisma.team.findMany({
        where: { status: 'ACTIVE' },
        orderBy: { name: 'asc' },
        include: {
          projects: {
            where: { status: 'ACTIVE' },
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: { id: true, name: true },
          },
        },
      });
    }

    return teams.map((t) => ({
      id: Number(t.id),
      name: t.name,
      project: t.projects[0]
        ? { id: Number(t.projects[0].id), name: t.projects[0].name }
        : null,
    }));
  }

  async listAllProjectBudgets() {
    const [fundOverview, teams, budgetRequests] = await Promise.all([
      this.companyFundService.getOverview(),
      this.prisma.team.findMany({
        where: { status: 'ACTIVE' },
        orderBy: { name: 'asc' },
        include: {
          pm: {
            select: {
              id: true,
              fullName: true,
              email: true,
              profilePicture: true,
              role: { select: { name: true } },
            },
          },
          projects: {
            where: { status: 'ACTIVE' },
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: { id: true, name: true },
          },
          budgetAllocations: {
            where: { status: 'ACTIVE' },
            orderBy: { createdAt: 'desc' },
            include: {
              developerCommitments: true,
              history: {
                orderBy: { createdAt: 'desc' },
                take: 5,
                include: { actor: { select: { fullName: true } } },
              },
            },
          },
        },
      }),
      this.prisma.projectBudgetRequest.findMany({
        orderBy: { createdAt: 'desc' },
        take: 100,
        include: {
          team: { select: { id: true, name: true } },
          project: { select: { id: true, name: true } },
          requestedBy: {
            select: { id: true, fullName: true, role: { select: { name: true } } },
          },
          reviewedBy: { select: { id: true, fullName: true } },
        },
      }),
    ]);

    return {
      remainingCompanyReserve: fundOverview.remainingCompanyReserve,
      projects: teams.map((t) => {
        const project = t.projects[0] ?? null;
        const activeBudget =
          t.budgetAllocations.find(
            (b) => !project || b.projectId === project.id,
          ) ??
          t.budgetAllocations[0] ??
          null;
        const metrics = this.computeProjectBudgetMetrics(
          activeBudget,
          activeBudget?.developerCommitments ?? [],
        );

        return {
          ...metrics,
          remainingBudget: roundBdt(
            Math.max(0, metrics.authorizedBudget - metrics.releasedPaid),
          ),
          teamId: Number(t.id),
          teamName: t.name,
          projectId: project ? Number(project.id) : null,
          projectName: project?.name ?? 'No Active Project',
          pm: {
            id: Number(t.pm.id),
            fullName: t.pm.fullName,
            email: t.pm.email,
            profilePicture: t.pm.profilePicture,
            roleName: t.pm.role.name,
          },
          budgetAllocationId: activeBudget ? Number(activeBudget.id) : null,
          roundLabel: activeBudget?.roundLabel ?? null,
          recentHistory: (activeBudget?.history ?? []).map((h) => ({
            id: Number(h.id),
            actionType: h.actionType,
            amountDelta: roundBdt(h.amountDelta),
            previousAllocated: roundBdt(h.previousAllocated),
            newAllocated: roundBdt(h.newAllocated),
            reason: h.reason,
            actorName: h.actor?.fullName ?? 'System',
            createdAt: h.createdAt,
          })),
        };
      }),
      budgetRequests: budgetRequests.map((r) => ({
        id: Number(r.id),
        teamId: Number(r.teamId),
        teamName: r.team.name,
        projectId: r.projectId ? Number(r.projectId) : null,
        projectName: r.project?.name ?? null,
        amount: roundBdt(r.amount),
        reason: r.reason,
        status: r.status,
        reviewNote: r.reviewNote,
        reviewedAt: r.reviewedAt,
        createdAt: r.createdAt,
        requestedBy: {
          id: Number(r.requestedBy.id),
          fullName: r.requestedBy.fullName,
          roleName: r.requestedBy.role.name,
        },
        reviewedBy: r.reviewedBy
          ? { id: Number(r.reviewedBy.id), fullName: r.reviewedBy.fullName }
          : null,
      })),
    };
  }

  private async allocateBudgetInTx(
    tx: Prisma.TransactionClient,
    params: {
      teamId: bigint;
      teamName: string;
      pmId: bigint;
      projectId: bigint | null;
      projectName: string | null;
      amount: number;
      reason: string;
      roundLabel?: string;
      evaluationPeriodId?: bigint | null;
      initiatedById: bigint;
      approvedById: bigint;
    },
  ) {
    const amount = roundBdt(params.amount);
    if (amount <= 0) {
      throw new BadRequestException('Budget allocation amount must exceed 0');
    }

    const fund = await this.companyFundService.ensureFundInTx(tx);
    if (fund.currentBalance < amount) {
      throw new BadRequestException(
        `Insufficient Company Fund balance. Available reserve is ৳${roundBdt(fund.currentBalance).toLocaleString()}, requested ৳${amount.toLocaleString()}.`,
      );
    }

    const deducted = await tx.companyFund.updateMany({
      where: {
        id: fund.id,
        currentBalance: { gte: amount },
      },
      data: {
        currentBalance: { decrement: amount },
      },
    });
    if (deducted.count === 0) {
      throw new BadRequestException(
        'Insufficient Company Fund balance to allocate this project budget.',
      );
    }

    const existing = await tx.budgetAllocation.findFirst({
      where: params.projectId
        ? { teamId: params.teamId, projectId: params.projectId, status: 'ACTIVE' }
        : { teamId: params.teamId, status: 'ACTIVE' },
      orderBy: { createdAt: 'desc' },
    });

    const isAdditional = Boolean(existing);
    const previousAllocated = roundBdt(existing?.allocatedAmount ?? 0);
    const newAllocated = roundBdt(previousAllocated + amount);
    const previousSpent = roundBdt(existing?.spentAmount ?? 0);

    const allocation = existing
      ? await tx.budgetAllocation.update({
          where: { id: existing.id },
          data: {
            allocatedAmount: newAllocated,
            note: params.reason,
          },
        })
      : await tx.budgetAllocation.create({
          data: {
            teamId: params.teamId,
            projectId: params.projectId,
            evaluationPeriodId: params.evaluationPeriodId ?? null,
            roundLabel: params.roundLabel?.trim() || 'Active Project Budget',
            allocatedAmount: newAllocated,
            spentAmount: 0,
            status: 'ACTIVE',
            note: params.reason,
            createdById: params.approvedById,
          },
        });

    const actionType = isAdditional
      ? 'ADDITIONAL_ALLOCATION'
      : 'INITIAL_ALLOCATION';
    const txType = isAdditional
      ? 'ADDITIONAL_BUDGET_ALLOCATION'
      : 'PROJECT_BUDGET_ALLOCATION';

    await tx.budgetAdjustmentHistory.create({
      data: {
        budgetAllocationId: allocation.id,
        actionType,
        amountDelta: amount,
        previousAllocated,
        newAllocated,
        previousSpent,
        newSpent: previousSpent,
        reason: params.reason,
        actorId: params.approvedById,
      },
    });

    const targetLabel = params.projectName
      ? `${params.projectName} (${params.teamName})`
      : params.teamName;

    await tx.financeTransaction.create({
      data: {
        txReference: generateTxReference('BDG'),
        txType,
        direction: 'CREDIT',
        amount,
        sourceAccount: 'Company Fund',
        destinationAccount: `Project Budget: ${targetLabel}`,
        teamId: params.teamId,
        projectId: params.projectId,
        evaluationPeriodId: params.evaluationPeriodId ?? null,
        budgetAllocationId: allocation.id,
        status: 'COMPLETED',
        description: params.reason,
        initiatedById: params.initiatedById,
        approvedById: params.approvedById,
      },
    });

    await this.notificationsService.createManyInTx(tx, [
      {
        userId: params.pmId,
        type: NOTIFICATION_TYPES.BUDGET_ALLOCATED,
        title: `Budget Allocated: +৳${amount.toLocaleString()}`,
        message: `CFO allocated ৳${amount.toLocaleString()} to ${targetLabel}. Authorized budget is now ৳${newAllocated.toLocaleString()}.`,
        link: `/finance?tab=project-budget&teamId=${params.teamId.toString()}`,
        metadata: {
          teamId: Number(params.teamId),
          projectId: params.projectId ? Number(params.projectId) : null,
          amount,
          newAuthorizedBudget: newAllocated,
        },
      },
    ]);

    return { allocation, isAdditional, newAllocated };
  }

  async allocateProjectBudget(
    dto: AllocateProjectBudgetDto,
    actor: AuthenticatedUser,
    reqCtx?: RequestContext,
  ) {
    const project = await this.prisma.project.findUnique({
      where: { id: BigInt(dto.projectId) },
      select: {
        id: true,
        name: true,
        status: true,
        teamId: true,
        team: {
          select: { id: true, name: true, pmId: true, status: true },
        },
      },
    });

    if (!project || !project.teamId) {
      throw new NotFoundException(
        `Project #${dto.projectId} with an assigned development team was not found`,
      );
    }

    if (project.status === 'ARCHIVED') {
      throw new BadRequestException(
        `Cannot allocate budget to archived project "${project.name}". Restore the project first.`,
      );
    }

    const team =
      project.team ??
      (this.prisma.team?.findUnique
        ? await this.prisma.team.findUnique({
            where: { id: project.teamId },
            select: { id: true, name: true, pmId: true, status: true },
          })
        : { id: project.teamId, name: 'Team', pmId: BigInt(0), status: 'ACTIVE' });

    if (!team) {
      throw new NotFoundException('Assigned team not found for this project');
    }

    if (team.status === 'DISSOLVED') {
      throw new BadRequestException(
        `Cannot allocate budget to dissolved team "${team.name}".`,
      );
    }

    const amount = roundBdt(dto.amount);
    const res = await this.prisma.$transaction((tx) =>
      this.allocateBudgetInTx(tx, {
        teamId: team.id,
        teamName: team.name,
        pmId: team.pmId,
        projectId: project.id,
        projectName: project.name,
        amount,
        reason: dto.reason.trim(),
        roundLabel: dto.roundLabel,
        evaluationPeriodId: dto.evaluationPeriodId
          ? BigInt(dto.evaluationPeriodId)
          : null,
        initiatedById: BigInt(actor.id),
        approvedById: BigInt(actor.id),
      }),
    );

    await this.auditLogsService.record({
      userId: actor.id,
      userName: actor.fullName,
      userEmail: actor.email,
      userRole: actor.roleName,
      module: 'FINANCE',
      action: res.isAdditional ? 'BUDGET_ADJUSTED' : 'BUDGET_ALLOCATED',
      entityType: 'BUDGET_ALLOCATION',
      entityId: res.allocation.id.toString(),
      description: `Allocated ৳${amount.toLocaleString()} to ${project.name} (${team.name}). Total authorized: ৳${res.newAllocated.toLocaleString()}`,
      ipAddress: reqCtx?.ipAddress,
      userAgent: reqCtx?.userAgent,
    });

    return {
      budgetAllocationId: Number(res.allocation.id),
      newAuthorizedBudget: res.newAllocated,
      message: `Allocated ৳${amount.toLocaleString()} to ${project.name} (${team.name}).`,
    };
  }

  async getTeamBudgetWorkspace(teamIdNum: number, actor: AuthenticatedUser) {
    const team = await this.assertCanAccessTeamBudget(BigInt(teamIdNum), actor);
    const project = team.projects[0] ?? null;

    const activeBudget = await this.prisma.budgetAllocation.findFirst({
      where: project
        ? { teamId: team.id, projectId: project.id, status: 'ACTIVE' }
        : { teamId: team.id, status: 'ACTIVE' },
      orderBy: { createdAt: 'desc' },
      include: {
        developerCommitments: true,
        history: {
          orderBy: { createdAt: 'desc' },
          take: 50,
          include: { actor: { select: { fullName: true } } },
        },
      },
    });

    const commitments = activeBudget?.developerCommitments ?? [];
    const summary = this.computeProjectBudgetMetrics(activeBudget, commitments);
    const commitmentMap = new Map(
      commitments.map((c) => [c.userId.toString(), c]),
    );

    const rosterMap = new Map<
      string,
      {
        id: bigint;
        fullName: string;
        email: string;
        profilePicture: string | null;
        roleName: string;
        isPm: boolean;
      }
    >();
    rosterMap.set(team.pm.id.toString(), {
      id: team.pm.id,
      fullName: team.pm.fullName,
      email: team.pm.email,
      profilePicture: team.pm.profilePicture,
      roleName: team.pm.role.name,
      isPm: true,
    });
    for (const m of team.members) {
      if (!rosterMap.has(m.user.id.toString())) {
        rosterMap.set(m.user.id.toString(), {
          id: m.user.id,
          fullName: m.user.fullName,
          email: m.user.email,
          profilePicture: m.user.profilePicture,
          roleName: m.user.role.name,
          isPm: false,
        });
      }
    }

    const members = await Promise.all(
      Array.from(rosterMap.values()).map(async (member) => {
        const policy =
          await this.financeSettingsService.resolveEmployeeCompensationPolicy(
            member.id,
          );
        const comm = commitmentMap.get(member.id.toString());
        const allocatedCommitted = roundBdt(comm?.committedAmount ?? 0);
        const totalPaid = roundBdt(comm?.paidAmount ?? 0);
        const remainingCommitted = roundBdt(
          Math.max(0, allocatedCommitted - totalPaid),
        );
        return {
          userId: Number(member.id),
          fullName: member.fullName,
          email: member.email,
          profilePicture: member.profilePicture,
          roleName: policy.roleName,
          isPm: member.isPm,
          currentSalaryAllowance: policy.baseSalary,
          isSalaryOverride: policy.isOverride,
          allocatedCommitted,
          totalPaid,
          remainingCommitted,
        };
      }),
    );

    const [ledger, budgetRequests] = await Promise.all([
      this.prisma.financeTransaction.findMany({
        where: { teamId: team.id },
        orderBy: { createdAt: 'desc' },
        take: 100,
        include: {
          employee: { select: { id: true, fullName: true } },
          initiatedBy: { select: { fullName: true } },
          approvedBy: { select: { fullName: true } },
        },
      }),
      this.prisma.projectBudgetRequest.findMany({
        where: { teamId: team.id },
        orderBy: { createdAt: 'desc' },
        take: 50,
        include: {
          requestedBy: { select: { fullName: true } },
          reviewedBy: { select: { fullName: true } },
        },
      }),
    ]);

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
      budgetAllocationId: activeBudget ? Number(activeBudget.id) : null,
      roundLabel: activeBudget?.roundLabel ?? null,
      summary: {
        ...summary,
        remainingBudget: roundBdt(
          Math.max(0, summary.authorizedBudget - summary.releasedPaid),
        ),
      },
      members,
      ledger: ledger.map((tx) => ({
        id: Number(tx.id),
        txReference: tx.txReference,
        txType: tx.txType,
        direction: tx.direction,
        amount: roundBdt(tx.amount),
        status: tx.status,
        description: tx.description,
        employeeName: tx.employee?.fullName ?? null,
        employeeId: tx.employee ? Number(tx.employee.id) : null,
        sourceAccount: tx.sourceAccount,
        destinationAccount: tx.destinationAccount,
        initiatedByName: tx.initiatedBy?.fullName ?? 'System',
        approvedByName: tx.approvedBy?.fullName ?? null,
        createdAt: tx.createdAt,
      })),
      adjustmentHistory: (activeBudget?.history ?? []).map((h) => ({
        id: Number(h.id),
        actionType: h.actionType,
        amountDelta: roundBdt(h.amountDelta),
        previousAllocated: roundBdt(h.previousAllocated),
        newAllocated: roundBdt(h.newAllocated),
        reason: h.reason,
        actorName: h.actor?.fullName ?? 'System',
        createdAt: h.createdAt,
      })),
      budgetRequests: budgetRequests.map((r) => ({
        id: Number(r.id),
        amount: roundBdt(r.amount),
        reason: r.reason,
        status: r.status,
        reviewNote: r.reviewNote,
        requestedByName: r.requestedBy.fullName,
        reviewedByName: r.reviewedBy?.fullName ?? null,
        reviewedAt: r.reviewedAt,
        createdAt: r.createdAt,
      })),
    };
  }

  async getTeamMemberPaymentHistory(
    teamIdNum: number,
    userIdNum: number,
    actor: AuthenticatedUser,
  ) {
    const team = await this.assertCanAccessTeamBudget(BigInt(teamIdNum), actor);
    const userId = BigInt(userIdNum);

    const isTeamParticipant =
      team.pmId === userId || team.members.some((m) => m.userId === userId);
    if (!isTeamParticipant) {
      throw new NotFoundException(
        `Member #${userIdNum} does not belong to ${team.name}`,
      );
    }

    const memberRecord =
      team.pmId === userId
        ? team.pm
        : team.members.find((m) => m.userId === userId)?.user ?? null;

    const [payrollItems, transactions] = await Promise.all([
      this.prisma.payrollItem.findMany({
        where: {
          teamId: team.id,
          userId,
          status: 'PAID',
        },
        orderBy: { paidAt: 'desc' },
        include: {
          payrollRun: {
            select: {
              evaluationPeriod: { select: { label: true } },
            },
          },
          evaluationPeriod: { select: { label: true } },
        },
      }),
      this.prisma.financeTransaction.findMany({
        where: {
          teamId: team.id,
          employeeId: userId,
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
        include: {
          team: { select: { name: true } },
          project: { select: { name: true } },
          evaluationPeriod: { select: { label: true } },
        },
      }),
    ]);

    return {
      teamName: team.name,
      member: memberRecord
        ? {
            id: Number(memberRecord.id),
            fullName: memberRecord.fullName,
            email: memberRecord.email,
            profilePicture: memberRecord.profilePicture,
            roleName: memberRecord.role.name,
          }
        : null,
      payrollPayments: payrollItems.map((pi) => ({
        id: Number(pi.id),
        periodLabel:
          pi.evaluationPeriod.label ?? pi.payrollRun.evaluationPeriod.label,
        baseSalary: roundBdt(pi.baseSalarySnapshot),
        kpiBonus: roundBdt(pi.kpiBonusAmount),
        kpiPenalty: roundBdt(pi.kpiPenaltyAmount),
        manualBonus: roundBdt(pi.manualBonusAmount),
        manualPenalty: roundBdt(pi.manualPenaltyAmount),
        netEarnings: roundBdt(pi.netEarnings),
        paidAt: pi.paidAt,
      })),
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

  async setDeveloperCommitment(
    teamIdNum: number,
    dto: SetDeveloperCommitmentDto,
    actor: AuthenticatedUser,
    reqCtx?: RequestContext,
  ) {
    const team = await this.assertCanAccessTeamBudget(BigInt(teamIdNum), actor);
    const targetUserId = BigInt(dto.userId);

    const isTeamParticipant =
      team.pmId === targetUserId ||
      team.members.some((m) => m.userId === targetUserId);
    if (!isTeamParticipant) {
      throw new BadRequestException(
        `User #${dto.userId} is not a member of ${team.name}`,
      );
    }

    const targetMember =
      team.pmId === targetUserId
        ? team.pm
        : team.members.find((m) => m.userId === targetUserId)!.user;

    const project = team.projects[0] ?? null;
    const committedAmount = roundBdt(dto.committedAmount);

    await this.prisma.$transaction(async (tx) => {
      const activeBudget = await tx.budgetAllocation.findFirst({
        where: project
          ? { teamId: team.id, projectId: project.id, status: 'ACTIVE' }
          : { teamId: team.id, status: 'ACTIVE' },
        include: { developerCommitments: true },
        orderBy: { createdAt: 'desc' },
      });

      if (!activeBudget) {
        throw new BadRequestException(
          `No active budget allocated to ${project?.name ?? team.name}. Request project budget from the CFO first.`,
        );
      }

      const existing = activeBudget.developerCommitments.find(
        (c) => c.userId === targetUserId,
      );
      const alreadyPaid = roundBdt(existing?.paidAmount ?? 0);
      if (committedAmount < alreadyPaid) {
        throw new BadRequestException(
          `Committed amount (৳${committedAmount.toLocaleString()}) cannot be less than already paid total (৳${alreadyPaid.toLocaleString()}).`,
        );
      }

      const otherCommitted = activeBudget.developerCommitments
        .filter((c) => c.userId !== targetUserId)
        .reduce((acc, c) => acc + c.committedAmount, 0);

      if (
        roundBdt(otherCommitted + committedAmount) >
        roundBdt(activeBudget.allocatedAmount)
      ) {
        const availableForCommitments = roundBdt(
          Math.max(0, activeBudget.allocatedAmount - otherCommitted),
        );
        throw new BadRequestException(
          `Insufficient Authorized Budget reserve. Maximum commitment available for ${targetMember.fullName} is ৳${availableForCommitments.toLocaleString()}.`,
        );
      }

      await tx.developerBudgetCommitment.upsert({
        where: {
          budgetAllocationId_userId: {
            budgetAllocationId: activeBudget.id,
            userId: targetUserId,
          },
        },
        update: {
          committedAmount,
          note: dto.note?.trim() || null,
          updatedById: BigInt(actor.id),
        },
        create: {
          budgetAllocationId: activeBudget.id,
          userId: targetUserId,
          committedAmount,
          paidAmount: 0,
          note: dto.note?.trim() || null,
          updatedById: BigInt(actor.id),
        },
      });
    });

    await this.auditLogsService.record({
      userId: actor.id,
      userName: actor.fullName,
      userEmail: actor.email,
      userRole: actor.roleName,
      module: 'FINANCE',
      action: 'BUDGET_ADJUSTED',
      entityType: 'DEVELOPER_COMMITMENT',
      entityId: `${teamIdNum}:${dto.userId}`,
      description: `Set developer budget commitment for ${targetMember.fullName} in ${team.name} to ৳${committedAmount.toLocaleString()}`,
      ipAddress: reqCtx?.ipAddress,
      userAgent: reqCtx?.userAgent,
    });

    return this.getTeamBudgetWorkspace(teamIdNum, actor);
  }

  async requestAdditionalBudget(
    dto: CreateProjectBudgetRequestDto,
    actor: AuthenticatedUser,
    reqCtx?: RequestContext,
  ) {
    const team = await this.assertCanAccessTeamBudget(
      BigInt(dto.teamId),
      actor,
    );
    if (team.status === 'DISSOLVED') {
      throw new BadRequestException(
        `Team "${team.name}" is dissolved and cannot request additional budget.`,
      );
    }
    const project = dto.projectId
      ? team.projects.find((p) => p.id === BigInt(dto.projectId!)) ??
        team.projects[0] ??
        null
      : team.projects[0] ?? null;

    if (!project || project.status === 'ARCHIVED') {
      throw new BadRequestException(
        `Cannot request additional budget because "${team.name}" does not have an active project.`,
      );
    }

    const amount = roundBdt(dto.amount);
    if (amount <= 0) {
      throw new BadRequestException('Requested amount must exceed 0');
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const req = await tx.projectBudgetRequest.create({
        data: {
          teamId: team.id,
          projectId: project?.id ?? null,
          amount,
          reason: dto.reason.trim(),
          status: 'PENDING',
          requestedById: BigInt(actor.id),
        },
      });

      const cfoIds =
        await this.notificationsService.findRecipientIdsByPermissionInTx(
          tx,
          PERMISSIONS.FINANCE_MANAGE_BUDGETS,
          true,
        );

      await this.notificationsService.createManyInTx(
        tx,
        cfoIds
          .filter((uid) => uid !== BigInt(actor.id))
          .map((uid) => ({
            userId: uid,
            type: NOTIFICATION_TYPES.BUDGET_REQUEST,
            title: `Budget Request: ${team.name} (৳${amount.toLocaleString()})`,
            message: `${actor.fullName} requested ৳${amount.toLocaleString()} additional budget for ${project?.name ?? team.name}: ${dto.reason.trim()}`,
            link: '/finance?tab=allocations',
            metadata: {
              budgetRequestId: Number(req.id),
              teamId: Number(team.id),
              amount,
            },
          })),
      );

      return req;
    });

    await this.auditLogsService.record({
      userId: actor.id,
      userName: actor.fullName,
      userEmail: actor.email,
      userRole: actor.roleName,
      module: 'FINANCE',
      action: 'BUDGET_ADJUSTED',
      entityType: 'PROJECT_BUDGET_REQUEST',
      entityId: created.id.toString(),
      description: `Requested ৳${amount.toLocaleString()} additional project budget for ${project?.name ?? team.name}: ${dto.reason.trim()}`,
      ipAddress: reqCtx?.ipAddress,
      userAgent: reqCtx?.userAgent,
    });

    return {
      id: Number(created.id),
      status: created.status,
      message: `Additional budget request submitted to CFO for ${project?.name ?? team.name}.`,
    };
  }

  async approveBudgetRequest(
    requestIdNum: number,
    dto: ReviewDecisionDto,
    actor: AuthenticatedUser,
    reqCtx?: RequestContext,
  ) {
    const id = BigInt(requestIdNum);
    const res = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.projectBudgetRequest.findUnique({
        where: { id },
        include: {
          team: { select: { id: true, name: true, pmId: true, status: true } },
          project: { select: { id: true, name: true, status: true } },
        },
      });
      if (!existing) {
        throw new NotFoundException(
          `Budget request #${requestIdNum} not found`,
        );
      }
      if (existing.team.status === 'DISSOLVED') {
        throw new BadRequestException(
          `Cannot approve budget request because team "${existing.team.name}" is dissolved.`,
        );
      }
      if (existing.project?.status === 'ARCHIVED') {
        throw new BadRequestException(
          `Cannot approve budget request because project "${existing.project.name}" is archived.`,
        );
      }
      if (existing.status !== 'PENDING') {
        throw new ConflictException(
          `Budget request #${requestIdNum} has already been ${existing.status.toLowerCase()}`,
        );
      }

      const claimed = await tx.projectBudgetRequest.updateMany({
        where: { id, status: 'PENDING' },
        data: {
          status: 'APPROVED',
          reviewedById: BigInt(actor.id),
          reviewNote: dto?.note?.trim() || null,
          reviewedAt: new Date(),
        },
      });
      if (claimed.count === 0) {
        throw new ConflictException(
          `Budget request #${requestIdNum} was already reviewed`,
        );
      }

      const allocated = await this.allocateBudgetInTx(tx, {
        teamId: existing.teamId,
        teamName: existing.team.name,
        pmId: existing.team.pmId,
        projectId: existing.projectId,
        projectName: existing.project?.name ?? null,
        amount: existing.amount,
        reason: `Approved PM request: ${existing.reason}${dto?.note ? ` (${dto.note.trim()})` : ''}`,
        initiatedById: existing.requestedById,
        approvedById: BigInt(actor.id),
      });

      if (existing.requestedById !== existing.team.pmId) {
        await this.notificationsService.createManyInTx(tx, [
          {
            userId: existing.requestedById,
            type: NOTIFICATION_TYPES.BUDGET_DECISION,
            title: `Budget Request Approved (+৳${roundBdt(existing.amount).toLocaleString()})`,
            message: `Your budget request for ${existing.project?.name ?? existing.team.name} was approved by ${actor.fullName}.`,
            link: `/finance?tab=project-budget&teamId=${existing.teamId.toString()}`,
          },
        ]);
      }

      return { existing, allocated };
    });

    await this.auditLogsService.record({
      userId: actor.id,
      userName: actor.fullName,
      userEmail: actor.email,
      userRole: actor.roleName,
      module: 'FINANCE',
      action: 'BUDGET_ALLOCATED',
      entityType: 'PROJECT_BUDGET_REQUEST',
      entityId: String(requestIdNum),
      description: `Approved additional budget request #${requestIdNum} (৳${roundBdt(res.existing.amount).toLocaleString()}) for ${res.existing.project?.name ?? res.existing.team.name}`,
      ipAddress: reqCtx?.ipAddress,
      userAgent: reqCtx?.userAgent,
    });

    return {
      message: `Approved budget request #${requestIdNum} (+৳${roundBdt(res.existing.amount).toLocaleString()} added to ${res.existing.project?.name ?? res.existing.team.name}).`,
    };
  }

  async rejectBudgetRequest(
    requestIdNum: number,
    dto: RejectDecisionDto,
    actor: AuthenticatedUser,
    reqCtx?: RequestContext,
  ) {
    const id = BigInt(requestIdNum);
    const existing = await this.prisma.$transaction(async (tx) => {
      const req = await tx.projectBudgetRequest.findUnique({
        where: { id },
        include: {
          team: { select: { name: true } },
          project: { select: { name: true } },
        },
      });
      if (!req) {
        throw new NotFoundException(
          `Budget request #${requestIdNum} not found`,
        );
      }
      if (req.status !== 'PENDING') {
        throw new ConflictException(
          `Budget request #${requestIdNum} has already been ${req.status.toLowerCase()}`,
        );
      }

      const claimed = await tx.projectBudgetRequest.updateMany({
        where: { id, status: 'PENDING' },
        data: {
          status: 'REJECTED',
          reviewedById: BigInt(actor.id),
          reviewNote: dto.note.trim(),
          reviewedAt: new Date(),
        },
      });
      if (claimed.count === 0) {
        throw new ConflictException(
          `Budget request #${requestIdNum} was already reviewed`,
        );
      }

      await this.notificationsService.createManyInTx(tx, [
        {
          userId: req.requestedById,
          type: NOTIFICATION_TYPES.BUDGET_DECISION,
          title: `Budget Request Rejected (${req.team.name})`,
          message: `Your request for ৳${roundBdt(req.amount).toLocaleString()} was rejected by ${actor.fullName}: ${dto.note.trim()}`,
          link: `/finance?tab=project-budget&teamId=${req.teamId.toString()}`,
        },
      ]);

      return req;
    });

    await this.auditLogsService.record({
      userId: actor.id,
      userName: actor.fullName,
      userEmail: actor.email,
      userRole: actor.roleName,
      module: 'FINANCE',
      action: 'BUDGET_ADJUSTED',
      entityType: 'PROJECT_BUDGET_REQUEST',
      entityId: String(requestIdNum),
      description: `Rejected budget request #${requestIdNum} (${existing.project?.name ?? existing.team.name}): ${dto.note.trim()}`,
      ipAddress: reqCtx?.ipAddress,
      userAgent: reqCtx?.userAgent,
    });

    return { message: `Rejected additional budget request #${requestIdNum}.` };
  }
}
