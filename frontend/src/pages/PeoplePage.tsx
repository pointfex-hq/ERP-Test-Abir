import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit2,
  Eye,
  KeyRound,
  Plus,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCog,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { extractApiErrorMessage, rolesApi, usersApi } from '../api/client';
import {
  PERMISSIONS,
  PaginationMeta,
  Role,
  User,
  UserStatus,
} from '../types';
import { hasAnyPermission, hasPermission } from '../utils/permissions';
import { Avatar } from '../components/Avatar';
import { StatusBadge } from '../components/StatusBadge';
import { ConfirmDialog } from '../components/ConfirmDialog';
import {
  AddPersonModal,
  ChangeRoleModal,
  ChangeStatusModal,
  EditPersonModal,
  ViewPersonModal,
} from '../components/people/PeopleModals';

export const PeoplePage: React.FC = () => {
  const { user: currentUser, refreshProfile } = useAuth();

  const canViewPeople = hasPermission(currentUser, PERMISSIONS.PEOPLE_VIEW);
  const canCreatePeople = hasPermission(currentUser, PERMISSIONS.PEOPLE_CREATE);
  const canUpdatePeople = hasPermission(currentUser, PERMISSIONS.PEOPLE_UPDATE);
  const canChangeRole = hasPermission(
    currentUser,
    PERMISSIONS.PEOPLE_CHANGE_ROLE,
  );
  const canChangeStatus = hasPermission(
    currentUser,
    PERMISSIONS.PEOPLE_CHANGE_STATUS,
  );
  const canDeletePeople = hasPermission(currentUser, PERMISSIONS.PEOPLE_DELETE);
  const canViewRoles = hasPermission(currentUser, PERMISSIONS.ROLES_VIEW);
  const canOpenRolesPage = hasAnyPermission(currentUser, [
    PERMISSIONS.ROLES_VIEW,
    PERMISSIONS.PERMISSIONS_VIEW,
  ]);

  // Data state
  const [users, setUsers] = useState<User[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({
    total: 0,
    page: 1,
    limit: 10,
    totalPages: 1,
  });
  const [roles, setRoles] = useState<Role[]>([]);

  // Filter & pagination state
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<UserStatus | ''>('');
  const [page, setPage] = useState(1);

  // Loading & feedback state
  const [usersLoading, setUsersLoading] = useState(true);
  const [usersError, setUsersError] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  // Modals state
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [viewingUser, setViewingUser] = useState<User | null>(null);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [roleTargetUser, setRoleTargetUser] = useState<User | null>(null);
  const [statusTargetUser, setStatusTargetUser] = useState<User | null>(null);
  const [deletingUser, setDeletingUser] = useState<User | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (!successBanner) return;
    const timer = setTimeout(() => setSuccessBanner(null), 5000);
    return () => clearTimeout(timer);
  }, [successBanner]);

  const fetchRoles = useCallback(async () => {
    if (!canViewRoles) return;
    try {
      const data = await rolesApi.list();
      setRoles(data);
    } catch {
      // Roles filter/dropdown degrades gracefully if user has people.view without roles.view
    }
  }, [canViewRoles]);

  const fetchUsers = useCallback(async () => {
    if (!canViewPeople) return;
    setUsersLoading(true);
    setUsersError(null);
    try {
      const res = await usersApi.list({
        search: debouncedSearch || undefined,
        roleId: roleFilter ? Number(roleFilter) : undefined,
        status: statusFilter || undefined,
        page,
        limit: 10,
      });
      setUsers(res.data);
      setMeta(res.meta);
    } catch (err) {
      setUsersError(extractApiErrorMessage(err));
    } finally {
      setUsersLoading(false);
    }
  }, [canViewPeople, debouncedSearch, roleFilter, statusFilter, page]);

  useEffect(() => {
    if (canViewRoles) {
      void fetchRoles();
    }
  }, [canViewRoles, fetchRoles]);

  useEffect(() => {
    if (canViewPeople) {
      void fetchUsers();
    } else {
      setUsersLoading(false);
    }
  }, [canViewPeople, fetchUsers]);

  const handleRefreshAll = async () => {
    await Promise.all([fetchUsers(), fetchRoles()]);
  };

  const handleDeleteUser = async () => {
    if (!deletingUser) return;
    setDeleteError(null);
    setDeleteLoading(true);
    try {
      const name = deletingUser.fullName;
      await usersApi.remove(deletingUser.id);
      setDeletingUser(null);
      setSuccessBanner(`Removed "${name}" from Pointfex.`);
      await handleRefreshAll();
    } catch (err) {
      setDeleteError(extractApiErrorMessage(err));
    } finally {
      setDeleteLoading(false);
    }
  };

  const resetFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setRoleFilter('');
    setStatusFilter('');
    setPage(1);
  };

  // Non-authorized role view
  if (!canViewPeople && currentUser) {
    return (
      <div className="rounded-3xl border border-gray-200/80 bg-white p-8 shadow-sm dark:border-[#242934] dark:bg-[#13161C] sm:p-10">
        <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 ring-1 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-400 dark:ring-amber-500/30">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-gray-900 dark:text-gray-100">
              Welcome, {currentUser.fullName}
            </h2>
            <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
              You are signed in as{' '}
              <span className="font-semibold text-gray-900 dark:text-gray-100">
                {currentUser.role.name}
              </span>
              . Viewing the company People directory requires the{' '}
              <code className="rounded bg-gray-100 px-1.5 py-0.5 text-xs dark:bg-[#1A1E26]">
                people.view
              </code>{' '}
              permission.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const totalRoleMembers = roles.reduce(
    (sum, role) => sum + (role.userCount ?? 0),
    0,
  );
  const activeCountOnPage = users.filter((u) => u.status === 'ACTIVE').length;
  const hasActiveFilters = Boolean(
    debouncedSearch || roleFilter || statusFilter,
  );

  return (
    <div className="space-y-6">
      {/* Top Page Header + Primary Actions */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-gray-100">
            People
          </h2>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Manage Pointfex company members, organizational designations, and
            account access.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {canOpenRolesPage && (
            <Link
              to="/roles-permissions"
              className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 shadow-sm transition hover:bg-gray-50 dark:border-[#242934] dark:bg-[#13161C] dark:text-gray-200 dark:hover:bg-[#1A1E26]"
            >
              <KeyRound className="h-4 w-4" />
              <span>Roles &amp; Permissions</span>
            </Link>
          )}

          {canCreatePeople && (
            <button
              type="button"
              onClick={() => setAddModalOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-[#111317] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-black dark:bg-amber-500 dark:text-[#111317] dark:hover:bg-amber-400"
            >
              <Plus className="h-4 w-4" />
              <span>Add Person</span>
            </button>
          )}
        </div>
      </div>

      {/* Feedback Banner */}
      {successBanner && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span className="font-medium">{successBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessBanner(null)}
            className="rounded-md p-1 text-emerald-600 hover:bg-emerald-100 dark:text-emerald-300 dark:hover:bg-emerald-500/20"
            aria-label="Dismiss notification"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Compact Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="flex items-center gap-4 rounded-2xl border border-amber-200/60 bg-amber-50/70 p-4 dark:border-amber-500/20 dark:bg-[#13161C]">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-amber-800/80 dark:text-gray-400">
              Total Members
            </p>
            <p className="text-2xl font-bold tracking-tight text-gray-900 dark:text-gray-100">
              {roles.length > 0 ? totalRoleMembers : meta.total}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4 rounded-2xl border border-emerald-200/60 bg-emerald-50/60 p-4 dark:border-emerald-500/20 dark:bg-[#13161C]">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400">
            <UserPlus className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-emerald-800/80 dark:text-gray-400">
              Showing Active
            </p>
            <p className="text-2xl font-bold tracking-tight text-gray-900 dark:text-gray-100">
              {activeCountOnPage}{' '}
              <span className="text-sm font-medium text-gray-500 dark:text-gray-400">
                / {users.length} on page
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4 rounded-2xl border border-violet-200/60 bg-violet-50/60 p-4 dark:border-violet-500/20 dark:bg-[#13161C]">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-400">
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-violet-800/80 dark:text-gray-400">
              Company Roles
            </p>
            <p className="text-2xl font-bold tracking-tight text-gray-900 dark:text-gray-100">
              {roles.length || '—'}
            </p>
          </div>
        </div>
      </div>

      {/* Directory Table */}
      <div className="overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-sm dark:border-[#242934] dark:bg-[#13161C]">
        {/* Search & Filters Bar */}
        <div className="flex flex-col gap-3 border-b border-gray-100 p-4 dark:border-[#242934] sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by name or email..."
              className="w-full rounded-xl border border-gray-200 bg-gray-50/60 py-2 pl-10 pr-4 text-sm text-gray-900 outline-none transition focus:border-gray-900 focus:bg-white focus:ring-2 focus:ring-gray-900/10 dark:border-[#242934] dark:bg-[#1A1E26] dark:text-gray-100 dark:placeholder-gray-500 dark:focus:border-amber-400 dark:focus:ring-amber-400/20"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {roles.length > 0 && (
              <select
                value={roleFilter}
                onChange={(e) => {
                  setRoleFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by role"
                className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 outline-none focus:border-gray-900 dark:border-[#242934] dark:bg-[#1A1E26] dark:text-gray-200 dark:focus:border-amber-400"
              >
                <option value="">All Roles</option>
                {roles.map((role) => (
                  <option key={role.id} value={role.id}>
                    {role.name}
                  </option>
                ))}
              </select>
            )}

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as UserStatus | '');
                setPage(1);
              }}
              aria-label="Filter by status"
              className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 outline-none focus:border-gray-900 dark:border-[#242934] dark:bg-[#1A1E26] dark:text-gray-200 dark:focus:border-amber-400"
            >
              <option value="">All Statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
              <option value="SUSPENDED">Suspended</option>
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="rounded-xl border border-gray-200 px-3 py-2 text-xs font-medium text-gray-600 hover:bg-gray-50 dark:border-[#242934] dark:text-gray-300 dark:hover:bg-[#1A1E26]"
              >
                Clear filters
              </button>
            )}
          </div>
        </div>

        {/* Table States */}
        {usersLoading ? (
          <div className="divide-y divide-gray-100 p-4 dark:divide-[#242934]">
            {[1, 2, 3, 4, 5].map((row) => (
              <div key={row} className="flex items-center justify-between py-4">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 animate-pulse rounded-full bg-gray-200 dark:bg-[#242934]" />
                  <div className="space-y-2">
                    <div className="h-3.5 w-36 animate-pulse rounded bg-gray-200 dark:bg-[#242934]" />
                    <div className="h-3 w-48 animate-pulse rounded bg-gray-100 dark:bg-[#1A1E26]" />
                  </div>
                </div>
                <div className="h-6 w-20 animate-pulse rounded-full bg-gray-100 dark:bg-[#1A1E26]" />
              </div>
            ))}
          </div>
        ) : usersError ? (
          <div className="p-10 text-center">
            <p className="text-sm font-semibold text-rose-600 dark:text-rose-400">
              Failed to load company members
            </p>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              {usersError}
            </p>
            <button
              type="button"
              onClick={() => void fetchUsers()}
              className="mt-4 inline-flex items-center gap-2 rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-[#242934] dark:text-gray-200 dark:hover:bg-[#1A1E26]"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Retry</span>
            </button>
          </div>
        ) : users.length === 0 ? (
          <div className="p-12 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gray-100 text-gray-400 dark:bg-[#1A1E26]">
              <Users className="h-6 w-6" />
            </div>
            <h3 className="mt-3 text-base font-semibold text-gray-900 dark:text-gray-100">
              {hasActiveFilters ? 'No matching members found' : 'No people yet'}
            </h3>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              {hasActiveFilters
                ? 'Try adjusting your search query or filters.'
                : 'Add your first Pointfex team member to get started.'}
            </p>
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={resetFilters}
                className="mt-4 rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-[#242934] dark:text-gray-200 dark:hover:bg-[#1A1E26]"
              >
                Reset Filters
              </button>
            ) : (
              canCreatePeople && (
                <button
                  type="button"
                  onClick={() => setAddModalOpen(true)}
                  className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#111317] px-4 py-2 text-sm font-semibold text-white hover:bg-black dark:bg-amber-500 dark:text-[#111317] dark:hover:bg-amber-400"
                >
                  <Plus className="h-4 w-4" />
                  <span>Add Person</span>
                </button>
              )
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50/70 text-xs font-semibold uppercase tracking-wider text-gray-500 dark:border-[#242934] dark:bg-[#1A1E26] dark:text-gray-400">
                  <th className="px-5 py-3.5">Member</th>
                  <th className="px-4 py-3.5">Email</th>
                  <th className="px-4 py-3.5">Designation</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5">Date Joined</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-sm dark:divide-[#242934]">
                {users.map((member) => {
                  const isProtectedMember = Boolean(member.isProtected);
                  const canEditMember =
                    canUpdatePeople &&
                    (!isProtectedMember || currentUser?.id === member.id);

                  return (
                    <tr
                      key={member.id}
                      className="transition-colors hover:bg-gray-50/70 dark:hover:bg-[#1A1E26]/60"
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <Avatar
                            name={member.fullName}
                            src={member.profilePicture}
                          />
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-gray-900 dark:text-gray-100">
                                {member.fullName}
                              </span>
                              {isProtectedMember && (
                                <span
                                  title="Immutable system-protected CEO account"
                                  className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300"
                                >
                                  <ShieldCheck className="h-3 w-3" />
                                  Protected
                                </span>
                              )}
                            </div>
                            {member.phone && (
                              <span className="text-xs text-gray-400 dark:text-gray-500">
                                {member.phone}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3.5 text-gray-600 dark:text-gray-300">
                        {member.email}
                      </td>

                      <td className="px-4 py-3.5">
                        <span className="inline-flex items-center rounded-lg bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-800 dark:bg-[#1A1E26] dark:text-gray-200">
                          {member.role.name}
                        </span>
                      </td>

                      <td className="px-4 py-3.5">
                        <StatusBadge status={member.status} />
                      </td>

                      <td className="px-4 py-3.5 text-gray-500 dark:text-gray-400">
                        {new Date(member.createdAt).toLocaleDateString('en-US', {
                          timeZone: 'Asia/Dhaka',
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric',
                        })}
                      </td>

                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setViewingUser(member)}
                            title="View profile"
                            className="rounded-lg p-1.5 text-gray-500 transition hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-white/10 dark:hover:text-white"
                          >
                            <Eye className="h-4 w-4" />
                          </button>

                          {canEditMember && (
                            <button
                              type="button"
                              onClick={() => setEditingUser(member)}
                              title="Edit profile"
                              className="rounded-lg p-1.5 text-gray-500 transition hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-white/10 dark:hover:text-white"
                            >
                              <Edit2 className="h-4 w-4" />
                            </button>
                          )}

                          {canChangeRole && !isProtectedMember && (
                            <button
                              type="button"
                              onClick={() => setRoleTargetUser(member)}
                              title="Change role"
                              className="rounded-lg p-1.5 text-gray-500 transition hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-white/10 dark:hover:text-white"
                            >
                              <Shield className="h-4 w-4" />
                            </button>
                          )}

                          {canChangeStatus && !isProtectedMember && (
                            <button
                              type="button"
                              onClick={() => setStatusTargetUser(member)}
                              title="Change status"
                              className="rounded-lg p-1.5 text-gray-500 transition hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-white/10 dark:hover:text-white"
                            >
                              <UserCog className="h-4 w-4" />
                            </button>
                          )}

                          {canDeletePeople && !isProtectedMember && (
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteError(null);
                                setDeletingUser(member);
                              }}
                              title="Delete user"
                              className="rounded-lg p-1.5 text-rose-500 transition hover:bg-rose-50 hover:text-rose-700 dark:text-rose-400 dark:hover:bg-rose-500/10 dark:hover:text-rose-300"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Footer */}
        {!usersLoading && !usersError && meta.total > 0 && (
          <div className="flex flex-col items-center justify-between gap-3 border-t border-gray-100 px-5 py-3.5 text-xs text-gray-500 dark:border-[#242934] dark:text-gray-400 sm:flex-row">
            <span>
              Showing page{' '}
              <strong className="text-gray-900 dark:text-gray-100">
                {meta.page}
              </strong>{' '}
              of{' '}
              <strong className="text-gray-900 dark:text-gray-100">
                {meta.totalPages}
              </strong>{' '}
              ({meta.total} total {meta.total === 1 ? 'member' : 'members'})
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={meta.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-1.5 font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#242934] dark:text-gray-200 dark:hover:bg-[#1A1E26]"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Previous</span>
              </button>
              <button
                type="button"
                disabled={meta.page >= meta.totalPages}
                onClick={() => setPage((p) => Math.min(meta.totalPages, p + 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-1.5 font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#242934] dark:text-gray-200 dark:hover:bg-[#1A1E26]"
              >
                <span>Next</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Modals */}
      <AddPersonModal
        isOpen={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        roles={roles}
        onCreated={(created) => {
          setSuccessBanner(
            `Added "${created.fullName}" (${created.role.name}) successfully.`,
          );
          void handleRefreshAll();
        }}
      />

      <ViewPersonModal
        user={viewingUser}
        canEdit={
          Boolean(viewingUser) &&
          canUpdatePeople &&
          (!viewingUser?.isProtected || currentUser?.id === viewingUser?.id)
        }
        onClose={() => setViewingUser(null)}
        onEdit={(member) => setEditingUser(member)}
      />

      <EditPersonModal
        user={editingUser}
        onClose={() => setEditingUser(null)}
        onUpdated={(updated) => {
          setSuccessBanner(`Updated profile for "${updated.fullName}".`);
          if (currentUser?.id === updated.id) {
            void refreshProfile();
          }
          void handleRefreshAll();
        }}
      />

      <ChangeRoleModal
        user={roleTargetUser}
        roles={roles}
        onClose={() => setRoleTargetUser(null)}
        onUpdated={(updated) => {
          setSuccessBanner(
            `Updated "${updated.fullName}" role to ${updated.role.name}.`,
          );
          void handleRefreshAll();
        }}
      />

      <ChangeStatusModal
        user={statusTargetUser}
        onClose={() => setStatusTargetUser(null)}
        onUpdated={(updated) => {
          setSuccessBanner(
            `Updated "${updated.fullName}" status to ${updated.status}.`,
          );
          void handleRefreshAll();
        }}
      />

      <ConfirmDialog
        isOpen={Boolean(deletingUser)}
        onClose={() => setDeletingUser(null)}
        onConfirm={() => void handleDeleteUser()}
        title="Delete Member"
        message={`Are you sure you want to permanently remove "${deletingUser?.fullName}" (${deletingUser?.email})? This action cannot be undone.`}
        confirmLabel="Delete Member"
        isLoading={deleteLoading}
        error={deleteError}
      />
    </div>
  );
};
