import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Archive,
  ArrowRight,
  Briefcase,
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
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { extractApiErrorMessage, projectsApi } from '../api/client';
import {
  AssignableTeam,
  PERMISSIONS,
  PaginationMeta,
  ProjectOverviewStats,
  ProjectStatus,
  ProjectSummary,
} from '../types';
import { hasPermission } from '../utils/permissions';
import { Avatar } from '../components/Avatar';
import { ConfirmDialog } from '../components/ConfirmDialog';
import {
  formatShortDate,
  ProjectStatusBadge,
} from '../components/projects/ProjectBadges';
import { ProjectFormModal } from '../components/projects/ProjectFormModal';

export const ProjectsPage: React.FC = () => {
  const { user } = useAuth();
  const canView = hasPermission(user, PERMISSIONS.PROJECTS_VIEW);
  const canCreate = hasPermission(user, PERMISSIONS.PROJECTS_CREATE);
  const canUpdate = hasPermission(user, PERMISSIONS.PROJECTS_UPDATE);
  const canDelete = hasPermission(user, PERMISSIONS.PROJECTS_DELETE);
  const canAssignTeam = hasPermission(user, PERMISSIONS.PROJECTS_ASSIGN_TEAM);
  const canArchive = hasPermission(user, PERMISSIONS.PROJECTS_CHANGE_STATUS);

  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [myProjects, setMyProjects] = useState<ProjectSummary[]>([]);
  const [stats, setStats] = useState<ProjectOverviewStats>({
    totalProjects: 0,
    activeProjects: 0,
    archivedProjects: 0,
    overdueProjects: 0,
    myProjectsCount: 0,
  });
  const [meta, setMeta] = useState<PaginationMeta>({
    total: 0,
    page: 1,
    limit: 10,
    totalPages: 1,
  });
  const [teamOptions, setTeamOptions] = useState<AssignableTeam[]>([]);

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<ProjectStatus | ''>('');
  const [teamFilter, setTeamFilter] = useState<number | ''>('');
  const [mineOnly, setMineOnly] = useState(false);
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'createdAt' | 'deadline'>('createdAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<'create' | 'edit'>('create');
  const [editingProject, setEditingProject] = useState<ProjectSummary | null>(
    null,
  );

  const [archiveTarget, setArchiveTarget] = useState<ProjectSummary | null>(
    null,
  );
  const [archiving, setArchiving] = useState(false);
  const [archiveError, setArchiveError] = useState<string | null>(null);

  const [restoreTarget, setRestoreTarget] = useState<ProjectSummary | null>(
    null,
  );
  const [restoring, setRestoring] = useState(false);
  const [restoreError, setRestoreError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<ProjectSummary | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 280);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (!canView) return;
    projectsApi
      .getAvailableTeams()
      .then(setTeamOptions)
      .catch(() => {
        // Non-blocking filter helper
      });
  }, [canView]);

  const loadData = useCallback(async () => {
    if (!canView) return;
    setLoading(true);
    setError(null);
    try {
      const [listRes, myRes] = await Promise.all([
        projectsApi.list({
          search: search || undefined,
          status: statusFilter || undefined,
          teamId: teamFilter ? Number(teamFilter) : undefined,
          mine: mineOnly || undefined,
          overdue: overdueOnly || undefined,
          sortBy,
          sortOrder,
          page,
          limit: 10,
        }),
        projectsApi.getMyProjects(),
      ]);
      setProjects(listRes.data);
      setMeta(listRes.meta);
      setStats(listRes.stats);
      setMyProjects(myRes);
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [
    canView,
    search,
    statusFilter,
    teamFilter,
    mineOnly,
    overdueOnly,
    sortBy,
    sortOrder,
    page,
  ]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleOpenCreate = () => {
    setFormMode('create');
    setEditingProject(null);
    setFormOpen(true);
  };

  const handleOpenEdit = (project: ProjectSummary) => {
    setFormMode('edit');
    setEditingProject(project);
    setFormOpen(true);
  };

  const handleArchiveConfirm = async () => {
    if (!archiveTarget) return;
    setArchiving(true);
    setArchiveError(null);
    try {
      const archivedName = archiveTarget.name;
      await projectsApi.archive(archiveTarget.id);
      setArchiveTarget(null);
      setSuccessMessage(
        `Project "${archivedName}" archived while preserving its historical records.`,
      );
      await loadData();
    } catch (err) {
      setArchiveError(extractApiErrorMessage(err));
    } finally {
      setArchiving(false);
    }
  };

  const handleRestoreConfirm = async () => {
    if (!restoreTarget) return;
    setRestoring(true);
    setRestoreError(null);
    try {
      const restoredName = restoreTarget.name;
      await projectsApi.unarchive(restoreTarget.id);
      setRestoreTarget(null);
      setSuccessMessage(`Project "${restoredName}" restored to Active.`);
      await loadData();
    } catch (err) {
      setRestoreError(extractApiErrorMessage(err));
    } finally {
      setRestoring(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      const name = deleteTarget.name;
      await projectsApi.remove(deleteTarget.id);
      setDeleteTarget(null);
      setSuccessMessage(`Project "${name}" permanently deleted.`);
      await loadData();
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
          You do not have permission to view Project Management.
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
            Projects
          </h2>
          <p className="mt-0.5 text-sm text-gray-500 dark:text-gray-400">
            Software projects, assigned teams, repository resources, and delivery milestones.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void loadData()}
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
              Create Project
            </button>
          )}
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <button
          type="button"
          onClick={() => {
            setStatusFilter('');
            setOverdueOnly(false);
            setMineOnly(false);
            setPage(1);
          }}
          className="rounded-2xl border border-gray-200/80 bg-white p-4 text-left shadow-sm transition hover:border-gray-300 dark:border-[#242934] dark:bg-[#13161C]"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
              Total Projects
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400">
              <Briefcase className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold tracking-tight text-gray-900 dark:text-gray-100">
            {stats.totalProjects}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusFilter('ACTIVE');
            setOverdueOnly(false);
            setPage(1);
          }}
          className="rounded-2xl border border-gray-200/80 bg-white p-4 text-left shadow-sm transition hover:border-emerald-300 dark:border-[#242934] dark:bg-[#13161C]"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
              Active Projects
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
              <FolderKanban className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold tracking-tight text-gray-900 dark:text-gray-100">
            {stats.activeProjects}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusFilter('ARCHIVED');
            setOverdueOnly(false);
            setPage(1);
          }}
          className="rounded-2xl border border-gray-200/80 bg-white p-4 text-left shadow-sm transition hover:border-slate-300 dark:border-[#242934] dark:bg-[#13161C]"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
              Archived Projects
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-600 dark:bg-slate-500/15 dark:text-slate-300">
              <Archive className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold tracking-tight text-gray-900 dark:text-gray-100">
            {stats.archivedProjects}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setOverdueOnly((p) => !p);
            setStatusFilter('');
            setPage(1);
          }}
          className={`rounded-2xl border p-4 text-left shadow-sm transition ${
            overdueOnly
              ? 'border-rose-500 bg-rose-50/50 dark:border-rose-500/60 dark:bg-rose-500/10'
              : 'border-gray-200/80 bg-white hover:border-rose-300 dark:border-[#242934] dark:bg-[#13161C]'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
              Overdue
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400">
              <AlertTriangle className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold tracking-tight text-gray-900 dark:text-gray-100">
            {stats.overdueProjects}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setMineOnly((p) => !p);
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
              My Projects
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400">
              <ShieldCheck className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <p className="text-2xl font-bold tracking-tight text-gray-900 dark:text-gray-100">
              {stats.myProjectsCount ?? myProjects.length}
            </p>
            <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
              {mineOnly ? 'Filtered' : 'View yours'}
            </span>
          </div>
        </button>
      </div>

      {/* My Projects Card Section */}
      <div className="rounded-2xl border border-gray-200/80 bg-white p-5 shadow-sm dark:border-[#242934] dark:bg-[#13161C]">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400">
              <ShieldCheck className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                My Projects
              </h3>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Projects where you are assigned as Project Manager or Team Member.
              </p>
            </div>
          </div>

          {myProjects.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setMineOnly((prev) => !prev);
                setPage(1);
              }}
              className="self-start rounded-xl border border-gray-200 px-3 py-1.5 text-xs font-medium text-gray-700 transition hover:bg-gray-50 dark:border-[#242934] dark:text-gray-200 dark:hover:bg-[#1A1E26] sm:self-auto"
            >
              {mineOnly
                ? 'Show All Projects in Directory'
                : 'Filter Directory to My Projects'}
            </button>
          )}
        </div>

        {myProjects.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-gray-200 bg-gray-50/70 px-4 py-5 text-center text-xs text-gray-500 dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-400">
            You are not currently assigned to any project as a Project Manager or Team Member.
          </div>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {myProjects.map((proj) => {
              const isArchived = proj.status === 'ARCHIVED';
              return (
                <div
                  key={proj.id}
                  className={`flex flex-col justify-between rounded-xl border border-gray-200/80 bg-gray-50/60 p-4 transition hover:border-amber-300 dark:border-[#242934] dark:bg-[#0D0F14] dark:hover:border-amber-500/40 ${
                    isArchived ? 'opacity-80' : ''
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        to={`/projects/${proj.id}`}
                        className="truncate text-sm font-semibold text-gray-900 hover:text-amber-600 dark:text-gray-100 dark:hover:text-amber-400"
                      >
                        {proj.name}
                      </Link>
                      {isArchived && <ProjectStatusBadge status={proj.status} />}
                    </div>
                    <p className="mt-1 line-clamp-1 text-xs text-gray-500 dark:text-gray-400">
                      {proj.description || 'No description provided'}
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                      {proj.myRole && (
                        <span
                          className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                            proj.myRole === 'PM'
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                              : 'bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-300'
                          }`}
                        >
                          {proj.myRole === 'PM' ? 'Project Manager' : 'Member'}
                        </span>
                      )}
                      <span
                        className={
                          proj.isOverdue
                            ? 'font-semibold text-rose-600 dark:text-rose-400'
                            : 'text-gray-500 dark:text-gray-400'
                        }
                      >
                        Team: {proj.teamName ?? 'Unassigned'} · Deadline:{' '}
                        {formatShortDate(proj.deadline)}
                      </span>
                    </div>
                  </div>

                  <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-gray-200/70 pt-3 dark:border-[#242934]">
                    <Link
                      to={`/projects/${proj.id}`}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#111317] px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-gray-800 dark:bg-amber-500 dark:text-[#111317] dark:hover:bg-amber-400"
                    >
                      <span>Details</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>

                    <div className="flex items-center gap-1">
                      {!isArchived && canUpdate && (
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(proj)}
                          title="Edit project"
                          aria-label="Edit project"
                          className="rounded-lg p-1.5 text-gray-500 transition hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-white/10 dark:hover:text-gray-100"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                      )}
                      {!isArchived && canArchive && (
                        <button
                          type="button"
                          onClick={() => {
                            setArchiveError(null);
                            setArchiveTarget(proj);
                          }}
                          title="Archive project"
                          aria-label="Archive project"
                          className="rounded-lg p-1.5 text-amber-600 transition hover:bg-amber-50 hover:text-amber-700 dark:text-amber-400 dark:hover:bg-amber-500/15"
                        >
                          <Archive className="h-4 w-4" />
                        </button>
                      )}
                      {isArchived && canArchive && (
                        <button
                          type="button"
                          onClick={() => {
                            setRestoreError(null);
                            setRestoreTarget(proj);
                          }}
                          title="Restore project"
                          aria-label="Restore project"
                          className="rounded-lg p-1.5 text-emerald-600 transition hover:bg-emerald-50 hover:text-emerald-700 dark:text-emerald-400 dark:hover:bg-emerald-500/15"
                        >
                          <RotateCcw className="h-4 w-4" />
                        </button>
                      )}
                      {!isArchived && canDelete && (
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteError(null);
                            setDeleteTarget(proj);
                          }}
                          title="Delete project"
                          aria-label="Delete project"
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

      {/* Feedback Banners */}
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

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Filters Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-gray-200/80 bg-white p-4 shadow-sm dark:border-[#242934] dark:bg-[#13161C]">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search projects by name, description, or team..."
              className="w-full rounded-xl border border-gray-200 bg-gray-50/60 py-2 pl-9 pr-3 text-sm text-gray-900 placeholder:text-gray-400 focus:border-amber-500 focus:bg-white focus:outline-none dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-100"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as ProjectStatus | '');
                setPage(1);
              }}
              aria-label="Filter active or archived projects"
              className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs text-gray-700 focus:border-amber-500 focus:outline-none dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-200"
            >
              <option value="">All Projects</option>
              <option value="ACTIVE">Active Only</option>
              <option value="ARCHIVED">Archived Only</option>
            </select>

            <select
              value={teamFilter}
              onChange={(e) => {
                setTeamFilter(e.target.value ? Number(e.target.value) : '');
                setPage(1);
              }}
              aria-label="Filter by team"
              className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs text-gray-700 focus:border-amber-500 focus:outline-none dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-200"
            >
              <option value="">All Teams</option>
              {teamOptions.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>

            <select
              value={`${sortBy}:${sortOrder}`}
              onChange={(e) => {
                const [field, ord] = e.target.value.split(':') as [
                  'createdAt' | 'deadline',
                  'asc' | 'desc',
                ];
                setSortBy(field);
                setSortOrder(ord);
                setPage(1);
              }}
              aria-label="Sort projects"
              className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs text-gray-700 focus:border-amber-500 focus:outline-none dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-200"
            >
              <option value="createdAt:desc">Newest First</option>
              <option value="createdAt:asc">Oldest First</option>
              <option value="deadline:asc">Earliest Deadline</option>
              <option value="deadline:desc">Latest Deadline</option>
            </select>
          </div>
        </div>
      </div>

      {/* Projects Directory Table */}
      <div className="overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-sm dark:border-[#242934] dark:bg-[#13161C]">
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <div className="h-7 w-7 animate-spin rounded-full border-2 border-gray-200 border-t-amber-500 dark:border-[#242934]" />
          </div>
        ) : projects.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <Briefcase className="mx-auto h-10 w-10 text-gray-300 dark:text-gray-600" />
            <h3 className="mt-3 text-sm font-semibold text-gray-900 dark:text-gray-100">
              No projects found
            </h3>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              Try adjusting your filters or create a new project.
            </p>
          </div>
        ) : (
          <>
            <div className="hidden lg:block">
              <table className="w-full table-fixed divide-y divide-gray-100 text-left dark:divide-[#242934]">
                <thead className="bg-gray-50/80 dark:bg-[#0D0F14]/70">
                  <tr className="text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                    <th className="w-[32%] px-4 py-3.5">Project</th>
                    <th className="w-[18%] px-3 py-3.5">Team</th>
                    <th className="w-[18%] px-3 py-3.5">PM</th>
                    <th className="w-[14%] px-3 py-3.5">Deadline</th>
                    <th className="w-[18%] px-4 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-sm dark:divide-[#242934]">
                  {projects.map((proj) => {
                    const isArchived = proj.status === 'ARCHIVED';
                    return (
                      <tr
                        key={proj.id}
                        className={`transition-colors hover:bg-gray-50/80 dark:hover:bg-white/[0.02] ${
                          isArchived ? 'opacity-75' : ''
                        }`}
                      >
                        <td className="px-4 py-3.5 align-middle">
                          <div className="flex items-center gap-2">
                            <Link
                              to={`/projects/${proj.id}`}
                              className="truncate font-semibold text-gray-900 hover:text-amber-600 dark:text-gray-100 dark:hover:text-amber-400"
                            >
                              {proj.name}
                            </Link>
                            {isArchived && (
                              <ProjectStatusBadge status={proj.status} />
                            )}
                          </div>
                          <p className="truncate text-xs text-gray-500 dark:text-gray-400">
                            {proj.description ?? 'No description'}
                          </p>
                        </td>

                        <td className="px-3 py-3.5 align-middle">
                          {proj.teamId && proj.teamName ? (
                            <Link
                              to={`/teams/${proj.teamId}`}
                              className="block truncate text-xs font-medium text-gray-800 hover:text-amber-600 dark:text-gray-200 dark:hover:text-amber-400"
                            >
                              {proj.teamName}
                            </Link>
                          ) : (
                            <span className="block truncate text-xs font-medium text-gray-400 dark:text-gray-500">
                              {proj.teamName ?? 'Unassigned'}
                            </span>
                          )}
                        </td>

                        <td className="px-3 py-3.5 align-middle">
                          {proj.pmName ? (
                            <div className="flex min-w-0 items-center gap-2">
                              <Avatar
                                name={proj.pmName}
                                src={proj.pmProfilePicture}
                                size="sm"
                              />
                              <span className="truncate text-xs font-medium text-gray-800 dark:text-gray-200">
                                {proj.pmName}
                              </span>
                            </div>
                          ) : (
                            <span className="text-xs text-gray-400">—</span>
                          )}
                        </td>

                        <td className="px-3 py-3.5 align-middle text-xs">
                          <span
                            className={
                              proj.isOverdue
                                ? 'inline-flex items-center gap-1 rounded-md bg-rose-50 px-2 py-0.5 font-semibold text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
                                : 'font-medium text-gray-700 dark:text-gray-300'
                            }
                          >
                            {formatShortDate(proj.deadline)}
                          </span>
                        </td>

                        <td className="px-4 py-3.5 align-middle text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <Link
                              to={`/projects/${proj.id}`}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#111317] px-2.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-gray-800 dark:bg-amber-500 dark:text-[#111317] dark:hover:bg-amber-400"
                            >
                              <span>Details</span>
                              <ArrowRight className="h-3.5 w-3.5" />
                            </Link>
                            {!isArchived && canUpdate && (
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(proj)}
                                title="Edit project"
                                aria-label="Edit project"
                                className="rounded-lg p-1.5 text-gray-500 transition hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-white/10 dark:hover:text-gray-100"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                            )}
                            {!isArchived && canArchive && (
                              <button
                                type="button"
                                onClick={() => {
                                  setArchiveError(null);
                                  setArchiveTarget(proj);
                                }}
                                title="Archive project"
                                aria-label="Archive project"
                                className="rounded-lg p-1.5 text-amber-600 transition hover:bg-amber-50 hover:text-amber-700 dark:text-amber-400 dark:hover:bg-amber-500/15"
                              >
                                <Archive className="h-4 w-4" />
                              </button>
                            )}
                            {isArchived && canArchive && (
                              <button
                                type="button"
                                onClick={() => {
                                  setRestoreError(null);
                                  setRestoreTarget(proj);
                                }}
                                title="Restore project"
                                aria-label="Restore project"
                                className="rounded-lg p-1.5 text-emerald-600 transition hover:bg-emerald-50 hover:text-emerald-700 dark:text-emerald-400 dark:hover:bg-emerald-500/15"
                              >
                                <RotateCcw className="h-4 w-4" />
                              </button>
                            )}
                            {!isArchived && canDelete && (
                              <button
                                type="button"
                                onClick={() => {
                                  setDeleteError(null);
                                  setDeleteTarget(proj);
                                }}
                                title="Delete project permanently"
                                aria-label="Delete project permanently"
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

            {/* Responsive Card List for Tablet/Mobile */}
            <div className="divide-y divide-gray-100 dark:divide-[#242934] lg:hidden">
              {projects.map((proj) => {
                const isArchived = proj.status === 'ARCHIVED';
                return (
                  <div
                    key={proj.id}
                    className={`space-y-3 p-4 ${isArchived ? 'opacity-75' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <Link
                          to={`/projects/${proj.id}`}
                          className="block truncate text-sm font-semibold text-gray-900 dark:text-gray-100"
                        >
                          {proj.name}
                        </Link>
                        <p className="truncate text-xs text-gray-500 dark:text-gray-400">
                          Team: {proj.teamName ?? 'Unassigned'} · PM:{' '}
                          {proj.pmName ?? '—'}
                        </p>
                      </div>
                      {isArchived && <ProjectStatusBadge status={proj.status} />}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={
                          proj.isOverdue
                            ? 'rounded-md bg-rose-50 px-2 py-0.5 font-semibold text-rose-600 dark:bg-rose-500/15 dark:text-rose-400'
                            : 'text-gray-500 dark:text-gray-400'
                        }
                      >
                        Deadline: {formatShortDate(proj.deadline)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-1.5 border-t border-gray-100 pt-2.5 text-xs dark:border-[#242934]">
                      <Link
                        to={`/projects/${proj.id}`}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#111317] px-2.5 py-1 text-xs font-semibold text-white dark:bg-amber-500 dark:text-[#111317]"
                      >
                        <span>Details</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                      {!isArchived && canUpdate && (
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(proj)}
                          title="Edit project"
                          aria-label="Edit project"
                          className="rounded-lg p-1.5 text-gray-500 transition hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-white/10 dark:hover:text-gray-100"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                      )}
                      {!isArchived && canArchive && (
                        <button
                          type="button"
                          onClick={() => {
                            setArchiveError(null);
                            setArchiveTarget(proj);
                          }}
                          title="Archive project"
                          aria-label="Archive project"
                          className="rounded-lg p-1.5 text-amber-600 transition hover:bg-amber-50 hover:text-amber-700 dark:text-amber-400 dark:hover:bg-amber-500/15"
                        >
                          <Archive className="h-4 w-4" />
                        </button>
                      )}
                      {isArchived && canArchive && (
                        <button
                          type="button"
                          onClick={() => {
                            setRestoreError(null);
                            setRestoreTarget(proj);
                          }}
                          title="Restore project"
                          aria-label="Restore project"
                          className="rounded-lg p-1.5 text-emerald-600 transition hover:bg-emerald-50 hover:text-emerald-700 dark:text-emerald-400 dark:hover:bg-emerald-500/15"
                        >
                          <RotateCcw className="h-4 w-4" />
                        </button>
                      )}
                      {!isArchived && canDelete && (
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteError(null);
                            setDeleteTarget(proj);
                          }}
                          title="Delete project permanently"
                          aria-label="Delete project permanently"
                          className="rounded-lg p-1.5 text-rose-600 transition hover:bg-rose-50 hover:text-rose-700 dark:text-rose-400 dark:hover:bg-rose-500/15"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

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
                    className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 font-medium text-gray-700 disabled:opacity-40 dark:border-[#242934] dark:bg-[#1A1E26] dark:text-gray-200"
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
                    className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 font-medium text-gray-700 disabled:opacity-40 dark:border-[#242934] dark:bg-[#1A1E26] dark:text-gray-200"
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

      <ProjectFormModal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        onSaved={(_proj, msg) => {
          setSuccessMessage(msg);
          void loadData();
        }}
        mode={formMode}
        initialProject={editingProject}
        canAssignTeam={canAssignTeam}
      />

      <ConfirmDialog
        isOpen={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        onConfirm={() => void handleArchiveConfirm()}
        title="Archive Completed Project"
        message={
          archiveTarget
            ? `Archive "${archiveTarget.name}"? This marks the project as completed/archived in read-only mode, preserves its historical team snapshot, resources, and milestones, and releases its team for new projects or dissolution.`
            : ''
        }
        confirmLabel="Archive Project"
        isLoading={archiving}
        error={archiveError}
      />

      <ConfirmDialog
        isOpen={Boolean(restoreTarget)}
        onClose={() => setRestoreTarget(null)}
        onConfirm={() => void handleRestoreConfirm()}
        title="Restore Archived Project"
        message={
          restoreTarget
            ? `Restore "${restoreTarget.name}" back to Active? If the project still references a team, that team must be Active and unoccupied.`
            : ''
        }
        confirmLabel="Restore Project"
        isLoading={restoring}
        error={restoreError}
      />

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleDeleteConfirm()}
        title="Delete Project"
        message={
          deleteTarget
            ? `Permanently delete project "${deleteTarget.name}"? This removes the project, its resources, and its milestones, and frees any assigned team.`
            : ''
        }
        confirmLabel="Delete Project"
        isLoading={deleting}
        error={deleteError}
      />
    </div>
  );
};
