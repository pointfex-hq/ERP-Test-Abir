export interface DashboardPeriodInfo {
  id: number;
  periodKey: string;
  label: string;
  startAt: Date | string;
  endAt: Date | string;
  status: string;
}

export interface DashboardPersonalFinance {
  currentBalance: number;
  totalEarned: number;
  totalBonus: number;
  totalPenalty: number;
  weeklyBaseSalary: number | null;
  latestTransaction: {
    id: number;
    txReference: string;
    txType: string;
    direction: string;
    amount: number;
    description: string;
    createdAt: Date | string;
  } | null;
  recentWeeklyEarnings: number;
}

export interface DashboardPmFinanceTeam {
  teamId: number;
  teamName: string;
  projectId: number | null;
  projectName: string | null;
  authorizedBudget: number;
  allocatedToDevelopers: number;
  releasedPaid: number;
  remainingBudget: number;
  pendingBudgetRequestsCount: number;
  pendingPayrollCount: number;
  commitmentsCount: number;
}

export interface DashboardPmFinance {
  teams: DashboardPmFinanceTeam[];
  totalAuthorizedBudget: number;
  totalReleasedPaid: number;
  totalPaidAndCommitted: number;
  totalRemainingBudget: number;
  totalPendingBudgetRequests: number;
  totalPendingPayrolls: number;
}

export interface DashboardCompanyFinance {
  fundOverview: {
    totalCapitalReceived: number;
    currentAvailableBalance: number;
    allocatedBalance: number;
    totalReleasedPaid: number;
    totalAllocatedToProjects: number;
  } | null;
  budgetSummary: {
    activeBudgetsCount: number;
    totalAuthorizedBudget: number;
    totalCommittedToDevs: number;
    totalReleasedPaid: number;
    pendingBudgetRequestsCount: number;
  } | null;
  pendingCapitalRequestsCount: number | null;
  pendingAdjustmentsCount: number | null;
  recentTransactions: Array<{
    id: number;
    txReference: string;
    txType: string;
    direction: string;
    amount: number;
    description: string;
    teamName: string | null;
    projectName: string | null;
    createdAt: Date | string;
  }> | null;
}

export interface DashboardPersonalTeamItem {
  id: number;
  name: string;
  status: string;
  pmName: string;
  pmId: number;
  memberCount: number;
  activeProjectsCount: number;
  projectNames: string[];
  myRoleInTeam: 'PM' | 'MEMBER';
}

export interface DashboardManagementTeams {
  totalTeams: number;
  activeTeams: number;
  dissolvedTeams: number;
  totalMemberships: number;
  squads: Array<{
    id: number;
    name: string;
    status: string;
    pmName: string;
    memberCount: number;
    activeProjectsCount: number;
  }>;
}

export interface DashboardPersonalProjectItem {
  id: number;
  name: string;
  status: string;
  teamName: string | null;
  deadline: Date | string | null;
  completedMilestones: number;
  totalMilestones: number;
  upcomingMilestoneTitle: string | null;
  upcomingMilestoneDueDate: Date | string | null;
}

export interface DashboardPmProjects {
  total: number;
  active: number;
  onHold: number;
  completed: number;
  archived: number;
  overdue: number;
  upcomingMilestonesCount: number;
  projects: Array<{
    id: number;
    name: string;
    status: string;
    teamName: string | null;
    deadline: Date | string | null;
    isOverdue: boolean;
  }>;
}

export interface DashboardExecutiveProjects {
  total: number;
  active: number;
  onHold: number;
  completed: number;
  archived: number;
  overdue: number;
  resourcesSummary: {
    projectsWithRepository: number;
    projectsWithFigma: number;
    totalMilestones: number;
    completedMilestones: number;
  };
  squadDistribution: Array<{
    teamId: number | null;
    teamName: string;
    activeCount: number;
    onHoldCount: number;
    completedCount: number;
  }>;
}

export interface DashboardTaskCounts {
  total: number;
  todo: number;
  inProgress: number;
  inReview: number;
  blocked: number;
  completed: number;
  overdue: number;
}

export interface DashboardPersonalTasks {
  counts: DashboardTaskCounts;
  awaitingVerificationCount: number;
  upcomingDeadlines: Array<{
    id: number;
    taskNumber: string;
    title: string;
    status: string;
    priority: string;
    projectName: string | null;
    deadline: Date | string | null;
    isOverdue: boolean;
  }>;
}

export interface DashboardPmTasks {
  counts: DashboardTaskCounts;
  awaitingVerificationCount: number;
  attentionTasks: Array<{
    id: number;
    taskNumber: string;
    title: string;
    status: string;
    assigneeName: string;
    projectName: string | null;
    deadline: Date | string | null;
    isOverdue: boolean;
  }>;
}

export interface DashboardExecutiveTasks {
  counts: DashboardTaskCounts;
  awaitingExecutiveReviewCount: number | null;
  teamDistribution: Array<{
    projectId: number;
    projectName: string;
    teamName: string | null;
    total: number;
    completed: number;
    inReview: number;
    active: number;
  }>;
}

export interface DashboardPersonalPerformance {
  currentPeriodLabel: string | null;
  currentKpi: number | null;
  currentStatus: string;
  preDeductionKpi: number | null;
  deductionTotal: number;
  xpBalance: number;
  recentXpEarned: number;
  weeklyTrend: Array<{
    periodKey: string;
    label: string;
    finalKpi: number | null;
    status: string;
  }>;
  recentEvaluatedTasks: Array<{
    id: number;
    taskNumber: string;
    title: string;
    officialScore: number | null;
    xpEarned: number;
  }>;
}

export interface DashboardPmPerformance {
  periodLabel: string;
  teamAverageKpi: number | null;
  availableCount: number;
  pendingCount: number;
  pendingPmEvaluationsCount: number;
  topMembers: Array<{
    userId: number;
    fullName: string;
    roleName: string;
    finalKpi: number | null;
    status: string;
    xpBalance: number;
  }>;
}

export interface DashboardExecutivePerformance {
  companySummary: {
    periodLabel: string;
    averageWeeklyKpi: number | null;
    availableCount: number;
    pendingCount: number;
    inactiveCount: number;
    totalXp: number;
    squadKpiSummaries: Array<{
      teamId: number;
      teamName: string;
      averageKpi: number | null;
      evaluatedMembers: number;
    }>;
    topPerformers: Array<{
      userId: number;
      fullName: string;
      roleName: string;
      finalKpi: number | null;
      xpBalance: number;
    }>;
  } | null;
  pendingWeightReviewsCount: number | null;
  pendingExecutiveReviewsCount: number | null;
  disciplinarySummary: {
    totalActions: number;
    recentActions: Array<{
      id: number;
      employeeName: string;
      deductionPoints: number;
      periodLabel: string;
      reason: string;
      createdAt: Date | string;
    }>;
  } | null;
}

export interface DashboardLeaderboard {
  periodLabel: string;
  myRank: number | null;
  myXpBalance: number;
  topEntries: Array<{
    rank: number;
    userId: number;
    fullName: string;
    roleName: string;
    xpBalance: number;
    finalKpi: number | null;
    status: string;
  }>;
}

export interface DashboardPeopleOverview {
  totalUsers: number;
  activeUsers: number;
  inactiveUsers: number;
  suspendedUsers: number;
  roleDistribution: Array<{ roleName: string; count: number }>;
  squadHeadcount: Array<{ teamId: number; teamName: string; count: number }>;
}

export interface DashboardAccessControlOverview {
  totalRoles: number;
  totalModules: number;
  totalActivePermissions: number;
  activeIndividualOverrides: number;
}

export interface DashboardAuditLogsOverview {
  totalLogs: number;
  recentLogs: Array<{
    id: number;
    module: string;
    action: string;
    description: string;
    userName: string | null;
    userRole: string | null;
    createdAt: Date | string;
  }>;
}

export interface DashboardNotificationsSummary {
  unreadCount: number;
  recent: Array<{
    id: number;
    type: string;
    title: string;
    message: string;
    link: string | null;
    isRead: boolean;
    createdAt: Date | string;
  }>;
}

export interface DashboardOverviewResponse {
  generatedAt: string;
  viewer: {
    id: number;
    fullName: string;
    roleName: string;
    isProtected: boolean;
  };
  currentPeriod: DashboardPeriodInfo | null;
  personalFinance: DashboardPersonalFinance | null;
  pmFinance: DashboardPmFinance | null;
  companyFinance: DashboardCompanyFinance | null;
  personalTeams: {
    teams: DashboardPersonalTeamItem[];
    activeCount: number;
    dissolvedCount: number;
  } | null;
  managementTeams: DashboardManagementTeams | null;
  personalProjects: {
    projects: DashboardPersonalProjectItem[];
    activeCount: number;
    archivedCount: number;
  } | null;
  pmProjects: DashboardPmProjects | null;
  executiveProjects: DashboardExecutiveProjects | null;
  personalTasks: DashboardPersonalTasks | null;
  pmTasks: DashboardPmTasks | null;
  executiveTasks: DashboardExecutiveTasks | null;
  personalPerformance: DashboardPersonalPerformance | null;
  pmPerformance: DashboardPmPerformance | null;
  executivePerformance: DashboardExecutivePerformance | null;
  leaderboard: DashboardLeaderboard | null;
  people: DashboardPeopleOverview | null;
  accessControl: DashboardAccessControlOverview | null;
  auditLogs: DashboardAuditLogsOverview | null;
  notifications: DashboardNotificationsSummary;
}
