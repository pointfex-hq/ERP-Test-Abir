import React from 'react';
import { DashboardOverviewResponse, User } from '../../types';
import { hasAnyPermission, hasPermission } from '../../utils/permissions';
import {
  AuditLogsWidget,
  NotificationsSummaryWidget,
  PeopleOverviewWidget,
  RolesPermissionsWidget,
} from './AdminWidgets';
import {
  CompanyFinanceWidget,
  PersonalEarningsWidget,
  PmFinanceWidget,
} from './FinanceWidgets';
import {
  ExecutivePerformanceWidget,
  LeaderboardWidget,
  PersonalPerformanceWidget,
  PmPerformanceWidget,
} from './PerformanceWidgets';
import {
  ExecutiveTasksWidget,
  PersonalTasksWidget,
  PmTasksWidget,
} from './TaskWidgets';
import {
  ExecutiveProjectsWidget,
  ManagementTeamsWidget,
  PersonalProjectsWidget,
  PersonalTeamWidget,
  PmProjectsWidget,
} from './TeamProjectWidgets';

export type DashboardSectionId = 'personal' | 'team' | 'management';

export interface DashboardWidgetDefinition {
  id: string;
  title: string;
  description: string;
  section: DashboardSectionId;
  isAuthorized: (user: User | null, data: DashboardOverviewResponse) => boolean;
  render: (data: DashboardOverviewResponse, user: User | null) => React.ReactNode;
}

const PERFORMANCE_ENTRY_SLUGS = [
  'performance.view_own',
  'performance.view_team',
  'performance.view_all',
  'performance.submit_task_evaluation',
  'performance.approve_task_evaluation',
  'performance.ceo_task_deduction',
  'performance.review_task_weights',
  'performance.modify_task_weights',
  'performance.manage_disciplinary_actions',
  'performance.view_history',
  'performance.view_analytics',
];

export const DASHBOARD_WIDGET_REGISTRY: DashboardWidgetDefinition[] = [
  // Organization & Governance (Executive-level summaries ordered first for clean grid flow)
  {
    id: 'company-finance',
    title: 'Company Treasury & Finance',
    description: 'Company reserve, project allocations, and pending finance requests.',
    section: 'management',
    isAuthorized: (user, data) =>
      hasAnyPermission(user, [
        'finance.view_company_fund',
        'finance.manage_budgets',
        'finance.approve_capital',
        'finance.approve_adjustments',
        'finance.view_reports',
      ]) && data.companyFinance !== null,
    render: (data, user) =>
      data.companyFinance ? (
        <CompanyFinanceWidget
          data={data.companyFinance}
          isCeoView={user?.role?.name === 'CEO' || Boolean(user?.isProtected)}
        />
      ) : null,
  },
  {
    id: 'executive-performance',
    title: 'Company Performance',
    description: 'Company-wide weekly KPI average, org XP, and pending reviews.',
    section: 'management',
    isAuthorized: (user, data) =>
      hasAnyPermission(user, [
        'performance.view_all',
        'performance.review_task_weights',
        'performance.approve_task_evaluation',
        'performance.manage_disciplinary_actions',
      ]) && data.executivePerformance !== null,
    render: (data) =>
      data.executivePerformance ? (
        <ExecutivePerformanceWidget data={data.executivePerformance} />
      ) : null,
  },
  {
    id: 'executive-projects',
    title: 'Project Portfolio',
    description: 'Active, completed, on-hold, and overdue projects with tech links.',
    section: 'management',
    isAuthorized: (user, data) =>
      hasPermission(user, 'projects.view') && data.executiveProjects !== null,
    render: (data) =>
      data.executiveProjects ? (
        <ExecutiveProjectsWidget data={data.executiveProjects} />
      ) : null,
  },
  {
    id: 'executive-tasks',
    title: 'Company Tasks',
    description: 'Organization-wide task completion, review, and overdue counts.',
    section: 'management',
    isAuthorized: (user, data) =>
      hasPermission(user, 'tasks.view_all') && data.executiveTasks !== null,
    render: (data) =>
      data.executiveTasks ? <ExecutiveTasksWidget data={data.executiveTasks} /> : null,
  },
  {
    id: 'people-overview',
    title: 'People Directory',
    description: 'Active and inactive member counts by organizational role.',
    section: 'management',
    isAuthorized: (user, data) =>
      hasPermission(user, 'people.view') && data.people !== null,
    render: (data) => (data.people ? <PeopleOverviewWidget data={data.people} /> : null),
  },
  {
    id: 'management-teams',
    title: 'Squad Directory',
    description: 'Active squads, historical dissolved teams, and total memberships.',
    section: 'management',
    isAuthorized: (user, data) =>
      hasPermission(user, 'teams.view') && data.managementTeams !== null,
    render: (data) =>
      data.managementTeams ? (
        <ManagementTeamsWidget data={data.managementTeams} />
      ) : null,
  },
  {
    id: 'roles-permissions',
    title: 'Roles & Permissions',
    description: 'RBAC role configuration and active individual overrides.',
    section: 'management',
    isAuthorized: (user, data) =>
      hasAnyPermission(user, ['roles.view', 'permissions.view']) &&
      data.accessControl !== null,
    render: (data) =>
      data.accessControl ? <RolesPermissionsWidget data={data.accessControl} /> : null,
  },
  {
    id: 'audit-logs',
    title: 'Audit Logs',
    description: 'Total recorded system events and latest compliance activity.',
    section: 'management',
    isAuthorized: (user, data) =>
      hasPermission(user, 'audit_logs.view') && data.auditLogs !== null,
    render: (data) =>
      data.auditLogs ? <AuditLogsWidget data={data.auditLogs} /> : null,
  },

  // Squad Leadership (PM)
  {
    id: 'pm-finance',
    title: 'Squad Budget & Payroll',
    description: 'Allocated squad budget, reserve, and pending payroll runs.',
    section: 'team',
    isAuthorized: (user, data) =>
      hasAnyPermission(user, [
        'finance.view_team_budget',
        'finance.manage_payroll',
        'finance.distribute_team_payments',
      ]) && data.pmFinance !== null,
    render: (data) => (data.pmFinance ? <PmFinanceWidget data={data.pmFinance} /> : null),
  },
  {
    id: 'pm-performance',
    title: 'Squad Performance',
    description: 'Managed squad KPI average and pending task evaluations.',
    section: 'team',
    isAuthorized: (user, data) =>
      hasAnyPermission(user, [
        'performance.view_team',
        'performance.submit_task_evaluation',
      ]) && data.pmPerformance !== null,
    render: (data) =>
      data.pmPerformance ? <PmPerformanceWidget data={data.pmPerformance} /> : null,
  },
  {
    id: 'pm-tasks',
    title: 'Squad Tasks',
    description: 'Team task queue, blocked deliverables, and review backlog.',
    section: 'team',
    isAuthorized: (user, data) =>
      hasAnyPermission(user, [
        'tasks.view',
        'tasks.manage_team_tasks',
        'tasks.delegate',
      ]) && data.pmTasks !== null,
    render: (data) => (data.pmTasks ? <PmTasksWidget data={data.pmTasks} /> : null),
  },
  {
    id: 'pm-projects',
    title: 'Squad Projects',
    description: 'Status and milestones for projects led by your squad.',
    section: 'team',
    isAuthorized: (user, data) =>
      hasPermission(user, 'projects.view') && data.pmProjects !== null,
    render: (data) =>
      data.pmProjects ? <PmProjectsWidget data={data.pmProjects} /> : null,
  },

  // Personal Workspace
  {
    id: 'personal-earnings',
    title: 'Personal Earnings',
    description: 'Virtual wallet balance, lifetime earnings, bonuses, and latest payout.',
    section: 'personal',
    isAuthorized: (user, data) =>
      hasPermission(user, 'finance.view_wallet') && data.personalFinance !== null,
    render: (data) =>
      data.personalFinance ? <PersonalEarningsWidget data={data.personalFinance} /> : null,
  },
  {
    id: 'personal-tasks',
    title: 'My Tasks',
    description: 'Your assigned task counts and nearest upcoming deadline.',
    section: 'personal',
    isAuthorized: (user, data) =>
      hasPermission(user, 'tasks.view') && data.personalTasks !== null,
    render: (data) =>
      data.personalTasks ? <PersonalTasksWidget data={data.personalTasks} /> : null,
  },
  {
    id: 'personal-performance',
    title: 'My Performance & XP',
    description: 'Weekly KPI score, XP balance, and latest evaluated deliverable.',
    section: 'personal',
    isAuthorized: (user, data) =>
      hasAnyPermission(user, [
        'performance.view_own',
        'performance.view_team',
        'performance.view_all',
      ]) && data.personalPerformance !== null,
    render: (data) =>
      data.personalPerformance ? (
        <PersonalPerformanceWidget data={data.personalPerformance} />
      ) : null,
  },
  {
    id: 'personal-projects',
    title: 'My Projects',
    description: 'Active squad projects and upcoming milestone progress.',
    section: 'personal',
    isAuthorized: (user, data) =>
      hasPermission(user, 'projects.view') && data.personalProjects !== null,
    render: (data) =>
      data.personalProjects ? (
        <PersonalProjectsWidget data={data.personalProjects} />
      ) : null,
  },
  {
    id: 'personal-teams',
    title: 'My Squads',
    description: 'Your active squad membership, PM, and linked projects.',
    section: 'personal',
    isAuthorized: (user, data) =>
      hasPermission(user, 'teams.view') && data.personalTeams !== null,
    render: (data) =>
      data.personalTeams ? (
        <PersonalTeamWidget data={data.personalTeams} />
      ) : null,
  },
  {
    id: 'leaderboard',
    title: 'XP Leaderboard',
    description: 'Your current company rank, XP total, and top performer.',
    section: 'personal',
    isAuthorized: (user, data) =>
      hasAnyPermission(user, PERFORMANCE_ENTRY_SLUGS) && data.leaderboard !== null,
    render: (data, user) =>
      data.leaderboard ? (
        <LeaderboardWidget data={data.leaderboard} viewerUserId={user?.id} />
      ) : null,
  },
  {
    id: 'notifications',
    title: 'Notifications',
    description: 'Unread count and latest system or review notification.',
    section: 'personal',
    isAuthorized: (_user, data) => Boolean(data.notifications),
    render: (data) => <NotificationsSummaryWidget data={data.notifications} />,
  },
];

const MAX_DEFAULT_PANELS = 6;

/**
 * Picks a minimalistic default subset (up to 6 most relevant panels)
 * adjusted dynamically to whatever modules the logged-in user can access.
 */
export function getDefaultDashboardWidgetIds(
  user: User | null,
  data: DashboardOverviewResponse,
): string[] {
  const permitted = DASHBOARD_WIDGET_REGISTRY.filter((w) =>
    w.isAuthorized(user, data),
  ).map((w) => w.id);

  if (permitted.length <= MAX_DEFAULT_PANELS) {
    return permitted;
  }

  const permittedSet = new Set(permitted);
  const selected: string[] = [];
  const addIfPermitted = (id: string) => {
    if (
      permittedSet.has(id) &&
      !selected.includes(id) &&
      selected.length < MAX_DEFAULT_PANELS
    ) {
      selected.push(id);
    }
  };
  const addFirstPermitted = (candidates: string[]) => {
    for (const id of candidates) {
      if (permittedSet.has(id)) {
        addIfPermitted(id);
        return;
      }
    }
  };

  // 1-4: One highest-scope card per core operational domain
  addFirstPermitted(['company-finance', 'pm-finance', 'personal-earnings']);
  addFirstPermitted([
    'executive-performance',
    'pm-performance',
    'personal-performance',
  ]);
  addFirstPermitted(['executive-tasks', 'pm-tasks', 'personal-tasks']);
  addFirstPermitted(['executive-projects', 'pm-projects', 'personal-projects']);

  // 5-6: Role-relevant secondary highlights
  const isExecutive =
    permittedSet.has('company-finance') ||
    permittedSet.has('executive-performance') ||
    permittedSet.has('executive-tasks');
  const isPmOnly =
    !isExecutive &&
    (permittedSet.has('pm-finance') ||
      permittedSet.has('pm-tasks') ||
      permittedSet.has('pm-performance'));

  if (isExecutive) {
    if (user?.role?.name === 'CEO' || user?.role?.name === 'CHRO' || user?.isProtected) {
      addIfPermitted('people-overview');
      addIfPermitted('notifications');
      addIfPermitted('personal-earnings');
    } else {
      addIfPermitted('personal-earnings');
      addIfPermitted('management-teams');
      addIfPermitted('notifications');
    }
  } else if (isPmOnly) {
    addIfPermitted('personal-earnings');
    addIfPermitted('notifications');
  } else {
    addIfPermitted('personal-teams');
    addIfPermitted('leaderboard');
  }

  // Top up any remaining slots (up to 6) in registry order
  for (const id of permitted) {
    if (selected.length >= MAX_DEFAULT_PANELS) break;
    addIfPermitted(id);
  }

  return selected;
}
