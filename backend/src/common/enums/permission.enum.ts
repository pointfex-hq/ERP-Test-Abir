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

  SECURITY_VIEW: 'security.view',
  SECURITY_MANAGE: 'security.manage',
} as const;

export type PermissionSlug = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];
