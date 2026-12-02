import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  Calendar,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  Flag,
  GitBranch,
  History,
  Link2,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Users,
  UsersRound,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  extractApiErrorMessage,
  isConflictError,
  projectsApi,
} from '../api/client';
import {
  AssignableTeam,
  AuditLogDetail,
  PERMISSIONS,
  ProjectDetail,
  ProjectMilestone,
  ProjectMilestoneStatus,
  ProjectResource,
  ProjectResourceType,
} from '../types';
import { hasAnyPermission, hasPermission } from '../utils/permissions';
import { Avatar } from '../components/Avatar';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import {
  formatShortDate,
  MILESTONE_STATUS_LABELS,
  MilestoneStatusBadge,
  PROJECT_RESOURCE_META,
  ProjectStatusBadge,
} from '../components/projects/ProjectBadges';
import { ProjectFormModal } from '../components/projects/ProjectFormModal';

type DetailTab = 'overview' | 'team' | 'resources' | 'milestones' | 'activity';

function getDeadlineHighlight(
  deadlineIso: string | null,
  isArchived: boolean,
): {
  badgeText: string;
  tone: 'overdue' | 'soon' | 'active' | 'archived' | 'none';
} {
  if (!deadlineIso) {
    return { badgeText: 'No deadline set', tone: 'none' };
  }
  if (isArchived) {
    return { badgeText: 'Archived', tone: 'archived' };
  }
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const due = new Date(deadlineIso);
  const dueStart = new Date(due.getFullYear(), due.getMonth(), due.getDate());
  const diffDays = Math.round(
    (dueStart.getTime() - todayStart.getTime()) / (1000 * 60 * 60 * 24),
  );
  if (diffDays < 0) {
    const overdueDays = Math.abs(diffDays);
    return {
      badgeText: `Overdue by ${overdueDays} day${overdueDays === 1 ? '' : 's'}`,
      tone: 'overdue',
    };
  }
  if (diffDays === 0) {
    return { badgeText: 'Due today', tone: 'soon' };
  }
  if (diffDays === 1) {
    return { badgeText: 'Due tomorrow', tone: 'soon' };
  }
  if (diffDays <= 7) {
    return { badgeText: `Due in ${diffDays} days`, tone: 'soon' };
  }
  return { badgeText: `${diffDays} days remaining`, tone: 'active' };
}

function formatDateTime(dateIso: string | null): string {
  if (!dateIso) return '—';
  return new Date(dateIso).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

const INPUT_CLASS =
  'w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:border-amber-500 focus:outline-none dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-100';

export const ProjectDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();

  const canView = hasPermission(user, PERMISSIONS.PROJECTS_VIEW);
  const canUpdate = hasPermission(user, PERMISSIONS.PROJECTS_UPDATE);
  const canDelete = hasPermission(user, PERMISSIONS.PROJECTS_DELETE);
  const canAssignTeam = hasPermission(user, PERMISSIONS.PROJECTS_ASSIGN_TEAM);
  const canChangeStatus = hasPermission(
    user,
    PERMISSIONS.PROJECTS_CHANGE_STATUS,
  );
  const canManageResources = hasPermission(
    user,
    PERMISSIONS.PROJECTS_MANAGE_RESOURCES,
  );
  const canManageMilestones = hasPermission(
    user,
    PERMISSIONS.PROJECTS_MANAGE_MILESTONES,
  );
  const canViewHistory = hasAnyPermission(user, [
    PERMISSIONS.PROJECTS_VIEW,
    PERMISSIONS.PROJECTS_VIEW_HISTORY,
  ]);

  const projectId = Number(id);

  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [activity, setActivity] = useState<AuditLogDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<DetailTab>('overview');

  // Edit Project Modal
  const [editOpen, setEditOpen] = useState(false);

  // Assign Team Modal
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [availableTeams, setAvailableTeams] = useState<AssignableTeam[]>([]);
  const [selectedTeamId, setSelectedTeamId] = useState<number | ''>('');
  const [assignLoading, setAssignLoading] = useState(false);
  const [assignSubmitting, setAssignSubmitting] = useState(false);
  const [assignError, setAssignError] = useState<string | null>(null);

  // Archive / Restore Confirm
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [archiveError, setArchiveError] = useState<string | null>(null);
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [restoreError, setRestoreError] = useState<string | null>(null);

  // Delete Confirm
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteForceMode, setDeleteForceMode] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Resource Modal
  const [resourceModalOpen, setResourceModalOpen] = useState(false);
  const [editingResource, setEditingResource] =
    useState<ProjectResource | null>(null);
  const [resType, setResType] =
    useState<ProjectResourceType>('GITHUB_REPOSITORY');
  const [resName, setResName] = useState('');
  const [resUrl, setResUrl] = useState('');
  const [resDesc, setResDesc] = useState('');
  const [resSubmitting, setResSubmitting] = useState(false);
  const [resError, setResError] = useState<string | null>(null);
  const [deleteResourceTarget, setDeleteResourceTarget] =
    useState<ProjectResource | null>(null);
  const [deletingResource, setDeletingResource] = useState(false);

  // Milestone Modal
  const [milestoneModalOpen, setMilestoneModalOpen] = useState(false);
  const [editingMilestone, setEditingMilestone] =
    useState<ProjectMilestone | null>(null);
  const [msTitle, setMsTitle] = useState('');
  const [msDesc, setMsDesc] = useState('');
  const [msDueDate, setMsDueDate] = useState('');
  const [msStatus, setMsStatus] = useState<ProjectMilestoneStatus>('PENDING');
  const [msSubmitting, setMsSubmitting] = useState(false);
  const [msError, setMsError] = useState<string | null>(null);
  const [deleteMilestoneTarget, setDeleteMilestoneTarget] =
    useState<ProjectMilestone | null>(null);
  const [deletingMilestone, setDeletingMilestone] = useState(false);

  const loadProject = useCallback(async () => {
    if (!canView || !Number.isInteger(projectId) || projectId < 1) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [detail, logs] = await Promise.all([
        projectsApi.getById(projectId),
        canViewHistory
          ? projectsApi.getActivity(projectId)
          : Promise.resolve<AuditLogDetail[]>([]),
      ]);
      setProject(detail);
      setActivity(logs);
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [canView, canViewHistory, projectId]);

  useEffect(() => {
    void loadProject();
  }, [loadProject]);

  const handleOpenAssignTeam = async () => {
    if (!project) return;
    setAssignError(null);
    setSelectedTeamId(project.teamId ?? '');
    setAssignModalOpen(true);
    setAssignLoading(true);
    try {
      const teams = await projectsApi.getAvailableTeams();
      setAvailableTeams(teams);
    } catch (err) {
      setAssignError(extractApiErrorMessage(err));
    } finally {
      setAssignLoading(false);
    }
  };

  const handleConfirmAssignTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project || !selectedTeamId) return;
    setAssignSubmitting(true);
    setAssignError(null);
    try {
      const updated = await projectsApi.assignTeam(
        project.id,
        Number(selectedTeamId),
      );
      setProject(updated);
      setAssignModalOpen(false);
      setSuccessMessage(
        `Assigned team "${updated.teamName}" and recorded historical snapshot.`,
      );
      if (canViewHistory) {
        projectsApi.getActivity(project.id).then(setActivity).catch(() => {});
      }
    } catch (err) {
      setAssignError(extractApiErrorMessage(err));
    } finally {
      setAssignSubmitting(false);
    }
  };

  const handleConfirmArchive = async () => {
    if (!project) return;
    setArchiving(true);
    setArchiveError(null);
    try {
      const updated = await projectsApi.archive(project.id);
      setProject(updated);
      setArchiveOpen(false);
      setSuccessMessage(
        `Project "${updated.name}" archived while preserving historical records.`,
      );
      if (canViewHistory) {
        projectsApi.getActivity(project.id).then(setActivity).catch(() => {});
      }
    } catch (err) {
      setArchiveError(extractApiErrorMessage(err));
    } finally {
      setArchiving(false);
    }
  };

  const handleConfirmRestore = async () => {
    if (!project) return;
    setRestoring(true);
    setRestoreError(null);
    try {
      const updated = await projectsApi.unarchive(project.id);
      setProject(updated);
      setRestoreOpen(false);
      setSuccessMessage(`Project "${updated.name}" restored to Active.`);
      if (canViewHistory) {
        projectsApi.getActivity(project.id).then(setActivity).catch(() => {});
      }
    } catch (err) {
      setRestoreError(extractApiErrorMessage(err));
    } finally {
      setRestoring(false);
    }
  };

  const handleConfirmDeleteProject = async (force = false) => {
    if (!project) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await projectsApi.remove(project.id, force);
      setDeleteOpen(false);
      setDeleteForceMode(false);
      navigate('/projects', { replace: true });
    } catch (err) {
      if (!force && isConflictError(err)) {
        setDeleteForceMode(true);
      }
      setDeleteError(extractApiErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  // Resource Handlers
  const openCreateResource = () => {
    setEditingResource(null);
    setResType('GITHUB_REPOSITORY');
    setResName('');
    setResUrl('');
    setResDesc('');
    setResError(null);
    setResourceModalOpen(true);
  };

  const openEditResource = (resource: ProjectResource) => {
    setEditingResource(resource);
    setResType(resource.resourceType);
    setResName(resource.displayName);
    setResUrl(resource.url);
    setResDesc(resource.description ?? '');
    setResError(null);
    setResourceModalOpen(true);
  };

  const handleSaveResource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project) return;
    setResError(null);
    try {
      const parsed = new URL(resUrl.trim());
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        throw new Error('Only http:// and https:// URLs are allowed');
      }
    } catch {
      setResError('Please enter a valid http:// or https:// URL.');
      return;
    }

    setResSubmitting(true);
    try {
      if (editingResource) {
        await projectsApi.updateResource(project.id, editingResource.id, {
          resourceType: resType,
          displayName: resName.trim(),
          url: resUrl.trim(),
          description: resDesc.trim() || null,
        });
        setSuccessMessage(`Updated resource "${resName.trim()}".`);
      } else {
        await projectsApi.addResource(project.id, {
          resourceType: resType,
          displayName: resName.trim(),
          url: resUrl.trim(),
          description: resDesc.trim() || null,
        });
        setSuccessMessage(`Added resource "${resName.trim()}".`);
      }
      setResourceModalOpen(false);
      await loadProject();
    } catch (err) {
      setResError(extractApiErrorMessage(err));
    } finally {
      setResSubmitting(false);
    }
  };

  const handleConfirmDeleteResource = async () => {
    if (!project || !deleteResourceTarget) return;
    setDeletingResource(true);
    try {
      await projectsApi.removeResource(project.id, deleteResourceTarget.id);
      setDeleteResourceTarget(null);
      setSuccessMessage(
        `Removed resource "${deleteResourceTarget.displayName}".`,
      );
      await loadProject();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setDeletingResource(false);
    }
  };

  // Milestone Handlers
  const openCreateMilestone = () => {
    setEditingMilestone(null);
    setMsTitle('');
    setMsDesc('');
    setMsDueDate('');
    setMsStatus('PENDING');
    setMsError(null);
    setMilestoneModalOpen(true);
  };

  const openEditMilestone = (ms: ProjectMilestone) => {
    setEditingMilestone(ms);
    setMsTitle(ms.title);
    setMsDesc(ms.description ?? '');
    setMsDueDate(ms.dueDate.slice(0, 10));
    setMsStatus(ms.status);
    setMsError(null);
    setMilestoneModalOpen(true);
  };

  const handleSaveMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project || !msTitle.trim() || !msDueDate) {
      setMsError('Milestone title and due date are required.');
      return;
    }

    setMsSubmitting(true);
    setMsError(null);
    try {
      if (editingMilestone) {
        await projectsApi.updateMilestone(project.id, editingMilestone.id, {
          title: msTitle.trim(),
          description: msDesc.trim() || null,
          dueDate: `${msDueDate}T00:00:00.000Z`,
          status: msStatus,
        });
        setSuccessMessage(`Updated milestone "${msTitle.trim()}".`);
      } else {
        await projectsApi.createMilestone(project.id, {
          title: msTitle.trim(),
          description: msDesc.trim() || null,
          dueDate: `${msDueDate}T00:00:00.000Z`,
          status: msStatus,
        });
        setSuccessMessage(`Added milestone "${msTitle.trim()}".`);
      }
      setMilestoneModalOpen(false);
      await loadProject();
    } catch (err) {
      setMsError(extractApiErrorMessage(err));
    } finally {
      setMsSubmitting(false);
    }
  };

  const handleQuickMilestoneStatus = async (
    ms: ProjectMilestone,
    status: ProjectMilestoneStatus,
  ) => {
    if (!project) return;
    try {
      await projectsApi.updateMilestone(project.id, ms.id, { status });
      setSuccessMessage(
        `Milestone "${ms.title}" marked as ${MILESTONE_STATUS_LABELS[status]}.`,
      );
      await loadProject();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    }
  };

  const handleConfirmDeleteMilestone = async () => {
    if (!project || !deleteMilestoneTarget) return;
    setDeletingMilestone(true);
    try {
      await projectsApi.removeMilestone(project.id, deleteMilestoneTarget.id);
      setDeleteMilestoneTarget(null);
      setSuccessMessage(
        `Deleted milestone "${deleteMilestoneTarget.title}".`,
      );
      await loadProject();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setDeletingMilestone(false);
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
          You do not have permission to view project details.
        </p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-gray-200 border-t-amber-500 dark:border-[#242934]" />
      </div>
    );
  }

  if (error && !project) {
    return (
      <div className="space-y-4">
        <Link
          to="/projects"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Projects
        </Link>
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300">
          {error}
        </div>
      </div>
    );
  }

  if (!project) return null;

  const isArchived = project.status === 'ARCHIVED';
  const deadlineInfo = getDeadlineHighlight(project.deadline, isArchived);
  const deadlineToneClasses =
    deadlineInfo.tone === 'overdue'
      ? 'border-rose-300 bg-rose-50/90 text-rose-900 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-200'
      : deadlineInfo.tone === 'soon' || deadlineInfo.tone === 'active'
        ? 'border-amber-300 bg-amber-50/90 text-amber-950 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-100'
        : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-[#242934] dark:bg-[#13161C] dark:text-slate-300';
  const deadlineBadgeClasses =
    deadlineInfo.tone === 'overdue'
      ? 'bg-rose-600 text-white dark:bg-rose-500'
      : deadlineInfo.tone === 'soon'
        ? 'bg-amber-500 text-[#111317]'
        : deadlineInfo.tone === 'active'
          ? 'bg-amber-100 text-amber-900 dark:bg-amber-500/30 dark:text-amber-200'
          : 'bg-slate-200 text-slate-700 dark:bg-[#1A1E26] dark:text-slate-300';

  return (
    <div className="space-y-6">
      {/* Header & Top Actions */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 max-w-md lg:max-w-lg xl:max-w-xl">
          <Link
            to="/projects"
            className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500 transition hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Projects
          </Link>

          <div className="mt-2 flex flex-wrap items-center gap-2.5">
            <h2 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-gray-100">
              {project.name}
            </h2>
            {isArchived && <ProjectStatusBadge status={project.status} />}
            {project.isOverdue && (
              <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300">
                <AlertTriangle className="h-3.5 w-3.5" />
                Overdue
              </span>
            )}
          </div>

          <p
            className="mt-1.5 line-clamp-2 text-sm text-gray-500 dark:text-gray-400"
            title={project.description || undefined}
          >
            {project.description || 'No description provided for this project.'}
          </p>
        </div>

        <div className="flex shrink-0 flex-nowrap items-center gap-2 overflow-x-auto whitespace-nowrap">
          <button
            type="button"
            onClick={() => void loadProject()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50 dark:border-[#242934] dark:bg-[#13161C] dark:text-gray-200 dark:hover:bg-[#1A1E26]"
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </button>

          {!isArchived && canUpdate && (
            <button
              type="button"
              onClick={() => setEditOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50 dark:border-[#242934] dark:bg-[#13161C] dark:text-gray-200 dark:hover:bg-[#1A1E26]"
            >
              <Pencil className="h-4 w-4" />
              Edit Project
            </button>
          )}

          {!isArchived && canAssignTeam && (
            <button
              type="button"
              onClick={() => void handleOpenAssignTeam()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50 dark:border-[#242934] dark:bg-[#13161C] dark:text-gray-200 dark:hover:bg-[#1A1E26]"
            >
              <UsersRound className="h-4 w-4" />
              {project.teamId ? 'Change Team' : 'Assign Team'}
            </button>
          )}

          {!isArchived && canChangeStatus && (
            <button
              type="button"
              onClick={() => {
                setArchiveError(null);
                setArchiveOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-sm font-semibold text-amber-800 transition hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300 dark:hover:bg-amber-500/25"
            >
              <Archive className="h-4 w-4" />
              Archive Project
            </button>
          )}

          {isArchived && canChangeStatus && (
            <button
              type="button"
              onClick={() => {
                setRestoreError(null);
                setRestoreOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300 dark:hover:bg-emerald-500/25"
            >
              <RotateCcw className="h-4 w-4" />
              Restore Project
            </button>
          )}

          {canDelete && (
            <button
              type="button"
              onClick={() => {
                setDeleteForceMode(false);
                setDeleteError(null);
                setDeleteOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-sm font-semibold text-rose-700 transition hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300 dark:hover:bg-rose-500/25"
            >
              <Trash2 className="h-4 w-4" />
              Delete Project
            </button>
          )}
        </div>
      </div>

      {/* Highlighted Project Deadline Bar */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 shadow-sm ${deadlineToneClasses}`}
      >
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/80 text-current shadow-sm dark:bg-black/25">
            <CalendarClock className="h-5 w-5" />
          </span>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider opacity-80">
              Project Deadline
            </p>
            <p className="text-base font-bold tracking-tight">
              {project.deadline
                ? formatShortDate(project.deadline)
                : 'No deadline configured'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {project.startDate && (
            <span className="rounded-xl bg-white/70 px-3 py-1 text-xs font-medium dark:bg-black/20">
              Started: {formatShortDate(project.startDate)}
            </span>
          )}
          <span
            className={`inline-flex items-center gap-1 rounded-xl px-3 py-1 text-xs font-bold ${deadlineBadgeClasses}`}
          >
            {deadlineInfo.badgeText}
          </span>
        </div>
      </div>

      {/* Archived Read-Only Banner */}
      {isArchived && (
        <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-sm text-slate-700 dark:border-slate-500/30 dark:bg-slate-500/10 dark:text-slate-300">
          <Archive className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
          <div>
            <p className="font-semibold">
              Archived Project · Archived on {formatDateTime(project.archivedAt)}
            </p>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
              Completed project records, historical team snapshots, resources, and milestones are preserved in read-only mode. The assigned team is free for new projects.
            </p>
          </div>
        </div>
      )}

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
            aria-label="Dismiss"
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

      {/* Left Sidebar Tabs + Right Content */}
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        <aside className="flex flex-wrap gap-1.5 rounded-2xl border border-gray-200/80 bg-white p-2 shadow-sm dark:border-[#242934] dark:bg-[#13161C] lg:sticky lg:top-6 lg:w-56 lg:shrink-0 lg:flex-col">
          {(
            [
              { key: 'overview', label: 'Overview', Icon: Calendar },
              { key: 'team', label: 'Team Snapshot', Icon: UsersRound },
              {
                key: 'resources',
                label: 'Resources & Links',
                count: project.resources.length,
                Icon: Link2,
              },
              {
                key: 'milestones',
                label: 'Milestones',
                count: project.milestones.length,
                Icon: Flag,
              },
              {
                key: 'activity',
                label: 'Activity',
                count: activity.length,
                Icon: History,
              },
            ] as Array<{
              key: DetailTab;
              label: string;
              count?: number;
              Icon: React.ComponentType<{ className?: string }>;
            }>
          ).map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition lg:w-full ${
                  active
                    ? 'bg-[#111317] text-white shadow-sm dark:bg-amber-500 dark:text-[#111317]'
                    : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-white/5 dark:hover:text-gray-200'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  <tab.Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{tab.label}</span>
                </span>
                {typeof tab.count === 'number' && (
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                      active
                        ? 'bg-white/15 text-white dark:bg-[#111317]/15 dark:text-[#111317]'
                        : 'bg-gray-100 text-gray-600 dark:bg-[#1A1E26] dark:text-gray-400'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </aside>

        <div className="min-w-0 flex-1">
          {/* Tab A: Overview */}
          {activeTab === 'overview' && (
            <div className="space-y-5">
              {project.isOverdue && (
                <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <p className="font-semibold">Project Past Deadline</p>
                    <p className="mt-0.5 text-xs">
                      This project is overdue (deadline was{' '}
                      {formatShortDate(project.deadline)}). Review milestone progress or update the timeline.
                    </p>
                  </div>
                </div>
              )}

              <div className="grid gap-5 md:grid-cols-2">
                {/* Project Core Info */}
                <div className="rounded-2xl border border-gray-200/80 bg-white p-5 shadow-sm dark:border-[#242934] dark:bg-[#13161C]">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                    Project Details
                  </h3>
                  <dl className="mt-4 space-y-3 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-gray-500 dark:text-gray-400">Status</dt>
                      <dd>
                        <ProjectStatusBadge status={project.status} />
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-gray-500 dark:text-gray-400">Created</dt>
                      <dd className="font-medium text-gray-900 dark:text-gray-100">
                        {formatShortDate(project.createdAt)}
                      </dd>
                    </div>
                    {project.createdBy && (
                      <div className="flex items-center justify-between gap-2">
                        <dt className="text-gray-500 dark:text-gray-400">
                          Created By
                        </dt>
                        <dd className="font-medium text-gray-900 dark:text-gray-100">
                          {project.createdBy.fullName}
                        </dd>
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-gray-500 dark:text-gray-400">
                        Resources
                      </dt>
                      <dd className="font-medium text-gray-900 dark:text-gray-100">
                        {project.resources.length} link(s)
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-gray-500 dark:text-gray-400">
                        Milestones
                      </dt>
                      <dd className="font-medium text-gray-900 dark:text-gray-100">
                        {project.milestones.length} checkpoint(s)
                      </dd>
                    </div>
                  </dl>
                </div>

                {/* Timeline & Assigned Team Summary */}
                <div className="rounded-2xl border border-gray-200/80 bg-white p-5 shadow-sm dark:border-[#242934] dark:bg-[#13161C]">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                    Timeline & Team
                  </h3>
                  <dl className="mt-4 space-y-3 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-gray-500 dark:text-gray-400">
                        Assigned Team
                      </dt>
                      <dd className="font-semibold text-gray-900 dark:text-gray-100">
                        {project.teamId && project.teamName ? (
                          <Link
                            to={`/teams/${project.teamId}`}
                            className="text-amber-600 hover:underline dark:text-amber-400"
                          >
                            {project.teamName}
                          </Link>
                        ) : (
                          project.teamName ?? 'Unassigned'
                        )}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-gray-500 dark:text-gray-400">
                        Project Manager
                      </dt>
                      <dd className="font-medium text-gray-900 dark:text-gray-100">
                        {project.pmName ?? '—'}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-gray-500 dark:text-gray-400">
                        Start Date
                      </dt>
                      <dd className="font-medium text-gray-900 dark:text-gray-100">
                        {formatShortDate(project.startDate)}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-gray-500 dark:text-gray-400">Deadline</dt>
                      <dd
                        className={`font-semibold ${
                          project.isOverdue
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-gray-900 dark:text-gray-100'
                        }`}
                      >
                        {formatShortDate(project.deadline)}
                      </dd>
                    </div>
                    {project.archivedAt && (
                      <div className="flex items-center justify-between gap-2">
                        <dt className="text-gray-500 dark:text-gray-400">
                          Archived At
                        </dt>
                        <dd className="font-medium text-slate-700 dark:text-slate-300">
                          {formatShortDate(project.archivedAt)}
                        </dd>
                      </div>
                    )}
                  </dl>
                </div>
              </div>
            </div>
          )}

      {/* Tab B: Historical Team Snapshot */}
      {activeTab === 'team' && (
        <div className="space-y-5">
          {!project.teamSnapshot ? (
            <div className="rounded-2xl border border-dashed border-gray-200 bg-white p-10 text-center dark:border-[#242934] dark:bg-[#13161C]">
              <UsersRound className="mx-auto h-10 w-10 text-gray-300 dark:text-gray-600" />
              <h3 className="mt-3 text-sm font-semibold text-gray-900 dark:text-gray-100">
                No Historical Team Snapshot Yet
              </h3>
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                Snapshots are created automatically once an active team is assigned to this project.
              </p>
              {canAssignTeam && !isArchived && (
                <button
                  type="button"
                  onClick={() => void handleOpenAssignTeam()}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#111317] px-4 py-2 text-xs font-semibold text-white dark:bg-amber-500 dark:text-[#111317]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Assign Team
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="flex flex-col gap-4 rounded-2xl border border-gray-200/80 bg-white p-5 shadow-sm dark:border-[#242934] dark:bg-[#13161C] sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-amber-500" />
                    <span className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                      Preserved Team Snapshot
                    </span>
                    {project.teamSnapshot.teamCurrentStatus === 'DISSOLVED' && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-500/20 dark:text-slate-300">
                        <Archive className="h-3 w-3" />
                        Original Team Dissolved
                      </span>
                    )}
                  </div>
                  <h3 className="text-lg font-bold text-gray-900 dark:text-gray-100">
                    {project.teamSnapshot.teamName}
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Snapshot captured on{' '}
                    {formatDateTime(project.teamSnapshot.createdAt)} · Independent from future team reorganizations
                  </p>
                </div>

                <div className="flex items-center gap-3 rounded-xl border border-amber-200/80 bg-amber-50/60 px-4 py-3 dark:border-amber-500/30 dark:bg-amber-500/10">
                  <Avatar
                    name={project.teamSnapshot.pmName}
                    src={project.teamSnapshot.pmProfilePicture}
                    size="md"
                  />
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300">
                      Original Project Manager
                    </p>
                    <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                      {project.teamSnapshot.pmName}
                    </p>
                    {project.teamSnapshot.pmEmail && (
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        {project.teamSnapshot.pmEmail}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              <div className="overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-sm dark:border-[#242934] dark:bg-[#13161C]">
                <div className="flex items-center gap-2 border-b border-gray-100 px-5 py-4 dark:border-[#242934]">
                  <Users className="h-4 w-4 text-amber-500" />
                  <h4 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                    Historical Team Members (
                    {project.teamSnapshot.members.length})
                  </h4>
                </div>

                {project.teamSnapshot.members.length === 0 ? (
                  <p className="px-5 py-10 text-center text-xs text-gray-500 dark:text-gray-400">
                    No regular members were in this team at assignment time.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[480px] table-fixed divide-y divide-gray-100 text-left dark:divide-[#242934]">
                      <thead className="bg-gray-50/80 dark:bg-[#0D0F14]/70">
                        <tr className="text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                          <th className="w-[44%] px-5 py-3">Member</th>
                          <th className="w-[32%] px-4 py-3">Email</th>
                          <th className="w-[24%] px-4 py-3">
                            Role at Assignment
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 text-sm dark:divide-[#242934]">
                        {project.teamSnapshot.members.map((m) => (
                          <tr key={m.id}>
                            <td className="px-5 py-3">
                              <div className="flex items-center gap-2.5">
                                <Avatar
                                  name={m.memberName}
                                  src={m.memberProfilePicture}
                                  size="sm"
                                />
                                <span className="truncate font-medium text-gray-900 dark:text-gray-100">
                                  {m.memberName}
                                </span>
                              </div>
                            </td>
                            <td className="truncate px-4 py-3 text-xs text-gray-500 dark:text-gray-400">
                              {m.memberEmail}
                            </td>
                            <td className="px-4 py-3">
                              <span className="inline-block rounded-md bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-700 dark:bg-[#1A1E26] dark:text-gray-300">
                                {m.memberRole}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* Tab C: Resources & Links */}
      {activeTab === 'resources' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                Project Resources & Links
              </h3>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Repositories, live deployments, SRS documents, project charters, and design files.
              </p>
            </div>
            {canManageResources && !isArchived && (
              <button
                type="button"
                onClick={openCreateResource}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#111317] px-3.5 py-2 text-xs font-semibold text-white hover:bg-gray-800 dark:bg-amber-500 dark:text-[#111317] dark:hover:bg-amber-400"
              >
                <Plus className="h-4 w-4" />
                Add Resource
              </button>
            )}
          </div>

          {project.resources.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-gray-200 bg-white p-10 text-center dark:border-[#242934] dark:bg-[#13161C]">
              <GitBranch className="mx-auto h-9 w-9 text-gray-300 dark:text-gray-600" />
              <p className="mt-2.5 text-sm font-medium text-gray-900 dark:text-gray-100">
                No project links added yet
              </p>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {project.resources.map((res) => {
                const meta = PROJECT_RESOURCE_META[res.resourceType];
                const Icon = meta.Icon;
                return (
                  <div
                    key={res.id}
                    className="flex flex-col justify-between rounded-2xl border border-gray-200/80 bg-white p-4 shadow-sm dark:border-[#242934] dark:bg-[#13161C]"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold ${meta.badgeClass}`}
                        >
                          <Icon className="h-3.5 w-3.5" />
                          {meta.label}
                        </span>
                        {canManageResources && !isArchived && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditResource(res)}
                              aria-label={`Edit ${res.displayName}`}
                              className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-white/10 dark:hover:text-gray-200"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteResourceTarget(res)}
                              aria-label={`Delete ${res.displayName}`}
                              className="rounded-lg p-1.5 text-rose-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>

                      <h4 className="mt-3 truncate text-sm font-semibold text-gray-900 dark:text-gray-100">
                        {res.displayName}
                      </h4>
                      {res.description && (
                        <p className="mt-1 line-clamp-2 text-xs text-gray-500 dark:text-gray-400">
                          {res.description}
                        </p>
                      )}
                      <p className="mt-2 truncate text-[11px] text-gray-400">
                        {res.url}
                      </p>
                    </div>

                    <div className="mt-4 border-t border-gray-100 pt-3 dark:border-[#242934]">
                      <a
                        href={res.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs font-semibold text-gray-800 transition hover:border-amber-400 hover:bg-amber-50 dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-200 dark:hover:border-amber-500/50"
                      >
                        <span>Open Link</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab D: Milestones */}
      {activeTab === 'milestones' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                Project Milestones
              </h3>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                High-level checkpoints for delivery tracking.
              </p>
            </div>
            {canManageMilestones && !isArchived && (
              <button
                type="button"
                onClick={openCreateMilestone}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#111317] px-3.5 py-2 text-xs font-semibold text-white hover:bg-gray-800 dark:bg-amber-500 dark:text-[#111317] dark:hover:bg-amber-400"
              >
                <Plus className="h-4 w-4" />
                Add Milestone
              </button>
            )}
          </div>

          <div className="overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-sm dark:border-[#242934] dark:bg-[#13161C]">
            {project.milestones.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <Flag className="mx-auto h-9 w-9 text-gray-300 dark:text-gray-600" />
                <p className="mt-2.5 text-sm font-medium text-gray-900 dark:text-gray-100">
                  No milestones created yet
                </p>
              </div>
            ) : (
              <div className="divide-y divide-gray-100 dark:divide-[#242934]">
                {project.milestones.map((ms) => (
                  <div
                    key={ms.id}
                    className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                          {ms.title}
                        </h4>
                        <MilestoneStatusBadge status={ms.status} />
                        {ms.isOverdue && (
                          <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-semibold text-rose-700 dark:bg-rose-500/20 dark:text-rose-300">
                            Overdue
                          </span>
                        )}
                      </div>
                      {ms.description && (
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          {ms.description}
                        </p>
                      )}
                      <p className="text-xs text-gray-400">
                        Due: {formatShortDate(ms.dueDate)}
                        {ms.completedAt
                          ? ` · Completed ${formatShortDate(ms.completedAt)}`
                          : ''}
                      </p>
                    </div>

                    {canManageMilestones && !isArchived && (
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={ms.status}
                          onChange={(e) =>
                            void handleQuickMilestoneStatus(
                              ms,
                              e.target.value as ProjectMilestoneStatus,
                            )
                          }
                          aria-label={`Change status of ${ms.title}`}
                          className="rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-xs text-gray-700 dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-200"
                        >
                          <option value="PENDING">Pending</option>
                          <option value="IN_PROGRESS">In Progress</option>
                          <option value="COMPLETED">Completed</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => openEditMilestone(ms)}
                          className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 dark:hover:bg-white/10"
                          title="Edit milestone"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteMilestoneTarget(ms)}
                          className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/15"
                          title="Delete milestone"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab E: Activity History */}
      {activeTab === 'activity' && (
        <div className="overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-sm dark:border-[#242934] dark:bg-[#13161C]">
          <div className="border-b border-gray-100 px-5 py-4 dark:border-[#242934]">
            <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
              Project Activity Log
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Recorded from the centralized immutable audit log.
            </p>
          </div>

          {activity.length === 0 ? (
            <div className="px-5 py-12 text-center text-xs text-gray-500 dark:text-gray-400">
              No audit log activity recorded for this project yet.
            </div>
          ) : (
            <div className="divide-y divide-gray-100 dark:divide-[#242934]">
              {activity.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col gap-1.5 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold uppercase text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                        {item.action}
                      </span>
                      <span className="text-xs font-medium text-gray-900 dark:text-gray-100">
                        {item.userName || 'System'}
                      </span>
                      {item.userRole && (
                        <span className="text-[11px] text-gray-400">
                          ({item.userRole})
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-sm text-gray-700 dark:text-gray-300">
                      {item.description}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs text-gray-400">
                    {formatDateTime(item.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
        </div>
      </div>

      {/* Edit Project Modal */}
      <ProjectFormModal
        isOpen={editOpen}
        onClose={() => setEditOpen(false)}
        onSaved={(updated, msg) => {
          setProject(updated);
          setSuccessMessage(msg);
          if (canViewHistory) {
            projectsApi.getActivity(updated.id).then(setActivity).catch(() => {});
          }
        }}
        mode="edit"
        initialProject={project}
        canAssignTeam={canAssignTeam}
      />

      {/* Assign Team Modal */}
      <Modal
        isOpen={assignModalOpen}
        onClose={() => setAssignModalOpen(false)}
        title={project.teamId ? 'Change Project Team' : 'Assign Team'}
        subtitle={`Select an active, unoccupied team for "${project.name}". A new historical snapshot will be captured.`}
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleConfirmAssignTeam} className="space-y-4">
          {assignError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300">
              {assignError}
            </div>
          )}

          {assignLoading ? (
            <p className="py-6 text-center text-sm text-gray-500">
              Loading active teams...
            </p>
          ) : (
            <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
              {availableTeams.map((t) => {
                const occupiedByOther =
                  t.isOccupied && t.currentProject?.id !== project.id;
                const selected = Number(selectedTeamId) === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    disabled={occupiedByOther}
                    onClick={() => setSelectedTeamId(t.id)}
                    className={`flex w-full items-center justify-between rounded-xl border p-3 text-left transition ${
                      occupiedByOther
                        ? 'cursor-not-allowed border-gray-100 bg-gray-50 opacity-55 dark:border-[#242934] dark:bg-[#0D0F14]'
                        : selected
                          ? 'border-amber-500 bg-amber-50/70 dark:border-amber-500/60 dark:bg-amber-500/10'
                          : 'border-gray-200 bg-white hover:border-gray-300 dark:border-[#242934] dark:bg-[#13161C]'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-gray-900 dark:text-gray-100">
                        {t.name}
                      </p>
                      <p className="truncate text-xs text-gray-500 dark:text-gray-400">
                        PM: {t.pm.fullName} · {t.members.length} member(s)
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        occupiedByOther
                          ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'
                          : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                      }`}
                    >
                      {occupiedByOther
                        ? `Occupied (${t.currentProject?.name})`
                        : 'Available'}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setAssignModalOpen(false)}
              className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 dark:border-[#242934] dark:text-gray-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={assignSubmitting || !selectedTeamId}
              className="rounded-xl bg-[#111317] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 dark:bg-amber-500 dark:text-[#111317]"
            >
              {assignSubmitting ? 'Assigning...' : 'Assign Team'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Resource Add/Edit Modal */}
      <Modal
        isOpen={resourceModalOpen}
        onClose={() => setResourceModalOpen(false)}
        title={editingResource ? 'Edit Resource' : 'Add Project Resource'}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSaveResource} className="space-y-4">
          {resError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300">
              {resError}
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-gray-600 dark:text-gray-400">
              Resource Type
            </label>
            <select
              value={resType}
              onChange={(e) => setResType(e.target.value as ProjectResourceType)}
              className={INPUT_CLASS}
            >
              {(
                Object.keys(PROJECT_RESOURCE_META) as ProjectResourceType[]
              ).map((rt) => (
                <option key={rt} value={rt}>
                  {PROJECT_RESOURCE_META[rt].label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-gray-600 dark:text-gray-400">
              Display Name *
            </label>
            <input
              type="text"
              required
              value={resName}
              onChange={(e) => setResName(e.target.value)}
              placeholder="e.g., Backend Repository"
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-gray-600 dark:text-gray-400">
              URL (http:// or https://) *
            </label>
            <input
              type="url"
              required
              value={resUrl}
              onChange={(e) => setResUrl(e.target.value)}
              placeholder="https://github.com/..."
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-gray-600 dark:text-gray-400">
              Description (optional)
            </label>
            <textarea
              rows={2}
              value={resDesc}
              onChange={(e) => setResDesc(e.target.value)}
              className={`${INPUT_CLASS} resize-none`}
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setResourceModalOpen(false)}
              className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 dark:border-[#242934] dark:text-gray-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={resSubmitting}
              className="rounded-xl bg-[#111317] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 dark:bg-amber-500 dark:text-[#111317]"
            >
              {resSubmitting ? 'Saving...' : 'Save Resource'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Milestone Add/Edit Modal */}
      <Modal
        isOpen={milestoneModalOpen}
        onClose={() => setMilestoneModalOpen(false)}
        title={editingMilestone ? 'Edit Milestone' : 'Create Milestone'}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSaveMilestone} className="space-y-4">
          {msError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300">
              {msError}
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-gray-600 dark:text-gray-400">
              Milestone Name *
            </label>
            <input
              type="text"
              required
              value={msTitle}
              onChange={(e) => setMsTitle(e.target.value)}
              placeholder="e.g., Backend Development"
              className={INPUT_CLASS}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-gray-600 dark:text-gray-400">
                Due Date *
              </label>
              <input
                type="date"
                required
                value={msDueDate}
                onChange={(e) => setMsDueDate(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-gray-600 dark:text-gray-400">
                Status
              </label>
              <select
                value={msStatus}
                onChange={(e) =>
                  setMsStatus(e.target.value as ProjectMilestoneStatus)
                }
                className={INPUT_CLASS}
              >
                <option value="PENDING">Pending</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="COMPLETED">Completed</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-gray-600 dark:text-gray-400">
              Description (optional)
            </label>
            <textarea
              rows={2}
              value={msDesc}
              onChange={(e) => setMsDesc(e.target.value)}
              className={`${INPUT_CLASS} resize-none`}
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setMilestoneModalOpen(false)}
              className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 dark:border-[#242934] dark:text-gray-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={msSubmitting}
              className="rounded-xl bg-[#111317] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 dark:bg-amber-500 dark:text-[#111317]"
            >
              {msSubmitting ? 'Saving...' : 'Save Milestone'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Archive Project Confirm */}
      <ConfirmDialog
        isOpen={archiveOpen}
        onClose={() => setArchiveOpen(false)}
        onConfirm={() => void handleConfirmArchive()}
        title="Archive Completed Project"
        message={`Archive "${project.name}"? This preserves its historical team snapshot, resources, and milestones in read-only mode and frees its assigned team for new projects or dissolution.`}
        confirmLabel="Archive Project"
        isLoading={archiving}
        error={archiveError}
      />

      {/* Restore Project Confirm */}
      <ConfirmDialog
        isOpen={restoreOpen}
        onClose={() => setRestoreOpen(false)}
        onConfirm={() => void handleConfirmRestore()}
        title="Restore Archived Project"
        message={`Restore "${project.name}" back to Active? If a team was linked, it must still be Active and unoccupied.`}
        confirmLabel="Restore Project"
        isLoading={restoring}
        error={restoreError}
      />

      {/* Delete Project Confirm */}
      <ConfirmDialog
        isOpen={Boolean(deleteOpen)}
        onClose={() => {
          setDeleteOpen(false);
          setDeleteForceMode(false);
          setDeleteError(null);
        }}
        onConfirm={() => void handleConfirmDeleteProject(false)}
        onForceConfirm={() => void handleConfirmDeleteProject(true)}
        forceMode={deleteForceMode}
        forceConfirmText={project.name}
        title="Delete Project"
        message={`Permanently delete "${project.name}"? This removes the project, its resources, and its milestones, and frees any assigned team.`}
        confirmLabel="Delete Project"
        isLoading={deleting}
        error={deleteError}
      />

      {/* Delete Resource Confirm */}
      <ConfirmDialog
        isOpen={Boolean(deleteResourceTarget)}
        onClose={() => setDeleteResourceTarget(null)}
        onConfirm={() => void handleConfirmDeleteResource()}
        title="Delete Resource"
        message={
          deleteResourceTarget
            ? `Remove "${deleteResourceTarget.displayName}" from project resources?`
            : ''
        }
        confirmLabel="Remove Resource"
        isLoading={deletingResource}
      />

      {/* Delete Milestone Confirm */}
      <ConfirmDialog
        isOpen={Boolean(deleteMilestoneTarget)}
        onClose={() => setDeleteMilestoneTarget(null)}
        onConfirm={() => void handleConfirmDeleteMilestone()}
        title="Delete Milestone"
        message={
          deleteMilestoneTarget
            ? `Delete milestone "${deleteMilestoneTarget.title}"?`
            : ''
        }
        confirmLabel="Delete Milestone"
        isLoading={deletingMilestone}
      />
    </div>
  );
};
