export type UserStatus = 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';

export type ThemePreference = 'LIGHT' | 'DARK' | 'SYSTEM';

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
  phone: string | null;
  profilePicture: string | null;
  roleId: number;
  role: RoleSummary;
  status: UserStatus;
  isProtected: boolean;
  isProtectedCeo?: boolean;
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
