import { DashboardService } from './dashboard.service';
import { PERMISSIONS } from '../common/enums/permission.enum';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import { UserStatus } from '../common/enums/user-status.enum';

function makeActor(overrides: Partial<AuthenticatedUser> = {}): AuthenticatedUser {
  return {
    id: 12,
    email: 'dev@seu.edu.bd',
    fullName: 'Test Developer',
    phone: null,
    profilePicture: null,
    roleId: 7,
    roleName: 'Developer',
    status: UserStatus.ACTIVE,
    isProtected: false,
    permissions: [],
    ...overrides,
  };
}

function buildService(effectivePermissions: string[]) {
  const prisma = {
    team: {
      findMany: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(7),
    },
    project: {
      findMany: jest.fn().mockResolvedValue([]),
    },
    projectMilestone: {
      findMany: jest.fn().mockResolvedValue([]),
    },
    task: {
      findMany: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0),
    },
    taskWeight: {
      count: jest.fn().mockResolvedValue(3),
    },
    taskSatisfactionSummary: {
      count: jest.fn().mockResolvedValue(4),
    },
    squadWeeklyKpi: {
      findMany: jest.fn().mockResolvedValue([]),
    },
    disciplinaryAction: {
      findMany: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(1),
    },
    capitalRequest: {
      count: jest.fn().mockResolvedValue(2),
    },
    manualAdjustment: {
      count: jest.fn().mockResolvedValue(1),
    },
    financeTransaction: {
      findMany: jest.fn().mockResolvedValue([]),
    },
    projectBudgetRequest: {
      count: jest.fn().mockResolvedValue(0),
    },
    payrollRun: {
      count: jest.fn().mockResolvedValue(0),
    },
    user: {
      findMany: jest.fn().mockResolvedValue([
        { status: 'ACTIVE', role: { name: 'Developer' } },
        { status: 'INACTIVE', role: { name: 'Developer' } },
      ]),
    },
    role: { count: jest.fn().mockResolvedValue(8) },
    module: { count: jest.fn().mockResolvedValue(8) },
    permission: { count: jest.fn().mockResolvedValue(73) },
    userPermission: { count: jest.fn().mockResolvedValue(2) },
    auditLog: {
      count: jest.fn().mockResolvedValue(10),
      findMany: jest.fn().mockResolvedValue([]),
    },
  };

  const authorizationService = {
    getEffectivePermissions: jest.fn().mockResolvedValue(effectivePermissions),
  };

  const walletAuditService = {
    getMyWallet: jest.fn().mockResolvedValue({
      summary: {
        currentBalance: 4500,
        totalEarned: 3500,
        totalBonus: 1200,
        totalPenalty: 200,
      },
      salaryDetails: { weeklyBaseSalary: 2500 },
      transactions: [
        {
          id: 1,
          txReference: 'PAY-1',
          txType: 'SALARY',
          direction: 'CREDIT',
          amount: 2500,
          status: 'COMPLETED',
          description: 'Weekly salary',
          periodLabel: 'Nov 25 – Dec 2, 2026',
          createdAt: new Date(),
        },
      ],
    }),
  };

  const companyFundService = {
    getOverview: jest.fn().mockResolvedValue({
      totalCapitalReceived: 845000,
      currentAvailableBalance: 170000,
      allocatedBalance: 300000,
      totalReleasedPaid: 130000,
      totalAllocatedToProjects: 430000,
    }),
  };

  const budgetService = {
    getTeamBudgetWorkspace: jest.fn().mockResolvedValue({
      project: { id: 1, name: 'VibeWall' },
      summary: {
        authorizedBudget: 80000,
        allocatedToDevelopers: 50000,
        releasedPaid: 22000,
        remainingReserve: 30000,
      },
      members: [{ userId: 12 }],
    }),
    listAllProjectBudgets: jest.fn().mockResolvedValue({
      projects: [
        {
          budgetAllocationId: 1,
          authorizedBudget: 80000,
          allocatedToDevelopers: 50000,
          releasedPaid: 22000,
        },
      ],
      budgetRequests: [{ id: 1, status: 'PENDING' }],
    }),
  };

  const notificationsService = {
    listForUser: jest.fn().mockResolvedValue({
      unreadCount: 1,
      items: [
        {
          id: 1,
          type: 'PAYROLL_READY',
          title: 'Payroll Ready',
          message: 'Check salary',
          link: '/finance',
          isRead: false,
          createdAt: new Date(),
        },
      ],
    }),
  };

  const teamsService = {
    getMyTeams: jest.fn().mockResolvedValue([
      {
        id: 1,
        name: 'Team Hydrogen',
        status: 'ACTIVE',
        pm: { id: 8, fullName: 'Ismail Hossen' },
        memberCount: 3,
        activeProjectsCount: 1,
      },
    ]),
    getSummary: jest.fn().mockResolvedValue({
      totalTeams: 14,
      activeTeams: 7,
      dissolvedTeams: 7,
      totalMemberships: 46,
    }),
  };

  const projectsService = {
    getMyProjects: jest.fn().mockResolvedValue([
      {
        id: 1,
        name: 'VibeWall',
        status: 'ACTIVE',
        teamName: 'Team Hydrogen',
        deadline: new Date(),
        milestoneCount: 2,
      },
    ]),
  };

  const tasksService = {
    getManagementOverview: jest.fn().mockResolvedValue({
      stats: {
        totalTasks: 387,
        todoTasks: 10,
        inProgressTasks: 5,
        inReviewTasks: 8,
        blockedTasks: 2,
        completedTasks: 362,
        overdueTasks: 4,
      },
      projectsSummary: [
        {
          id: 1,
          name: 'VibeWall',
          teamName: 'Team Hydrogen',
          totalTasks: 12,
          completedTasks: 10,
          inReviewTasks: 1,
          activeTasks: 2,
        },
      ],
    }),
  };

  const taskAuthService = {
    getAuthContext: jest.fn().mockImplementation(async (actor: AuthenticatedUser) => ({
      actorId: BigInt(actor.id),
      isProtected: Boolean(actor.isProtected),
      effectiveSlugs: new Set(effectivePermissions),
      hasGlobalViewAll:
        Boolean(actor.isProtected) ||
        effectivePermissions.includes(PERMISSIONS.TASKS_VIEW_ALL),
      hasGlobalManageTeamTasks: effectivePermissions.includes(
        PERMISSIONS.TASKS_MANAGE_TEAM_TASKS,
      ),
      hasGlobalDelegate: effectivePermissions.includes(PERMISSIONS.TASKS_DELEGATE),
      pmProjectIds: actor.roleName === 'Project Manager' ? [1] : [],
      scopedManageProjectIds: [],
      scopedDelegateProjectIds: [],
      manageableProjectIds: actor.roleName === 'Project Manager' ? [1] : [],
    })),
    hasAnyManagementAccess: jest.fn().mockImplementation(
      (ctx: { isProtected: boolean; hasGlobalViewAll: boolean; manageableProjectIds: number[] }) =>
        ctx.isProtected ||
        ctx.hasGlobalViewAll ||
        ctx.manageableProjectIds.length > 0,
    ),
  };

  const performanceService = {
    getEmployeePerformanceProfile: jest.fn().mockResolvedValue({
      employee: { xpBalance: 235 },
      currentWeek: {
        evaluationPeriod: { periodKey: '2026-11-25', label: 'Nov 25 – Dec 2, 2026' },
        finalKpi: 84.5,
        preDeductionKpi: 84.5,
        deductionTotal: 0,
        status: 'AVAILABLE',
      },
      xpStackedByPeriod: [{ periodKey: '2026-11-25', total: 40 }],
      weeklyTimeline: [
        {
          evaluationPeriod: { periodKey: '2026-11-25', label: 'Nov 25 – Dec 2, 2026' },
          finalKpi: 84.5,
          status: 'AVAILABLE',
        },
      ],
      taskPerformances: [],
    }),
    listEmployeesPerformance: jest.fn().mockResolvedValue({
      evaluationPeriod: { label: 'Nov 25 – Dec 2, 2026' },
      summary: {
        averageWeeklyKpi: 82.4,
        availableCount: 26,
        pendingCount: 0,
        inactiveCount: 3,
        totalXp: 7331,
      },
      employees: [
        {
          user: { id: 12, fullName: 'Test Developer', roleName: 'Developer' },
          xpBalance: 235,
          weeklyKpi: { finalKpi: 84.5, status: 'AVAILABLE' },
        },
      ],
    }),
    getLeaderboard: jest.fn().mockResolvedValue({
      evaluationPeriod: { label: 'Nov 25 – Dec 2, 2026' },
      employees: [
        {
          user: { id: 12, fullName: 'Test Developer', roleName: 'Developer' },
          xpBalance: 235,
          weeklyKpi: { finalKpi: 84.5, status: 'AVAILABLE' },
        },
      ],
    }),
  };

  const evaluationPeriodService = {
    getCurrentPeriod: jest.fn().mockResolvedValue({
      id: 4,
      periodKey: '2026-11-25',
      label: 'Nov 25 – Dec 2, 2026',
      startAt: new Date('2026-11-25T12:30:00Z'),
      endAt: new Date('2026-12-02T12:30:00Z'),
      status: 'OPEN',
    }),
  };

  const taskEvaluationService = {
    listExecutiveApprovalQueue: jest.fn().mockResolvedValue([]),
  };

  const service = new DashboardService(
    prisma as never,
    authorizationService as never,
    walletAuditService as never,
    companyFundService as never,
    budgetService as never,
    notificationsService as never,
    teamsService as never,
    projectsService as never,
    tasksService as never,
    taskAuthService as never,
    performanceService as never,
    evaluationPeriodService as never,
    taskEvaluationService as never,
  );

  return {
    service,
    prisma,
    companyFundService,
    budgetService,
    tasksService,
    performanceService,
  };
}

describe('DashboardService (RBAC & Permission Scoping)', () => {
  it('returns only personal and leaderboard widgets for a standard Developer', async () => {
    const devPerms = [
      PERMISSIONS.TEAMS_VIEW,
      PERMISSIONS.PROJECTS_VIEW,
      PERMISSIONS.TASKS_VIEW,
      PERMISSIONS.PERFORMANCE_VIEW_OWN,
      PERMISSIONS.FINANCE_VIEW_WALLET,
    ];
    const { service, companyFundService, tasksService } = buildService(devPerms);

    const res = await service.getOverview(makeActor());

    expect(res.personalFinance?.currentBalance).toBe(4500);
    expect(res.personalTeams?.teams).toHaveLength(1);
    expect(res.personalProjects?.projects).toHaveLength(1);
    expect(res.personalTasks).not.toBeNull();
    expect(res.personalPerformance?.xpBalance).toBe(235);
    expect(res.leaderboard?.topEntries).toHaveLength(1);
    expect(res.notifications.unreadCount).toBe(1);

    // Strictly denied restricted modules
    expect(res.pmFinance).toBeNull();
    expect(res.companyFinance).toBeNull();
    expect(res.managementTeams).toBeNull();
    expect(res.pmProjects).toBeNull();
    expect(res.executiveProjects).toBeNull();
    expect(res.pmTasks).toBeNull();
    expect(res.executiveTasks).toBeNull();
    expect(res.pmPerformance).toBeNull();
    expect(res.executivePerformance).toBeNull();
    expect(res.people).toBeNull();
    expect(res.accessControl).toBeNull();
    expect(res.auditLogs).toBeNull();

    expect(companyFundService.getOverview).not.toHaveBeenCalled();
    expect(tasksService.getManagementOverview).not.toHaveBeenCalled();
  });

  it('includes Company Finance for CFO while withholding it from CTO', async () => {
    const cfoPerms = [
      PERMISSIONS.FINANCE_VIEW_WALLET,
      PERMISSIONS.FINANCE_VIEW_COMPANY_FUND,
      PERMISSIONS.FINANCE_MANAGE_BUDGETS,
      PERMISSIONS.FINANCE_APPROVE_ADJUSTMENTS,
      PERMISSIONS.FINANCE_VIEW_REPORTS,
      PERMISSIONS.PERFORMANCE_VIEW_ALL,
    ];
    const cfoCtx = buildService(cfoPerms);
    const cfoRes = await cfoCtx.service.getOverview(
      makeActor({ id: 4, roleName: 'CFO' }),
    );
    expect(cfoRes.companyFinance?.fundOverview?.currentAvailableBalance).toBe(170000);
    expect(cfoRes.companyFinance?.pendingAdjustmentsCount).toBe(1);
    expect(cfoRes.companyFinance?.recentTransactions).toEqual([]);

    const ctoPerms = [
      PERMISSIONS.TEAMS_VIEW,
      PERMISSIONS.PROJECTS_VIEW,
      PERMISSIONS.TASKS_VIEW,
      PERMISSIONS.TASKS_VIEW_ALL,
      PERMISSIONS.PERFORMANCE_VIEW_ALL,
      PERMISSIONS.FINANCE_VIEW_WALLET,
    ];
    const ctoCtx = buildService(ctoPerms);
    const ctoRes = await ctoCtx.service.getOverview(
      makeActor({ id: 3, roleName: 'CTO' }),
    );
    expect(ctoRes.companyFinance).toBeNull();
    expect(ctoRes.executiveProjects).not.toBeNull();
    expect(ctoRes.executiveTasks?.counts.total).toBe(387);
  });

  it('respects individual permission grant and revocation dynamically', async () => {
    // Grant FINANCE_VIEW_COMPANY_FUND individually to Developer (without FINANCE_VIEW_REPORTS)
    const granted = buildService([
      PERMISSIONS.FINANCE_VIEW_WALLET,
      PERMISSIONS.FINANCE_VIEW_COMPANY_FUND,
    ]);
    const grantedRes = await granted.service.getOverview(makeActor());
    expect(grantedRes.companyFinance?.fundOverview?.currentAvailableBalance).toBe(170000);
    expect(grantedRes.companyFinance?.recentTransactions).toBeNull();
    expect(grantedRes.personalPerformance).toBeNull();
    expect(grantedRes.leaderboard).toBeNull();
  });

  it('grants full organizational overview for protected CEO account', async () => {
    const ctx = buildService([]); // Even with empty list, isProtected grants full access
    const res = await ctx.service.getOverview(
      makeActor({ id: 1, roleName: 'CEO', isProtected: true }),
    );
    expect(res.companyFinance?.fundOverview).not.toBeNull();
    expect(res.managementTeams?.activeTeams).toBe(7);
    expect(res.executiveProjects).not.toBeNull();
    expect(res.executiveTasks).not.toBeNull();
    expect(res.executivePerformance?.companySummary).not.toBeNull();
    expect(res.people?.totalUsers).toBe(2);
    expect(res.accessControl?.totalRoles).toBe(8);
    expect(res.auditLogs?.totalLogs).toBe(10);
  });

  it('scopes PM widgets to managed squad while blocking company-wide executive data', async () => {
    const pmPerms = [
      PERMISSIONS.TEAMS_VIEW,
      PERMISSIONS.PROJECTS_VIEW,
      PERMISSIONS.PROJECTS_UPDATE,
      PERMISSIONS.PROJECTS_MANAGE_MILESTONES,
      PERMISSIONS.TASKS_VIEW,
      PERMISSIONS.TASKS_CREATE,
      PERMISSIONS.TASKS_ASSIGN_TO_MEMBER,
      PERMISSIONS.TASKS_MANAGE_TEAM_TASKS,
      PERMISSIONS.PERFORMANCE_VIEW_OWN,
      PERMISSIONS.PERFORMANCE_VIEW_TEAM,
      PERMISSIONS.PERFORMANCE_SUBMIT_TASK_EVALUATION,
      PERMISSIONS.FINANCE_VIEW_WALLET,
      PERMISSIONS.FINANCE_VIEW_TEAM_BUDGET,
      PERMISSIONS.FINANCE_MANAGE_PAYROLL,
    ];
    const ctx = buildService(pmPerms);
    ctx.prisma.team.findMany.mockResolvedValue([
      { id: BigInt(1), name: 'Team Hydrogen', status: 'ACTIVE' },
    ]);
    ctx.prisma.project.findMany.mockResolvedValue([
      {
        id: BigInt(1),
        name: 'VibeWall',
        status: 'ACTIVE',
        team: { id: BigInt(1), name: 'Team Hydrogen' },
        deadline: new Date('2026-12-20T00:00:00Z'),
        milestones: [{ id: BigInt(1) }, { id: BigInt(2) }],
      },
    ]);
    ctx.prisma.task.findMany.mockResolvedValue([
      {
        id: BigInt(1),
        taskNumber: 'VW-1',
        status: 'COMPLETED',
        priority: 'MEDIUM',
        projectId: BigInt(1),
        deadline: null,
        title: 'T1',
        project: { name: 'VibeWall' },
        assignedTo: { fullName: 'Test Developer' },
      },
      {
        id: BigInt(2),
        taskNumber: 'VW-2',
        status: 'IN_REVIEW',
        priority: 'HIGH',
        projectId: BigInt(1),
        deadline: null,
        title: 'T2',
        project: { name: 'VibeWall' },
        assignedTo: { fullName: 'Test Developer' },
      },
    ]);
    ctx.prisma.projectBudgetRequest.count.mockResolvedValue(1);
    ctx.prisma.payrollRun.count.mockResolvedValue(1);
    ctx.prisma.task.count.mockResolvedValue(4);

    const pmActor = makeActor({ id: 8, fullName: 'Ismail Hossen', roleName: 'Project Manager', roleId: 6 });
    const res = await ctx.service.getOverview(pmActor);

    expect(res.pmFinance).not.toBeNull();
    expect(res.pmFinance?.totalAuthorizedBudget).toBe(80000);
    expect(res.pmFinance?.totalReleasedPaid).toBe(22000);
    expect(res.pmFinance?.totalRemainingBudget).toBe(58000);
    expect(res.pmFinance?.totalPendingBudgetRequests).toBe(1);
    expect(res.pmFinance?.totalPendingPayrolls).toBe(1);
    expect(res.pmProjects).not.toBeNull();
    expect(res.pmProjects?.total).toBe(1);
    expect(res.pmProjects?.projects).toHaveLength(1);
    expect(res.pmTasks).not.toBeNull();
    expect(res.pmTasks?.counts.total).toBe(2);
    expect(res.pmTasks?.awaitingVerificationCount).toBe(1);
    expect(res.pmTasks?.attentionTasks).toHaveLength(1);
    expect(res.pmPerformance).not.toBeNull();
    expect(res.pmPerformance?.pendingPmEvaluationsCount).toBe(4);

    // Strictly denied company-wide modules
    expect(res.companyFinance).toBeNull();
    expect(res.executiveProjects).toBeNull();
    expect(res.executiveTasks).toBeNull();
    expect(res.executivePerformance).toBeNull();
    expect(res.auditLogs).toBeNull();
    expect(res.accessControl).toBeNull();
    expect(ctx.companyFundService.getOverview).not.toHaveBeenCalled();
  });
});
