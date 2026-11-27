import axios, { AxiosError } from 'axios';
import {
  ApiErrorResponse,
  AssignableTeam,
  AssignableUserSummary,
  AuditLogDetail,
  AuditLogFilterOptions,
  IndividualGrantItem,
  LoginResponse,
  ModuleWithPermissions,
  PaginatedAuditLogsResponse,
  PaginatedProjectsResponse,
  PaginatedTeamsResponse,
  PaginatedUsersResponse,
  ProjectDetail,
  ProjectMilestone,
  ProjectMilestoneStatus,
  ProjectResource,
  ProjectResourceType,
  ProjectStatus,
  ProjectSummary,
  ProjectTeamSnapshot,
  Role,
  RolePermissionDetailResponse,
  TeamDetail,
  TeamStats,
  TeamStatus,
  TeamSummary,
  TeamUserSummary,
  User,
  UserStatus,
} from '../types';

const TOKEN_STORAGE_KEY = 'pointfex_erp_token';

export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

apiClient.interceptors.request.use((config) => {
  const token = getStoredToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError<ApiErrorResponse>) => {
    const requestUrl = error.config?.url || '';
    if (error.response?.status === 401 && !requestUrl.includes('/auth/login')) {
      setStoredToken(null);
      window.dispatchEvent(new CustomEvent('pointfex:unauthorized'));
    }
    return Promise.reject(error);
  },
);

export function extractApiErrorMessage(err: unknown): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as ApiErrorResponse | undefined;
    if (data?.message) {
      return Array.isArray(data.message) ? data.message[0] : data.message;
    }
    if (err.message) {
      return err.message;
    }
  }
  if (err instanceof Error) {
    return err.message;
  }
  return 'An unexpected error occurred. Please try again.';
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface ListUsersParams {
  search?: string;
  roleId?: number;
  status?: UserStatus | '';
  page?: number;
  limit?: number;
}

export interface CreateUserPayload {
  fullName: string;
  email: string;
  password: string;
  phone?: string | null;
  profilePicture?: string | null;
  roleId: number;
  status?: UserStatus;
}

export interface UpdateUserPayload {
  fullName?: string;
  email?: string;
  phone?: string | null;
  profilePicture?: string | null;
  password?: string;
}

export interface CreateRolePayload {
  name: string;
  description?: string | null;
}

export interface UpdateRolePayload {
  name?: string;
  description?: string | null;
}

export interface ListAuditLogsParams {
  search?: string;
  module?: string;
  action?: string;
  role?: string;
  startDate?: string;
  endDate?: string;
  page?: number;
  limit?: number;
}

export const authApi = {
  async login(payload: LoginPayload): Promise<LoginResponse> {
    const { data } = await apiClient.post<LoginResponse>('/auth/login', payload);
    return data;
  },
  async logout(): Promise<{ message: string }> {
    const { data } = await apiClient.post<{ message: string }>('/auth/logout');
    return data;
  },
  async me(): Promise<User> {
    const { data } = await apiClient.get<User>('/auth/me');
    return data;
  },
  async updateProfile(payload: {
    fullName?: string;
    phone?: string | null;
    profilePicture?: string | null;
  }): Promise<User> {
    const { data } = await apiClient.patch<User>('/auth/profile', payload);
    return data;
  },
  async changePassword(payload: {
    currentPassword: string;
    newPassword: string;
  }): Promise<{ message: string }> {
    const { data } = await apiClient.post<{ message: string }>(
      '/auth/change-password',
      payload,
    );
    return data;
  },
};

export const usersApi = {
  async list(params: ListUsersParams = {}): Promise<PaginatedUsersResponse> {
    const cleanParams: Record<string, string | number> = {};
    if (params.search) cleanParams.search = params.search;
    if (params.roleId) cleanParams.roleId = params.roleId;
    if (params.status) cleanParams.status = params.status;
    if (params.page) cleanParams.page = params.page;
    if (params.limit) cleanParams.limit = params.limit;

    const { data } = await apiClient.get<PaginatedUsersResponse>('/users', {
      params: cleanParams,
    });
    return data;
  },
  async getById(id: number): Promise<User> {
    const { data } = await apiClient.get<User>(`/users/${id}`);
    return data;
  },
  async create(payload: CreateUserPayload): Promise<User> {
    const { data } = await apiClient.post<User>('/users', payload);
    return data;
  },
  async update(id: number, payload: UpdateUserPayload): Promise<User> {
    const { data } = await apiClient.patch<User>(`/users/${id}`, payload);
    return data;
  },
  async updateRole(id: number, roleId: number): Promise<User> {
    const { data } = await apiClient.patch<User>(`/users/${id}/role`, { roleId });
    return data;
  },
  async updateStatus(id: number, status: UserStatus): Promise<User> {
    const { data } = await apiClient.patch<User>(`/users/${id}/status`, {
      status,
    });
    return data;
  },
  async remove(id: number): Promise<{ message: string }> {
    const { data } = await apiClient.delete<{ message: string }>(`/users/${id}`);
    return data;
  },
};

export const rolesApi = {
  async list(): Promise<Role[]> {
    const { data } = await apiClient.get<Role[]>('/roles');
    return data;
  },
  async create(payload: CreateRolePayload): Promise<Role> {
    const { data } = await apiClient.post<Role>('/roles', payload);
    return data;
  },
  async update(id: number, payload: UpdateRolePayload): Promise<Role> {
    const { data } = await apiClient.patch<Role>(`/roles/${id}`, payload);
    return data;
  },
  async remove(id: number): Promise<{ message: string }> {
    const { data } = await apiClient.delete<{ message: string }>(`/roles/${id}`);
    return data;
  },
  async getPermissions(roleId: number): Promise<RolePermissionDetailResponse> {
    const { data } = await apiClient.get<RolePermissionDetailResponse>(
      `/roles/${roleId}/permissions`,
    );
    return data;
  },
};

export const permissionsApi = {
  async getGrouped(): Promise<ModuleWithPermissions[]> {
    const { data } =
      await apiClient.get<ModuleWithPermissions[]>('/permissions');
    return data;
  },
  async bulkUpdateRoleAssignments(
    assignments: { permissionId: number; roleIds: number[] }[],
  ): Promise<{ updatedCount: number; modules: ModuleWithPermissions[] }> {
    const { data } = await apiClient.put<{
      updatedCount: number;
      modules: ModuleWithPermissions[];
    }>('/permissions/role-assignments', { assignments });
    return data;
  },
  async searchUsers(search?: string): Promise<AssignableUserSummary[]> {
    const { data } = await apiClient.get<AssignableUserSummary[]>(
      '/permissions/users/search',
      { params: search ? { search } : {} },
    );
    return data;
  },
  async grantIndividual(payload: {
    userId: number;
    permissionId: number;
    expiresAt?: string | null;
    reason: string;
  }): Promise<IndividualGrantItem> {
    const { data } = await apiClient.post<IndividualGrantItem>(
      '/permissions/individual-grants',
      payload,
    );
    return data;
  },
  async bulkGrantIndividual(payload: {
    userId: number;
    permissionIds: number[];
    expiresAt?: string | null;
    reason: string;
  }): Promise<{ grantedCount: number; skippedActiveCount: number }> {
    const { data } = await apiClient.post<{
      grantedCount: number;
      skippedActiveCount: number;
    }>('/permissions/individual-grants/bulk', payload);
    return data;
  },
  async revokeIndividual(grantId: number): Promise<{ message: string }> {
    const { data } = await apiClient.delete<{ message: string }>(
      `/permissions/individual-grants/${grantId}`,
    );
    return data;
  },
};

export const auditLogsApi = {
  async list(
    params: ListAuditLogsParams = {},
  ): Promise<PaginatedAuditLogsResponse> {
    const cleanParams: Record<string, string | number> = {};
    if (params.search) cleanParams.search = params.search;
    if (params.module) cleanParams.module = params.module;
    if (params.action) cleanParams.action = params.action;
    if (params.role) cleanParams.role = params.role;
    if (params.startDate) cleanParams.startDate = params.startDate;
    if (params.endDate) cleanParams.endDate = params.endDate;
    if (params.page) cleanParams.page = params.page;
    if (params.limit) cleanParams.limit = params.limit;

    const { data } = await apiClient.get<PaginatedAuditLogsResponse>(
      '/audit-logs',
      { params: cleanParams },
    );
    return data;
  },
  async getById(id: number): Promise<AuditLogDetail> {
    const { data } = await apiClient.get<AuditLogDetail>(`/audit-logs/${id}`);
    return data;
  },
  async getFilters(): Promise<AuditLogFilterOptions> {
    const { data } = await apiClient.get<AuditLogFilterOptions>(
      '/audit-logs/filters',
    );
    return data;
  },
};

export interface ListTeamsParams {
  search?: string;
  status?: TeamStatus | '';
  pmId?: number;
  mine?: boolean;
  page?: number;
  limit?: number;
}

export interface CreateTeamPayload {
  name: string;
  description?: string | null;
  pmId: number;
  memberIds?: number[];
}

export interface UpdateTeamPayload {
  name?: string;
  description?: string | null;
  pmId?: number;
  memberIds?: number[];
}

export const teamsApi = {
  async list(params: ListTeamsParams = {}): Promise<PaginatedTeamsResponse> {
    const cleanParams: Record<string, string | number> = {};
    if (params.search) cleanParams.search = params.search;
    if (params.status) cleanParams.status = params.status;
    if (params.pmId) cleanParams.pmId = params.pmId;
    if (params.mine) cleanParams.mine = 'true';
    if (params.page) cleanParams.page = params.page;
    if (params.limit) cleanParams.limit = params.limit;

    const { data } = await apiClient.get<PaginatedTeamsResponse>('/teams', {
      params: cleanParams,
    });
    return data;
  },
  async getMyTeams(): Promise<TeamSummary[]> {
    const { data } = await apiClient.get<TeamSummary[]>('/teams/my-teams');
    return data;
  },
  async getSummary(): Promise<TeamStats> {
    const { data } = await apiClient.get<TeamStats>('/teams/summary');
    return data;
  },
  async getAssignablePms(search?: string): Promise<TeamUserSummary[]> {
    const { data } = await apiClient.get<TeamUserSummary[]>(
      '/teams/assignable-pms',
      { params: search ? { search } : {} },
    );
    return data;
  },
  async getAssignableMembers(search?: string): Promise<TeamUserSummary[]> {
    const { data } = await apiClient.get<TeamUserSummary[]>(
      '/teams/assignable-members',
      { params: search ? { search } : {} },
    );
    return data;
  },
  async getById(id: number): Promise<TeamDetail> {
    const { data } = await apiClient.get<TeamDetail>(`/teams/${id}`);
    return data;
  },
  async create(payload: CreateTeamPayload): Promise<TeamDetail> {
    const { data } = await apiClient.post<TeamDetail>('/teams', payload);
    return data;
  },
  async update(id: number, payload: UpdateTeamPayload): Promise<TeamDetail> {
    const { data } = await apiClient.patch<TeamDetail>(`/teams/${id}`, payload);
    return data;
  },
  async changePm(id: number, pmId: number): Promise<TeamDetail> {
    const { data } = await apiClient.patch<TeamDetail>(`/teams/${id}/pm`, {
      pmId,
    });
    return data;
  },
  async addMembers(id: number, userIds: number[]): Promise<TeamDetail> {
    const { data } = await apiClient.post<TeamDetail>(`/teams/${id}/members`, {
      userIds,
    });
    return data;
  },
  async removeMember(teamId: number, userId: number): Promise<TeamDetail> {
    const { data } = await apiClient.delete<TeamDetail>(
      `/teams/${teamId}/members/${userId}`,
    );
    return data;
  },
  async dissolve(id: number): Promise<TeamDetail> {
    const { data } = await apiClient.post<TeamDetail>(`/teams/${id}/dissolve`);
    return data;
  },
  async undissolve(id: number): Promise<TeamDetail> {
    const { data } = await apiClient.post<TeamDetail>(
      `/teams/${id}/undissolve`,
    );
    return data;
  },
  async remove(id: number): Promise<{ message: string }> {
    const { data } = await apiClient.delete<{ message: string }>(
      `/teams/${id}`,
    );
    return data;
  },
};

export interface InitialProjectResourcePayload {
  resourceType: ProjectResourceType;
  displayName: string;
  url: string;
  description?: string | null;
}

export interface ListProjectsParams {
  search?: string;
  status?: ProjectStatus | '';
  teamId?: number;
  mine?: boolean;
  overdue?: boolean;
  sortBy?: 'createdAt' | 'updatedAt' | 'deadline' | 'name';
  sortOrder?: 'asc' | 'desc';
  page?: number;
  limit?: number;
}

export interface CreateProjectPayload {
  name: string;
  description?: string | null;
  teamId?: number | null;
  startDate?: string | null;
  deadline?: string | null;
  resources?: InitialProjectResourcePayload[];
}

export interface UpdateProjectPayload {
  name?: string;
  description?: string | null;
  startDate?: string | null;
  deadline?: string | null;
}

export const projectsApi = {
  async list(
    params: ListProjectsParams = {},
  ): Promise<PaginatedProjectsResponse> {
    const cleanParams: Record<string, string | number> = {};
    if (params.search) cleanParams.search = params.search;
    if (params.status) cleanParams.status = params.status;
    if (params.teamId) cleanParams.teamId = params.teamId;
    if (params.mine) cleanParams.mine = 'true';
    if (params.overdue) cleanParams.overdue = 'true';
    if (params.sortBy) cleanParams.sortBy = params.sortBy;
    if (params.sortOrder) cleanParams.sortOrder = params.sortOrder;
    if (params.page) cleanParams.page = params.page;
    if (params.limit) cleanParams.limit = params.limit;

    const { data } = await apiClient.get<PaginatedProjectsResponse>(
      '/projects',
      { params: cleanParams },
    );
    return data;
  },
  async getMyProjects(): Promise<ProjectSummary[]> {
    const { data } = await apiClient.get<ProjectSummary[]>(
      '/projects/my-projects',
    );
    return data;
  },
  async getAvailableTeams(): Promise<AssignableTeam[]> {
    const { data } = await apiClient.get<AssignableTeam[]>(
      '/projects/available-teams',
    );
    return data;
  },
  async getById(id: number): Promise<ProjectDetail> {
    const { data } = await apiClient.get<ProjectDetail>(`/projects/${id}`);
    return data;
  },
  async create(payload: CreateProjectPayload): Promise<ProjectDetail> {
    const { data } = await apiClient.post<ProjectDetail>('/projects', payload);
    return data;
  },
  async update(
    id: number,
    payload: UpdateProjectPayload,
  ): Promise<ProjectDetail> {
    const { data } = await apiClient.patch<ProjectDetail>(
      `/projects/${id}`,
      payload,
    );
    return data;
  },
  async remove(id: number): Promise<{ message: string }> {
    const { data } = await apiClient.delete<{ message: string }>(
      `/projects/${id}`,
    );
    return data;
  },
  async assignTeam(id: number, teamId: number): Promise<ProjectDetail> {
    const { data } = await apiClient.post<ProjectDetail>(
      `/projects/${id}/assign-team`,
      { teamId },
    );
    return data;
  },
  async archive(id: number): Promise<ProjectDetail> {
    const { data } = await apiClient.post<ProjectDetail>(
      `/projects/${id}/archive`,
    );
    return data;
  },
  async unarchive(id: number, teamId?: number): Promise<ProjectDetail> {
    const { data } = await apiClient.post<ProjectDetail>(
      `/projects/${id}/unarchive`,
      teamId ? { teamId } : {},
    );
    return data;
  },
  async getTeamSnapshot(id: number): Promise<ProjectTeamSnapshot | null> {
    const { data } = await apiClient.get<ProjectTeamSnapshot | null>(
      `/projects/${id}/team`,
    );
    return data;
  },
  async getActivity(id: number): Promise<AuditLogDetail[]> {
    const { data } = await apiClient.get<AuditLogDetail[]>(
      `/projects/${id}/activity`,
    );
    return data;
  },
  async addResource(
    projectId: number,
    payload: InitialProjectResourcePayload,
  ): Promise<ProjectResource> {
    const { data } = await apiClient.post<ProjectResource>(
      `/projects/${projectId}/resources`,
      payload,
    );
    return data;
  },
  async updateResource(
    projectId: number,
    resourceId: number,
    payload: Partial<InitialProjectResourcePayload>,
  ): Promise<ProjectResource> {
    const { data } = await apiClient.patch<ProjectResource>(
      `/projects/${projectId}/resources/${resourceId}`,
      payload,
    );
    return data;
  },
  async removeResource(
    projectId: number,
    resourceId: number,
  ): Promise<{ message: string }> {
    const { data } = await apiClient.delete<{ message: string }>(
      `/projects/${projectId}/resources/${resourceId}`,
    );
    return data;
  },
  async createMilestone(
    projectId: number,
    payload: {
      title: string;
      description?: string | null;
      dueDate: string;
      status?: ProjectMilestoneStatus;
    },
  ): Promise<ProjectMilestone> {
    const { data } = await apiClient.post<ProjectMilestone>(
      `/projects/${projectId}/milestones`,
      payload,
    );
    return data;
  },
  async updateMilestone(
    projectId: number,
    milestoneId: number,
    payload: {
      title?: string;
      description?: string | null;
      dueDate?: string;
      status?: ProjectMilestoneStatus;
    },
  ): Promise<ProjectMilestone> {
    const { data } = await apiClient.patch<ProjectMilestone>(
      `/projects/${projectId}/milestones/${milestoneId}`,
      payload,
    );
    return data;
  },
  async removeMilestone(
    projectId: number,
    milestoneId: number,
  ): Promise<{ message: string }> {
    const { data } = await apiClient.delete<{ message: string }>(
      `/projects/${projectId}/milestones/${milestoneId}`,
    );
    return data;
  },
};
