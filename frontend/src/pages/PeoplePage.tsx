import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit2,
  Eye,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserMinus,
  UserX,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  extractApiErrorMessage,
  isConflictError,
  rolesApi,
  usersApi,
} from '../api/client';
import {
  PERMISSIONS,
  PaginationMeta,
  Role,
  User,
  UserStats,
  UserStatus,
} from '../types';
import { hasPermission } from '../utils/permissions';
import { Avatar } from '../components/Avatar';
import { StatusBadge } from '../components/StatusBadge';
import { ConfirmDialog } from '../components/ConfirmDialog';
import {
  AddPersonModal,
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

  const [users, setUsers] = useState<User[]>([]);
  const [stats, setStats] = useState<UserStats>({
    totalUsers: 0,
    activeUsers: 0,
    inactiveUsers: 0,
    suspendedUsers: 0,
  });
  const [meta, setMeta] = useState<PaginationMeta>({
    total: 0,
    page: 1,
    limit: 10,
    totalPages: 1,
  });
  const [roles, setRoles] = useState<Role[]>([]);

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<UserStatus | ''>('');
  const [page, setPage] = useState(1);

  const [usersLoading, setUsersLoading] = useState(true);
  const [usersError, setUsersError] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [viewingUser, setViewingUser] = useState<User | null>(null);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [deletingUser, setDeletingUser] = useState<User | null>(null);
  const [deleteForceMode, setDeleteForceMode] = useState(false);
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
      // Optional for role dropdown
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
      if (res.stats) {
        setStats(res.stats);
      }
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

  const handleDeleteUser = async (force = false) => {
    if (!deletingUser) return;
    setDeleteError(null);
    setDeleteLoading(true);
    try {
      const name = deletingUser.fullName;
      await usersApi.remove(deletingUser.id, force);
      setDeletingUser(null);
      setDeleteForceMode(false);
      setSuccessBanner(`Removed "${name}" from Pointfex.`);
      await handleRefreshAll();
    } catch (err) {
      if (!force && isConflictError(err)) {
        setDeleteForceMode(true);
      }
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

  if (!canViewPeople && currentUser) {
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
              You do not have permission to view the People directory.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const hasActiveFilters = Boolean(
    debouncedSearch || roleFilter || statusFilter,
  );

  return (
    <div className="space-y-5">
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

      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => {
            setStatusFilter('');
            setPage(1);
          }}
          className={`rounded-2xl border p-4 text-left shadow-sm transition ${
            statusFilter === ''
              ? 'border-gray-300 bg-white dark:border-[#323846] dark:bg-[#13161C]'
              : 'border-gray-200/80 bg-white hover:border-gray-300 dark:border-[#242934] dark:bg-[#13161C]'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
              Total People
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400">
              <Users className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold tracking-tight text-gray-900 dark:text-gray-100">
            {stats.totalUsers}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusFilter((prev) => (prev === 'ACTIVE' ? '' : 'ACTIVE'));
            setPage(1);
          }}
          className={`rounded-2xl border p-4 text-left shadow-sm transition ${
            statusFilter === 'ACTIVE'
              ? 'border-emerald-500 bg-emerald-50/40 dark:border-emerald-500/60 dark:bg-emerald-500/10'
              : 'border-gray-200/80 bg-white hover:border-emerald-300 dark:border-[#242934] dark:bg-[#13161C] dark:hover:border-emerald-500/40'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
              Active
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
              <UserCheck className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold tracking-tight text-gray-900 dark:text-gray-100">
            {stats.activeUsers}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusFilter((prev) => (prev === 'INACTIVE' ? '' : 'INACTIVE'));
            setPage(1);
          }}
          className={`rounded-2xl border p-4 text-left shadow-sm transition ${
            statusFilter === 'INACTIVE'
              ? 'border-slate-400 bg-slate-50/70 dark:border-slate-500/60 dark:bg-slate-500/10'
              : 'border-gray-200/80 bg-white hover:border-slate-300 dark:border-[#242934] dark:bg-[#13161C] dark:hover:border-slate-500/40'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
              Inactive
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-600 dark:bg-slate-500/15 dark:text-slate-300">
              <UserMinus className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold tracking-tight text-gray-900 dark:text-gray-100">
            {stats.inactiveUsers}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusFilter((prev) =>
              prev === 'SUSPENDED' ? '' : 'SUSPENDED',
            );
            setPage(1);
          }}
          className={`rounded-2xl border p-4 text-left shadow-sm transition ${
            statusFilter === 'SUSPENDED'
              ? 'border-rose-500 bg-rose-50/40 dark:border-rose-500/60 dark:bg-rose-500/10'
              : 'border-gray-200/80 bg-white hover:border-rose-300 dark:border-[#242934] dark:bg-[#13161C] dark:hover:border-rose-500/40'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
              Suspended
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400">
              <UserX className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold tracking-tight text-gray-900 dark:text-gray-100">
            {stats.suspendedUsers}
          </p>
        </button>
      </div>

      {/* Directory Table Card */}
      <div className="overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-sm dark:border-[#242934] dark:bg-[#13161C]">
        {/* Search, Filters & Add Person */}
        <div className="flex flex-col gap-3 border-b border-gray-100 p-4 dark:border-[#242934] lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1 lg:max-w-xs">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by name or email..."
              className="w-full rounded-xl border border-gray-200 bg-gray-50/60 py-2 pl-10 pr-4 text-sm text-gray-900 outline-none transition focus:border-gray-900 focus:bg-white dark:border-[#242934] dark:bg-[#1A1E26] dark:text-gray-100 dark:placeholder-gray-500 dark:focus:border-amber-400"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {roles.length > 0 && (
              <select
                value={roleFilter}
                onChange={(e) => {
                  setRoleFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by role"
                className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs text-gray-700 outline-none focus:border-gray-900 dark:border-[#242934] dark:bg-[#1A1E26] dark:text-gray-200 dark:focus:border-amber-400"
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
              className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs text-gray-700 outline-none focus:border-gray-900 dark:border-[#242934] dark:bg-[#1A1E26] dark:text-gray-200 dark:focus:border-amber-400"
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
                Clear
              </button>
            )}

            {canCreatePeople && (
              <button
                type="button"
                onClick={() => setAddModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#111317] px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-black dark:bg-amber-500 dark:text-[#111317] dark:hover:bg-amber-400"
              >
                <Plus className="h-4 w-4" />
                <span>Add Person</span>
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
          </div>
        ) : (
          <>
            {/* Desktop Fit-Width Table */}
            <div className="hidden md:block">
              <table className="w-full table-fixed border-collapse text-left">
                <thead>
                  <tr className="border-b border-gray-100 bg-gray-50/70 text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:border-[#242934] dark:bg-[#1A1E26] dark:text-gray-400">
                    <th className="w-[24%] px-4 py-3">Member</th>
                    <th className="w-[24%] px-3 py-3">Email</th>
                    <th className="w-[15%] px-3 py-3">Designation</th>
                    <th className="w-[12%] px-3 py-3">Status</th>
                    <th className="w-[12%] px-3 py-3">Joined</th>
                    <th className="w-[13%] px-4 py-3 text-right">Actions</th>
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
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3 overflow-hidden">
                            <Avatar
                              name={member.fullName}
                              src={member.profilePicture}
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate font-semibold text-gray-900 dark:text-gray-100">
                                  {member.fullName}
                                </span>
                                {isProtectedMember && (
                                  <span
                                    title="Protected CEO Account"
                                    className="inline-flex shrink-0"
                                  >
                                    <ShieldCheck className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                                  </span>
                                )}
                              </div>
                              {member.phone && (
                                <span className="block truncate text-xs text-gray-400 dark:text-gray-500">
                                  {member.phone}
                                </span>
                              )}
                            </div>
                          </div>
                        </td>

                        <td className="truncate px-3 py-3 text-xs text-gray-600 dark:text-gray-300">
                          {member.email}
                        </td>

                        <td className="px-3 py-3">
                          <span className="inline-block max-w-full truncate rounded-lg bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-800 dark:bg-[#1A1E26] dark:text-gray-200">
                            {member.role.name}
                          </span>
                        </td>

                        <td className="px-3 py-3">
                          <StatusBadge status={member.status} />
                        </td>

                        <td className="whitespace-nowrap px-3 py-3 text-xs text-gray-500 dark:text-gray-400">
                          {new Date(member.createdAt).toLocaleDateString(
                            'en-US',
                            {
                              timeZone: 'Asia/Dhaka',
                              year: 'numeric',
                              month: 'short',
                              day: 'numeric',
                            },
                          )}
                        </td>

                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-0.5">
                            {canEditMember && (
                              <button
                                type="button"
                                onClick={() => setEditingUser(member)}
                                title="Edit profile, role & status"
                                className="rounded-lg p-1.5 text-gray-500 transition hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-white/10 dark:hover:text-white"
                              >
                                <Edit2 className="h-4 w-4" />
                              </button>
                            )}

                            {canDeletePeople && !isProtectedMember && (
                              <button
                                type="button"
                                onClick={() => {
                                  setDeleteForceMode(false);
                                  setDeleteError(null);
                                  setDeletingUser(member);
                                }}
                                title="Delete user"
                                className="rounded-lg p-1.5 text-rose-500 transition hover:bg-rose-50 hover:text-rose-700 dark:text-rose-400 dark:hover:bg-rose-500/10 dark:hover:text-rose-300"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => setViewingUser(member)}
                              title="View profile"
                              className="rounded-lg p-1.5 text-gray-500 transition hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-white/10 dark:hover:text-white"
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Stacked Cards */}
            <div className="divide-y divide-gray-100 dark:divide-[#242934] md:hidden">
              {users.map((member) => {
                const isProtectedMember = Boolean(member.isProtected);
                const canEditMember =
                  canUpdatePeople &&
                  (!isProtectedMember || currentUser?.id === member.id);

                return (
                  <div key={member.id} className="space-y-2.5 p-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 overflow-hidden">
                        <Avatar
                          name={member.fullName}
                          src={member.profilePicture}
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-gray-900 dark:text-gray-100">
                            {member.fullName}
                          </p>
                          <p className="truncate text-xs text-gray-500 dark:text-gray-400">
                            {member.email}
                          </p>
                        </div>
                      </div>
                      <StatusBadge status={member.status} />
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="rounded-lg bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700 dark:bg-[#1A1E26] dark:text-gray-300">
                        {member.role.name}
                      </span>
                      <div className="flex items-center gap-1">
                        {canEditMember && (
                          <button
                            type="button"
                            onClick={() => setEditingUser(member)}
                            className="rounded-lg p-1.5 text-gray-500"
                          >
                            <Edit2 className="h-4 w-4" />
                          </button>
                        )}
                        {canDeletePeople && !isProtectedMember && (
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteForceMode(false);
                              setDeleteError(null);
                              setDeletingUser(member);
                            }}
                            className="rounded-lg p-1.5 text-rose-500"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setViewingUser(member)}
                          className="rounded-lg p-1.5 text-gray-500"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {/* Pagination Footer */}
        {!usersLoading && !usersError && meta.total > 0 && (
          <div className="flex flex-col items-center justify-between gap-3 border-t border-gray-100 px-5 py-3 text-xs text-gray-500 dark:border-[#242934] dark:text-gray-400 sm:flex-row">
            <span>
              Page{' '}
              <strong className="text-gray-900 dark:text-gray-100">
                {meta.page}
              </strong>{' '}
              of{' '}
              <strong className="text-gray-900 dark:text-gray-100">
                {meta.totalPages}
              </strong>{' '}
              ({meta.total} total)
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
            `Added "${created.fullName}" (${created.role.name}).`,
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
        roles={roles}
        canChangeRole={canChangeRole}
        canChangeStatus={canChangeStatus}
        onClose={() => setEditingUser(null)}
        onUpdated={(updated) => {
          setSuccessBanner(`Updated "${updated.fullName}".`);
          if (currentUser?.id === updated.id) {
            void refreshProfile();
          }
          void handleRefreshAll();
        }}
      />

      <ConfirmDialog
        isOpen={Boolean(deletingUser)}
        onClose={() => {
          setDeletingUser(null);
          setDeleteForceMode(false);
          setDeleteError(null);
        }}
        onConfirm={() => void handleDeleteUser(false)}
        onForceConfirm={() => void handleDeleteUser(true)}
        forceMode={deleteForceMode}
        forceConfirmText={deletingUser?.fullName ?? ''}
        title="Delete Member"
        message={`Permanently remove "${deletingUser?.fullName}" (${deletingUser?.email})?`}
        confirmLabel="Delete Member"
        isLoading={deleteLoading}
        error={deleteError}
      />
    </div>
  );
};
