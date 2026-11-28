import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Infinity as InfinityIcon,
  Layers,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldAlert,
  ShieldPlus,
  UserPlus,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  extractApiErrorMessage,
  permissionsApi,
  rolesApi,
} from '../api/client';
import {
  IndividualGrantItem,
  ModuleWithPermissions,
  PERMISSIONS,
  PermissionMatrixItem,
  Role,
} from '../types';
import { hasAnyPermission, hasPermission } from '../utils/permissions';
import { RolesSection } from '../components/roles/RolesSection';
import { RoleMultiSelect } from '../components/permissions/RoleMultiSelect';
import { GrantIndividualPermissionModal } from '../components/permissions/GrantIndividualPermissionModal';
import { GrantModuleIndividualModal } from '../components/permissions/GrantModuleIndividualModal';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';

function formatShortDhaka(iso: string): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Dhaka',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(iso));
}

function sortModulesForNavbar(
  mods: ModuleWithPermissions[],
): ModuleWithPermissions[] {
  const order = [
    'people',
    'teams',
    'projects',
    'roles_permissions',
    'tasks',
    'audit_logs',
  ];
  return [...mods].sort((a, b) => {
    const rankA = order.indexOf(a.slug);
    const rankB = order.indexOf(b.slug);
    const safeA = rankA === -1 ? Number.MAX_SAFE_INTEGER : rankA;
    const safeB = rankB === -1 ? Number.MAX_SAFE_INTEGER : rankB;
    return safeA - safeB;
  });
}

function setsEqual(a: number[], b: number[]): boolean {
  if (a.length !== b.length) return false;
  const sa = [...a].sort((x, y) => x - y);
  const sb = [...b].sort((x, y) => x - y);
  return sa.every((val, idx) => val === sb[idx]);
}

export const RolesPermissionsPage: React.FC = () => {
  const { user: currentUser, refreshProfile } = useAuth();

  const canViewRoles = hasPermission(currentUser, PERMISSIONS.ROLES_VIEW);
  const canCreateRole = hasPermission(currentUser, PERMISSIONS.ROLES_CREATE);
  const canUpdateRole = hasPermission(currentUser, PERMISSIONS.ROLES_UPDATE);
  const canDeleteRole = hasPermission(currentUser, PERMISSIONS.ROLES_DELETE);
  const canViewPermissions = hasPermission(
    currentUser,
    PERMISSIONS.PERMISSIONS_VIEW,
  );
  const canManageRolePerms =
    Boolean(currentUser?.isProtected) &&
    hasPermission(currentUser, PERMISSIONS.PERMISSIONS_MANAGE_ROLE_ASSIGNMENTS);
  const canManageIndividualPerms =
    Boolean(currentUser?.isProtected) &&
    hasPermission(
      currentUser,
      PERMISSIONS.PERMISSIONS_MANAGE_INDIVIDUAL_ASSIGNMENTS,
    );

  const canAccessPage = hasAnyPermission(currentUser, [
    PERMISSIONS.ROLES_VIEW,
    PERMISSIONS.PERMISSIONS_VIEW,
  ]);

  const [roles, setRoles] = useState<Role[]>([]);
  const [modules, setModules] = useState<ModuleWithPermissions[]>([]);
  const [rolesLoading, setRolesLoading] = useState(true);
  const [modulesLoading, setModulesLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  // Module cards closed by default
  const [expandedModules, setExpandedModules] = useState<
    Record<number, boolean>
  >({});
  const [showExpiredMap, setShowExpiredMap] = useState<Record<number, boolean>>(
    {},
  );
  const [quickRolePickerModuleId, setQuickRolePickerModuleId] = useState<
    number | null
  >(null);

  // Staged role-permission edits: permissionId -> roleIds[]
  const [draftRoleMap, setDraftRoleMap] = useState<Record<number, number[]>>(
    {},
  );
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const [savingMatrix, setSavingMatrix] = useState(false);

  // Individual grant modals & revoke dialog
  const [grantModalPerm, setGrantModalPerm] =
    useState<PermissionMatrixItem | null>(null);
  const [grantModuleModal, setGrantModuleModal] =
    useState<ModuleWithPermissions | null>(null);
  const [revokingGrant, setRevokingGrant] = useState<{
    grant: IndividualGrantItem;
    permissionName: string;
  } | null>(null);
  const [revokeLoading, setRevokeLoading] = useState(false);
  const [revokeError, setRevokeError] = useState<string | null>(null);

  useEffect(() => {
    if (!successBanner) return;
    const timer = setTimeout(() => setSuccessBanner(null), 5000);
    return () => clearTimeout(timer);
  }, [successBanner]);

  const syncDraftFromModules = useCallback((mods: ModuleWithPermissions[]) => {
    const nextDraft: Record<number, number[]> = {};
    for (const mod of mods) {
      for (const perm of mod.permissions) {
        nextDraft[perm.id] = perm.roles.map((r) => r.id);
      }
    }
    setDraftRoleMap(nextDraft);
  }, []);

  const fetchAll = useCallback(async () => {
    if (!canAccessPage) return;
    setError(null);

    const tasks: Promise<void>[] = [];

    if (canViewRoles) {
      setRolesLoading(true);
      tasks.push(
        rolesApi
          .list()
          .then(setRoles)
          .catch((err) => setError(extractApiErrorMessage(err)))
          .finally(() => setRolesLoading(false)),
      );
    } else {
      setRolesLoading(false);
    }

    if (canViewPermissions) {
      setModulesLoading(true);
      tasks.push(
        permissionsApi
          .getGrouped()
          .then((mods) => {
            const ordered = sortModulesForNavbar(mods);
            setModules(ordered);
            syncDraftFromModules(ordered);
          })
          .catch((err) => setError(extractApiErrorMessage(err)))
          .finally(() => setModulesLoading(false)),
      );
    } else {
      setModulesLoading(false);
    }

    await Promise.all(tasks);
  }, [canAccessPage, canViewRoles, canViewPermissions, syncDraftFromModules]);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  const dirtyAssignments = useMemo(() => {
    const changed: { permission: PermissionMatrixItem; nextRoleIds: number[] }[] =
      [];
    for (const mod of modules) {
      for (const perm of mod.permissions) {
        const originalIds = perm.roles.map((r) => r.id);
        const draftIds = draftRoleMap[perm.id] ?? originalIds;
        if (!setsEqual(originalIds, draftIds)) {
          changed.push({ permission: perm, nextRoleIds: draftIds });
        }
      }
    }
    return changed;
  }, [modules, draftRoleMap]);

  const hasUnsavedChanges = dirtyAssignments.length > 0;

  const handleCancelUnsaved = () => {
    syncDraftFromModules(modules);
  };

  const assignFullModuleToRole = (
    mod: ModuleWithPermissions,
    role: Role,
    mode: 'add' | 'remove',
  ) => {
    if (role.isProtected && mode === 'remove') return;
    setDraftRoleMap((prev) => {
      const next = { ...prev };
      for (const perm of mod.permissions) {
        const current = next[perm.id] ?? perm.roles.map((r) => r.id);
        if (mode === 'add') {
          if (!current.includes(role.id)) {
            next[perm.id] = [...current, role.id];
          }
        } else {
          next[perm.id] = current.filter((id) => id !== role.id);
        }
      }
      return next;
    });
    setQuickRolePickerModuleId(null);
    setExpandedModules((prev) => ({ ...prev, [mod.id]: true }));
  };

  const handleCommitMatrix = async () => {
    if (!hasUnsavedChanges) return;
    setSavingMatrix(true);
    setError(null);
    try {
      const payload = dirtyAssignments.map((item) => ({
        permissionId: item.permission.id,
        roleIds: item.nextRoleIds,
      }));
      const res = await permissionsApi.bulkUpdateRoleAssignments(payload);
      const ordered = sortModulesForNavbar(res.modules);
      setModules(ordered);
      syncDraftFromModules(ordered);
      setConfirmSaveOpen(false);
      setSuccessBanner(
        `Saved permission updates for ${res.updatedCount} permission(s).`,
      );
      await refreshProfile();
    } catch (err) {
      setError(extractApiErrorMessage(err));
      setConfirmSaveOpen(false);
    } finally {
      setSavingMatrix(false);
    }
  };

  const handleRevokeGrant = async () => {
    if (!revokingGrant) return;
    setRevokeError(null);
    setRevokeLoading(true);
    try {
      const res = await permissionsApi.revokeIndividual(revokingGrant.grant.id);
      setRevokingGrant(null);
      setSuccessBanner(res.message);
      await fetchAll();
      await refreshProfile();
    } catch (err) {
      setRevokeError(extractApiErrorMessage(err));
    } finally {
      setRevokeLoading(false);
    }
  };

  if (!canAccessPage) {
    return (
      <div className="rounded-3xl border border-gray-200/80 bg-white p-8 shadow-sm dark:border-[#242934] dark:bg-[#13161C]">
        <div className="flex items-start gap-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-gray-900 dark:text-gray-100">
              Access Restricted
            </h2>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              You do not have permission to view Roles &amp; Permissions.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Feedback & Errors */}
      {successBanner && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span className="font-medium">{successBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessBanner(null)}
            className="rounded-md p-1 hover:bg-emerald-100 dark:hover:bg-emerald-500/20"
            aria-label="Dismiss message"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Section 1: Role Management */}
      {canViewRoles && (
        <RolesSection
          roles={roles}
          isLoading={rolesLoading}
          canCreate={canCreateRole}
          canUpdate={canUpdateRole}
          canDelete={canDeleteRole}
          canViewPermissions={canViewPermissions}
          onRolesChanged={fetchAll}
          onSuccessMessage={(msg) => setSuccessBanner(msg)}
        />
      )}

      {/* Section 2: Module Permissions */}
      {canViewPermissions && (
        <section className="space-y-4">
          <div className="flex flex-col gap-3 rounded-2xl border border-gray-200/80 bg-white p-4 shadow-sm dark:border-[#242934] dark:bg-[#13161C] sm:flex-row sm:items-center sm:justify-between">
            <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">
              Module Permissions
            </h3>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void fetchAll()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 px-3 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50 dark:border-[#242934] dark:text-gray-200 dark:hover:bg-[#1A1E26]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Refresh</span>
              </button>

              {canManageRolePerms && hasUnsavedChanges && (
                <button
                  type="button"
                  onClick={handleCancelUnsaved}
                  disabled={savingMatrix}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 px-3 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50 dark:border-[#242934] dark:text-gray-200 dark:hover:bg-[#1A1E26]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Cancel</span>
                </button>
              )}

              {canManageRolePerms && (
                <button
                  type="button"
                  disabled={!hasUnsavedChanges || savingMatrix}
                  onClick={() => setConfirmSaveOpen(true)}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#111317] px-4 py-2 text-xs font-semibold text-white transition hover:bg-black disabled:cursor-not-allowed disabled:opacity-45 dark:bg-amber-500 dark:text-[#111317] dark:hover:bg-amber-400"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>
                    Save Changes
                    {hasUnsavedChanges ? ` (${dirtyAssignments.length})` : ''}
                  </span>
                </button>
              )}
            </div>
          </div>

          {hasUnsavedChanges && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-xs font-medium text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-200">
              {dirtyAssignments.length} unsaved change(s). Click{' '}
              <strong>Save Changes</strong> to apply.
            </div>
          )}

          {modulesLoading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-16 animate-pulse rounded-2xl border border-gray-200/80 bg-white dark:border-[#242934] dark:bg-[#13161C]"
                />
              ))}
            </div>
          ) : (
            <div className="space-y-3">
              {modules.map((mod) => {
                const isExpanded = expandedModules[mod.id] ?? false;
                const nonProtectedAssignments = mod.permissions.filter(
                  (p) =>
                    (draftRoleMap[p.id] ?? p.roles.map((r) => r.id)).length >
                      0 || p.individualGrants.some((g) => !g.isExpired),
                ).length;

                const nonProtectedRoles = roles.filter((r) => !r.isProtected);
                const pickerOpen = quickRolePickerModuleId === mod.id;

                return (
                  <div
                    key={mod.id}
                    className="overflow-visible rounded-2xl border border-gray-200/80 bg-white shadow-sm dark:border-[#242934] dark:bg-[#13161C]"
                  >
                    {/* Collapsible Module Header + 1-Click Full Access Controls */}
                    <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedModules((prev) => ({
                            ...prev,
                            [mod.id]: !isExpanded,
                          }))
                        }
                        className="flex flex-1 items-center gap-3 text-left"
                      >
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gray-100 text-gray-700 dark:bg-[#1A1E26] dark:text-amber-400">
                          <Layers className="h-4 w-4" />
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                            {mod.name}
                          </h4>
                          <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-[11px] font-medium text-gray-600 dark:bg-[#1A1E26] dark:text-gray-300">
                            {nonProtectedAssignments} / {mod.permissions.length}
                          </span>
                        </div>
                        {isExpanded ? (
                          <ChevronDown className="ml-1 h-4 w-4 text-gray-400" />
                        ) : (
                          <ChevronRight className="ml-1 h-4 w-4 text-gray-400" />
                        )}
                      </button>

                      {/* 1-Click Full Module Assignment Actions */}
                      <div className="flex flex-wrap items-center gap-2">
                        {canManageRolePerms && nonProtectedRoles.length > 0 && (
                          <div className="relative">
                            <button
                              type="button"
                              onClick={() =>
                                setQuickRolePickerModuleId(
                                  pickerOpen ? null : mod.id,
                                )
                              }
                              className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs font-medium text-gray-700 transition hover:bg-gray-100 dark:border-[#242934] dark:bg-[#1A1E26] dark:text-gray-200 dark:hover:bg-[#222733]"
                            >
                              <ShieldPlus className="h-3.5 w-3.5" />
                              <span>Assign All → Role</span>
                            </button>

                            {pickerOpen && (
                              <div className="absolute right-0 z-30 mt-2 w-60 overflow-hidden rounded-2xl border border-gray-200 bg-white p-1.5 shadow-xl dark:border-[#242934] dark:bg-[#13161C]">
                                <p className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                                  Grant all {mod.permissions.length} permissions
                                </p>
                                <div className="max-h-52 overflow-y-auto">
                                  {nonProtectedRoles.map((role) => {
                                    const allAssigned = mod.permissions.every(
                                      (perm) =>
                                        (
                                          draftRoleMap[perm.id] ??
                                          perm.roles.map((r) => r.id)
                                        ).includes(role.id),
                                    );
                                    return (
                                      <button
                                        key={role.id}
                                        type="button"
                                        onClick={() =>
                                          assignFullModuleToRole(
                                            mod,
                                            role,
                                            allAssigned ? 'remove' : 'add',
                                          )
                                        }
                                        className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs hover:bg-gray-100 dark:hover:bg-[#1A1E26]"
                                      >
                                        <span className="font-medium text-gray-800 dark:text-gray-200">
                                          {role.name}
                                        </span>
                                        <span
                                          className={`text-[11px] font-semibold ${
                                            allAssigned
                                              ? 'text-rose-600 dark:text-rose-400'
                                              : 'text-emerald-600 dark:text-emerald-400'
                                          }`}
                                        >
                                          {allAssigned ? 'Revoke all' : 'Grant all'}
                                        </span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                          </div>
                        )}

                        {canManageIndividualPerms && (
                          <button
                            type="button"
                            onClick={() => setGrantModuleModal(mod)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs font-medium text-gray-700 transition hover:bg-gray-100 dark:border-[#242934] dark:bg-[#1A1E26] dark:text-gray-200 dark:hover:bg-[#222733]"
                          >
                            <UserPlus className="h-3.5 w-3.5" />
                            <span>Grant All → Individual</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="border-t border-gray-100 dark:border-[#242934]">
                        {/* Desktop Grid Header */}
                        <div className="hidden border-b border-gray-100 bg-gray-50/70 px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-gray-500 dark:border-[#242934] dark:bg-[#1A1E26] dark:text-gray-400 lg:grid lg:grid-cols-12 lg:gap-4">
                          <div className="col-span-4">Permission</div>
                          <div className="col-span-4">Allowed Designations</div>
                          <div className="col-span-4">
                            Additional Individuals
                          </div>
                        </div>

                        <div className="divide-y divide-gray-100 dark:divide-[#242934]">
                          {mod.permissions.map((perm) => {
                            const activeGrants = perm.individualGrants.filter(
                              (g) => !g.isExpired,
                            );
                            const expiredGrants = perm.individualGrants.filter(
                              (g) => g.isExpired,
                            );
                            const showExpired =
                              showExpiredMap[perm.id] ?? false;

                            const currentDraftRoleIds =
                              draftRoleMap[perm.id] ??
                              perm.roles.map((r) => r.id);
                            const isDirty = !setsEqual(
                              perm.roles.map((r) => r.id),
                              currentDraftRoleIds,
                            );

                            return (
                              <div
                                key={perm.id}
                                className={`grid gap-4 px-5 py-3.5 lg:grid-cols-12 lg:items-start ${
                                  isDirty
                                    ? 'bg-amber-50/40 dark:bg-amber-500/5'
                                    : ''
                                }`}
                              >
                                <div className="lg:col-span-4">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                                      {perm.name}
                                    </span>
                                    {isDirty && (
                                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                                        Modified
                                      </span>
                                    )}
                                  </div>
                                  {perm.description && (
                                    <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                                      {perm.description}
                                    </p>
                                  )}
                                </div>

                                <div className="lg:col-span-4">
                                  <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-gray-400 lg:hidden">
                                    Allowed Designations
                                  </p>
                                  <RoleMultiSelect
                                    roles={roles}
                                    selectedRoleIds={currentDraftRoleIds}
                                    disabled={!canManageRolePerms}
                                    onChange={(nextIds) =>
                                      setDraftRoleMap((prev) => ({
                                        ...prev,
                                        [perm.id]: nextIds,
                                      }))
                                    }
                                  />
                                </div>

                                <div className="lg:col-span-4">
                                  <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-gray-400 lg:hidden">
                                    Additional Individuals
                                  </p>
                                  <div className="space-y-1.5">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      {activeGrants.length === 0 ? (
                                        <span className="text-xs text-gray-400 dark:text-gray-500">
                                          —
                                        </span>
                                      ) : (
                                        activeGrants.map((grant) => (
                                          <div
                                            key={grant.id}
                                            title={`Reason: ${grant.reason}`}
                                            className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50/80 px-2.5 py-1 text-xs dark:border-sky-500/30 dark:bg-sky-500/15"
                                          >
                                            <div className="min-w-0">
                                              <span className="font-semibold text-sky-900 dark:text-sky-200">
                                                {grant.user.fullName}
                                              </span>
                                              <span className="ml-1 text-[11px] text-sky-700/80 dark:text-sky-300/80">
                                                ({grant.user.role.name})
                                              </span>
                                              <div className="flex items-center gap-1 text-[10px] text-sky-700 dark:text-sky-300">
                                                {grant.expiresAt ? (
                                                  <>
                                                    <Clock className="h-2.5 w-2.5" />
                                                    <span>
                                                      {formatShortDhaka(
                                                        grant.expiresAt,
                                                      )}
                                                    </span>
                                                  </>
                                                ) : (
                                                  <>
                                                    <InfinityIcon className="h-2.5 w-2.5" />
                                                    <span>Permanent</span>
                                                  </>
                                                )}
                                              </div>
                                            </div>

                                            {canManageIndividualPerms && (
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  setRevokeError(null);
                                                  setRevokingGrant({
                                                    grant,
                                                    permissionName: perm.name,
                                                  });
                                                }}
                                                title="Revoke"
                                                className="ml-0.5 rounded p-0.5 text-sky-700 hover:bg-sky-200/70 hover:text-rose-600 dark:text-sky-300 dark:hover:bg-white/10 dark:hover:text-rose-300"
                                              >
                                                <X className="h-3.5 w-3.5" />
                                              </button>
                                            )}
                                          </div>
                                        ))
                                      )}

                                      {canManageIndividualPerms && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setGrantModalPerm(perm)
                                          }
                                          className="inline-flex items-center gap-1 rounded-lg border border-dashed border-gray-300 px-2 py-1 text-xs font-medium text-gray-600 transition hover:border-gray-400 hover:text-gray-900 dark:border-[#323846] dark:text-gray-300 dark:hover:border-amber-400 dark:hover:text-amber-300"
                                        >
                                          <Plus className="h-3 w-3" />
                                          <span>Grant</span>
                                        </button>
                                      )}
                                    </div>

                                    {expiredGrants.length > 0 && (
                                      <div>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setShowExpiredMap((prev) => ({
                                              ...prev,
                                              [perm.id]: !showExpired,
                                            }))
                                          }
                                          className="text-[11px] font-medium text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
                                        >
                                          {showExpired ? 'Hide' : 'Show'}{' '}
                                          {expiredGrants.length} expired
                                        </button>

                                        {showExpired && (
                                          <div className="mt-1 flex flex-wrap gap-1">
                                            {expiredGrants.map((grant) => (
                                              <span
                                                key={grant.id}
                                                className="rounded-lg border border-gray-200 bg-gray-100 px-2 py-0.5 text-[11px] text-gray-500 dark:border-[#242934] dark:bg-[#1A1E26] dark:text-gray-400"
                                              >
                                                {grant.user.email}
                                              </span>
                                            ))}
                                          </div>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Save Matrix Confirmation Modal */}
      <Modal
        isOpen={confirmSaveOpen}
        onClose={() => setConfirmSaveOpen(false)}
        title="Confirm Permission Changes"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-3 text-sm text-gray-600 dark:text-gray-300">
          <p>
            Apply updates to <strong>{dirtyAssignments.length}</strong>{' '}
            permission(s)?
          </p>
          <ul className="max-h-44 space-y-1.5 overflow-y-auto rounded-xl border border-gray-100 bg-gray-50 p-3 text-xs dark:border-[#242934] dark:bg-[#1A1E26]">
            {dirtyAssignments.map(({ permission, nextRoleIds }) => {
              const roleNames = roles
                .filter((r) => nextRoleIds.includes(r.id))
                .map((r) => r.name);
              return (
                <li key={permission.id}>
                  <strong className="text-gray-900 dark:text-gray-100">
                    {permission.name}
                  </strong>{' '}
                  → {roleNames.join(', ') || 'None'}
                </li>
              );
            })}
          </ul>
          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setConfirmSaveOpen(false)}
              disabled={savingMatrix}
              className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-[#242934] dark:text-gray-200 dark:hover:bg-[#1A1E26]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleCommitMatrix()}
              disabled={savingMatrix}
              className="rounded-xl bg-[#111317] px-5 py-2 text-sm font-semibold text-white hover:bg-black disabled:opacity-50 dark:bg-amber-500 dark:text-[#111317] dark:hover:bg-amber-400"
            >
              {savingMatrix ? 'Saving...' : 'Confirm & Save'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Grant Single Individual Permission Modal */}
      <GrantIndividualPermissionModal
        permission={grantModalPerm}
        onClose={() => setGrantModalPerm(null)}
        onGranted={(grant) => {
          setSuccessBanner(
            `Granted "${grant.permission?.name || 'permission'}" to ${grant.user.fullName}.`,
          );
          void fetchAll();
          void refreshProfile();
        }}
      />

      {/* Grant Full Module to Individual Modal */}
      <GrantModuleIndividualModal
        module={grantModuleModal}
        onClose={() => setGrantModuleModal(null)}
        onGranted={({ moduleName, userName, grantedCount, skippedActiveCount }) => {
          setSuccessBanner(
            `Granted ${grantedCount} ${moduleName} permission(s) to ${userName}${
              skippedActiveCount > 0 ? ` (${skippedActiveCount} already active)` : ''
            }.`,
          );
          void fetchAll();
          void refreshProfile();
        }}
      />

      {/* Revoke Individual Permission Confirm */}
      <ConfirmDialog
        isOpen={Boolean(revokingGrant)}
        onClose={() => setRevokingGrant(null)}
        onConfirm={() => void handleRevokeGrant()}
        title="Revoke Individual Permission"
        message={`Revoke "${revokingGrant?.permissionName || 'this permission'}" from ${revokingGrant?.grant.user.fullName}?`}
        confirmLabel="Revoke Access"
        isLoading={revokeLoading}
        error={revokeError}
      />
    </div>
  );
};
