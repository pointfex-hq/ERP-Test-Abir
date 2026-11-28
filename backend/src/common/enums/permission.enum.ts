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
} as const;

export type PermissionSlug = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];
