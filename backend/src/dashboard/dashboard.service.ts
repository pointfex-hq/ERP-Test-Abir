import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuthorizationService } from '../authorization/authorization.service';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import { PERMISSIONS } from '../common/enums/permission.enum';
import { UserStatus } from '../common/enums/user-status.enum';
import { WalletAuditService } from '../finance/services/wallet-audit.service';
import { CompanyFundService } from '../finance/services/company-fund.service';
import { BudgetService } from '../finance/services/budget.service';
import { NotificationsService } from '../finance/services/notifications.service';
import { roundBdt } from '../finance/finance.constants';
import { TeamsService } from '../teams/teams.service';
import { ProjectsService } from '../projects/projects.service';
import { TasksService } from '../tasks/tasks.service';
import {
  TaskAuthContext,
  TaskAuthorizationService,
} from '../tasks/services/task-authorization.service';
import { PerformanceService } from '../performance/performance.service';
import { EvaluationPeriodService } from '../performance/services/evaluation-period.service';
import { TaskEvaluationService } from '../performance/services/task-evaluation.service';
import { round2 } from '../performance/performance.constants';
import {
  DashboardAccessControlOverview,
  DashboardAuditLogsOverview,
  DashboardCompanyFinance,
  DashboardExecutivePerformance,
  DashboardExecutiveProjects,
  DashboardExecutiveTasks,
  DashboardLeaderboard,
  DashboardManagementTeams,
  DashboardNotificationsSummary,
  DashboardOverviewResponse,
  DashboardPeopleOverview,
  DashboardPersonalFinance,
  DashboardPersonalPerformance,
  DashboardPersonalProjectItem,
  DashboardPersonalTasks,
  DashboardPersonalTeamItem,
  DashboardPmFinance,
  DashboardPmPerformance,
  DashboardPmProjects,
  DashboardPmTasks,
  DashboardTaskCounts,
} from './dashboard.types';

const TASK_ENTRY_PERMISSIONS = [
  PERMISSIONS.TASKS_VIEW,
  PERMISSIONS.TASKS_CREATE,
  PERMISSIONS.TASKS_ASSIGN_GENERAL,
  PERMISSIONS.TASKS_REVIEW_GENERAL,
  PERMISSIONS.TASKS_MANAGE_TEAM_TASKS,
  PERMISSIONS.TASKS_DELEGATE,
  PERMISSIONS.TASKS_VIEW_ALL,
] as const;

const PERFORMANCE_ENTRY_PERMISSIONS = [
  PERMISSIONS.PERFORMANCE_VIEW_OWN,
  PERMISSIONS.PERFORMANCE_VIEW_TEAM,
  PERMISSIONS.PERFORMANCE_VIEW_ALL,
  PERMISSIONS.PERFORMANCE_SUBMIT_TASK_EVALUATION,
  PERMISSIONS.PERFORMANCE_APPROVE_TASK_EVALUATION,
  PERMISSIONS.PERFORMANCE_CEO_TASK_DEDUCTION,
  PERMISSIONS.PERFORMANCE_REVIEW_TASK_WEIGHTS,
  PERMISSIONS.PERFORMANCE_MANAGE_DISCIPLINARY_ACTIONS,
] as const;

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authorizationService: AuthorizationService,
    private readonly walletAuditService: WalletAuditService,
    private readonly companyFundService: CompanyFundService,
    private readonly budgetService: BudgetService,
    private readonly notificationsService: NotificationsService,
    private readonly teamsService: TeamsService,
    private readonly projectsService: ProjectsService,
    private readonly tasksService: TasksService,
    private readonly taskAuthService: TaskAuthorizationService,
    private readonly performanceService: PerformanceService,
    private readonly evaluationPeriodService: EvaluationPeriodService,
    private readonly taskEvaluationService: TaskEvaluationService,
  ) {}

  async getOverview(actor: AuthenticatedUser): Promise<DashboardOverviewResponse> {
    const actorId = BigInt(actor.id);
    const isProtected = Boolean(actor.isProtected);

    const [effectiveList, currentPeriod, notificationsData] = await Promise.all([
      this.authorizationService.getEffectivePermissions(actor.id),
      this.evaluationPeriodService.getCurrentPeriod(),
      this.notificationsService.listForUser(actor, 4),
    ]);

    const effectiveSlugs = new Set(effectiveList);
    const hasPerm = (slug: string) => isProtected || effectiveSlugs.has(slug);
    const hasAnyPerm = (slugs: readonly string[]) =>
      isProtected || slugs.some((s) => effectiveSlugs.has(s));

    const canTaskModule = hasAnyPerm(TASK_ENTRY_PERMISSIONS);
    const taskCtx: TaskAuthContext | null = canTaskModule
      ? await this.taskAuthService.getAuthContext(actor)
      : null;

    // Permission checks for each dashboard section
    const canViewPersonalWallet = hasPerm(PERMISSIONS.FINANCE_VIEW_WALLET);
    const canViewPmFinance = hasAnyPerm([
      PERMISSIONS.FINANCE_VIEW_TEAM_BUDGET,
      PERMISSIONS.FINANCE_MANAGE_PAYROLL,
    ]);
    const canViewCompanyFinance = hasAnyPerm([
      PERMISSIONS.FINANCE_VIEW_COMPANY_FUND,
      PERMISSIONS.FINANCE_MANAGE_BUDGETS,
      PERMISSIONS.FINANCE_APPROVE_CAPITAL,
      PERMISSIONS.FINANCE_APPROVE_ADJUSTMENTS,
      PERMISSIONS.FINANCE_VIEW_REPORTS,
    ]);

    const canViewTeams = hasPerm(PERMISSIONS.TEAMS_VIEW);
    const canViewManagementTeams =
      canViewTeams &&
      hasAnyPerm([
        PERMISSIONS.TEAMS_CREATE,
        PERMISSIONS.TEAMS_UPDATE,
        PERMISSIONS.TEAMS_ASSIGN_PM,
        PERMISSIONS.TEAMS_DISSOLVE,
        PERMISSIONS.PEOPLE_VIEW,
        PERMISSIONS.TASKS_VIEW_ALL,
        PERMISSIONS.PERFORMANCE_VIEW_ALL,
      ]);

    const canViewProjects = hasPerm(PERMISSIONS.PROJECTS_VIEW);
    const canViewExecutiveProjects =
      canViewProjects &&
      hasAnyPerm([
        PERMISSIONS.PROJECTS_CREATE,
        PERMISSIONS.PROJECTS_ASSIGN_TEAM,
        PERMISSIONS.TASKS_VIEW_ALL,
        PERMISSIONS.PERFORMANCE_VIEW_ALL,
      ]);

    const canViewExecutiveTasks = Boolean(
      taskCtx && (taskCtx.isProtected || taskCtx.hasGlobalViewAll),
    );
    const canViewPmTasks = Boolean(
      taskCtx &&
        this.taskAuthService.hasAnyManagementAccess(taskCtx) &&
        (taskCtx.pmProjectIds.length > 0 ||
          taskCtx.scopedManageProjectIds.length > 0 ||
          taskCtx.scopedDelegateProjectIds.length > 0),
    );

    const canViewPersonalPerf = hasAnyPerm([
      PERMISSIONS.PERFORMANCE_VIEW_OWN,
      PERMISSIONS.PERFORMANCE_VIEW_TEAM,
      PERMISSIONS.PERFORMANCE_VIEW_ALL,
    ]);
    const canViewPmPerf = hasAnyPerm([
      PERMISSIONS.PERFORMANCE_VIEW_TEAM,
      PERMISSIONS.PERFORMANCE_SUBMIT_TASK_EVALUATION,
    ]);
    const canViewExecPerf = hasAnyPerm([
      PERMISSIONS.PERFORMANCE_VIEW_ALL,
      PERMISSIONS.PERFORMANCE_REVIEW_TASK_WEIGHTS,
      PERMISSIONS.PERFORMANCE_APPROVE_TASK_EVALUATION,
      PERMISSIONS.PERFORMANCE_MANAGE_DISCIPLINARY_ACTIONS,
    ]);
    const canViewLeaderboard = hasAnyPerm(PERFORMANCE_ENTRY_PERMISSIONS);

    const canViewPeople = hasPerm(PERMISSIONS.PEOPLE_VIEW);
    const canViewAccessControl = hasAnyPerm([
      PERMISSIONS.ROLES_VIEW,
      PERMISSIONS.PERMISSIONS_VIEW,
    ]);
    const canViewAuditLogs = hasPerm(PERMISSIONS.AUDIT_LOGS_VIEW);

    const [
      personalFinance,
      pmFinance,
      companyFinance,
      personalTeams,
      managementTeams,
      personalProjects,
      pmProjects,
      executiveProjects,
      personalTasks,
      pmTasks,
      executiveTasks,
      personalPerformance,
      pmPerformance,
      executivePerformance,
      leaderboard,
      people,
      accessControl,
      auditLogs,
    ] = await Promise.all([
      canViewPersonalWallet ? this.buildPersonalFinance(actor, currentPeriod.label) : null,
      canViewPmFinance ? this.buildPmFinance(actor, actorId, hasPerm) : null,
      canViewCompanyFinance ? this.buildCompanyFinance(hasPerm, hasAnyPerm) : null,
      canViewTeams ? this.buildPersonalTeams(actor) : null,
      canViewManagementTeams ? this.buildManagementTeams(actor.id) : null,
      canViewProjects ? this.buildPersonalProjects(actor) : null,
      canViewProjects ? this.buildPmProjects(actorId) : null,
      canViewExecutiveProjects ? this.buildExecutiveProjects() : null,
      canTaskModule ? this.buildPersonalTasks(actorId) : null,
      canViewPmTasks && taskCtx ? this.buildPmTasks(taskCtx) : null,
      canViewExecutiveTasks ? this.buildExecutiveTasks(actor, hasAnyPerm) : null,
      canViewPersonalPerf ? this.buildPersonalPerformance(actor) : null,
      canViewPmPerf ? this.buildPmPerformance(actor, actorId, hasPerm) : null,
      canViewExecPerf
        ? this.buildExecutivePerformance(actor, currentPeriod.id, currentPeriod.label, hasPerm, hasAnyPerm)
        : null,
      canViewLeaderboard ? this.buildLeaderboard(actor.id, currentPeriod.label) : null,
      canViewPeople ? this.buildPeopleOverview() : null,
      canViewAccessControl ? this.buildAccessControlOverview(hasPerm) : null,
      canViewAuditLogs ? this.buildAuditLogsOverview() : null,
    ]);

    const notifications: DashboardNotificationsSummary = {
      unreadCount: notificationsData.unreadCount,
      recent: notificationsData.items.slice(0, 4).map((n) => ({
        id: n.id,
        type: n.type,
        title: n.title,
        message: n.message,
        link: n.link,
        isRead: n.isRead,
        createdAt: n.createdAt,
      })),
    };

    return {
      generatedAt: new Date().toISOString(),
      viewer: {
        id: actor.id,
        fullName: actor.fullName,
        roleName: actor.roleName,
        isProtected,
      },
      currentPeriod,
      personalFinance,
      pmFinance,
      companyFinance,
      personalTeams,
      managementTeams,
      personalProjects,
      pmProjects,
      executiveProjects,
      personalTasks,
      pmTasks,
      executiveTasks,
      personalPerformance,
      pmPerformance,
      executivePerformance,
      leaderboard,
      people,
      accessControl,
      auditLogs,
      notifications,
    };
  }

  private async buildPersonalFinance(
    actor: AuthenticatedUser,
    currentPeriodLabel: string,
  ): Promise<DashboardPersonalFinance> {
    const wallet = await this.walletAuditService.getMyWallet(actor, {});
    const latest = wallet.transactions[0] ?? null;
    const currentWeekNet = wallet.transactions
      .filter((t) => t.periodLabel === currentPeriodLabel && t.status === 'COMPLETED')
      .reduce(
        (sum, t) => sum + (t.direction === 'DEBIT' ? -t.amount : t.amount),
        0,
      );

    return {
      currentBalance: wallet.summary.currentBalance,
      totalEarned: wallet.summary.totalEarned,
      totalBonus: wallet.summary.totalBonus,
      totalPenalty: wallet.summary.totalPenalty,
      weeklyBaseSalary: wallet.salaryDetails?.weeklyBaseSalary ?? null,
      latestTransaction: latest
        ? {
            id: latest.id,
            txReference: latest.txReference,
            txType: latest.txType,
            direction: latest.direction,
            amount: latest.amount,
            description: latest.description,
            createdAt: latest.createdAt,
          }
        : null,
      recentWeeklyEarnings: roundBdt(currentWeekNet),
    };
  }

  private async buildPmFinance(
    actor: AuthenticatedUser,
    actorId: bigint,
    hasPerm: (slug: string) => boolean,
  ): Promise<DashboardPmFinance | null> {
    const managedTeams = await this.prisma.team.findMany({
      where: { status: 'ACTIVE', pmId: actorId },
      orderBy: { name: 'asc' },
      select: { id: true, name: true },
    });
    if (managedTeams.length === 0) {
      return null;
    }

    const canViewBudget = hasPerm(PERMISSIONS.FINANCE_VIEW_TEAM_BUDGET);
    const canManagePayroll = hasPerm(PERMISSIONS.FINANCE_MANAGE_PAYROLL);

    const teamSummaries = await Promise.all(
      managedTeams.map(async (team) => {
        const [workspace, pendingBudgetRequestsCount, pendingPayrollCount] =
          await Promise.all([
            canViewBudget
              ? this.budgetService.getTeamBudgetWorkspace(Number(team.id), actor)
              : Promise.resolve(null),
            canViewBudget
              ? this.prisma.projectBudgetRequest.count({
                  where: { teamId: team.id, status: 'PENDING' },
                })
              : Promise.resolve(0),
            canManagePayroll
              ? this.prisma.payrollRun.count({
                  where: {
                    teamId: team.id,
                    status: { in: ['READY', 'PREPARED', 'APPROVED'] },
                  },
                })
              : Promise.resolve(0),
          ]);

        return {
          teamId: Number(team.id),
          teamName: team.name,
          projectId: workspace?.project?.id ?? null,
          projectName: workspace?.project?.name ?? null,
          authorizedBudget: workspace?.summary.authorizedBudget ?? 0,
          allocatedToDevelopers: workspace?.summary.allocatedToDevelopers ?? 0,
          releasedPaid: workspace?.summary.releasedPaid ?? 0,
          remainingBudget: roundBdt(
            Math.max(
              0,
              (workspace?.summary.authorizedBudget ?? 0) -
                (workspace?.summary.releasedPaid ?? 0),
            ),
          ),
          pendingBudgetRequestsCount,
          pendingPayrollCount,
          commitmentsCount: workspace?.members.length ?? 0,
        };
      }),
    );

    return {
      teams: teamSummaries,
      totalAuthorizedBudget: roundBdt(
        teamSummaries.reduce((s, t) => s + t.authorizedBudget, 0),
      ),
      totalReleasedPaid: roundBdt(
        teamSummaries.reduce((s, t) => s + t.releasedPaid, 0),
      ),
      totalPaidAndCommitted: roundBdt(
        teamSummaries.reduce((s, t) => s + t.allocatedToDevelopers, 0),
      ),
      totalRemainingBudget: roundBdt(
        teamSummaries.reduce((s, t) => s + t.remainingBudget, 0),
      ),
      totalPendingBudgetRequests: teamSummaries.reduce(
        (s, t) => s + t.pendingBudgetRequestsCount,
        0,
      ),
      totalPendingPayrolls: teamSummaries.reduce(
        (s, t) => s + t.pendingPayrollCount,
        0,
      ),
    };
  }

  private async buildCompanyFinance(
    hasPerm: (slug: string) => boolean,
    hasAnyPerm: (slugs: readonly string[]) => boolean,
  ): Promise<DashboardCompanyFinance> {
    const canFund = hasAnyPerm([
      PERMISSIONS.FINANCE_VIEW_COMPANY_FUND,
      PERMISSIONS.FINANCE_MANAGE_BUDGETS,
      PERMISSIONS.FINANCE_APPROVE_CAPITAL,
    ]);
    const canCapCount = hasAnyPerm([
      PERMISSIONS.FINANCE_VIEW_COMPANY_FUND,
      PERMISSIONS.FINANCE_REQUEST_CAPITAL,
      PERMISSIONS.FINANCE_APPROVE_CAPITAL,
    ]);
    const canBudgets = hasAnyPerm([
      PERMISSIONS.FINANCE_MANAGE_BUDGETS,
      PERMISSIONS.FINANCE_VIEW_COMPANY_FUND,
    ]);
    const canAdjustments = hasAnyPerm([
      PERMISSIONS.FINANCE_APPROVE_ADJUSTMENTS,
      PERMISSIONS.FINANCE_ISSUE_ADJUSTMENTS,
      PERMISSIONS.FINANCE_MANAGE_BUDGETS,
    ]);
    const canReports = hasPerm(PERMISSIONS.FINANCE_VIEW_REPORTS);

    const [
      fundOverviewRaw,
      allBudgetsRaw,
      pendingCapitalRequestsCount,
      pendingAdjustmentsCount,
      recentTxRaw,
    ] = await Promise.all([
      canFund ? this.companyFundService.getOverview() : null,
      canBudgets ? this.budgetService.listAllProjectBudgets() : null,
      canCapCount
        ? this.prisma.capitalRequest.count({ where: { status: 'PENDING' } })
        : null,
      canAdjustments
        ? this.prisma.manualAdjustment.count({
            where: { status: { in: ['PENDING', 'PROVISIONAL'] } },
          })
        : null,
      canReports
        ? this.prisma.financeTransaction.findMany({
            orderBy: { createdAt: 'desc' },
            take: 5,
            include: {
              team: { select: { name: true } },
              project: { select: { name: true } },
            },
          })
        : null,
    ]);

    return {
      fundOverview: fundOverviewRaw
        ? {
            totalCapitalReceived: fundOverviewRaw.totalCapitalReceived,
            currentAvailableBalance: fundOverviewRaw.currentAvailableBalance,
            allocatedBalance: fundOverviewRaw.allocatedBalance,
            totalReleasedPaid: fundOverviewRaw.totalReleasedPaid,
            totalAllocatedToProjects: fundOverviewRaw.totalAllocatedToProjects,
          }
        : null,
      budgetSummary: allBudgetsRaw
        ? {
            activeBudgetsCount: allBudgetsRaw.projects.filter(
              (p) => p.budgetAllocationId !== null,
            ).length,
            totalAuthorizedBudget: roundBdt(
              allBudgetsRaw.projects.reduce((s, p) => s + p.authorizedBudget, 0),
            ),
            totalCommittedToDevs: roundBdt(
              allBudgetsRaw.projects.reduce(
                (s, p) => s + p.allocatedToDevelopers,
                0,
              ),
            ),
            totalReleasedPaid: roundBdt(
              allBudgetsRaw.projects.reduce((s, p) => s + p.releasedPaid, 0),
            ),
            pendingBudgetRequestsCount: allBudgetsRaw.budgetRequests.filter(
              (r) => r.status === 'PENDING',
            ).length,
          }
        : null,
      pendingCapitalRequestsCount,
      pendingAdjustmentsCount,
      recentTransactions: recentTxRaw
        ? recentTxRaw.map((tx) => ({
            id: Number(tx.id),
            txReference: tx.txReference,
            txType: tx.txType,
            direction: tx.direction ?? 'CREDIT',
            amount: roundBdt(tx.amount),
            description: tx.description,
            teamName: tx.team?.name ?? null,
            projectName: tx.project?.name ?? null,
            createdAt: tx.createdAt,
          }))
        : null,
    };
  }

  private async buildPersonalTeams(actor: AuthenticatedUser): Promise<{
    teams: DashboardPersonalTeamItem[];
    activeCount: number;
    dissolvedCount: number;
  }> {
    const teams = await this.teamsService.getMyTeams(actor);
    const activeTeams = teams.filter((t) => t.status === 'ACTIVE');
    const dissolvedCount = teams.filter((t) => t.status === 'DISSOLVED').length;

    const projectRows =
      activeTeams.length > 0
        ? await this.prisma.project.findMany({
            where: {
              teamId: { in: activeTeams.map((t) => BigInt(t.id)) },
              status: { not: 'ARCHIVED' },
            },
            select: { teamId: true, name: true },
          })
        : [];

    const projectsByTeam = new Map<number, string[]>();
    for (const p of projectRows) {
      if (!p.teamId) continue;
      const tid = Number(p.teamId);
      const arr = projectsByTeam.get(tid) ?? [];
      arr.push(p.name);
      projectsByTeam.set(tid, arr);
    }

    const mapped: DashboardPersonalTeamItem[] = activeTeams.map((t) => {
      const projNames = projectsByTeam.get(t.id) ?? [];
      return {
        id: t.id,
        name: t.name,
        status: t.status,
        pmName: t.pm.fullName,
        pmId: t.pm.id,
        memberCount: t.memberCount,
        activeProjectsCount: projNames.length,
        projectNames: projNames,
        myRoleInTeam: t.pm.id === actor.id ? 'PM' : 'MEMBER',
      };
    });

    return {
      teams: mapped,
      activeCount: activeTeams.length,
      dissolvedCount,
    };
  }

  private async buildManagementTeams(
    actorId: number,
  ): Promise<DashboardManagementTeams> {
    const [stats, teams] = await Promise.all([
      this.teamsService.getSummary(actorId),
      this.prisma.team.findMany({
        where: { status: 'ACTIVE' },
        orderBy: { name: 'asc' },
        select: {
          id: true,
          name: true,
          status: true,
          pm: { select: { fullName: true } },
          _count: { select: { members: true } },
          projects: {
            where: { status: { not: 'ARCHIVED' } },
            select: { id: true },
          },
        },
      }),
    ]);

    return {
      totalTeams: stats.totalTeams,
      activeTeams: stats.activeTeams,
      dissolvedTeams: stats.dissolvedTeams,
      totalMemberships: stats.totalMemberships,
      squads: teams.map((t) => ({
        id: Number(t.id),
        name: t.name,
        status: t.status,
        pmName: t.pm.fullName,
        memberCount: t._count.members,
        activeProjectsCount: t.projects.length,
      })),
    };
  }

  private async buildPersonalProjects(actor: AuthenticatedUser): Promise<{
    projects: DashboardPersonalProjectItem[];
    activeCount: number;
    archivedCount: number;
  }> {
    const myProjects = await this.projectsService.getMyProjects(actor);
    const nonArchived = myProjects.filter((p) => p.status !== 'ARCHIVED');
    const archivedCount = myProjects.filter((p) => p.status === 'ARCHIVED').length;

    const milestones =
      nonArchived.length > 0
        ? await this.prisma.projectMilestone.findMany({
            where: {
              projectId: { in: nonArchived.map((p) => BigInt(p.id)) },
            },
            orderBy: [{ dueDate: 'asc' }, { id: 'asc' }],
            select: {
              projectId: true,
              title: true,
              dueDate: true,
              status: true,
            },
          })
        : [];

    const msMap = new Map<
      number,
      {
        completed: number;
        total: number;
        upcomingTitle: string | null;
        upcomingDue: Date | null;
      }
    >();
    for (const m of milestones) {
      const pid = Number(m.projectId);
      const entry = msMap.get(pid) ?? {
        completed: 0,
        total: 0,
        upcomingTitle: null,
        upcomingDue: null,
      };
      entry.total += 1;
      if (m.status === 'COMPLETED') {
        entry.completed += 1;
      } else if (!entry.upcomingTitle) {
        entry.upcomingTitle = m.title;
        entry.upcomingDue = m.dueDate;
      }
      msMap.set(pid, entry);
    }

    const mapped: DashboardPersonalProjectItem[] = nonArchived.map((p) => {
      const ms = msMap.get(p.id);
      return {
        id: p.id,
        name: p.name,
        status: p.status,
        teamName: p.teamName ?? null,
        deadline: p.deadline,
        completedMilestones: ms?.completed ?? 0,
        totalMilestones: ms?.total ?? p.milestoneCount,
        upcomingMilestoneTitle: ms?.upcomingTitle ?? null,
        upcomingMilestoneDueDate: ms?.upcomingDue ?? null,
      };
    });

    return {
      projects: mapped,
      activeCount: nonArchived.filter((p) => p.status === 'ACTIVE').length,
      archivedCount,
    };
  }

  private async buildPmProjects(
    actorId: bigint,
  ): Promise<DashboardPmProjects | null> {
    const managedProjects = await this.prisma.project.findMany({
      where: {
        OR: [{ team: { pmId: actorId } }, { teamSnapshot: { pmId: actorId } }],
      },
      include: {
        team: { select: { name: true } },
        milestones: {
          where: { status: { not: 'COMPLETED' } },
          select: { id: true },
        },
      },
      orderBy: [{ status: 'asc' }, { updatedAt: 'desc' }],
    });

    if (managedProjects.length === 0) return null;

    const now = new Date();
    const nonArchived = managedProjects.filter((p) => p.status !== 'ARCHIVED');

    return {
      total: managedProjects.length,
      active: managedProjects.filter((p) => p.status === 'ACTIVE').length,
      onHold: managedProjects.filter((p) => p.status === 'ON_HOLD').length,
      completed: managedProjects.filter((p) => p.status === 'COMPLETED').length,
      archived: managedProjects.filter((p) => p.status === 'ARCHIVED').length,
      overdue: managedProjects.filter(
        (p) => p.status === 'ACTIVE' && p.deadline && p.deadline < now,
      ).length,
      upcomingMilestonesCount: nonArchived.reduce(
        (sum, p) => sum + p.milestones.length,
        0,
      ),
      projects: nonArchived.slice(0, 6).map((p) => ({
        id: Number(p.id),
        name: p.name,
        status: p.status,
        teamName: p.team?.name ?? null,
        deadline: p.deadline,
        isOverdue: Boolean(
          p.status === 'ACTIVE' && p.deadline && p.deadline < now,
        ),
      })),
    };
  }

  private async buildExecutiveProjects(): Promise<DashboardExecutiveProjects> {
    const now = new Date();
    const [projects, milestones] = await Promise.all([
      this.prisma.project.findMany({
        include: {
          team: { select: { id: true, name: true } },
          resources: { select: { resourceType: true } },
        },
        orderBy: { name: 'asc' },
      }),
      this.prisma.projectMilestone.findMany({
        where: { project: { status: { not: 'ARCHIVED' } } },
        select: { status: true },
      }),
    ]);

    const nonArchived = projects.filter((p) => p.status !== 'ARCHIVED');
    const squadMap = new Map<
      string,
      {
        teamId: number | null;
        teamName: string;
        activeCount: number;
        onHoldCount: number;
        completedCount: number;
      }
    >();

    for (const p of nonArchived) {
      const key = p.team ? p.team.id.toString() : 'unassigned';
      const entry = squadMap.get(key) ?? {
        teamId: p.team ? Number(p.team.id) : null,
        teamName: p.team?.name ?? 'Unassigned',
        activeCount: 0,
        onHoldCount: 0,
        completedCount: 0,
      };
      if (p.status === 'ACTIVE') entry.activeCount += 1;
      else if (p.status === 'ON_HOLD') entry.onHoldCount += 1;
      else if (p.status === 'COMPLETED') entry.completedCount += 1;
      squadMap.set(key, entry);
    }

    return {
      total: projects.length,
      active: projects.filter((p) => p.status === 'ACTIVE').length,
      onHold: projects.filter((p) => p.status === 'ON_HOLD').length,
      completed: projects.filter((p) => p.status === 'COMPLETED').length,
      archived: projects.filter((p) => p.status === 'ARCHIVED').length,
      overdue: projects.filter(
        (p) => p.status === 'ACTIVE' && p.deadline && p.deadline < now,
      ).length,
      resourcesSummary: {
        projectsWithRepository: nonArchived.filter((p) =>
          p.resources.some((r) => r.resourceType === 'GITHUB_REPOSITORY'),
        ).length,
        projectsWithFigma: nonArchived.filter((p) =>
          p.resources.some((r) => r.resourceType === 'FIGMA_DESIGN'),
        ).length,
        totalMilestones: milestones.length,
        completedMilestones: milestones.filter((m) => m.status === 'COMPLETED')
          .length,
      },
      squadDistribution: Array.from(squadMap.values()),
    };
  }

  private summarizeTasks(
    tasks: Array<{ status: string; deadline: Date | null }>,
  ): DashboardTaskCounts {
    const now = new Date();
    const isOverdue = (t: { status: string; deadline: Date | null }) =>
      Boolean(
        t.deadline &&
          t.deadline < now &&
          t.status !== 'COMPLETED' &&
          t.status !== 'CANCELLED',
      );
    return {
      total: tasks.length,
      todo: tasks.filter((t) => t.status === 'TODO').length,
      inProgress: tasks.filter((t) => t.status === 'IN_PROGRESS').length,
      inReview: tasks.filter((t) => t.status === 'IN_REVIEW').length,
      blocked: tasks.filter((t) => t.status === 'BLOCKED').length,
      completed: tasks.filter((t) => t.status === 'COMPLETED').length,
      overdue: tasks.filter(isOverdue).length,
    };
  }

  private async buildPersonalTasks(
    actorId: bigint,
  ): Promise<DashboardPersonalTasks> {
    const now = new Date();
    const tasks = await this.prisma.task.findMany({
      where: {
        assignedToId: actorId,
      },
      include: {
        project: { select: { name: true, status: true } },
      },
      orderBy: [{ deadline: 'asc' }, { id: 'desc' }],
    });

    const counts = this.summarizeTasks(tasks);
    const activeUpcoming = tasks
      .filter(
        (t) =>
          t.status !== 'COMPLETED' &&
          t.status !== 'CANCELLED' &&
          t.project?.status !== 'ARCHIVED',
      )
      .slice(0, 5);

    return {
      counts,
      awaitingVerificationCount: counts.inReview,
      upcomingDeadlines: activeUpcoming.map((t) => ({
        id: Number(t.id),
        taskNumber: t.taskNumber,
        title: t.title,
        status: t.status,
        priority: t.priority,
        projectName: t.project?.name ?? null,
        deadline: t.deadline,
        isOverdue: Boolean(t.deadline && t.deadline < now),
      })),
    };
  }

  private async buildPmTasks(
    ctx: TaskAuthContext,
  ): Promise<DashboardPmTasks | null> {
    if (ctx.manageableProjectIds.length === 0) return null;
    const now = new Date();
    const tasks = await this.prisma.task.findMany({
      where: {
        projectId: { in: ctx.manageableProjectIds.map((id) => BigInt(id)) },
        project: { status: { not: 'ARCHIVED' } },
      },
      include: {
        project: { select: { name: true } },
        assignedTo: { select: { fullName: true } },
      },
      orderBy: [{ deadline: 'asc' }, { id: 'desc' }],
    });

    const counts = this.summarizeTasks(tasks);
    const attention = tasks
      .filter(
        (t) =>
          t.status === 'IN_REVIEW' ||
          t.status === 'BLOCKED' ||
          (t.status !== 'COMPLETED' &&
            t.status !== 'CANCELLED' &&
            t.deadline &&
            t.deadline < now),
      )
      .slice(0, 5);

    return {
      counts,
      awaitingVerificationCount: counts.inReview,
      attentionTasks: attention.map((t) => ({
        id: Number(t.id),
        taskNumber: t.taskNumber,
        title: t.title,
        status: t.status,
        assigneeName: t.assignedTo.fullName,
        projectName: t.project?.name ?? null,
        deadline: t.deadline,
        isOverdue: Boolean(t.deadline && t.deadline < now),
      })),
    };
  }

  private async buildExecutiveTasks(
    actor: AuthenticatedUser,
    hasAnyPerm: (slugs: readonly string[]) => boolean,
  ): Promise<DashboardExecutiveTasks> {
    const canExecReview = hasAnyPerm([
      PERMISSIONS.PERFORMANCE_APPROVE_TASK_EVALUATION,
      PERMISSIONS.PERFORMANCE_VIEW_ALL,
    ]);

    const [overview, execQueue] = await Promise.all([
      this.tasksService.getManagementOverview(actor),
      canExecReview
        ? this.taskEvaluationService
            .listExecutiveApprovalQueue(actor)
            .catch(() => null)
        : Promise.resolve(null),
    ]);

    const pendingExecCount =
      execQueue !== null
        ? execQueue.filter((item) => item.approvalStatus !== 'APPROVED').length
        : null;

    return {
      counts: {
        total: overview.stats.totalTasks,
        todo: overview.stats.todoTasks,
        inProgress: overview.stats.inProgressTasks,
        inReview: overview.stats.inReviewTasks,
        blocked: overview.stats.blockedTasks,
        completed: overview.stats.completedTasks,
        overdue: overview.stats.overdueTasks,
      },
      awaitingExecutiveReviewCount: pendingExecCount,
      teamDistribution: overview.projectsSummary.slice(0, 7).map((p) => ({
        projectId: p.id,
        projectName: p.name,
        teamName: p.teamName ?? null,
        total: p.totalTasks,
        completed: p.completedTasks,
        inReview: p.inReviewTasks,
        active: p.activeTasks,
      })),
    };
  }

  private async buildPersonalPerformance(
    actor: AuthenticatedUser,
  ): Promise<DashboardPersonalPerformance> {
    const profile = await this.performanceService.getEmployeePerformanceProfile(
      actor.id,
      actor,
    );

    const currentWeek = profile.currentWeek;
    const currentKey = currentWeek?.evaluationPeriod.periodKey;
    const recentXpBucket = profile.xpStackedByPeriod.find(
      (x) => x.periodKey === currentKey,
    );

    return {
      currentPeriodLabel: currentWeek?.evaluationPeriod.label ?? null,
      currentKpi: currentWeek?.finalKpi ?? null,
      currentStatus: currentWeek?.status ?? 'N_A',
      preDeductionKpi: currentWeek?.preDeductionKpi ?? null,
      deductionTotal: currentWeek?.deductionTotal ?? 0,
      xpBalance: profile.employee.xpBalance,
      recentXpEarned: recentXpBucket?.total ?? 0,
      weeklyTrend: profile.weeklyTimeline.slice(-5).map((w) => ({
        periodKey: w.evaluationPeriod.periodKey,
        label: w.evaluationPeriod.label,
        finalKpi: w.finalKpi,
        status: w.status,
      })),
      recentEvaluatedTasks: profile.taskPerformances.slice(0, 4).map((t) => ({
        id: t.taskId,
        taskNumber: t.taskNumber,
        title: t.title,
        officialScore: t.satisfaction?.officialScore ?? null,
        xpEarned: t.xpEarned,
      })),
    };
  }

  private async buildPmPerformance(
    actor: AuthenticatedUser,
    actorId: bigint,
    hasPerm: (slug: string) => boolean,
  ): Promise<DashboardPmPerformance | null> {
    const managedTeams = await this.prisma.team.findMany({
      where: { status: 'ACTIVE', pmId: actorId },
      select: { id: true },
    });
    if (managedTeams.length === 0) return null;

    const managedTeamIds = managedTeams.map((t) => t.id);

    const [table, pendingPmEvals] = await Promise.all([
      hasPerm(PERMISSIONS.PERFORMANCE_VIEW_TEAM) ||
      hasPerm(PERMISSIONS.PERFORMANCE_VIEW_ALL)
        ? this.performanceService.listEmployeesPerformance(
            { teamId: Number(managedTeamIds[0]) },
            actor,
          )
        : null,
      hasPerm(PERMISSIONS.PERFORMANCE_SUBMIT_TASK_EVALUATION)
        ? this.prisma.task.count({
            where: {
              status: 'COMPLETED',
              project: { teamId: { in: managedTeamIds }, status: 'ACTIVE' },
              satisfactionSummary: null,
            },
          })
        : Promise.resolve(0),
    ]);

    if (!table) return null;

    return {
      periodLabel: table.evaluationPeriod.label,
      teamAverageKpi: table.summary.averageWeeklyKpi,
      availableCount: table.summary.availableCount,
      pendingCount: table.summary.pendingCount,
      pendingPmEvaluationsCount: pendingPmEvals,
      topMembers: [...table.employees]
        .sort((a, b) => (b.weeklyKpi.finalKpi ?? -1) - (a.weeklyKpi.finalKpi ?? -1))
        .slice(0, 4)
        .map((e) => ({
          userId: e.user.id,
          fullName: e.user.fullName,
          roleName: e.user.roleName,
          finalKpi: e.weeklyKpi.finalKpi,
          status: e.weeklyKpi.status,
          xpBalance: e.xpBalance,
        })),
    };
  }

  private async buildExecutivePerformance(
    actor: AuthenticatedUser,
    currentPeriodId: number,
    currentPeriodLabel: string,
    hasPerm: (slug: string) => boolean,
    hasAnyPerm: (slugs: readonly string[]) => boolean,
  ): Promise<DashboardExecutivePerformance> {
    const canViewAll = hasPerm(PERMISSIONS.PERFORMANCE_VIEW_ALL);
    const canWeightReview = hasAnyPerm([
      PERMISSIONS.PERFORMANCE_REVIEW_TASK_WEIGHTS,
      PERMISSIONS.PERFORMANCE_VIEW_ALL,
    ]);
    const canExecReview = hasAnyPerm([
      PERMISSIONS.PERFORMANCE_APPROVE_TASK_EVALUATION,
      PERMISSIONS.PERFORMANCE_VIEW_ALL,
    ]);
    const canDisciplinary = hasAnyPerm([
      PERMISSIONS.PERFORMANCE_MANAGE_DISCIPLINARY_ACTIONS,
      PERMISSIONS.PERFORMANCE_VIEW_ALL,
    ]);

    const [
      employeesPerf,
      squadRows,
      pendingWeightReviewsCount,
      execQueue,
      disciplinaryActions,
    ] = await Promise.all([
      canViewAll ? this.performanceService.listEmployeesPerformance({}, actor) : null,
      canViewAll
        ? this.prisma.squadWeeklyKpi.findMany({
            where: {
              evaluationPeriodId: BigInt(currentPeriodId),
              team: { status: 'ACTIVE' },
            },
            include: { team: { select: { id: true, name: true } } },
          })
        : null,
      canWeightReview
        ? this.prisma.taskWeight.count({ where: { status: 'PENDING' } })
        : null,
      canExecReview
        ? this.taskEvaluationService
            .listExecutiveApprovalQueue(actor)
            .catch(() => null)
        : null,
      canDisciplinary
        ? this.prisma.disciplinaryAction.findMany({
            orderBy: { createdAt: 'desc' },
            take: 3,
            include: {
              user: { select: { fullName: true } },
              evaluationPeriod: { select: { label: true } },
            },
          })
        : null,
    ]);

    const pendingExecutiveReviewsCount =
      execQueue !== null
        ? execQueue.filter((item) => item.approvalStatus !== 'APPROVED').length
        : null;

    let squadKpiSummaries: Array<{
      teamId: number;
      teamName: string;
      averageKpi: number | null;
      evaluatedMembers: number;
    }> = [];
    if (squadRows) {
      const grouped = new Map<
        number,
        { teamName: string; scores: number[] }
      >();
      for (const row of squadRows) {
        const tid = Number(row.team.id);
        const entry = grouped.get(tid) ?? {
          teamName: row.team.name,
          scores: [],
        };
        if (row.status === 'AVAILABLE' && row.rawKpi !== null) {
          entry.scores.push(row.rawKpi);
        }
        grouped.set(tid, entry);
      }
      squadKpiSummaries = Array.from(grouped.entries()).map(([tid, v]) => ({
        teamId: tid,
        teamName: v.teamName,
        averageKpi:
          v.scores.length > 0
            ? round2(v.scores.reduce((a, b) => a + b, 0) / v.scores.length)
            : null,
        evaluatedMembers: v.scores.length,
      }));
    }

    const totalDisciplinaryCount = canDisciplinary
      ? await this.prisma.disciplinaryAction.count()
      : 0;

    return {
      companySummary: employeesPerf
        ? {
            periodLabel: currentPeriodLabel,
            averageWeeklyKpi: employeesPerf.summary.averageWeeklyKpi,
            availableCount: employeesPerf.summary.availableCount,
            pendingCount: employeesPerf.summary.pendingCount,
            inactiveCount: employeesPerf.summary.inactiveCount,
            totalXp: employeesPerf.summary.totalXp,
            squadKpiSummaries,
            topPerformers: [...employeesPerf.employees]
              .sort(
                (a, b) =>
                  (b.weeklyKpi.finalKpi ?? -1) - (a.weeklyKpi.finalKpi ?? -1) ||
                  b.xpBalance - a.xpBalance,
              )
              .slice(0, 4)
              .map((e) => ({
                userId: e.user.id,
                fullName: e.user.fullName,
                roleName: e.user.roleName,
                finalKpi: e.weeklyKpi.finalKpi,
                xpBalance: e.xpBalance,
              })),
          }
        : null,
      pendingWeightReviewsCount,
      pendingExecutiveReviewsCount,
      disciplinarySummary: disciplinaryActions
        ? {
            totalActions: totalDisciplinaryCount,
            recentActions: disciplinaryActions.map((d) => ({
              id: Number(d.id),
              employeeName: d.user.fullName,
              deductionPoints: d.deductionPoints,
              periodLabel: d.evaluationPeriod.label,
              reason: d.reason,
              createdAt: d.createdAt,
            })),
          }
        : null,
    };
  }

  private async buildLeaderboard(
    actorId: number,
    fallbackLabel: string,
  ): Promise<DashboardLeaderboard> {
    const lb = await this.performanceService.getLeaderboard({});
    const sorted = [...lb.employees].sort(
      (a, b) =>
        b.xpBalance - a.xpBalance ||
        (b.weeklyKpi.finalKpi ?? -1) - (a.weeklyKpi.finalKpi ?? -1),
    );
    const myIdx = sorted.findIndex((e) => e.user.id === actorId);
    return {
      periodLabel: lb.evaluationPeriod.label || fallbackLabel,
      myRank: myIdx >= 0 ? myIdx + 1 : null,
      myXpBalance: myIdx >= 0 ? sorted[myIdx].xpBalance : 0,
      topEntries: sorted.slice(0, 5).map((e, i) => ({
        rank: i + 1,
        userId: e.user.id,
        fullName: e.user.fullName,
        roleName: e.user.roleName,
        xpBalance: e.xpBalance,
        finalKpi: e.weeklyKpi.finalKpi,
        status: e.weeklyKpi.status,
      })),
    };
  }

  private async buildPeopleOverview(): Promise<DashboardPeopleOverview> {
    const [users, activeTeams] = await Promise.all([
      this.prisma.user.findMany({
        select: {
          status: true,
          role: { select: { name: true } },
        },
      }),
      this.prisma.team.findMany({
        where: { status: 'ACTIVE' },
        orderBy: { name: 'asc' },
        select: {
          id: true,
          name: true,
          _count: { select: { members: true } },
        },
      }),
    ]);

    const roleCounts = new Map<string, number>();
    for (const u of users) {
      roleCounts.set(u.role.name, (roleCounts.get(u.role.name) ?? 0) + 1);
    }

    return {
      totalUsers: users.length,
      activeUsers: users.filter((u) => u.status === UserStatus.ACTIVE).length,
      inactiveUsers: users.filter((u) => u.status === UserStatus.INACTIVE)
        .length,
      suspendedUsers: users.filter((u) => u.status === UserStatus.SUSPENDED)
        .length,
      roleDistribution: Array.from(roleCounts.entries()).map(
        ([roleName, count]) => ({ roleName, count }),
      ),
      squadHeadcount: activeTeams.map((t) => ({
        teamId: Number(t.id),
        teamName: t.name,
        count: t._count.members,
      })),
    };
  }

  private async buildAccessControlOverview(
    hasPerm: (slug: string) => boolean,
  ): Promise<DashboardAccessControlOverview> {
    const now = new Date();
    const [totalRoles, totalModules, totalActivePermissions, activeIndividualOverrides] =
      await Promise.all([
        this.prisma.role.count(),
        this.prisma.module.count(),
        this.prisma.permission.count({ where: { isActive: true } }),
        hasPerm(PERMISSIONS.PERMISSIONS_VIEW)
          ? this.prisma.userPermission.count({
              where: { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
            })
          : Promise.resolve(0),
      ]);

    return {
      totalRoles,
      totalModules,
      totalActivePermissions,
      activeIndividualOverrides,
    };
  }

  private async buildAuditLogsOverview(): Promise<DashboardAuditLogsOverview> {
    const [totalLogs, recentLogs] = await Promise.all([
      this.prisma.auditLog.count(),
      this.prisma.auditLog.findMany({
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 6,
        select: {
          id: true,
          module: true,
          action: true,
          description: true,
          userName: true,
          userRole: true,
          createdAt: true,
        },
      }),
    ]);

    return {
      totalLogs,
      recentLogs: recentLogs.map((l) => ({
        id: Number(l.id),
        module: l.module,
        action: l.action,
        description: l.description,
        userName: l.userName,
        userRole: l.userRole,
        createdAt: l.createdAt,
      })),
    };
  }
}
