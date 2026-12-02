export type UserStatus = 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';

export type InvitationStatus =
  | 'NEVER_INVITED'
  | 'PENDING'
  | 'ACCEPTED'
  | 'EXPIRED'
  | 'REVOKED';

export type ThemePreference = 'LIGHT' | 'DARK' | 'SYSTEM';

export type ColorThemeId =
  | 'amber'
  | 'pointfex'
  | 'neutral'
  | 'emerald'
  | 'violet'
  | 'ocean'
  | 'crimson';

export const PERMISSIONS = {
  PEOPLE_VIEW: 'people.view',
  PEOPLE_CREATE: 'people.create',
  PEOPLE_UPDATE: 'people.update',
  PEOPLE_DELETE: 'people.delete',
  PEOPLE_CHANGE_ROLE: 'people.change_role',
  PEOPLE_CHANGE_STATUS: 'people.change_status',

  ROLES_VIEW: 'roles.view',
  ROLES_CREATE: 'roles.create',
  ROLES_UPDATE: 'roles.update',
  ROLES_DELETE: 'roles.delete',

  PERMISSIONS_VIEW: 'permissions.view',
  PERMISSIONS_MANAGE_ROLE_ASSIGNMENTS: 'permissions.manage_role_assignments',
  PERMISSIONS_MANAGE_INDIVIDUAL_ASSIGNMENTS:
    'permissions.manage_individual_assignments',

  AUDIT_LOGS_VIEW: 'audit_logs.view',
  AUDIT_LOGS_VIEW_DETAILS: 'audit_logs.view_details',

  TEAMS_VIEW: 'teams.view',
  TEAMS_CREATE: 'teams.create',
  TEAMS_UPDATE: 'teams.update',
  TEAMS_DELETE: 'teams.delete',
  TEAMS_MANAGE_MEMBERS: 'teams.manage_members',
  TEAMS_ASSIGN_PM: 'teams.assign_pm',
  TEAMS_DISSOLVE: 'teams.dissolve',

  PROJECTS_VIEW: 'projects.view',
  PROJECTS_CREATE: 'projects.create',
  PROJECTS_UPDATE: 'projects.update',
  PROJECTS_DELETE: 'projects.delete',
  PROJECTS_ASSIGN_TEAM: 'projects.assign_team',
  PROJECTS_CHANGE_STATUS: 'projects.change_status',
  PROJECTS_MANAGE_RESOURCES: 'projects.manage_resources',
  PROJECTS_MANAGE_MILESTONES: 'projects.manage_milestones',
  PROJECTS_VIEW_HISTORY: 'projects.view_history',

  TASKS_VIEW: 'tasks.view',
  TASKS_CREATE: 'tasks.create',
  TASKS_ASSIGN_TO_PM: 'tasks.assign_to_pm',
  TASKS_ASSIGN_TO_MEMBER: 'tasks.assign_to_member',
  TASKS_ASSIGN_GENERAL: 'tasks.assign_general',
  TASKS_REVIEW_GENERAL: 'tasks.review_general',
  TASKS_DELEGATE: 'tasks.delegate',
  TASKS_MANAGE_TEAM_TASKS: 'tasks.manage_team_tasks',
  TASKS_UPDATE: 'tasks.update',
  TASKS_CHANGE_STATUS: 'tasks.change_status',
  TASKS_SUBMIT_REVIEW: 'tasks.submit_review',
  TASKS_REVIEW: 'tasks.review',
  TASKS_DELETE: 'tasks.delete',
  TASKS_VIEW_HISTORY: 'tasks.view_history',
  TASKS_MANAGE_COMMENTS: 'tasks.manage_comments',
  TASKS_MANAGE_ATTACHMENTS: 'tasks.manage_attachments',
  TASKS_VIEW_ALL: 'tasks.view_all',

  PERFORMANCE_VIEW_OWN: 'performance.view_own',
  PERFORMANCE_VIEW_TEAM: 'performance.view_team',
  PERFORMANCE_VIEW_ALL: 'performance.view_all',
  PERFORMANCE_SUBMIT_TASK_EVALUATION: 'performance.submit_task_evaluation',
  PERFORMANCE_APPROVE_TASK_EVALUATION: 'performance.approve_task_evaluation',
  PERFORMANCE_CEO_TASK_DEDUCTION: 'performance.ceo_task_deduction',
  PERFORMANCE_REVIEW_TASK_WEIGHTS: 'performance.review_task_weights',
  PERFORMANCE_MODIFY_TASK_WEIGHTS: 'performance.modify_task_weights',
  PERFORMANCE_MANAGE_DISCIPLINARY_ACTIONS:
    'performance.manage_disciplinary_actions',
  PERFORMANCE_VIEW_HISTORY: 'performance.view_history',
  PERFORMANCE_VIEW_ANALYTICS: 'performance.view_analytics',

  FINANCE_VIEW_WALLET: 'finance.view_wallet',
  FINANCE_VIEW_COMPANY_FUND: 'finance.view_company_fund',
  FINANCE_REQUEST_CAPITAL: 'finance.request_capital',
  FINANCE_APPROVE_CAPITAL: 'finance.approve_capital',
  FINANCE_MANAGE_BUDGETS: 'finance.manage_budgets',
  FINANCE_REQUEST_BUDGET: 'finance.request_budget',
  FINANCE_VIEW_TEAM_BUDGET: 'finance.view_team_budget',
  FINANCE_DISTRIBUTE_TEAM_PAYMENTS: 'finance.distribute_team_payments',
  FINANCE_MANAGE_SALARIES: 'finance.manage_salaries',
  FINANCE_MANAGE_PAYROLL: 'finance.manage_payroll',
  FINANCE_ISSUE_ADJUSTMENTS: 'finance.issue_adjustments',
  FINANCE_APPROVE_ADJUSTMENTS: 'finance.approve_adjustments',
  FINANCE_MANAGE_SETTINGS: 'finance.manage_settings',
  FINANCE_VIEW_REPORTS: 'finance.view_reports',
} as const;

export type Permission = string;

export interface RoleSummary {
  id: number;
  name: string;
  description: string | null;
  isProtected?: boolean;
}

export interface Role extends RoleSummary {
  isProtected: boolean;
  userCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface User {
  id: number;
  fullName: string;
  email: string;
  studentId?: string | null;
  phone: string | null;
  profilePicture: string | null;
  roleId: number;
  role: RoleSummary;
  status: UserStatus;
  isProtected: boolean;
  isProtectedCeo?: boolean;
  invitationStatus?: InvitationStatus;
  invitationSentAt?: string | null;
  invitationExpiresAt?: string | null;
  invitationAcceptedAt?: string | null;
  invitationRevokedAt?: string | null;
  permissions?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface UserStats {
  totalUsers: number;
  activeUsers: number;
  inactiveUsers: number;
  suspendedUsers: number;
}

export interface PaginatedUsersResponse {
  data: User[];
  meta: PaginationMeta;
  stats?: UserStats;
}

export interface LoginResponse {
  accessToken: string;
  user: User;
}

export interface InvitationSummary {
  invitationStatus: InvitationStatus;
  invitationSentAt: string | null;
  invitationExpiresAt: string | null;
  invitationAcceptedAt: string | null;
  invitationRevokedAt: string | null;
}

export interface InvitationValidationResponse {
  valid: boolean;
  employee: {
    fullName: string;
    email: string;
    studentId: string | null;
    roleName: string;
  };
  expiresAt: string;
}

export interface AssignableUserSummary {
  id: number;
  fullName: string;
  email: string;
  role: {
    id: number;
    name: string;
    isProtected: boolean;
  };
}

export interface IndividualGrantItem {
  id: number;
  userId: number;
  user: {
    id: number;
    fullName: string;
    email: string;
    status: string;
    role: {
      id: number;
      name: string;
      isProtected: boolean;
    };
  };
  permissionId: number;
  permission?: {
    id: number;
    name: string;
    slug: string;
    moduleName: string;
    moduleSlug: string;
  };
  grantedBy: number | null;
  granter: {
    id: number;
    fullName: string;
    email: string;
  } | null;
  grantedAt: string;
  expiresAt: string | null;
  reason: string;
  isExpired: boolean;
}

export interface PermissionMatrixItem {
  id: number;
  moduleId: number;
  name: string;
  slug: string;
  description: string | null;
  isActive: boolean;
  roles: {
    id: number;
    name: string;
    isProtected: boolean;
  }[];
  individualGrants: IndividualGrantItem[];
}

export interface ModuleWithPermissions {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  permissions: PermissionMatrixItem[];
}

export interface RolePermissionDetailResponse {
  role: {
    id: number;
    name: string;
    description: string | null;
    isProtected: boolean;
  };
  permissions: {
    id: number;
    name: string;
    slug: string;
    moduleName: string;
    moduleSlug: string;
  }[];
}

export interface AuditLogSummary {
  id: number;
  userId: number | null;
  userName: string | null;
  userEmail: string | null;
  userRole: string | null;
  module: string;
  action: string;
  entityType: string | null;
  entityId: string | null;
  description: string;
  createdAt: string;
}

export interface AuditLogDetail extends AuditLogSummary {
  oldValues: Record<string, unknown> | null;
  newValues: Record<string, unknown> | null;
  ipAddress: string | null;
  userAgent: string | null;
}

export interface PaginatedAuditLogsResponse {
  data: AuditLogSummary[];
  meta: PaginationMeta;
}

export interface AuditLogFilterOptions {
  modules: string[];
  actions: string[];
  roles: string[];
}

export interface ApiErrorResponse {
  statusCode: number;
  error: string;
  message: string | string[];
  timestamp?: string;
  path?: string;
}

export type TeamStatus = 'ACTIVE' | 'DISSOLVED';

export interface TeamUserSummary {
  id: number;
  fullName: string;
  email: string;
  profilePicture: string | null;
  status: UserStatus;
  role: {
    id: number;
    name: string;
  };
}

export interface TeamActorSummary {
  id: number;
  fullName: string;
}

export interface TeamProjectPlaceholder {
  id: number;
  name: string;
  status: string;
}

export interface TeamMemberItem {
  id: number;
  userId: number;
  joinedAt: string;
  addedBy: TeamActorSummary | null;
  user: TeamUserSummary;
}

export interface TeamStats {
  totalTeams: number;
  activeTeams: number;
  dissolvedTeams: number;
  totalMemberships: number;
  myTeamsCount?: number;
}

export interface TeamSummary {
  id: number;
  name: string;
  description: string | null;
  status: TeamStatus;
  pmId: number;
  pm: TeamUserSummary;
  memberCount: number;
  myRole?: 'PM' | 'MEMBER' | null;
  currentProject: TeamProjectPlaceholder | null;
  createdBy: TeamActorSummary | null;
  dissolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TeamDetail extends TeamSummary {
  members: TeamMemberItem[];
}

export interface PaginatedTeamsResponse {
  data: TeamSummary[];
  meta: PaginationMeta;
  stats: TeamStats;
}

export type ProjectStatus = 'ACTIVE' | 'ARCHIVED';

export type ProjectResourceType =
  | 'GITHUB_REPOSITORY'
  | 'LIVE_DEMO'
  | 'SRS_DOCUMENT'
  | 'PROJECT_CHARTER'
  | 'FIGMA_DESIGN'
  | 'OTHER';

export type ProjectMilestoneStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED';

export interface ProjectTeamSnapshotMember {
  id: number;
  userId: number | null;
  memberName: string;
  memberEmail: string;
  memberRole: string;
  memberProfilePicture: string | null;
  createdAt: string;
}

export interface ProjectTeamSnapshot {
  id: number;
  teamId: number | null;
  teamName: string;
  pmId: number | null;
  pmName: string;
  pmEmail: string | null;
  pmProfilePicture: string | null;
  teamCurrentStatus?: string | null;
  createdAt: string;
  members: ProjectTeamSnapshotMember[];
}

export interface ProjectResource {
  id: number;
  projectId: number;
  resourceType: ProjectResourceType;
  displayName: string;
  url: string;
  description: string | null;
  createdBy: TeamActorSummary | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectMilestone {
  id: number;
  projectId: number;
  title: string;
  description: string | null;
  dueDate: string;
  status: ProjectMilestoneStatus;
  completedAt: string | null;
  isOverdue: boolean;
  createdBy: TeamActorSummary | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectSummary {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  status: ProjectStatus;
  teamId: number | null;
  teamName: string | null;
  pmName: string | null;
  pmEmail: string | null;
  pmProfilePicture: string | null;
  myRole?: 'PM' | 'MEMBER' | null;
  startDate: string | null;
  deadline: string | null;
  archivedAt: string | null;
  isOverdue: boolean;
  hasSnapshot: boolean;
  resourceCount: number;
  milestoneCount: number;
  createdBy: TeamActorSummary | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectDetail extends ProjectSummary {
  teamSnapshot: ProjectTeamSnapshot | null;
  resources: ProjectResource[];
  milestones: ProjectMilestone[];
}

export interface ProjectOverviewStats {
  totalProjects: number;
  activeProjects: number;
  archivedProjects: number;
  overdueProjects: number;
  myProjectsCount?: number;
}

export interface PaginatedProjectsResponse {
  data: ProjectSummary[];
  meta: PaginationMeta;
  stats: ProjectOverviewStats;
}

export interface AssignableTeam {
  id: number;
  name: string;
  description: string | null;
  status: string;
  pm: {
    id: number;
    fullName: string;
    email: string;
    profilePicture: string | null;
    role: string;
  };
  members: Array<{
    id: number;
    fullName: string;
    email: string;
    profilePicture: string | null;
    role: string;
  }>;
  isOccupied: boolean;
  currentProject: {
    id: number;
    name: string;
    status: ProjectStatus;
  } | null;
}

export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

export type TaskStatus =
  | 'TODO'
  | 'IN_PROGRESS'
  | 'IN_REVIEW'
  | 'COMPLETED'
  | 'BLOCKED'
  | 'CANCELLED';

export type TaskAttachmentType =
  | 'DOCUMENT'
  | 'DESIGN'
  | 'CODE'
  | 'SPREADSHEET'
  | 'LINK'
  | 'OTHER';

export interface TaskUserRef {
  id: number;
  fullName: string;
  email: string;
  profilePicture: string | null;
  roleName: string;
}

export interface TaskProjectRef {
  id: number;
  name: string;
  status: string;
  teamId: number | null;
  teamName: string | null;
  pmId: number | null;
  pmName: string | null;
}

export interface TaskAssignmentItem {
  id: number;
  taskId: number;
  assignedBy: TaskUserRef;
  assignedTo: TaskUserRef;
  assignmentNote: string | null;
  assignedAt: string;
  isCurrent: boolean;
}

export interface TaskCommentItem {
  id: number;
  taskId: number;
  author: TaskUserRef;
  content: string;
  createdAt: string;
  updatedAt: string;
}

export interface TaskAttachmentItem {
  id: number;
  taskId: number;
  uploadedBy: TaskUserRef;
  fileName: string;
  fileUrl: string;
  fileType: TaskAttachmentType;
  fileSize: number | null;
  createdAt: string;
}

export interface TaskCapabilities {
  canEdit: boolean;
  canReassign: boolean;
  canChangeStatus: boolean;
  canSubmitReview: boolean;
  canReview: boolean;
  canDelete: boolean;
  canCancel: boolean;
  canComment: boolean;
  canAttach: boolean;
}

export interface TaskSummary {
  id: number;
  taskNumber: string;
  title: string;
  description: string | null;
  projectId: number | null;
  project: TaskProjectRef | null;
  assignedToId: number;
  assignedTo: TaskUserRef;
  assignedBy: TaskUserRef | null;
  priority: TaskPriority;
  status: TaskStatus;
  deadline: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  isOverdue: boolean;
  commentCount: number;
  attachmentCount: number;
  assignmentCount: number;
  createdAt: string;
  updatedAt: string;
  capabilities?: TaskCapabilities;
  taskWeight?: TaskWeightSummary | null;
  satisfaction?: {
    pmScore: number | null;
    officialScore: number | null;
    status: string;
  } | null;
}

export interface TaskDetail extends TaskSummary {
  capabilities: TaskCapabilities;
  assignments: TaskAssignmentItem[];
  comments: TaskCommentItem[];
  attachments: TaskAttachmentItem[];
}

export interface TaskOverviewStats {
  totalTasks: number;
  todoTasks: number;
  inProgressTasks: number;
  inReviewTasks: number;
  completedTasks: number;
  blockedTasks: number;
  cancelledTasks: number;
  overdueTasks: number;
}

export interface PaginatedTasksResponse {
  data: TaskSummary[];
  meta: PaginationMeta;
  stats: TaskOverviewStats;
}

export interface TasksByAssigneeSummary {
  user: TaskUserRef;
  totalTasks: number;
  todoTasks: number;
  inProgressTasks: number;
  inReviewTasks: number;
  completedTasks: number;
  overdueTasks: number;
}

export interface TasksByProjectSummary {
  id: number;
  name: string;
  teamName: string | null;
  totalTasks: number;
  activeTasks: number;
  inReviewTasks: number;
  completedTasks: number;
}

export interface TaskManagementOverview {
  scope: 'COMPANY' | 'PROJECT_MANAGER' | 'DELEGATED';
  stats: TaskOverviewStats;
  tasksByAssignee: TasksByAssigneeSummary[];
  projectsSummary?: TasksByProjectSummary[];
  recentAssignments: Array<{
    id: number;
    taskId: number;
    taskNumber: string;
    taskTitle: string;
    projectName: string | null;
    assignedBy: TaskUserRef;
    assignedTo: TaskUserRef;
    assignedAt: string;
  }>;
}

export interface EligibleTaskProject {
  id: number;
  name: string;
  status: string;
  teamId: number | null;
  teamName: string | null;
  pmId: number | null;
  pmName: string | null;
}

export interface TaskDelegationGrant {
  id: number;
  userId: number;
  user: TaskUserRef;
  projectId: number;
  projectName: string;
  permissionSlug: string;
  permissionName: string;
  grantedBy: TaskUserRef | null;
  grantedAt: string;
  expiresAt: string | null;
  reason: string;
  isExpired: boolean;
}

// ==================== Performance & HR Types ====================

export type TaskWeightCategory =
  | 'SMALL'
  | 'MEDIUM'
  | 'LARGE'
  | 'CRITICAL'
  | 'CUSTOM';

export type TaskWeightStatus = 'PENDING' | 'APPROVED';
export type KpiStatus = 'AVAILABLE' | 'N_A' | 'PENDING';

export const TASK_WEIGHT_PRESET_MAP: Record<
  Exclude<TaskWeightCategory, 'CUSTOM'>,
  number
> = {
  SMALL: 1,
  MEDIUM: 3,
  LARGE: 5,
  CRITICAL: 7,
};

export interface TaskWeightSummary {
  id: number;
  category: TaskWeightCategory | string;
  proposedWeight: number;
  proposedXp: number;
  approvedWeight: number | null;
  approvedXp: number | null;
  status: TaskWeightStatus | string;
  reviewNote: string | null;
}

export interface EvaluationPeriodRef {
  id: number;
  periodKey: string;
  label: string;
  startAt: string;
  endAt: string;
  timezone: string;
  status: string;
}

export interface SquadWeeklyKpiItem {
  teamId: number;
  teamName: string;
  rawKpi: number | null;
  status: KpiStatus;
  completedTaskCount: number;
  evaluatedTaskCount: number;
}

export interface WeeklyDisciplinarySummaryItem {
  id: number;
  deductionPoints: number;
  reason: string;
  previousKpi: number;
  updatedKpi: number;
  authorizedByName: string | null;
  authorizedByRole: string | null;
  createdAt: string;
}

export interface WeeklyTimelineEntry {
  evaluationPeriod: EvaluationPeriodRef;
  status: KpiStatus;
  preDeductionKpi: number | null;
  deductionTotal: number;
  finalKpi: number | null;
  squads: SquadWeeklyKpiItem[];
  disciplinaryActions: WeeklyDisciplinarySummaryItem[];
}

export interface XpTransactionItem {
  id: number;
  userId: number;
  taskId: number;
  taskNumber: string;
  taskTitle: string;
  projectName: string | null;
  category: string | null;
  transactionType: string;
  xpDelta: number;
  previousBalance: number;
  newBalance: number;
  previousWeight: number | null;
  newWeight: number | null;
  referenceNote: string | null;
  authorizedBy: { id: number; fullName: string; roleName: string } | null;
  createdAt: string;
}

export interface XpHistoryResponse {
  userId: number;
  currentXpBalance: number;
  ledgerVerifiedBalance: number;
  totalEarnedFromTasks: number;
  totalWeightAdjustments: number;
  totalReversals: number;
  categoryBreakdown: Array<{ category: string; xp: number }>;
  transactions: XpTransactionItem[];
}

export interface PerformanceProfileResponse {
  employee: {
    id: number;
    fullName: string;
    email: string;
    profilePicture: string | null;
    roleName: string;
    xpBalance: number;
    squads: Array<{ id: number; name: string }>;
  };
  currentWeek: WeeklyTimelineEntry | null;
  weeklyTimeline: WeeklyTimelineEntry[];
  xpSummary: XpHistoryResponse;
  xpStackedByPeriod: Array<{
    periodKey: string;
    label: string;
    SMALL: number;
    MEDIUM: number;
    LARGE: number;
    CRITICAL: number;
    CUSTOM: number;
    total: number;
  }>;
  taskPerformances: Array<{
    taskId: number;
    taskNumber: string;
    title: string;
    completedAt: string | null;
    assignedPeriod: EvaluationPeriodRef | null;
    project: { id: number; name: string; teamName: string | null } | null;
    weight: {
      category: string;
      proposedWeight: number;
      approvedWeight: number | null;
      approvedXp: number | null;
      status: string;
    } | null;
    xpEarned: number;
    xpTransactions: Array<{
      id: number;
      transactionType: string;
      xpDelta: number;
      createdAt: string;
    }>;
    satisfaction: {
      pmScore: number | null;
      officialScore: number | null;
      status: string;
      hasExecutiveAdjustment?: boolean;
      evaluationPeriod: EvaluationPeriodRef;
      components: Array<{
        component: string;
        weight: number;
        score: number;
        approvalStatus: string;
        approvedAt: string | null;
      }>;
    } | null;
  }>;
}

export interface TaskWeightReviewItem {
  id: number;
  taskId: number;
  taskNumber: string;
  taskTitle: string;
  taskDescription?: string | null;
  taskStatus: string;
  completedAt: string | null;
  evaluationPeriod?: { id: number; periodKey: string; label: string } | null;
  project: {
    id: number;
    name: string;
    teamId?: number | null;
    teamName: string | null;
  } | null;
  assignee: {
    id: number;
    fullName: string;
    profilePicture: string | null;
    roleName: string;
  };
  isPriorityHighlight?: boolean;
  highlightReason?: 'C_LEVEL' | 'PM' | 'SELF_ASSIGNED' | null;
  category: string;
  proposedWeight: number;
  proposedXp: number;
  approvedWeight: number | null;
  approvedXp: number | null;
  effectiveWeight?: number;
  effectiveXp?: number;
  status: TaskWeightStatus;
  reviewNote: string | null;
  reviewedAt: string | null;
  proposedBy: { id: number; fullName: string; roleName: string } | null;
  reviewedBy: { id: number; fullName: string; roleName: string } | null;
  xpAwardedTotal: number;
  xpTransactions: Array<{
    id: number;
    transactionType: string;
    xpDelta: number;
    previousWeight: number | null;
    newWeight: number | null;
    createdAt: string;
    authorizedByName: string | null;
  }>;
  history: Array<{
    id: number;
    action: string;
    category: string;
    proposedWeight: number;
    approvedWeight: number | null;
    status: string;
    note: string | null;
    createdAt: string;
    actor: { id: number; fullName: string; roleName: string } | null;
  }>;
}

export interface TaskEvaluationDetailResponse {
  taskId: number;
  taskNumber: string;
  taskTitle: string;
  taskStatus: string;
  completedAt: string | null;
  assignee: { id: number; fullName: string; roleName: string };
  project: { id: number; name: string; teamName: string | null } | null;
  taskWeight: (TaskWeightSummary & { reviewedAt: string | null }) | null;
  evaluation: {
    id: number;
    evaluationPeriod: { id: number; periodKey: string; label: string };
    pmScore: number | null;
    officialScore: number | null;
    ceoDeduction?: number;
    ceoDeductionNote?: string | null;
    isCLevelTask?: boolean;
    status: string;
    pmSubmittedAt: string | null;
    pmSubmittedByName: string | null;
    hasExecutiveAdjustment?: boolean;
    components: Array<{
      id: number;
      component: string;
      weight: number;
      score: number;
      approvalStatus: string;
      submittedAt: string;
      approvedAt: string | null;
      approvedByName: string | null;
    }>;
  } | null;
  capabilities: {
    canProposeWeight: boolean;
    canReviewWeight: boolean;
    canSubmitPmScore: boolean;
    canReadApproveExecutive: boolean;
    canCeoApplyDeduction?: boolean;
    executiveComponent: string | null;
  };
}

export interface ExecutiveTaskQueueItem {
  id: number;
  taskId: number;
  taskNumber: string;
  taskTitle: string;
  taskDescription?: string | null;
  completedAt: string | null;
  component: string;
  weight: number;
  provisionalScore: number | null;
  pmScore: number | null;
  officialTaskScore: number | null;
  ceoDeduction?: number;
  ceoDeductionNote?: string | null;
  isCLevelTask?: boolean;
  approvalStatus: 'PROVISIONAL' | 'APPROVED' | 'PENDING';
  hasExecutiveAdjustment?: boolean;
  execAdjustmentCount?: number;
  execComponents?: Array<{
    component: string;
    weight: number;
    score: number;
    approvedByName: string | null;
    approvedAt: string | null;
  }>;
  myAdjustedScore?: number | null;
  canReadApprove: boolean;
  canCeoDeduct?: boolean;
  approvedAt: string | null;
  approvedByName: string | null;
  submittedAt: string;
  pmName: string | null;
  isPriorityHighlight?: boolean;
  highlightReason?: 'C_LEVEL' | 'PM' | 'SELF_EVALUATED' | null;
  employee: {
    id: number;
    fullName: string;
    profilePicture: string | null;
    roleName: string;
  };
  projectName: string;
  teamId?: number | null;
  teamName: string | null;
  evaluationPeriod: { id: number; periodKey: string; label: string } | null;
}

export interface EmployeesPerformanceResponse {
  evaluationPeriod: EvaluationPeriodRef;
  summary: {
    totalEmployees: number;
    availableCount: number;
    pendingCount: number;
    inactiveCount: number;
    averageWeeklyKpi: number | null;
    totalXp: number;
  };
  employees: Array<{
    user: {
      id: number;
      fullName: string;
      email: string;
      profilePicture: string | null;
      roleName: string;
    };
    xpBalance: number;
    completedTasksCount: number;
    weeklyKpi: {
      status: KpiStatus;
      preDeductionKpi: number | null;
      deductionTotal: number;
      finalKpi: number | null;
    };
    squads: Array<{
      teamId: number;
      teamName: string;
      rawKpi: number | null;
      status: KpiStatus;
      completedTaskCount: number;
    }>;
  }>;
}

export interface ExecutiveWeeklyResponse {
  evaluationPeriod: EvaluationPeriodRef | null;
  actorComponent: string | null;
  executives: Array<{
    user: {
      id: number;
      fullName: string;
      email: string;
      profilePicture: string | null;
      roleName: string;
    };
    executiveKpi: number | null;
    status: 'AVAILABLE' | 'PENDING';
    ceoOverride?: {
      score: number;
      weight: number;
      note: string | null;
      submittedAt: string;
      evaluatorName: string | null;
    } | null;
    canActorSubmit: boolean;
    components: Array<{
      component: string;
      weight: number;
      score: number | null;
      note: string | null;
      submittedAt: string | null;
      evaluatorName: string | null;
      status: 'APPROVED' | 'PENDING';
    }>;
  }>;
}

export interface DisciplinaryActionRecord {
  id: number;
  user: { id: number; fullName: string; roleName: string };
  evaluationPeriod: { id: number; periodKey: string; label: string };
  deductionPoints: number;
  reason: string;
  previousKpi: number;
  updatedKpi: number;
  authorizedBy: { id: number; fullName: string; roleName: string } | null;
  createdAt: string;
}

export interface KpiHistoryItem {
  id: number;
  eventType: string;
  evaluationPeriod: EvaluationPeriodRef;
  teamName: string | null;
  task: { id: number; taskNumber: string; title: string } | null;
  previousScore: number | null;
  updatedScore: number | null;
  scoreDelta: number | null;
  pmScore: number | null;
  componentsSnapshot: Record<
    string,
    { score: number; approvalStatus: string }
  > | null;
  reason: string | null;
  authorizedBy: { id: number; fullName: string; roleName: string } | null;
  createdAt: string;
}

// ==================== Notifications & Finance Types ====================

export interface NotificationItem {
  id: number;
  type: string;
  title: string;
  message: string;
  link: string | null;
  metadata: Record<string, unknown> | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationsListResponse {
  unreadCount: number;
  items: NotificationItem[];
}

export interface WalletSummary {
  currentBalance: number;
  totalEarned: number;
  totalPenalty: number;
  totalBonus: number;
  spending: number;
}

export interface WalletTransactionItem {
  id: number;
  txReference: string;
  txType: string;
  direction: 'CREDIT' | 'DEBIT';
  amount: number;
  status: string;
  description: string;
  teamName: string | null;
  projectName: string | null;
  periodLabel: string | null;
  createdAt: string;
}

export interface EmployeeSalaryDetails {
  roleName: string;
  weeklyBaseSalary: number;
  isOverride: boolean;
  kpiBonusThreshold: number;
  kpiBonusRatePerPoint: number;
  maxBonusPercent: number | null;
  maxBonusAmount: number | null;
  kpiPenaltyThreshold: number;
  kpiPenaltyRatePerPoint: number;
  maxPenaltyPercent: number | null;
  maxPenaltyAmount: number | null;
  paymentFrequency: string;
}

export interface PersonalWalletResponse {
  summary: WalletSummary;
  salaryDetails?: EmployeeSalaryDetails;
  transactions: WalletTransactionItem[];
}

export interface CompanyFundOverview {
  totalCapitalReceived: number;
  currentAvailableBalance: number;
  allocatedBalance: number;
  totalReleasedPaid: number;
  remainingCompanyReserve: number;
  totalAllocatedToProjects: number;
  pendingCapitalRequestsCount: number;
  pendingBudgetRequestsCount: number;
  updatedAt: string;
}

export interface CapitalRequestItem {
  id: number;
  requestType: string;
  amount: number;
  reason: string;
  description: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  reviewNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
  requestedBy: {
    id: number;
    fullName: string;
    email: string;
    profilePicture: string | null;
    roleName: string;
  };
  reviewedBy: {
    id: number;
    fullName: string;
    roleName: string;
  } | null;
}

export interface CapitalRequestsListResponse {
  currentFundBalance: number;
  requests: CapitalRequestItem[];
}

export interface ProjectBudgetMetrics {
  authorizedBudget: number;
  allocatedToDevelopers: number;
  releasedPaid: number;
  remainingReserve: number;
  remainingBudget?: number;
  unpaidCommitments: number;
  availableToRelease: number;
}

export interface CfoProjectBudgetRow extends ProjectBudgetMetrics {
  teamId: number;
  teamName: string;
  projectId: number | null;
  projectName: string;
  pm: {
    id: number;
    fullName: string;
    email: string;
    profilePicture: string | null;
    roleName: string;
  };
  budgetAllocationId: number | null;
  roundLabel: string | null;
  recentHistory: Array<{
    id: number;
    actionType: string;
    amountDelta: number;
    previousAllocated: number;
    newAllocated: number;
    reason: string;
    actorName: string;
    createdAt: string;
  }>;
}

export interface ProjectBudgetRequestItem {
  id: number;
  teamId: number;
  teamName: string;
  projectId: number | null;
  projectName: string | null;
  amount: number;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  reviewNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
  requestedBy: {
    id: number;
    fullName: string;
    roleName: string;
  };
  reviewedBy: {
    id: number;
    fullName: string;
  } | null;
}

export interface AllProjectBudgetsResponse {
  remainingCompanyReserve: number;
  projects: CfoProjectBudgetRow[];
  budgetRequests: ProjectBudgetRequestItem[];
}

export interface PmManagedTeamOption {
  id: number;
  name: string;
  project: { id: number; name: string } | null;
}

export interface TeamBudgetWorkspaceResponse {
  team: {
    id: number;
    name: string;
    pmId: number;
    pmName: string;
  };
  project: { id: number; name: string } | null;
  budgetAllocationId: number | null;
  roundLabel: string | null;
  summary: ProjectBudgetMetrics;
  members: Array<{
    userId: number;
    fullName: string;
    email: string;
    profilePicture: string | null;
    roleName: string;
    isPm: boolean;
    currentSalaryAllowance: number;
    isSalaryOverride: boolean;
    allocatedCommitted: number;
    totalPaid: number;
    remainingCommitted: number;
  }>;
  ledger: Array<{
    id: number;
    txReference: string;
    txType: string;
    direction: string | null;
    amount: number;
    status: string;
    description: string;
    employeeName: string | null;
    employeeId: number | null;
    sourceAccount: string;
    destinationAccount: string;
    initiatedByName: string;
    approvedByName: string | null;
    createdAt: string;
  }>;
  adjustmentHistory: Array<{
    id: number;
    actionType: string;
    amountDelta: number;
    previousAllocated: number;
    newAllocated: number;
    reason: string;
    actorName: string;
    createdAt: string;
  }>;
  budgetRequests: Array<{
    id: number;
    amount: number;
    reason: string;
    status: 'PENDING' | 'APPROVED' | 'REJECTED';
    reviewNote: string | null;
    requestedByName: string;
    reviewedByName: string | null;
    reviewedAt: string | null;
    createdAt: string;
  }>;
}

export interface TeamMemberPaymentHistoryResponse {
  teamName: string;
  member: {
    id: number;
    fullName: string;
    email: string;
    profilePicture: string | null;
    roleName: string;
  } | null;
  payrollPayments: Array<{
    id: number;
    periodLabel: string;
    baseSalary: number;
    kpiBonus: number;
    kpiPenalty: number;
    manualBonus: number;
    manualPenalty: number;
    netEarnings: number;
    paidAt: string | null;
  }>;
  transactions: WalletTransactionItem[];
}

export interface TeamSalaryMemberPreview {
  userId: number;
  fullName: string;
  email: string;
  profilePicture: string | null;
  isPm: boolean;
  roleName: string;
  defaultRoleSalary: number;
  baseSalary: number;
  isOverride: boolean;
  kpiScore: number | null;
  squadKpiScore: number | null;
  kpiStatus: KpiStatus;
  kpiBonusAmount: number;
  kpiPenaltyAmount: number;
  manualBonusAmount: number;
  manualPenaltyAmount: number;
  netEarnings: number;
}

export interface PayrollRunDetail {
  id: number;
  status: string;
  roundLabel: string | null;
  totalBaseSalary: number;
  totalKpiBonus: number;
  totalManualBonus: number;
  totalKpiPenalty: number;
  totalManualPenalty: number;
  totalNetPayout: number;
  preparedByName: string | null;
  approvedByName: string | null;
  processedAt: string | null;
  items: Array<{
    id: number;
    userId: number;
    fullName: string;
    email: string;
    profilePicture: string | null;
    roleName: string;
    baseSalary: number;
    kpiScore: number | null;
    squadKpiScore: number | null;
    kpiStatus: string;
    kpiBonusAmount: number;
    kpiPenaltyAmount: number;
    manualBonusAmount: number;
    manualPenaltyAmount: number;
    netEarnings: number;
    status: string;
    paidAt: string | null;
  }>;
}

export interface TeamSalaryWorkspaceResponse {
  team: { id: number; name: string; pmId: number; pmName: string };
  project: { id: number; name: string } | null;
  period: EvaluationPeriodRef;
  periods: EvaluationPeriodRef[];
  budgetSummary: ProjectBudgetMetrics;
  financeRules: FinanceGlobalSettings;
  previewMembers: TeamSalaryMemberPreview[];
  previewTotalPayout: number;
  payrollRun: PayrollRunDetail | null;
  previousPayrolls: Array<{
    id: number;
    periodLabel: string;
    employeeCount: number;
    totalBaseSalary: number;
    totalKpiBonus: number;
    totalKpiPenalty: number;
    totalNetPayout: number;
    approvedByName: string | null;
    processedAt: string | null;
  }>;
  manualAdjustments?: Array<{
    id: number;
    userId: number;
    employeeName: string;
    adjustmentType: 'BONUS' | 'PENALTY';
    category: string;
    amount: number;
    reason: string;
    status: string;
    applyTiming: string;
    issuedByName: string;
    approvedByName: string | null;
    reviewNote: string | null;
    createdAt: string;
  }>;
}

export interface PendingPayrollPopupItem {
  teamId: number;
  teamName: string;
  projectName: string | null;
  periodId: number;
  periodLabel: string;
  payrollRunId: number | null;
  status: string;
  employeeCount: number;
  estimatedTotalPayout: number;
}

export interface FinanceGlobalSettings {
  id: number;
  defaultWeeklyBaseSalary: number;
  kpiBonusThreshold: number;
  kpiBonusRatePerPoint: number;
  maxBonusPercent: number | null;
  maxBonusAmount: number | null;
  kpiPenaltyThreshold: number;
  kpiPenaltyRatePerPoint: number;
  maxPenaltyPercent: number | null;
  maxPenaltyAmount: number | null;
  paymentFrequency: string;
  requireCeoApprovalForMajorChanges: boolean;
  requireCeoApprovalForCLevelSalaries: boolean;
  requireApprovalForManualAdjustments: boolean;
  requireApprovalForKpiPenalties: boolean;
  updatedAt: string;
}

export interface RoleCompensationRuleItem {
  roleId: number;
  roleName: string;
  weeklyBaseSalary: number;
  kpiBonusThreshold: number | null;
  kpiBonusRatePerPoint: number | null;
  maxBonusPercent: number | null;
  maxBonusAmount: number | null;
  kpiPenaltyThreshold: number | null;
  kpiPenaltyRatePerPoint: number | null;
  maxPenaltyPercent: number | null;
  maxPenaltyAmount: number | null;
  hasCustomRule: boolean;
}

export interface SalaryOverrideItem {
  id: number;
  userId: number;
  user: {
    id: number;
    fullName: string;
    email: string;
    profilePicture: string | null;
    roleName: string;
  };
  weeklyBaseSalary: number;
  reason: string | null;
  status: string;
  updatedBy: { id: number; fullName: string } | null;
  updatedAt: string;
}

export interface FinanceSettingsResponse {
  settings: FinanceGlobalSettings;
  roleRules: RoleCompensationRuleItem[];
  salaryOverrides: SalaryOverrideItem[];
}

export interface AuditTransactionItem {
  id: number;
  txReference: string;
  txType: string;
  direction: string | null;
  amount: number;
  sourceAccount: string;
  destinationAccount: string;
  team: { id: number; name: string } | null;
  project: { id: number; name: string } | null;
  employee: { id: number; fullName: string } | null;
  periodLabel: string | null;
  description: string;
  initiatedBy: { id: number; fullName: string } | null;
  approvedBy: { id: number; fullName: string } | null;
  status: string;
  createdAt: string;
}

export interface AuditFilterOptionsResponse {
  teams: Array<{
    id: number;
    name: string;
    projectName?: string | null;
    members: Array<{ id: number; fullName: string; roleName: string }>;
  }>;
  projects: Array<{ id: number; name: string; teamId: number | null }>;
  employees: Array<{ id: number; fullName: string; roleName: string }>;
  periods: Array<{ id: number; label: string; periodKey: string }>;
}

export interface ManualAdjustmentItem {
  id: number;
  userId: number;
  employeeName: string;
  employeeRole: string;
  teamId?: number | null;
  teamName?: string | null;
  projectName?: string | null;
  adjustmentType: 'BONUS' | 'PENALTY';
  category: string;
  amount: number;
  reason: string;
  status: 'PROVISIONAL' | 'PENDING' | 'APPROVED' | 'REJECTED';
  applyTiming: string;
  periodLabel: string | null;
  issuedByName: string;
  issuedByRole?: string;
  approvedByName: string | null;
  reviewNote?: string | null;
  createdAt: string;
}

export interface DashboardPeriodInfo {
  id: number;
  periodKey: string;
  label: string;
  startAt: string;
  endAt: string;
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
    createdAt: string;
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
  totalReleasedPaid?: number;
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
    createdAt: string;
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
  deadline: string | null;
  completedMilestones: number;
  totalMilestones: number;
  upcomingMilestoneTitle: string | null;
  upcomingMilestoneDueDate: string | null;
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
    deadline: string | null;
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
    deadline: string | null;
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
    deadline: string | null;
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
      createdAt: string;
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
    createdAt: string;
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
    createdAt: string;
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
