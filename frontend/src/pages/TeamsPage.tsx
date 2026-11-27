import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Archive,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FolderKanban,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  UsersRound,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { extractApiErrorMessage, teamsApi } from '../api/client';
import {
  PERMISSIONS,
  PaginationMeta,
  TeamStats,
  TeamStatus,
  TeamSummary,
  TeamUserSummary,
} from '../types';
import { hasPermission } from '../utils/permissions';
import { Avatar } from '../components/Avatar';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { TeamStatusBadge } from '../components/teams/TeamStatusBadge';
import { TeamFormModal } from '../components/teams/TeamFormModal';

function formatDate(dateIso: string | null): string {
  if (!dateIso) return '—';
  return new Date(dateIso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export const TeamsPage: React.FC = () => {
  const { user } = useAuth();
  const canView = hasPermission(user, PERMISSIONS.TEAMS_VIEW);
  const canCreate = hasPermission(user, PERMISSIONS.TEAMS_CREATE);
  const canUpdate = hasPermission(user, PERMISSIONS.TEAMS_UPDATE);
  const canAssignPm = hasPermission(user, PERMISSIONS.TEAMS_ASSIGN_PM);
  const canManageMembers = hasPermission(user, PERMISSIONS.TEAMS_MANAGE_MEMBERS);
  const canDissolve = hasPermission(user, PERMISSIONS.TEAMS_DISSOLVE);
  const canDelete = hasPermission(user, PERMISSIONS.TEAMS_DELETE);

  const [teams, setTeams] = useState<TeamSummary[]>([]);
  const [myTeams, setMyTeams] = useState<TeamSummary[]>([]);
  const [stats, setStats] = useState<TeamStats>({
    totalTeams: 0,
    activeTeams: 0,
    dissolvedTeams: 0,
    totalMemberships: 0,
    myTeamsCount: 0,
  });
  const [meta, setMeta] = useState<PaginationMeta>({
    total: 0,
    page: 1,
    limit: 10,
    totalPages: 1,
  });
  const [pmOptions, setPmOptions] = useState<TeamUserSummary[]>([]);

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<TeamStatus | ''>('');
  const [pmFilter, setPmFilter] = useState<number | ''>('');
  const [mineOnly, setMineOnly] = useState(false);
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<'create' | 'edit'>('create');
  const [editingTeam, setEditingTeam] = useState<TeamSummary | null>(null);

  const [dissolveTarget, setDissolveTarget] = useState<TeamSummary | null>(
    null,
  );
  const [dissolving, setDissolving] = useState(false);
  const [dissolveError, setDissolveError] = useState<string | null>(null);

  const [undissolveTarget, setUndissolveTarget] = useState<TeamSummary | null>(
    null,
  );
  const [undissolving, setUndissolving] = useState(false);
  const [undissolveError, setUndissolveError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<TeamSummary | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 280);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (!canView) return;
    teamsApi
      .getAssignablePms()
      .then(setPmOptions)
      .catch(() => {
        // Non-blocking filter helper
      });
  }, [canView]);

  const loadTeams = useCallback(async () => {
    if (!canView) return;
    setLoading(true);
    setError(null);
    try {
      const [res, myTeamList] = await Promise.all([
        teamsApi.list({
          search: search || undefined,
          status: statusFilter || undefined,
          pmId: pmFilter ? Number(pmFilter) : undefined,
          mine: mineOnly || undefined,
          page,
          limit: 10,
        }),
        teamsApi.getMyTeams(),
      ]);
      setTeams(res.data);
      setMeta(res.meta);
      setStats(res.stats);
      setMyTeams(myTeamList);
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [canView, search, statusFilter, pmFilter, mineOnly, page]);

  useEffect(() => {
    void loadTeams();
  }, [loadTeams]);

  const handleOpenCreate = () => {
    setFormMode('create');
    setEditingTeam(null);
    setFormOpen(true);
  };

  const handleOpenEdit = (team: TeamSummary) => {
    setFormMode('edit');
    setEditingTeam(team);
    setFormOpen(true);
  };

  const handleDissolveConfirm = async () => {
    if (!dissolveTarget) return;
    setDissolving(true);
    setDissolveError(null);
    try {
      const dissolvedName = dissolveTarget.name;
      await teamsApi.dissolve(dissolveTarget.id);
      setDissolveTarget(null);
      setSuccessMessage(
        `Team "${dissolvedName}" dissolved while preserving historical records.`,
      );
      await loadTeams();
    } catch (err) {
      setDissolveError(extractApiErrorMessage(err));
    } finally {
      setDissolving(false);
    }
  };

  const handleUndissolveConfirm = async () => {
    if (!undissolveTarget) return;
    setUndissolving(true);
    setUndissolveError(null);
    try {
      const restoredName = undissolveTarget.name;
      await teamsApi.undissolve(undissolveTarget.id);
      setUndissolveTarget(null);
      setSuccessMessage(`Team "${restoredName}" restored to Active status.`);
      await loadTeams();
    } catch (err) {
      setUndissolveError(extractApiErrorMessage(err));
    } finally {
      setUndissolving(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      const deletedName = deleteTarget.name;
      await teamsApi.remove(deleteTarget.id);
      setDeleteTarget(null);
      setSuccessMessage(`Team "${deletedName}" permanently deleted.`);
      await loadTeams();
    } catch (err) {
      setDeleteError(extractApiErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  if (!canView) {
    return (
      <div className="rounded-2xl border border-gray-200 bg-white p-10 text-center shadow-sm dark:border-[#242934] dark:bg-[#13161C]">
        <ShieldAlert className="mx-auto h-10 w-10 text-rose-500" />
        <h2 className="mt-3 text-base font-semibold text-gray-900 dark:text-gray-100">
          Access Restricted
        </h2>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          You do not have permission to view Team Management.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-gray-900 dark:text-gray-100">
            Team Directory
          </h2>
          <p className="mt-0.5 text-sm text-gray-500 dark:text-gray-400">
            Temporary project-based teams, Project Managers, and membership records.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => void loadTeams()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50 disabled:opacity-50 dark:border-[#242934] dark:bg-[#13161C] dark:text-gray-200 dark:hover:bg-[#1A1E26]"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          {canCreate && (
            <button
              type="button"
              onClick={handleOpenCreate}
              className="inline-flex items-center gap-2 rounded-xl bg-[#111317] px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-gray-800 dark:bg-amber-500 dark:text-[#111317] dark:hover:bg-amber-400"
            >
              <Plus className="h-4 w-4" />
              Create Team
            </button>
          )}
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <div className="rounded-2xl border border-gray-200/80 bg-white p-4 shadow-sm dark:border-[#242934] dark:bg-[#13161C]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
              Total Teams
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400">
              <UsersRound className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold tracking-tight text-gray-900 dark:text-gray-100">
            {stats.totalTeams}
          </p>
        </div>

        <div className="rounded-2xl border border-gray-200/80 bg-white p-4 shadow-sm dark:border-[#242934] dark:bg-[#13161C]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
              Active Teams
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
              <UserCheck className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold tracking-tight text-gray-900 dark:text-gray-100">
            {stats.activeTeams}
          </p>
        </div>

        <div className="rounded-2xl border border-gray-200/80 bg-white p-4 shadow-sm dark:border-[#242934] dark:bg-[#13161C]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
              Dissolved Teams
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-600 dark:bg-slate-500/15 dark:text-slate-300">
              <Archive className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold tracking-tight text-gray-900 dark:text-gray-100">
            {stats.dissolvedTeams}
          </p>
        </div>

        <div className="rounded-2xl border border-gray-200/80 bg-white p-4 shadow-sm dark:border-[#242934] dark:bg-[#13161C]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
              Total Memberships
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400">
              <Users className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold tracking-tight text-gray-900 dark:text-gray-100">
            {stats.totalMemberships}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setMineOnly((prev) => !prev);
            setPage(1);
          }}
          className={`col-span-2 rounded-2xl border p-4 text-left shadow-sm transition lg:col-span-1 ${
            mineOnly
              ? 'border-amber-500 bg-amber-50/70 dark:border-amber-500/70 dark:bg-amber-500/10'
              : 'border-gray-200/80 bg-white hover:border-amber-300 dark:border-[#242934] dark:bg-[#13161C] dark:hover:border-amber-500/40'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
              My Team
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400">
              <ShieldCheck className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <p className="text-2xl font-bold tracking-tight text-gray-900 dark:text-gray-100">
              {stats.myTeamsCount ?? myTeams.length}
            </p>
            <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
              {mineOnly ? 'Filtered' : 'View yours'}
            </span>
          </div>
        </button>
      </div>

      {/* My Team Card Section */}
      <div className="rounded-2xl border border-gray-200/80 bg-white p-5 shadow-sm dark:border-[#242934] dark:bg-[#13161C]">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400">
              <ShieldCheck className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                My Team
              </h3>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Teams where you are assigned as Project Manager or Member.
              </p>
            </div>
          </div>
          {myTeams.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setMineOnly((prev) => !prev);
                setPage(1);
              }}
              className="self-start rounded-xl border border-gray-200 px-3 py-1.5 text-xs font-medium text-gray-700 transition hover:bg-gray-50 dark:border-[#242934] dark:text-gray-200 dark:hover:bg-[#1A1E26] sm:self-auto"
            >
              {mineOnly ? 'Show All Teams in Directory' : 'Filter Directory to My Teams'}
            </button>
          )}
        </div>

        {myTeams.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-gray-200 bg-gray-50/70 px-4 py-5 text-center text-xs text-gray-500 dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-400">
            You are not currently assigned to any team as a Project Manager or Member.
          </div>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {myTeams.map((team) => {
              const isDissolved = team.status === 'DISSOLVED';
              return (
                <div
                  key={team.id}
                  className={`flex flex-col justify-between rounded-xl border border-gray-200/80 bg-gray-50/60 p-4 transition hover:border-amber-300 dark:border-[#242934] dark:bg-[#0D0F14] dark:hover:border-amber-500/40 ${
                    isDissolved ? 'opacity-80' : ''
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        to={`/teams/${team.id}`}
                        className="truncate text-sm font-semibold text-gray-900 hover:text-amber-600 dark:text-gray-100 dark:hover:text-amber-400"
                      >
                        {team.name}
                      </Link>
                      <TeamStatusBadge status={team.status} />
                    </div>
                    <p className="mt-1 line-clamp-1 text-xs text-gray-500 dark:text-gray-400">
                      {team.description || 'No description'}
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                          team.myRole === 'PM'
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                            : 'bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-300'
                        }`}
                      >
                        {team.myRole === 'PM' ? 'Project Manager' : 'Member'}
                      </span>
                      <span className="text-gray-500 dark:text-gray-400">
                        PM: {team.pm.fullName} · {team.memberCount} member(s)
                      </span>
                    </div>
                  </div>

                  <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-gray-200/70 pt-3 dark:border-[#242934]">
                    <Link
                      to={`/teams/${team.id}`}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#111317] px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-gray-800 dark:bg-amber-500 dark:text-[#111317] dark:hover:bg-amber-400"
                    >
                      <span>Details</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>

                    <div className="flex items-center gap-1">
                      {!isDissolved && canUpdate && (
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(team)}
                          title="Edit team"
                          aria-label="Edit team"
                          className="rounded-lg p-1.5 text-gray-500 transition hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-white/10 dark:hover:text-gray-100"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                      )}
                      {!isDissolved && canDissolve && (
                        <button
                          type="button"
                          onClick={() => {
                            setDissolveError(null);
                            setDissolveTarget(team);
                          }}
                          title="Dissolve team"
                          aria-label="Dissolve team"
                          className="rounded-lg p-1.5 text-amber-600 transition hover:bg-amber-50 hover:text-amber-700 dark:text-amber-400 dark:hover:bg-amber-500/15"
                        >
                          <Archive className="h-4 w-4" />
                        </button>
                      )}
                      {isDissolved && canDissolve && (
                        <button
                          type="button"
                          onClick={() => {
                            setUndissolveError(null);
                            setUndissolveTarget(team);
                          }}
                          title="Undissolve team"
                          aria-label="Undissolve team"
                          className="rounded-lg p-1.5 text-emerald-600 transition hover:bg-emerald-50 hover:text-emerald-700 dark:text-emerald-400 dark:hover:bg-emerald-500/15"
                        >
                          <RotateCcw className="h-4 w-4" />
                        </button>
                      )}
                      {!isDissolved && canDelete && (
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteError(null);
                            setDeleteTarget(team);
                          }}
                          title="Delete team permanently"
                          aria-label="Delete team permanently"
                          className="rounded-lg p-1.5 text-rose-600 transition hover:bg-rose-50 hover:text-rose-700 dark:text-rose-400 dark:hover:bg-rose-500/15"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Filters Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-gray-200/80 bg-white p-4 shadow-sm dark:border-[#242934] dark:bg-[#13161C] sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search by team name, description, or Project Manager..."
            className="w-full rounded-xl border border-gray-200 bg-gray-50/60 py-2 pl-9 pr-3 text-sm text-gray-900 placeholder:text-gray-400 focus:border-amber-500 focus:bg-white focus:outline-none dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-100 dark:focus:bg-[#0D0F14]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as TeamStatus | '');
              setPage(1);
            }}
            aria-label="Filter by team status"
            className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 focus:border-amber-500 focus:outline-none dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-200"
          >
            <option value="">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="DISSOLVED">Dissolved</option>
          </select>

          <select
            value={pmFilter}
            onChange={(e) => {
              setPmFilter(e.target.value ? Number(e.target.value) : '');
              setPage(1);
            }}
            aria-label="Filter by Project Manager"
            className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 focus:border-amber-500 focus:outline-none dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-200"
          >
            <option value="">All Project Managers</option>
            {pmOptions.map((pm) => (
              <option key={pm.id} value={pm.id}>
                {pm.fullName}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Success Banner */}
      {successMessage && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{successMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMessage(null)}
            aria-label="Dismiss notification"
            className="rounded-lg p-1 hover:bg-emerald-100 dark:hover:bg-emerald-500/20"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Error State */}
      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Teams Directory Container */}
      <div className="overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-sm dark:border-[#242934] dark:bg-[#13161C]">
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <div className="h-7 w-7 animate-spin rounded-full border-2 border-gray-200 border-t-amber-500 dark:border-[#242934]" />
          </div>
        ) : teams.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <UsersRound className="mx-auto h-10 w-10 text-gray-300 dark:text-gray-600" />
            <h3 className="mt-3 text-sm font-semibold text-gray-900 dark:text-gray-100">
              No teams found
            </h3>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              {search || statusFilter || pmFilter
                ? 'Try adjusting your search or filter criteria.'
                : 'Create your first project team to assign a Project Manager and members.'}
            </p>
            {canCreate && !search && !statusFilter && !pmFilter && (
              <button
                type="button"
                onClick={handleOpenCreate}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#111317] px-4 py-2 text-sm font-semibold text-white transition hover:bg-gray-800 dark:bg-amber-500 dark:text-[#111317] dark:hover:bg-amber-400"
              >
                <Plus className="h-4 w-4" />
                Create Team
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Desktop Table (fixed layout, zero horizontal scroll) */}
            <div className="hidden md:block">
              <table className="w-full table-fixed divide-y divide-gray-100 text-left dark:divide-[#242934]">
                <thead className="bg-gray-50/80 dark:bg-[#0D0F14]/70">
                  <tr className="text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                    <th className="w-[22%] px-4 py-3.5">Team</th>
                    <th className="w-[18%] px-4 py-3.5">Project Manager</th>
                    <th className="w-[9%] px-3 py-3.5">Members</th>
                    <th className="w-[15%] px-3 py-3.5">Current Project</th>
                    <th className="w-[10%] px-3 py-3.5">Status</th>
                    <th className="w-[9%] px-3 py-3.5">Created</th>
                    <th className="w-[17%] px-4 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-sm dark:divide-[#242934]">
                  {teams.map((team) => {
                    const isDissolved = team.status === 'DISSOLVED';
                    return (
                      <tr
                        key={team.id}
                        className={`transition-colors hover:bg-gray-50/80 dark:hover:bg-white/[0.02] ${
                          isDissolved ? 'opacity-75' : ''
                        }`}
                      >
                        <td className="px-4 py-3.5 align-middle">
                          <Link
                            to={`/teams/${team.id}`}
                            className="block truncate font-semibold text-gray-900 hover:text-amber-600 dark:text-gray-100 dark:hover:text-amber-400"
                          >
                            {team.name}
                          </Link>
                          <p className="truncate text-xs text-gray-500 dark:text-gray-400">
                            {team.description || 'No description'}
                          </p>
                        </td>

                        <td className="px-4 py-3.5 align-middle">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <Avatar
                              name={team.pm.fullName}
                              src={team.pm.profilePicture}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <p className="truncate font-medium text-gray-900 dark:text-gray-100">
                                {team.pm.fullName}
                              </p>
                              <p className="truncate text-xs text-gray-500 dark:text-gray-400">
                                {team.pm.role.name}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="px-3 py-3.5 align-middle">
                          <span className="inline-flex items-center gap-1 rounded-lg bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-700 dark:bg-[#1A1E26] dark:text-gray-300">
                            <Users className="h-3.5 w-3.5 text-gray-400" />
                            {team.memberCount}
                          </span>
                        </td>

                        <td className="px-3 py-3.5 align-middle">
                          {team.currentProject ? (
                            <Link
                              to={`/projects/${team.currentProject.id}`}
                              className="inline-flex max-w-full items-center gap-1 truncate rounded-lg bg-sky-50 px-2.5 py-1 text-xs font-medium text-sky-700 transition hover:bg-sky-100 dark:bg-sky-500/15 dark:text-sky-300 dark:hover:bg-sky-500/25"
                            >
                              <FolderKanban className="h-3.5 w-3.5 shrink-0" />
                              <span className="truncate">
                                {team.currentProject.name}
                              </span>
                            </Link>
                          ) : (
                            <span className="text-xs text-gray-400 dark:text-gray-500">
                              Unassigned
                            </span>
                          )}
                        </td>

                        <td className="px-3 py-3.5 align-middle">
                          <TeamStatusBadge status={team.status} />
                        </td>

                        <td className="px-3 py-3.5 align-middle text-xs text-gray-500 dark:text-gray-400">
                          {formatDate(team.createdAt)}
                        </td>

                        <td className="px-4 py-3.5 align-middle text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <Link
                              to={`/teams/${team.id}`}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#111317] px-2.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-gray-800 dark:bg-amber-500 dark:text-[#111317] dark:hover:bg-amber-400"
                            >
                              <span>Details</span>
                              <ArrowRight className="h-3.5 w-3.5" />
                            </Link>
                            {!isDissolved && canUpdate && (
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(team)}
                                title="Edit team"
                                aria-label="Edit team"
                                className="rounded-lg p-1.5 text-gray-500 transition hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-white/10 dark:hover:text-gray-100"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                            )}
                            {!isDissolved && canDissolve && (
                              <button
                                type="button"
                                onClick={() => {
                                  setDissolveError(null);
                                  setDissolveTarget(team);
                                }}
                                title="Dissolve team"
                                aria-label="Dissolve team"
                                className="rounded-lg p-1.5 text-amber-600 transition hover:bg-amber-50 hover:text-amber-700 dark:text-amber-400 dark:hover:bg-amber-500/15"
                              >
                                <Archive className="h-4 w-4" />
                              </button>
                            )}
                            {isDissolved && canDissolve && (
                              <button
                                type="button"
                                onClick={() => {
                                  setUndissolveError(null);
                                  setUndissolveTarget(team);
                                }}
                                title="Undissolve team"
                                aria-label="Undissolve team"
                                className="rounded-lg p-1.5 text-emerald-600 transition hover:bg-emerald-50 hover:text-emerald-700 dark:text-emerald-400 dark:hover:bg-emerald-500/15"
                              >
                                <RotateCcw className="h-4 w-4" />
                              </button>
                            )}
                            {!isDissolved && canDelete && (
                              <button
                                type="button"
                                onClick={() => {
                                  setDeleteError(null);
                                  setDeleteTarget(team);
                                }}
                                title="Delete team permanently"
                                aria-label="Delete team permanently"
                                className="rounded-lg p-1.5 text-rose-600 transition hover:bg-rose-50 hover:text-rose-700 dark:text-rose-400 dark:hover:bg-rose-500/15"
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

            {/* Mobile Card List */}
            <div className="divide-y divide-gray-100 dark:divide-[#242934] md:hidden">
              {teams.map((team) => {
                const isDissolved = team.status === 'DISSOLVED';
                return (
                  <div
                    key={team.id}
                    className={`space-y-3 p-4 ${isDissolved ? 'opacity-75' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <Link
                          to={`/teams/${team.id}`}
                          className="block truncate text-sm font-semibold text-gray-900 dark:text-gray-100"
                        >
                          {team.name}
                        </Link>
                        {team.description && (
                          <p className="mt-0.5 line-clamp-2 text-xs text-gray-500 dark:text-gray-400">
                            {team.description}
                          </p>
                        )}
                      </div>
                      <TeamStatusBadge status={team.status} />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500 dark:text-gray-400">
                      <div className="flex items-center gap-2">
                        <Avatar
                          name={team.pm.fullName}
                          src={team.pm.profilePicture}
                          size="sm"
                        />
                        <span>
                          PM:{' '}
                          <strong className="font-medium text-gray-800 dark:text-gray-200">
                            {team.pm.fullName}
                          </strong>
                        </span>
                      </div>
                      <span>{team.memberCount} member(s)</span>
                    </div>

                    <div className="flex items-center justify-between border-t border-gray-100 pt-2.5 text-xs dark:border-[#242934]">
                      <span className="text-gray-400 dark:text-gray-500">
                        Created {formatDate(team.createdAt)}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Link
                          to={`/teams/${team.id}`}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#111317] px-2.5 py-1 text-xs font-semibold text-white dark:bg-amber-500 dark:text-[#111317]"
                        >
                          <span>Details</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                        {!isDissolved && canUpdate && (
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(team)}
                            title="Edit team"
                            aria-label="Edit team"
                            className="rounded-lg p-1.5 text-gray-500 transition hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-white/10 dark:hover:text-gray-100"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                        )}
                        {!isDissolved && canDissolve && (
                          <button
                            type="button"
                            onClick={() => {
                              setDissolveError(null);
                              setDissolveTarget(team);
                            }}
                            title="Dissolve team"
                            aria-label="Dissolve team"
                            className="rounded-lg p-1.5 text-amber-600 transition hover:bg-amber-50 hover:text-amber-700 dark:text-amber-400 dark:hover:bg-amber-500/15"
                          >
                            <Archive className="h-4 w-4" />
                          </button>
                        )}
                        {isDissolved && canDissolve && (
                          <button
                            type="button"
                            onClick={() => {
                              setUndissolveError(null);
                              setUndissolveTarget(team);
                            }}
                            title="Undissolve team"
                            aria-label="Undissolve team"
                            className="rounded-lg p-1.5 text-emerald-600 transition hover:bg-emerald-50 hover:text-emerald-700 dark:text-emerald-400 dark:hover:bg-emerald-500/15"
                          >
                            <RotateCcw className="h-4 w-4" />
                          </button>
                        )}
                        {!isDissolved && canDelete && (
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteError(null);
                              setDeleteTarget(team);
                            }}
                            title="Delete team permanently"
                            aria-label="Delete team permanently"
                            className="rounded-lg p-1.5 text-rose-600 transition hover:bg-rose-50 hover:text-rose-700 dark:text-rose-400 dark:hover:bg-rose-500/15"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Pagination */}
            {meta.totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-gray-100 px-4 py-3 text-xs text-gray-500 dark:border-[#242934] dark:text-gray-400">
                <span>
                  Page {meta.page} of {meta.totalPages} ({meta.total} total)
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 font-medium text-gray-700 transition hover:bg-gray-50 disabled:opacity-40 dark:border-[#242934] dark:bg-[#1A1E26] dark:text-gray-200"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Prev
                  </button>
                  <button
                    type="button"
                    disabled={page >= meta.totalPages}
                    onClick={() =>
                      setPage((p) => Math.min(meta.totalPages, p + 1))
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 font-medium text-gray-700 transition hover:bg-gray-50 disabled:opacity-40 dark:border-[#242934] dark:bg-[#1A1E26] dark:text-gray-200"
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Create / Edit Modal */}
      <TeamFormModal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        onSaved={(_team, message) => {
          setSuccessMessage(message);
          void loadTeams();
        }}
        mode={formMode}
        initialTeam={editingTeam}
        canAssignPm={canAssignPm}
        canManageMembers={canManageMembers}
      />

      {/* Dissolve Confirmation Dialog */}
      <ConfirmDialog
        isOpen={Boolean(dissolveTarget)}
        onClose={() => setDissolveTarget(null)}
        onConfirm={() => void handleDissolveConfirm()}
        title="Dissolve Team"
        message={
          dissolveTarget
            ? `Dissolve "${dissolveTarget.name}"? Its Project Manager and ${dissolveTarget.memberCount} membership record(s) will remain preserved for historical tracking, and the team will become read-only.`
            : ''
        }
        confirmLabel="Dissolve Team"
        isLoading={dissolving}
        error={dissolveError}
      />

      {/* Undissolve Confirmation Dialog */}
      <ConfirmDialog
        isOpen={Boolean(undissolveTarget)}
        onClose={() => setUndissolveTarget(null)}
        onConfirm={() => void handleUndissolveConfirm()}
        title="Undissolve Team"
        message={
          undissolveTarget
            ? `Restore "${undissolveTarget.name}" back to Active status? Its Project Manager (${undissolveTarget.pm.fullName}) and ${undissolveTarget.memberCount} preserved membership record(s) will become editable again.`
            : ''
        }
        confirmLabel="Undissolve Team"
        isLoading={undissolving}
        error={undissolveError}
      />

      {/* Permanent Delete Confirmation Dialog */}
      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleDeleteConfirm()}
        title="Delete Team Permanently"
        message={
          deleteTarget
            ? `Permanently delete "${deleteTarget.name}"? This action cannot be undone and will remove all ${deleteTarget.memberCount} membership assignment(s). Only unused teams with no active or historical project records can be deleted; used teams should be dissolved instead.`
            : ''
        }
        confirmLabel="Delete Permanently"
        isLoading={deleting}
        error={deleteError}
      />
    </div>
  );
};
