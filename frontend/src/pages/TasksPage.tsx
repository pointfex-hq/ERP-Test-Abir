import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FolderKanban,
  KeyRound,
  LayoutGrid,
  List,
  ListChecks,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  extractApiErrorMessage,
  isConflictError,
  tasksApi,
  teamsApi,
} from '../api/client';
import {
  EligibleTaskProject,
  PERMISSIONS,
  TaskDelegationGrant,
  TaskManagementOverview,
  TaskOverviewStats,
  TaskPriority,
  TaskStatus,
  TaskSummary,
  TaskUserRef,
  TeamSummary,
} from '../types';
import { hasAnyPermission, hasPermission } from '../utils/permissions';
import { Avatar } from '../components/Avatar';
import { ConfirmDialog } from '../components/ConfirmDialog';
import {
  formatTaskDeadline,
  TaskPriorityBadge,
  TaskStatusBadge,
} from '../components/tasks/TaskBadges';
import { TaskFormModal } from '../components/tasks/TaskFormModal';
import {
  GrantDelegationModal,
  ReassignTaskModal,
  ReviewTaskModal,
  SubmitReviewModal,
} from '../components/tasks/TaskActionModals';
import { TaskDetailsModal } from '../components/tasks/TaskDetailsModal';
import { TaskKanbanBoard } from '../components/tasks/TaskKanbanBoard';

type ActiveTab = 'my-tasks' | 'management';
type ViewLayout = 'kanban' | 'list';
type CLevelQuickFilter = 'ALL' | 'ASSIGNED_BY_ME' | 'ASSIGNED_TO_ME';

const LAYOUT_STORAGE_KEY = 'pointfex_tasks_layout';

const EMPTY_STATS: TaskOverviewStats = {
  totalTasks: 0,
  todoTasks: 0,
  inProgressTasks: 0,
  inReviewTasks: 0,
  completedTasks: 0,
  blockedTasks: 0,
  cancelledTasks: 0,
  overdueTasks: 0,
};

function getInitialLayout(): ViewLayout {
  try {
    const saved = localStorage.getItem(LAYOUT_STORAGE_KEY);
    if (saved === 'list' || saved === 'kanban') return saved;
  } catch {
    // ignore storage access issues
  }
  return 'kanban';
}

export const TasksPage: React.FC = () => {
  const { user } = useAuth();

  const canViewTasks = hasPermission(user, PERMISSIONS.TASKS_VIEW);
  const canAccessManagement = hasAnyPermission(user, [
    PERMISSIONS.TASKS_VIEW_ALL,
    PERMISSIONS.TASKS_CREATE,
    PERMISSIONS.TASKS_ASSIGN_TO_PM,
    PERMISSIONS.TASKS_ASSIGN_TO_MEMBER,
    PERMISSIONS.TASKS_ASSIGN_GENERAL,
    PERMISSIONS.TASKS_REVIEW_GENERAL,
    PERMISSIONS.TASKS_DELEGATE,
    PERMISSIONS.TASKS_MANAGE_TEAM_TASKS,
  ]);
  const canManageDelegations = hasAnyPermission(user, [
    PERMISSIONS.TASKS_DELEGATE,
    PERMISSIONS.TASKS_MANAGE_TEAM_TASKS,
    PERMISSIONS.TASKS_VIEW_ALL,
    PERMISSIONS.PERMISSIONS_MANAGE_INDIVIDUAL_ASSIGNMENTS,
  ]);
  const canAllowGeneralTasks =
    Boolean(user?.isProtected) ||
    hasPermission(user, PERMISSIONS.TASKS_ASSIGN_GENERAL);

  const [activeTab, setActiveTab] = useState<ActiveTab>('my-tasks');
  const [layout, setLayout] = useState<ViewLayout>(getInitialLayout);

  // Shared task data state
  const [tasks, setTasks] = useState<TaskSummary[]>([]);
  const [stats, setStats] = useState<TaskOverviewStats>(EMPTY_STATS);
  const [overview, setOverview] = useState<TaskManagementOverview | null>(null);
  const [delegations, setDelegations] = useState<TaskDelegationGrant[]>([]);
  const [projects, setProjects] = useState<EligibleTaskProject[]>([]);
  const [assigneesPool, setAssigneesPool] = useState<TaskUserRef[]>([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, limit: 15, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Filters (preserved across Kanban <-> List switches)
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<TaskStatus | ''>('');
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | ''>('');
  const [projectFilter, setProjectFilter] = useState<string>(''); // '' | 'GENERAL' | '<projectId>'
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'createdAt' | 'deadline' | 'priority'>(
    'createdAt',
  );
  const [page, setPage] = useState(1);

  // PM Member Selection & C-Level Controls
  const [teams, setTeams] = useState<TeamSummary[]>([]);
  const [selectedTeamId, setSelectedTeamId] = useState<number | null>(null);
  const [selectedTeamMembers, setSelectedTeamMembers] = useState<TaskUserRef[]>(
    [],
  );
  const [selectedMemberId, setSelectedMemberId] = useState<number | null>(null);
  const [cLevelQuick, setCLevelQuick] = useState<CLevelQuickFilter>('ALL');

  // Shared Details Modal & Sub-Modals
  const [detailTaskId, setDetailTaskId] = useState<number | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<'create' | 'edit'>('create');
  const [editingTask, setEditingTask] = useState<TaskSummary | null>(null);
  const [reassignTarget, setReassignTarget] = useState<TaskSummary | null>(null);
  const [submitReviewTarget, setSubmitReviewTarget] =
    useState<TaskSummary | null>(null);
  const [reviewTarget, setReviewTarget] = useState<TaskSummary | null>(null);
  const [delegationModalOpen, setDelegationModalOpen] = useState(false);
  const [showDelegationsPanel, setShowDelegationsPanel] = useState(false);

  // Delete Confirm
  const [deleteTarget, setDeleteTarget] = useState<TaskSummary | null>(null);
  const [deleteForceMode, setDeleteForceMode] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleLayoutChange = (nextLayout: ViewLayout) => {
    setLayout(nextLayout);
    setPage(1);
    try {
      localStorage.setItem(LAYOUT_STORAGE_KEY, nextLayout);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (!canAccessManagement && activeTab === 'management') {
      setActiveTab('my-tasks');
    }
  }, [canAccessManagement, activeTab]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (!successMessage) return;
    const timer = setTimeout(() => setSuccessMessage(null), 4500);
    return () => clearTimeout(timer);
  }, [successMessage]);

  // Load reference filter lists once when management tab is accessed
  useEffect(() => {
    if (activeTab !== 'management' || !canAccessManagement) return;
    tasksApi.getAssignableProjects().then(setProjects).catch(() => {});
    tasksApi.getEligibleAssignees(null).then(setAssigneesPool).catch(() => {});
    teamsApi
      .list({ status: 'ACTIVE', limit: 50 })
      .then((res) => setTeams(res.data))
      .catch(() => {});
  }, [activeTab, canAccessManagement]);

  // Cascading C-level team members loader when a team is selected
  useEffect(() => {
    if (!selectedTeamId) {
      setSelectedTeamMembers([]);
      return;
    }
    let cancelled = false;
    teamsApi
      .getById(selectedTeamId)
      .then((detail) => {
        if (cancelled) return;
        const map = new Map<number, TaskUserRef>();
        if (detail.pm) {
          map.set(detail.pm.id, {
            id: detail.pm.id,
            fullName: detail.pm.fullName,
            email: detail.pm.email,
            profilePicture: detail.pm.profilePicture,
            roleName: detail.pm.role.name,
          });
        }
        for (const m of detail.members) {
          if (!map.has(m.user.id)) {
            map.set(m.user.id, {
              id: m.user.id,
              fullName: m.user.fullName,
              email: m.user.email,
              profilePicture: m.user.profilePicture,
              roleName: m.user.role.name,
            });
          }
        }
        setSelectedTeamMembers(Array.from(map.values()));
      })
      .catch(() => {
        if (!cancelled) setSelectedTeamMembers([]);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedTeamId]);

  const isCompanyScope = overview?.scope === 'COMPANY';
  const isPmOrDelegatedScope =
    activeTab === 'management' &&
    overview !== null &&
    overview.scope !== 'COMPANY';

  const loadData = useCallback(async () => {
    if (!canViewTasks && !canAccessManagement) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const parsedProjectId =
        projectFilter && projectFilter !== 'GENERAL'
          ? Number(projectFilter)
          : undefined;

      const effectiveAssignedToId =
        activeTab === 'management'
          ? isCompanyScope && cLevelQuick === 'ASSIGNED_TO_ME' && user
            ? user.id
            : selectedMemberId ?? undefined
          : undefined;

      const query = {
        search: debouncedSearch || undefined,
        status: statusFilter || undefined,
        priority: priorityFilter || undefined,
        generalOnly: projectFilter === 'GENERAL' ? true : undefined,
        projectId: parsedProjectId,
        teamId:
          activeTab === 'management' && isCompanyScope && selectedTeamId
            ? selectedTeamId
            : undefined,
        overdue: overdueOnly ? true : undefined,
        assignedToId: effectiveAssignedToId,
        assignedByMe:
          activeTab === 'management' &&
          isCompanyScope &&
          cLevelQuick === 'ASSIGNED_BY_ME'
            ? true
            : undefined,
        sortBy,
        sortOrder: sortBy === 'deadline' ? ('asc' as const) : ('desc' as const),
        page: layout === 'kanban' ? 1 : page,
        limit: layout === 'kanban' ? 200 : 15,
      };

      if (activeTab === 'management' && canAccessManagement) {
        const [res, ov] = await Promise.all([
          tasksApi.listManagedTasks(query),
          tasksApi.getOverview(),
        ]);
        setTasks(res.data);
        setMeta(res.meta);
        setStats(res.stats);
        setOverview(ov);

        if (canManageDelegations) {
          tasksApi.listDelegations().then(setDelegations).catch(() => {});
        }
      } else {
        const res = await tasksApi.listMyTasks(query);
        setTasks(res.data);
        setMeta(res.meta);
        setStats(res.stats);
        setOverview(null);
      }
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [
    canViewTasks,
    canAccessManagement,
    canManageDelegations,
    activeTab,
    layout,
    debouncedSearch,
    statusFilter,
    priorityFilter,
    projectFilter,
    overdueOnly,
    selectedTeamId,
    selectedMemberId,
    cLevelQuick,
    isCompanyScope,
    user,
    sortBy,
    page,
  ]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Extract distinct projects present in My Tasks for the My Tasks project filter
  const myTasksProjectOptions = useMemo(() => {
    const map = new Map<number, string>();
    for (const t of tasks) {
      if (t.project) map.set(t.project.id, t.project.name);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [tasks]);

  const handleKanbanDrop = async (
    task: TaskSummary,
    targetStatus: TaskStatus,
  ) => {
    setError(null);
    try {
      if (task.status === 'IN_PROGRESS' && targetStatus === 'IN_REVIEW') {
        await tasksApi.submitReview(task.id);
        setSuccessMessage(`Submitted ${task.taskNumber} for review.`);
      } else {
        await tasksApi.changeStatus(task.id, targetStatus);
        setSuccessMessage(
          `Moved ${task.taskNumber} to ${targetStatus.replace('_', ' ')}.`,
        );
      }
      await loadData();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    }
  };

  const handleQuickStartTask = async (task: TaskSummary) => {
    setError(null);
    try {
      await tasksApi.changeStatus(task.id, 'IN_PROGRESS');
      setSuccessMessage(`Started work on ${task.taskNumber}.`);
      await loadData();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    }
  };

  const handleConfirmDelete = async (force = false) => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await tasksApi.remove(deleteTarget.id, force);
      setSuccessMessage(`Task ${deleteTarget.taskNumber} permanently deleted.`);
      setDeleteTarget(null);
      setDeleteForceMode(false);
      await loadData();
    } catch (err) {
      if (!force && isConflictError(err)) {
        setDeleteForceMode(true);
      }
      setDeleteError(extractApiErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const handleRevokeDelegation = async (grant: TaskDelegationGrant) => {
    try {
      await tasksApi.revokeDelegation(grant.id);
      setSuccessMessage(
        `Revoked ${grant.permissionSlug} from ${grant.user.fullName}.`,
      );
      await loadData();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    }
  };

  if (!canViewTasks && !canAccessManagement) {
    return (
      <div className="rounded-2xl border border-gray-200 bg-white p-10 text-center shadow-sm dark:border-[#242934] dark:bg-[#13161C]">
        <ShieldAlert className="mx-auto h-10 w-10 text-rose-500" />
        <h2 className="mt-3 text-base font-semibold text-gray-900 dark:text-gray-100">
          Access Restricted
        </h2>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          You do not have permission to view Task Management.
        </p>
      </div>
    );
  }

  const renderTaskRowDesktop = (task: TaskSummary) => {
    const person = activeTab === 'my-tasks' ? task.assignedBy : task.assignedTo;
    const caps = task.capabilities;

    return (
      <tr
        key={task.id}
        className="transition-colors hover:bg-gray-50/80 dark:hover:bg-white/[0.02]"
      >
        <td className="px-4 py-3 align-middle">
          <div className="flex items-center gap-2">
            <span className="shrink-0 rounded bg-gray-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-gray-600 dark:bg-[#1A1E26] dark:text-gray-300">
              {task.taskNumber}
            </span>
            <button
              type="button"
              onClick={() => setDetailTaskId(task.id)}
              className="truncate text-left font-semibold text-gray-900 hover:text-amber-600 dark:text-gray-100 dark:hover:text-amber-400"
            >
              {task.title}
            </button>
          </div>
          {task.description && (
            <p className="mt-0.5 truncate text-xs text-gray-500 dark:text-gray-400">
              {task.description}
            </p>
          )}
        </td>

        <td className="px-3 py-3 align-middle text-xs">
          {task.project ? (
            <Link
              to={`/projects/${task.project.id}`}
              className="inline-flex max-w-full items-center gap-1 truncate font-medium text-sky-700 hover:underline dark:text-sky-300"
            >
              <FolderKanban className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{task.project.name}</span>
            </Link>
          ) : (
            <span className="inline-flex items-center rounded-md bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-600 dark:bg-[#1A1E26] dark:text-gray-300">
              General / Company Task
            </span>
          )}
        </td>

        <td className="px-3 py-3 align-middle">
          {person ? (
            <div className="flex min-w-0 items-center gap-2">
              <Avatar
                name={person.fullName}
                src={person.profilePicture}
                size="sm"
              />
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-gray-900 dark:text-gray-100">
                  {person.fullName}
                </p>
                <p className="truncate text-[10px] text-gray-500 dark:text-gray-400">
                  {person.roleName}
                </p>
              </div>
            </div>
          ) : (
            <span className="text-xs text-gray-400">—</span>
          )}
        </td>

        <td className="px-3 py-3 align-middle">
          <TaskPriorityBadge priority={task.priority} />
        </td>

        <td className="px-3 py-3 align-middle">
          <TaskStatusBadge status={task.status} />
        </td>

        <td className="px-3 py-3 align-middle text-xs">
          <span
            className={
              task.isOverdue
                ? 'inline-flex items-center gap-1 rounded-md bg-rose-50 px-2 py-0.5 font-semibold text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
                : 'font-medium text-gray-600 dark:text-gray-300'
            }
          >
            {formatTaskDeadline(task.deadline)}
          </span>
        </td>

        <td className="px-4 py-3 align-middle text-right">
          <div className="inline-flex flex-nowrap items-center justify-end gap-1 whitespace-nowrap">
            {activeTab === 'my-tasks' &&
              task.status === 'TODO' &&
              caps?.canChangeStatus && (
                <button
                  type="button"
                  onClick={() => void handleQuickStartTask(task)}
                  title="Move to In Progress"
                  aria-label="Move to In Progress"
                  className="rounded-lg p-1.5 text-sky-600 transition hover:bg-sky-50 dark:text-sky-400 dark:hover:bg-sky-500/15"
                >
                  <Activity className="h-4 w-4" />
                </button>
              )}

            {activeTab === 'my-tasks' && caps?.canSubmitReview && (
              <button
                type="button"
                onClick={() => setSubmitReviewTarget(task)}
                title="Submit for review"
                aria-label="Submit for review"
                className="rounded-lg p-1.5 text-amber-600 transition hover:bg-amber-50 dark:text-amber-400 dark:hover:bg-amber-500/15"
              >
                <Send className="h-4 w-4" />
              </button>
            )}

            {activeTab === 'management' && caps?.canReview && (
              <button
                type="button"
                onClick={() => setReviewTarget(task)}
                title="Review submitted work"
                aria-label="Review submitted work"
                className="rounded-lg p-1.5 text-emerald-600 transition hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-500/15"
              >
                <CheckCircle2 className="h-4 w-4" />
              </button>
            )}

            {activeTab === 'management' && caps?.canReassign && (
              <button
                type="button"
                onClick={() => setReassignTarget(task)}
                title="Reassign / Delegate task"
                aria-label="Reassign / Delegate task"
                className="rounded-lg p-1.5 text-sky-600 transition hover:bg-sky-50 dark:text-sky-400 dark:hover:bg-sky-500/15"
              >
                <UserPlus className="h-4 w-4" />
              </button>
            )}

            {activeTab === 'management' && caps?.canEdit && (
              <button
                type="button"
                onClick={() => {
                  setFormMode('edit');
                  setEditingTask(task);
                  setFormOpen(true);
                }}
                title="Edit task"
                aria-label="Edit task"
                className="rounded-lg p-1.5 text-gray-500 transition hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-white/10 dark:hover:text-gray-100"
              >
                <Pencil className="h-4 w-4" />
              </button>
            )}

            {activeTab === 'management' && caps?.canDelete && (
              <button
                type="button"
                onClick={() => {
                  setDeleteForceMode(false);
                  setDeleteError(null);
                  setDeleteTarget(task);
                }}
                title="Delete task permanently"
                aria-label="Delete task permanently"
                className="rounded-lg p-1.5 text-rose-600 transition hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/15"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setDetailTaskId(task.id)}
              className="inline-flex items-center gap-1 rounded-lg bg-[#111317] px-2.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-gray-800 dark:bg-amber-500 dark:text-[#111317] dark:hover:bg-amber-400"
            >
              <span>Details</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </td>
      </tr>
    );
  };

  return (
    <div className="space-y-4">
      {/* Header Row: Title on Left; Action Buttons -> [My Tasks | Task Management] -> [Kanban | List] on Right */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-gray-900 dark:text-gray-100">
            Task Management
          </h2>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            title="Refresh tasks"
            className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-medium text-gray-700 transition hover:bg-gray-50 disabled:opacity-50 dark:border-[#242934] dark:bg-[#13161C] dark:text-gray-200 dark:hover:bg-[#1A1E26]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          {activeTab === 'management' && canManageDelegations && (
            <button
              type="button"
              onClick={() => setDelegationModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 transition hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300"
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Delegate</span>
            </button>
          )}

          {activeTab === 'management' && canAccessManagement && (
            <button
              type="button"
              onClick={() => {
                setFormMode('create');
                setEditingTask(null);
                setFormOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#111317] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-gray-800 dark:bg-amber-500 dark:text-[#111317] dark:hover:bg-amber-400"
            >
              <Plus className="h-4 w-4" />
              <span>Create Task</span>
            </button>
          )}

          {/* Internal Page Tabs (2nd from right) */}
          <div className="inline-flex rounded-xl border border-gray-200/80 bg-white p-1 shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
            <button
              type="button"
              onClick={() => {
                setActiveTab('my-tasks');
                setPage(1);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                activeTab === 'my-tasks'
                  ? 'bg-[#111317] text-white shadow-xs dark:bg-amber-500 dark:text-[#111317]'
                  : 'text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white'
              }`}
            >
              <UserCheck className="h-3.5 w-3.5" />
              <span>My Tasks</span>
            </button>

            {canAccessManagement && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('management');
                  setPage(1);
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  activeTab === 'management'
                    ? 'bg-[#111317] text-white shadow-xs dark:bg-amber-500 dark:text-[#111317]'
                    : 'text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white'
                }`}
              >
                <ListChecks className="h-3.5 w-3.5" />
                <span>Task Management</span>
              </button>
            )}
          </div>

          {/* Kanban / List Toggle (rightmost) */}
          <div
            className="inline-flex rounded-xl border border-gray-200/80 bg-white p-1 shadow-xs dark:border-[#242934] dark:bg-[#13161C]"
            role="group"
            aria-label="Task view layout"
          >
            <button
              type="button"
              onClick={() => handleLayoutChange('kanban')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                layout === 'kanban'
                  ? 'bg-[#111317] text-white shadow-xs dark:bg-amber-500 dark:text-[#111317]'
                  : 'text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>Kanban</span>
            </button>
            <button
              type="button"
              onClick={() => handleLayoutChange('list')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                layout === 'list'
                  ? 'bg-[#111317] text-white shadow-xs dark:bg-amber-500 dark:text-[#111317]'
                  : 'text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              <span>List</span>
            </button>
          </div>
        </div>
      </div>

      {/* Compact Overview Summary Strip (keeps the board/list front and center) */}
      <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">
        <div className="flex items-center justify-between rounded-xl border border-gray-200/80 bg-white px-3 py-2 shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
          <span className="text-[11px] font-medium text-gray-500 dark:text-gray-400">
            Total
          </span>
          <span className="text-sm font-bold text-gray-900 dark:text-gray-100">
            {stats.totalTasks}
          </span>
        </div>
        <div className="flex items-center justify-between rounded-xl border border-gray-200/80 bg-white px-3 py-2 shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
          <span className="text-[11px] font-medium text-gray-500 dark:text-gray-400">
            To Do
          </span>
          <span className="text-sm font-bold text-slate-700 dark:text-slate-300">
            {stats.todoTasks}
          </span>
        </div>
        <div className="flex items-center justify-between rounded-xl border border-gray-200/80 bg-white px-3 py-2 shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
          <span className="text-[11px] font-medium text-gray-500 dark:text-gray-400">
            In Progress
          </span>
          <span className="text-sm font-bold text-sky-600 dark:text-sky-400">
            {stats.inProgressTasks}
          </span>
        </div>
        <div className="flex items-center justify-between rounded-xl border border-gray-200/80 bg-white px-3 py-2 shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
          <span className="text-[11px] font-medium text-gray-500 dark:text-gray-400">
            In Review
          </span>
          <span className="text-sm font-bold text-amber-600 dark:text-amber-400">
            {stats.inReviewTasks}
          </span>
        </div>
        <div className="flex items-center justify-between rounded-xl border border-gray-200/80 bg-white px-3 py-2 shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
          <span className="text-[11px] font-medium text-gray-500 dark:text-gray-400">
            Completed
          </span>
          <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
            {stats.completedTasks}
          </span>
        </div>
        <div className="flex items-center justify-between rounded-xl border border-gray-200/80 bg-white px-3 py-2 shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
          <span className="text-[11px] font-medium text-gray-500 dark:text-gray-400">
            Overdue
          </span>
          <span className="text-sm font-bold text-rose-600 dark:text-rose-400">
            {stats.overdueTasks}
          </span>
        </div>
      </div>

      {/* PM / Delegated View: Project & Member Hybrid Selection Cards */}
      {isPmOrDelegatedScope && overview && (
        <div className="space-y-3 rounded-2xl border border-gray-200/80 bg-white p-3 shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
          {/* Projects Strip */}
          {overview.projectsSummary && overview.projectsSummary.length > 0 && (
            <div>
              <div className="mb-2 flex items-center justify-between px-1">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-700 dark:text-gray-200">
                  <FolderKanban className="h-3.5 w-3.5 text-amber-500" />
                  Projects
                </span>
                {delegations.filter((g) => !g.isExpired).length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowDelegationsPanel((p) => !p)}
                    className="text-xs font-medium text-amber-600 hover:underline dark:text-amber-400"
                  >
                    {showDelegationsPanel
                      ? 'Hide delegations'
                      : `${delegations.filter((g) => !g.isExpired).length} active delegation(s)`}
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => {
                    setProjectFilter('');
                    setPage(1);
                  }}
                  className={`flex shrink-0 items-center gap-2 rounded-xl border px-3 py-2 text-left transition ${
                    projectFilter === ''
                      ? 'border-amber-500 bg-amber-50/80 dark:border-amber-500/60 dark:bg-amber-500/15'
                      : 'border-gray-200/80 bg-gray-50/60 hover:border-gray-300 dark:border-[#242934] dark:bg-[#0D0F14] dark:hover:border-gray-600'
                  }`}
                >
                  <div>
                    <p className="text-xs font-semibold text-gray-900 dark:text-gray-100">
                      All Projects
                    </p>
                    <p className="text-[11px] text-gray-500 dark:text-gray-400">
                      {overview.stats.totalTasks} tasks
                    </p>
                  </div>
                </button>

                {overview.projectsSummary.map((proj) => {
                  const selected = projectFilter === String(proj.id);
                  return (
                    <button
                      key={proj.id}
                      type="button"
                      onClick={() => {
                        setProjectFilter(selected ? '' : String(proj.id));
                        setPage(1);
                      }}
                      className={`flex shrink-0 items-center gap-2 rounded-xl border px-3 py-2 text-left transition ${
                        selected
                          ? 'border-amber-500 bg-amber-50/80 dark:border-amber-500/60 dark:bg-amber-500/15'
                          : 'border-gray-200/80 bg-gray-50/60 hover:border-gray-300 dark:border-[#242934] dark:bg-[#0D0F14] dark:hover:border-gray-600'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="max-w-[160px] truncate text-xs font-semibold text-gray-900 dark:text-gray-100">
                          {proj.name}
                        </p>
                        <p className="text-[11px] text-gray-500 dark:text-gray-400">
                          {proj.totalTasks} total
                          {proj.activeTasks > 0
                            ? ` · ${proj.activeTasks} active`
                            : ''}
                          {proj.inReviewTasks > 0
                            ? ` · ${proj.inReviewTasks} review`
                            : ''}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Team Members Strip */}
          <div>
            <div className="mb-2 flex items-center justify-between px-1">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-700 dark:text-gray-200">
                <Users className="h-3.5 w-3.5 text-amber-500" />
                Team Members
              </span>
              {!(
                overview.projectsSummary && overview.projectsSummary.length > 0
              ) &&
                delegations.filter((g) => !g.isExpired).length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowDelegationsPanel((p) => !p)}
                    className="text-xs font-medium text-amber-600 hover:underline dark:text-amber-400"
                  >
                    {showDelegationsPanel
                      ? 'Hide delegations'
                      : `${delegations.filter((g) => !g.isExpired).length} active delegation(s)`}
                  </button>
                )}
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {/* All Members Card */}
            <button
              type="button"
              onClick={() => {
                setSelectedMemberId(null);
                setPage(1);
              }}
              className={`flex shrink-0 items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition ${
                selectedMemberId === null
                  ? 'border-amber-500 bg-amber-50/80 dark:border-amber-500/60 dark:bg-amber-500/15'
                  : 'border-gray-200/80 bg-gray-50/60 hover:border-gray-300 dark:border-[#242934] dark:bg-[#0D0F14] dark:hover:border-gray-600'
              }`}
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#111317] text-xs font-bold text-white dark:bg-amber-500 dark:text-[#111317]">
                All
              </span>
              <div>
                <p className="text-xs font-semibold text-gray-900 dark:text-gray-100">
                  All Members
                </p>
                <p className="text-[11px] text-gray-500 dark:text-gray-400">
                  {overview.stats.totalTasks} tasks
                </p>
              </div>
            </button>

            {/* Individual Team Member Cards */}
            {overview.tasksByAssignee.map((entry) => {
              const selected = selectedMemberId === entry.user.id;
              return (
                <button
                  key={entry.user.id}
                  type="button"
                  onClick={() => {
                    setSelectedMemberId(selected ? null : entry.user.id);
                    setPage(1);
                  }}
                  className={`flex shrink-0 items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition ${
                    selected
                      ? 'border-amber-500 bg-amber-50/80 dark:border-amber-500/60 dark:bg-amber-500/15'
                      : 'border-gray-200/80 bg-gray-50/60 hover:border-gray-300 dark:border-[#242934] dark:bg-[#0D0F14] dark:hover:border-gray-600'
                  }`}
                >
                  <Avatar
                    name={entry.user.fullName}
                    src={entry.user.profilePicture}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <p className="max-w-[130px] truncate text-xs font-semibold text-gray-900 dark:text-gray-100">
                      {entry.user.fullName}
                    </p>
                    <p className="text-[11px] text-gray-500 dark:text-gray-400">
                      {entry.totalTasks} total
                      {entry.inProgressTasks > 0
                        ? ` · ${entry.inProgressTasks} active`
                        : ''}
                      {entry.inReviewTasks > 0
                        ? ` · ${entry.inReviewTasks} review`
                        : ''}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
          </div>
        </div>
      )}

      {/* Expandable Project-Scoped Delegation Grants */}
      {activeTab === 'management' &&
        showDelegationsPanel &&
        delegations.length > 0 && (
          <div className="rounded-2xl border border-gray-200/80 bg-white p-4 shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
            <div className="mb-2.5 flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-600 dark:text-gray-300">
                Project-Scoped Delegation Grants
              </h3>
              <button
                type="button"
                onClick={() => setShowDelegationsPanel(false)}
                className="rounded p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="divide-y divide-gray-100 dark:divide-[#242934]">
              {delegations.map((g) => (
                <div
                  key={g.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-gray-900 dark:text-gray-100">
                      {g.user.fullName}{' '}
                      <span className="font-normal text-gray-500">
                        · {g.permissionName} on{' '}
                      </span>
                      <span className="text-amber-700 dark:text-amber-400">
                        {g.projectName}
                      </span>
                    </p>
                    <p className="text-[11px] text-gray-500 dark:text-gray-400">
                      {g.reason} ·{' '}
                      {g.expiresAt
                        ? `Expires ${formatTaskDeadline(g.expiresAt)}`
                        : 'No expiration'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                        g.isExpired
                          ? 'bg-gray-100 text-gray-500 dark:bg-[#1A1E26] dark:text-gray-400'
                          : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                      }`}
                    >
                      {g.isExpired ? 'Expired' : 'Active'}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleRevokeDelegation(g)}
                      title="Revoke delegation grant"
                      className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/15"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

      {/* Feedback Banners */}
      {successMessage && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {successMessage}
          </span>
          <button
            type="button"
            onClick={() => setSuccessMessage(null)}
            className="rounded p-1 hover:bg-emerald-100 dark:hover:bg-emerald-500/20"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {error && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="rounded p-1 hover:bg-rose-100 dark:hover:bg-rose-500/20"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Compact Filters Bar (C-Level Quick Filters + Shared Filters) */}
      <div className="space-y-2.5 rounded-2xl border border-gray-200/80 bg-white p-3.5 shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
        {/* C-Level Quick Filters + Cascading Team / Member Filter */}
        {activeTab === 'management' && isCompanyScope && (
          <div className="space-y-2.5 border-b border-gray-100 pb-2.5 dark:border-[#242934]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { key: 'ALL', label: 'All Tasks' },
                    { key: 'ASSIGNED_BY_ME', label: 'Assigned by Me' },
                    { key: 'ASSIGNED_TO_ME', label: 'Assigned to Me' },
                  ] as const
                ).map((pill) => (
                  <button
                    key={pill.key}
                    type="button"
                    onClick={() => {
                      setCLevelQuick(pill.key);
                      if (pill.key === 'ASSIGNED_TO_ME') {
                        setSelectedMemberId(null);
                      }
                      setPage(1);
                    }}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                      cLevelQuick === pill.key
                        ? 'bg-[#111317] text-white dark:bg-amber-500 dark:text-[#111317]'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-[#1A1E26] dark:text-gray-300 dark:hover:bg-[#222733]'
                    }`}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                {delegations.filter((g) => !g.isExpired).length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowDelegationsPanel((p) => !p)}
                    className="text-xs font-medium text-amber-600 hover:underline dark:text-amber-400"
                  >
                    {showDelegationsPanel
                      ? 'Hide delegations'
                      : `${delegations.filter((g) => !g.isExpired).length} delegation(s)`}
                  </button>
                )}
              </div>
            </div>

            {teams.length > 0 && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="mr-1 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                    Team:
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedTeamId(null);
                      setSelectedMemberId(null);
                      setPage(1);
                    }}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                      selectedTeamId === null
                        ? 'bg-amber-500 text-[#111317]'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-[#1A1E26] dark:text-gray-300 dark:hover:bg-[#222733]'
                    }`}
                  >
                    All Teams
                  </button>
                  {teams.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        const nextId = selectedTeamId === t.id ? null : t.id;
                        setSelectedTeamId(nextId);
                        setSelectedMemberId(null);
                        if (
                          nextId &&
                          projectFilter &&
                          projectFilter !== 'GENERAL' &&
                          !projects.some(
                            (p) =>
                              p.id === Number(projectFilter) &&
                              p.teamId === nextId,
                          )
                        ) {
                          setProjectFilter('');
                        }
                        setPage(1);
                      }}
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                        selectedTeamId === t.id
                          ? 'bg-amber-500 text-[#111317]'
                          : 'bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-[#1A1E26] dark:text-gray-300 dark:hover:bg-[#222733]'
                      }`}
                    >
                      {t.name}
                    </button>
                  ))}
                </div>

                {selectedTeamId !== null && selectedTeamMembers.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pl-0.5">
                    <span className="mr-1 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                      Members:
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedMemberId(null);
                        setPage(1);
                      }}
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                        selectedMemberId === null
                          ? 'bg-[#111317] text-white dark:bg-gray-100 dark:text-[#111317]'
                          : 'bg-gray-50 text-gray-600 ring-1 ring-gray-200 hover:bg-gray-100 dark:bg-[#0D0F14] dark:text-gray-300 dark:ring-[#242934]'
                      }`}
                    >
                      All Members
                    </button>
                    {selectedTeamMembers.map((member) => (
                      <button
                        key={member.id}
                        type="button"
                        onClick={() => {
                          setSelectedMemberId(
                            selectedMemberId === member.id ? null : member.id,
                          );
                          if (cLevelQuick === 'ASSIGNED_TO_ME') {
                            setCLevelQuick('ALL');
                          }
                          setPage(1);
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                          selectedMemberId === member.id
                            ? 'bg-[#111317] text-white dark:bg-gray-100 dark:text-[#111317]'
                            : 'bg-gray-50 text-gray-700 ring-1 ring-gray-200 hover:bg-gray-100 dark:bg-[#0D0F14] dark:text-gray-300 dark:ring-[#242934]'
                        }`}
                      >
                        <Avatar
                          src={member.profilePicture}
                          name={member.fullName}
                          size="sm"
                        />
                        <span>{member.fullName}</span>
                        {member.roleName.toLowerCase().includes('manager') && (
                          <span className="rounded bg-amber-500/20 px-1 py-0.2 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                            PM
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search task ID, title, project, or person..."
              className="w-full rounded-xl border border-gray-200 bg-gray-50/60 py-1.5 pl-9 pr-3 text-xs text-gray-900 placeholder:text-gray-400 focus:border-amber-500 focus:bg-white focus:outline-none dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-100"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* C-Level Assignee Dropdown (scoped to selected team if active) */}
            {activeTab === 'management' && isCompanyScope && (
              <select
                value={selectedMemberId ?? ''}
                onChange={(e) => {
                  setSelectedMemberId(
                    e.target.value ? Number(e.target.value) : null,
                  );
                  if (e.target.value && cLevelQuick === 'ASSIGNED_TO_ME') {
                    setCLevelQuick('ALL');
                  }
                  setPage(1);
                }}
                aria-label="Filter by assignee"
                className="rounded-xl border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700 focus:border-amber-500 focus:outline-none dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-200"
              >
                <option value="">
                  {selectedTeamId ? 'All Team Members' : 'All Assignees'}
                </option>
                {(selectedTeamId && selectedTeamMembers.length > 0
                  ? selectedTeamMembers
                  : assigneesPool
                ).map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullName}
                  </option>
                ))}
              </select>
            )}

            {/* Project Filter */}
            <select
              value={projectFilter}
              onChange={(e) => {
                setProjectFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by project"
              className="rounded-xl border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700 focus:border-amber-500 focus:outline-none dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-200"
            >
              <option value="">All Projects</option>
              <option value="GENERAL">General / Company Tasks</option>
              {(activeTab === 'management'
                ? selectedTeamId && isCompanyScope
                  ? projects.filter((p) => p.teamId === selectedTeamId)
                  : projects
                : myTasksProjectOptions
              ).map((p) => (
                <option key={p.id} value={String(p.id)}>
                  {p.name}
                </option>
              ))}
            </select>

            {/* Status Filter */}
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as TaskStatus | '');
                setPage(1);
              }}
              aria-label="Filter by status"
              className="rounded-xl border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700 focus:border-amber-500 focus:outline-none dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-200"
            >
              <option value="">All Statuses</option>
              <option value="TODO">To Do</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="IN_REVIEW">In Review</option>
              <option value="COMPLETED">Completed</option>
              <option value="BLOCKED">Blocked</option>
              <option value="CANCELLED">Cancelled</option>
            </select>

            {/* Priority Filter */}
            <select
              value={priorityFilter}
              onChange={(e) => {
                setPriorityFilter(e.target.value as TaskPriority | '');
                setPage(1);
              }}
              aria-label="Filter by priority"
              className="rounded-xl border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700 focus:border-amber-500 focus:outline-none dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-200"
            >
              <option value="">All Priorities</option>
              <option value="URGENT">Urgent</option>
              <option value="HIGH">High</option>
              <option value="MEDIUM">Medium</option>
              <option value="LOW">Low</option>
            </select>

            {/* Deadline Filter */}
            <select
              value={overdueOnly ? 'OVERDUE' : sortBy}
              onChange={(e) => {
                if (e.target.value === 'OVERDUE') {
                  setOverdueOnly(true);
                } else {
                  setOverdueOnly(false);
                  setSortBy(
                    e.target.value as 'createdAt' | 'deadline' | 'priority',
                  );
                }
                setPage(1);
              }}
              aria-label="Deadline and sort filter"
              className="rounded-xl border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700 focus:border-amber-500 focus:outline-none dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-200"
            >
              <option value="createdAt">Newest First</option>
              <option value="deadline">Earliest Deadline</option>
              <option value="OVERDUE">Overdue Deadlines</option>
              <option value="priority">Priority Order</option>
            </select>
          </div>
        </div>
      </div>

      {/* Main Content Area: Kanban Board OR List Table */}
      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-gray-200/80 bg-white py-20 shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-gray-200 border-t-amber-500 dark:border-[#242934]" />
        </div>
      ) : layout === 'kanban' ? (
        <div className="space-y-2.5">
          {statusFilter === 'CANCELLED' ? (
            <div className="rounded-2xl border border-gray-200/80 bg-white p-4 dark:border-[#242934] dark:bg-[#13161C]">
              <p className="mb-3 text-xs font-semibold text-gray-500">
                Showing Cancelled Tasks ({tasks.length})
              </p>
              {tasks.length === 0 ? (
                <p className="py-6 text-center text-xs text-gray-400">
                  No cancelled tasks match your filters.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {tasks.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setDetailTaskId(t.id)}
                      className="rounded-xl border border-gray-200 bg-gray-50/60 p-3 text-left transition hover:border-amber-400 dark:border-[#242934] dark:bg-[#0D0F14]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[10px] font-semibold text-gray-500">
                          {t.taskNumber}
                        </span>
                        <TaskStatusBadge status={t.status} />
                      </div>
                      <p className="mt-1.5 truncate text-xs font-semibold text-gray-900 dark:text-gray-100">
                        {t.title}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <>
              <TaskKanbanBoard
                tasks={tasks}
                showAssigneeOnCard={
                  activeTab === 'management' && selectedMemberId === null
                }
                onCardClick={(id) => setDetailTaskId(id)}
                onStatusDrop={handleKanbanDrop}
              />
              {stats.cancelledTasks > 0 && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setStatusFilter('CANCELLED')}
                    className="text-xs font-medium text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200"
                  >
                    View {stats.cancelledTasks} cancelled task(s) →
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      ) : (
        /* List / Table View */
        <div className="overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
          {tasks.length === 0 ? (
            <div className="px-6 py-14 text-center">
              <ListChecks className="mx-auto h-10 w-10 text-gray-300 dark:text-gray-600" />
              <h3 className="mt-3 text-sm font-semibold text-gray-900 dark:text-gray-100">
                No tasks found
              </h3>
              <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                {activeTab === 'my-tasks'
                  ? 'No assigned tasks match your current filters.'
                  : 'No managed tasks match your current filters.'}
              </p>
            </div>
          ) : (
            <>
              <div className="hidden overflow-x-auto lg:block">
                <table className="w-full divide-y divide-gray-100 text-left dark:divide-[#242934]">
                  <thead className="bg-gray-50/80 dark:bg-[#0D0F14]/70">
                    <tr className="text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                      <th className="w-[24%] px-4 py-3">Task</th>
                      <th className="w-[14%] px-3 py-3">Project</th>
                      <th className="w-[14%] px-3 py-3">
                        {activeTab === 'my-tasks'
                          ? 'Assigned By'
                          : 'Assignee'}
                      </th>
                      <th className="w-[9%] px-3 py-3">Priority</th>
                      <th className="w-[11%] px-3 py-3">Status</th>
                      <th className="w-[10%] px-3 py-3">Deadline</th>
                      <th className="w-[18%] px-4 py-3 text-right">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 text-sm dark:divide-[#242934]">
                    {tasks.map(renderTaskRowDesktop)}
                  </tbody>
                </table>
              </div>

              {/* Mobile Card List */}
              <div className="divide-y divide-gray-100 dark:divide-[#242934] lg:hidden">
                {tasks.map((task) => {
                  const caps = task.capabilities;
                  return (
                    <div key={task.id} className="space-y-2.5 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="font-mono text-[10px] font-semibold text-gray-500">
                            {task.taskNumber}
                          </span>
                          <button
                            type="button"
                            onClick={() => setDetailTaskId(task.id)}
                            className="block w-full truncate text-left text-sm font-semibold text-gray-900 dark:text-gray-100"
                          >
                            {task.title}
                          </button>
                        </div>
                        <TaskStatusBadge status={task.status} />
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
                        <TaskPriorityBadge priority={task.priority} />
                        <span>
                          {task.project
                            ? task.project.name
                            : 'General / Company Task'}
                        </span>
                        <span>· Due: {formatTaskDeadline(task.deadline)}</span>
                      </div>

                      <div className="flex items-center justify-between border-t border-gray-100 pt-2.5 dark:border-[#242934]">
                        <span className="text-xs text-gray-500">
                          {activeTab === 'my-tasks'
                            ? `From: ${task.assignedBy?.fullName ?? '—'}`
                            : `To: ${task.assignedTo.fullName}`}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {activeTab === 'management' && caps?.canReassign && (
                            <button
                              type="button"
                              onClick={() => setReassignTarget(task)}
                              title="Reassign"
                              className="rounded-lg p-1.5 text-sky-600 dark:text-sky-400"
                            >
                              <UserPlus className="h-4 w-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setDetailTaskId(task.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#111317] px-2.5 py-1 text-xs font-semibold text-white dark:bg-amber-500 dark:text-[#111317]"
                          >
                            <span>Details</span>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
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
      )}

      {/* Shared Task Details Modal (consistent across Kanban & List) */}
      <TaskDetailsModal
        taskId={detailTaskId}
        onClose={() => setDetailTaskId(null)}
        onTaskChanged={(msg) => {
          if (msg) setSuccessMessage(msg);
          void loadData();
        }}
      />

      {/* Create / Edit Modal */}
      <TaskFormModal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        onSaved={(_saved, msg) => {
          setSuccessMessage(msg);
          void loadData();
        }}
        mode={formMode}
        initialTask={editingTask}
        allowGeneralTasks={canAllowGeneralTasks}
      />

      {/* Quick List Action Modals */}
      <ReassignTaskModal
        task={reassignTarget}
        onClose={() => setReassignTarget(null)}
        onReassigned={(updated) => {
          setSuccessMessage(
            `Task ${updated.taskNumber} reassigned to ${updated.assignedTo.fullName}.`,
          );
          void loadData();
        }}
      />

      <SubmitReviewModal
        task={submitReviewTarget}
        onClose={() => setSubmitReviewTarget(null)}
        onSubmitted={(updated) => {
          setSuccessMessage(
            `Task ${updated.taskNumber} submitted for review.`,
          );
          void loadData();
        }}
      />

      <ReviewTaskModal
        task={reviewTarget}
        onClose={() => setReviewTarget(null)}
        onReviewed={(updated) => {
          setSuccessMessage(
            updated.status === 'COMPLETED'
              ? `Task ${updated.taskNumber} approved and completed.`
              : `Task ${updated.taskNumber} returned for changes.`,
          );
          void loadData();
        }}
      />

      <GrantDelegationModal
        isOpen={delegationModalOpen}
        onClose={() => setDelegationModalOpen(false)}
        onGranted={(grant) => {
          setSuccessMessage(
            `Granted ${grant.permissionSlug} on "${grant.projectName}" to ${grant.user.fullName}.`,
          );
          setShowDelegationsPanel(true);
          void loadData();
        }}
      />

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => {
          setDeleteTarget(null);
          setDeleteForceMode(false);
          setDeleteError(null);
        }}
        onConfirm={() => void handleConfirmDelete(false)}
        onForceConfirm={() => void handleConfirmDelete(true)}
        forceMode={deleteForceMode}
        forceConfirmText={deleteTarget?.taskNumber ?? ''}
        title="Delete Task Permanently"
        message={
          deleteTarget
            ? `Permanently delete ${deleteTarget.taskNumber} ("${deleteTarget.title}")?`
            : ''
        }
        confirmLabel="Delete Permanently"
        isLoading={deleting}
        error={deleteError}
      />
    </div>
  );
};
