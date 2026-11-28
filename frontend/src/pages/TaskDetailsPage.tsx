import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Ban,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  FolderKanban,
  History,
  Link2,
  MessageSquare,
  Pencil,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  extractApiErrorMessage,
  isConflictError,
  tasksApi,
} from '../api/client';
import {
  AuditLogDetail,
  PERMISSIONS,
  TaskDetail,
  TaskStatus,
} from '../types';
import { hasAnyPermission, hasPermission } from '../utils/permissions';
import { Avatar } from '../components/Avatar';
import { ConfirmDialog } from '../components/ConfirmDialog';
import {
  formatTaskDateTime,
  formatTaskDeadline,
  TaskPriorityBadge,
  TaskStatusBadge,
} from '../components/tasks/TaskBadges';
import { TaskFormModal } from '../components/tasks/TaskFormModal';
import {
  ReassignTaskModal,
  ReviewTaskModal,
  SubmitReviewModal,
} from '../components/tasks/TaskActionModals';
import { TaskPerformancePanel } from '../components/performance/TaskPerformancePanel';

const INPUT_CLASS =
  'w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:border-amber-500 focus:outline-none dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-100';

export const TaskDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const taskId = Number(id);

  const canView = hasAnyPermission(user, [
    PERMISSIONS.TASKS_VIEW,
    PERMISSIONS.TASKS_VIEW_ALL,
  ]);
  const canViewHistory = hasAnyPermission(user, [
    PERMISSIONS.TASKS_VIEW,
    PERMISSIONS.TASKS_VIEW_HISTORY,
  ]);
  const canAllowGeneralTasks =
    Boolean(user?.isProtected) ||
    hasAnyPermission(user, [
      PERMISSIONS.TASKS_VIEW_ALL,
      PERMISSIONS.TASKS_ASSIGN_TO_PM,
      PERMISSIONS.TASKS_ASSIGN_TO_MEMBER,
    ]);

  const [task, setTask] = useState<TaskDetail | null>(null);
  const [activity, setActivity] = useState<AuditLogDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Action Modals
  const [editOpen, setEditOpen] = useState(false);
  const [reassignOpen, setReassignOpen] = useState(false);
  const [submitReviewOpen, setSubmitReviewOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleteForceMode, setDeleteForceMode] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Comments
  const [commentInput, setCommentInput] = useState('');
  const [commentSubmitting, setCommentSubmitting] = useState(false);

  // Attachments
  const [attachOpen, setAttachOpen] = useState(false);
  const [attachName, setAttachName] = useState('');
  const [attachUrl, setAttachUrl] = useState('');
  const [attachSubmitting, setAttachSubmitting] = useState(false);
  const [attachError, setAttachError] = useState<string | null>(null);

  const loadTask = useCallback(async () => {
    if (!Number.isFinite(taskId) || taskId <= 0) {
      setError('Invalid task identifier.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const detail = await tasksApi.getById(taskId);
      setTask(detail);
      if (canViewHistory) {
        tasksApi.getHistory(taskId).then(setActivity).catch(() => {});
      }
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [taskId, canViewHistory]);

  useEffect(() => {
    void loadTask();
  }, [loadTask]);

  useEffect(() => {
    if (!successMessage) return;
    const timer = setTimeout(() => setSuccessMessage(null), 5000);
    return () => clearTimeout(timer);
  }, [successMessage]);

  const handleStatusChange = async (nextStatus: TaskStatus) => {
    if (!task) return;
    try {
      const updated = await tasksApi.changeStatus(task.id, nextStatus);
      setTask(updated);
      setSuccessMessage(`Task status updated to ${nextStatus}.`);
      if (canViewHistory) {
        tasksApi.getHistory(task.id).then(setActivity).catch(() => {});
      }
    } catch (err) {
      setError(extractApiErrorMessage(err));
    }
  };

  const handleConfirmCancel = async () => {
    if (!task) return;
    setCancelling(true);
    setCancelError(null);
    try {
      const updated = await tasksApi.changeStatus(task.id, 'CANCELLED');
      setTask(updated);
      setCancelConfirmOpen(false);
      setSuccessMessage(`Task ${updated.taskNumber} cancelled.`);
      if (canViewHistory) {
        tasksApi.getHistory(task.id).then(setActivity).catch(() => {});
      }
    } catch (err) {
      setCancelError(extractApiErrorMessage(err));
    } finally {
      setCancelling(false);
    }
  };

  const handleConfirmDelete = async (force = false) => {
    if (!task) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await tasksApi.remove(task.id, force);
      setDeleteConfirmOpen(false);
      setDeleteForceMode(false);
      navigate('/tasks', { replace: true });
    } catch (err) {
      if (!force && isConflictError(err)) {
        setDeleteForceMode(true);
      }
      setDeleteError(extractApiErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!task || !commentInput.trim()) return;
    setCommentSubmitting(true);
    try {
      await tasksApi.addComment(task.id, commentInput.trim());
      setCommentInput('');
      setSuccessMessage('Comment posted.');
      await loadTask();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setCommentSubmitting(false);
    }
  };

  const handleDeleteComment = async (commentId: number) => {
    if (!task) return;
    try {
      await tasksApi.deleteComment(task.id, commentId);
      await loadTask();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    }
  };

  const handleAddAttachment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!task) return;
    setAttachError(null);
    setAttachSubmitting(true);
    try {
      await tasksApi.addAttachment(task.id, {
        fileName: attachName.trim(),
        fileUrl: attachUrl.trim(),
      });
      setAttachOpen(false);
      setAttachName('');
      setAttachUrl('');
      setSuccessMessage('Attachment added.');
      await loadTask();
    } catch (err) {
      setAttachError(extractApiErrorMessage(err));
    } finally {
      setAttachSubmitting(false);
    }
  };

  const handleDeleteAttachment = async (attachmentId: number) => {
    if (!task) return;
    try {
      await tasksApi.deleteAttachment(task.id, attachmentId);
      await loadTask();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    }
  };

  if (!canView && !hasPermission(user, PERMISSIONS.TASKS_CREATE)) {
    return (
      <div className="rounded-2xl border border-gray-200 bg-white p-10 text-center shadow-sm dark:border-[#242934] dark:bg-[#13161C]">
        <ShieldAlert className="mx-auto h-10 w-10 text-rose-500" />
        <h2 className="mt-3 text-base font-semibold text-gray-900 dark:text-gray-100">
          Access Restricted
        </h2>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          You do not have permission to view task details.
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

  if (error && !task) {
    return (
      <div className="space-y-4">
        <Link
          to="/tasks"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Task Management
        </Link>
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300">
          {error}
        </div>
      </div>
    );
  }

  if (!task) return null;

  const caps = task.capabilities;

  return (
    <div className="space-y-6">
      {/* Header & Single-line Actions */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 max-w-xl">
          <Link
            to="/tasks"
            className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500 transition hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Task Management
          </Link>

          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-gray-100 px-2 py-0.5 font-mono text-xs font-semibold text-gray-700 dark:bg-[#1A1E26] dark:text-gray-300">
              {task.taskNumber}
            </span>
            <h2 className="text-xl font-bold tracking-tight text-gray-900 dark:text-gray-100 sm:text-2xl">
              {task.title}
            </h2>
            <TaskStatusBadge status={task.status} />
            <TaskPriorityBadge priority={task.priority} />
          </div>
        </div>

        <div className="flex shrink-0 flex-nowrap items-center gap-2 overflow-x-auto whitespace-nowrap">
          <button
            type="button"
            onClick={() => void loadTask()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-medium text-gray-700 transition hover:bg-gray-50 dark:border-[#242934] dark:bg-[#13161C] dark:text-gray-200"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </button>

          {caps.canChangeStatus && task.status === 'TODO' && (
            <button
              type="button"
              onClick={() => void handleStatusChange('IN_PROGRESS')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-sky-700"
            >
              <Activity className="h-3.5 w-3.5" />
              <span>Move to In Progress</span>
            </button>
          )}

          {caps.canChangeStatus && task.status === 'BLOCKED' && (
            <button
              type="button"
              onClick={() => void handleStatusChange('IN_PROGRESS')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-sky-700"
            >
              <Activity className="h-3.5 w-3.5" />
              <span>Resume</span>
            </button>
          )}

          {caps.canChangeStatus && task.status === 'IN_PROGRESS' && (
            <button
              type="button"
              onClick={() => void handleStatusChange('BLOCKED')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300"
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>Mark Blocked</span>
            </button>
          )}

          {caps.canSubmitReview && (
            <button
              type="button"
              onClick={() => setSubmitReviewOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3 py-2 text-xs font-semibold text-[#111317] transition hover:bg-amber-400"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Submit Review</span>
            </button>
          )}

          {caps.canReview && (
            <button
              type="button"
              onClick={() => setReviewOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Review Work</span>
            </button>
          )}

          {caps.canReassign && (
            <button
              type="button"
              onClick={() => setReassignOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-medium text-gray-700 transition hover:bg-gray-50 dark:border-[#242934] dark:bg-[#13161C] dark:text-gray-200"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>Reassign</span>
            </button>
          )}

          {caps.canEdit && (
            <button
              type="button"
              onClick={() => setEditOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-medium text-gray-700 transition hover:bg-gray-50 dark:border-[#242934] dark:bg-[#13161C] dark:text-gray-200"
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>Edit</span>
            </button>
          )}

          {caps.canCancel && (
            <button
              type="button"
              onClick={() => {
                setCancelError(null);
                setCancelConfirmOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 transition hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300"
            >
              <Ban className="h-3.5 w-3.5" />
              <span>Cancel Task</span>
            </button>
          )}

          {caps.canDelete && (
            <button
              type="button"
              onClick={() => {
                setDeleteForceMode(false);
                setDeleteError(null);
                setDeleteConfirmOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Delete</span>
            </button>
          )}
        </div>
      </div>

      {/* Deadline Highlight Bar */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs shadow-sm ${
          task.isOverdue
            ? 'border-rose-300 bg-rose-50/90 text-rose-900 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-200'
            : task.status === 'COMPLETED'
              ? 'border-emerald-200 bg-emerald-50/80 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-200'
              : 'border-amber-200 bg-amber-50/70 text-amber-950 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100'
        }`}
      >
        <div className="flex items-center gap-2 font-medium">
          <CalendarClock className="h-4 w-4 shrink-0" />
          <span>
            Deadline:{' '}
            <strong className="font-bold">
              {formatTaskDeadline(task.deadline)}
            </strong>
          </span>
          {task.isOverdue && (
            <span className="rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-semibold text-white">
              Overdue
            </span>
          )}
        </div>
        <div className="flex items-center gap-4">
          {task.completedAt && (
            <span>Completed: {formatTaskDateTime(task.completedAt)}</span>
          )}
          {task.cancelledAt && (
            <span>Cancelled: {formatTaskDateTime(task.cancelledAt)}</span>
          )}
          <span>Created: {formatTaskDateTime(task.createdAt)}</span>
        </div>
      </div>

      {/* Banners */}
      {successMessage && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{successMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMessage(null)}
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

      {/* Main Content Split */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left 2 Columns: Description, Comments, Attachments */}
        <div className="space-y-6 lg:col-span-2">
          {/* Full Description */}
          {task.description && (
            <div className="rounded-2xl border border-amber-200/70 bg-amber-50/40 p-5 shadow-sm dark:border-amber-500/20 dark:bg-[#13161C]">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                Task Description
              </h3>
              <p className="mt-2 whitespace-pre-wrap text-sm font-medium leading-relaxed text-gray-800 dark:text-gray-200">
                {task.description}
              </p>
            </div>
          )}

          {/* Performance Weight, XP & Evaluations */}
          <TaskPerformancePanel
            taskId={task.id}
            taskStatus={task.status}
            onUpdated={() => {
              void loadTask();
            }}
          />

          {/* Attachments & Links */}
          <div className="rounded-2xl border border-gray-200/80 bg-white p-5 shadow-sm dark:border-[#242934] dark:bg-[#13161C]">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Link2 className="h-4 w-4 text-amber-500" />
                <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                  Attachments & Links ({task.attachments.length})
                </h3>
              </div>
              {caps.canAttach && (
                <button
                  type="button"
                  onClick={() => {
                    setAttachError(null);
                    setAttachOpen((prev) => !prev);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#111317] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-gray-800 dark:bg-amber-500 dark:text-[#111317]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Link</span>
                </button>
              )}
            </div>

            {attachOpen && (
              <form
                onSubmit={handleAddAttachment}
                className="mb-4 space-y-3 rounded-xl border border-gray-200 bg-gray-50/70 p-3.5 dark:border-[#242934] dark:bg-[#0D0F14]"
              >
                {attachError && (
                  <p className="text-xs font-medium text-rose-600">
                    {attachError}
                  </p>
                )}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <input
                    type="text"
                    required
                    placeholder="Title (e.g., PR #42)"
                    value={attachName}
                    onChange={(e) => setAttachName(e.target.value)}
                    className={INPUT_CLASS}
                  />
                  <input
                    type="url"
                    required
                    placeholder="https://..."
                    value={attachUrl}
                    onChange={(e) => setAttachUrl(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setAttachOpen(false)}
                    className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-medium text-gray-600 dark:border-[#242934] dark:text-gray-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={attachSubmitting}
                    className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-[#111317]"
                  >
                    {attachSubmitting ? 'Saving...' : 'Save Attachment'}
                  </button>
                </div>
              </form>
            )}

            {task.attachments.length > 0 && (
              <div className="divide-y divide-gray-100 dark:divide-[#242934]">
                {task.attachments.map((att) => (
                  <div
                    key={att.id}
                    className="flex items-center justify-between gap-3 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <a
                        href={att.fileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 font-semibold text-sky-700 hover:underline dark:text-sky-300"
                      >
                        <span className="truncate">{att.fileName}</span>
                        <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                      </a>
                      <p className="truncate text-[11px] text-gray-500 dark:text-gray-400">
                        {att.fileUrl}
                      </p>
                    </div>
                    {(user?.isProtected || att.uploadedBy.id === user?.id) && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteAttachment(att.id)}
                        title="Remove attachment"
                        className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/15"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Comments Thread */}
          <div className="rounded-2xl border border-gray-200/80 bg-white p-5 shadow-sm dark:border-[#242934] dark:bg-[#13161C]">
            <div className="mb-3 flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-amber-500" />
              <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                Discussion & Review Notes ({task.comments.length})
              </h3>
            </div>

            <div className="space-y-3">
              {task.comments.length > 0 &&
                task.comments.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-xl border border-gray-100 bg-gray-50/70 p-3 dark:border-[#242934] dark:bg-[#0D0F14]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Avatar
                          name={c.author.fullName}
                          src={c.author.profilePicture}
                          size="sm"
                        />
                        <div>
                          <p className="text-xs font-semibold text-gray-900 dark:text-gray-100">
                            {c.author.fullName}{' '}
                            <span className="font-normal text-gray-500">
                              ({c.author.roleName})
                            </span>
                          </p>
                          <p className="text-[10px] text-gray-400">
                            {formatTaskDateTime(c.createdAt)}
                          </p>
                        </div>
                      </div>
                      {(user?.isProtected || c.author.id === user?.id) && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteComment(c.id)}
                          title="Delete comment"
                          className="rounded-lg p-1 text-gray-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                    <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-gray-700 dark:text-gray-300">
                      {c.content}
                    </p>
                  </div>
                ))}

              {caps.canComment && (
                <form onSubmit={handleAddComment} className="mt-3 space-y-2">
                  <textarea
                    rows={2}
                    value={commentInput}
                    onChange={(e) => setCommentInput(e.target.value)}
                    placeholder="Write a comment or status update..."
                    className={INPUT_CLASS}
                  />
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={commentSubmitting || !commentInput.trim()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#111317] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-gray-800 disabled:opacity-50 dark:bg-amber-500 dark:text-[#111317]"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>
                        {commentSubmitting ? 'Posting...' : 'Post Comment'}
                      </span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Responsibility, Assignment History & Audit Trail */}
        <div className="space-y-6">
          {/* Task Ownership & Project Info */}
          <div className="rounded-2xl border border-gray-200/80 bg-white p-5 shadow-sm dark:border-[#242934] dark:bg-[#13161C]">
            <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
              Ownership & Context
            </h3>

            <div className="mt-3 space-y-3 text-xs">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wide text-gray-400">
                  Project
                </p>
                {task.project ? (
                  <Link
                    to={`/projects/${task.project.id}`}
                    className="mt-1 inline-flex items-center gap-1.5 font-semibold text-sky-700 hover:underline dark:text-sky-300"
                  >
                    <FolderKanban className="h-3.5 w-3.5" />
                    <span>{task.project.name}</span>
                  </Link>
                ) : (
                  <p className="mt-1 font-medium text-gray-700 dark:text-gray-300">
                    General / Company Task
                  </p>
                )}
              </div>

              <div>
                <p className="text-[11px] font-medium uppercase tracking-wide text-gray-400">
                  Assigned By (Latest)
                </p>
                {task.assignedBy ? (
                  <div className="mt-1.5 flex items-center gap-2">
                    <Avatar
                      name={task.assignedBy.fullName}
                      src={task.assignedBy.profilePicture}
                      size="sm"
                    />
                    <div>
                      <p className="font-semibold text-gray-900 dark:text-gray-100">
                        {task.assignedBy.fullName}
                      </p>
                      <p className="text-[11px] text-gray-500">
                        {task.assignedBy.roleName}
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="mt-1 text-gray-500">—</p>
                )}
              </div>

              <div>
                <p className="text-[11px] font-medium uppercase tracking-wide text-gray-400">
                  Current Responsible Assignee
                </p>
                <div className="mt-1.5 flex items-center gap-2">
                  <Avatar
                    name={task.assignedTo.fullName}
                    src={task.assignedTo.profilePicture}
                    size="sm"
                  />
                  <div>
                    <p className="font-semibold text-gray-900 dark:text-gray-100">
                      {task.assignedTo.fullName}
                    </p>
                    <p className="text-[11px] text-gray-500">
                      {task.assignedTo.roleName}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Assignment History Timeline */}
          <div className="rounded-2xl border border-gray-200/80 bg-white p-5 shadow-sm dark:border-[#242934] dark:bg-[#13161C]">
            <div className="mb-3 flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-amber-500" />
              <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                Assignment History ({task.assignments.length})
              </h3>
            </div>

            <div className="space-y-3">
              {task.assignments.map((a, idx) => (
                <div
                  key={a.id}
                  className={`rounded-xl border p-3 text-xs ${
                    a.isCurrent
                      ? 'border-amber-300 bg-amber-50/70 dark:border-amber-500/40 dark:bg-amber-500/10'
                      : 'border-gray-100 bg-gray-50/50 dark:border-[#242934] dark:bg-[#0D0F14]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-gray-900 dark:text-gray-100">
                      {idx === 0 ? 'Initial Assignment' : 'Reassignment'}
                    </span>
                    {a.isCurrent && (
                      <span className="rounded bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold text-[#111317]">
                        Current
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-gray-700 dark:text-gray-300">
                    <strong>{a.assignedBy.fullName}</strong> →{' '}
                    <strong>{a.assignedTo.fullName}</strong>
                  </p>
                  {a.assignmentNote && (
                    <p className="mt-1 italic text-gray-500 dark:text-gray-400">
                      “{a.assignmentNote}”
                    </p>
                  )}
                  <p className="mt-1 text-[10px] text-gray-400">
                    {formatTaskDateTime(a.assignedAt)}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Audit Activity History */}
          {canViewHistory && (
            <div className="rounded-2xl border border-gray-200/80 bg-white p-5 shadow-sm dark:border-[#242934] dark:bg-[#13161C]">
              <div className="mb-3 flex items-center gap-2">
                <History className="h-4 w-4 text-amber-500" />
                <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                  Activity History
                </h3>
              </div>

              {activity.length > 0 && (
                <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
                  {activity.map((log) => (
                    <div
                      key={log.id}
                      className="border-l-2 border-gray-200 pl-3 text-xs dark:border-[#242934]"
                    >
                      <p className="font-medium text-gray-800 dark:text-gray-200">
                        {log.description}
                      </p>
                      <p className="text-[10px] text-gray-400">
                        {log.action} · {formatTaskDateTime(log.createdAt)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Modals */}
      <TaskFormModal
        isOpen={editOpen}
        onClose={() => setEditOpen(false)}
        onSaved={(updated, msg) => {
          setTask(updated);
          setSuccessMessage(msg);
          if (canViewHistory) {
            tasksApi.getHistory(updated.id).then(setActivity).catch(() => {});
          }
        }}
        mode="edit"
        initialTask={task}
        allowGeneralTasks={canAllowGeneralTasks}
      />

      <ReassignTaskModal
        task={reassignOpen ? task : null}
        onClose={() => setReassignOpen(false)}
        onReassigned={(updated) => {
          setTask(updated);
          setSuccessMessage(
            `Task reassigned to ${updated.assignedTo.fullName}.`,
          );
          if (canViewHistory) {
            tasksApi.getHistory(updated.id).then(setActivity).catch(() => {});
          }
        }}
      />

      <SubmitReviewModal
        task={submitReviewOpen ? task : null}
        onClose={() => setSubmitReviewOpen(false)}
        onSubmitted={(updated) => {
          setTask(updated);
          setSuccessMessage('Task submitted for review.');
          if (canViewHistory) {
            tasksApi.getHistory(updated.id).then(setActivity).catch(() => {});
          }
        }}
      />

      <ReviewTaskModal
        task={reviewOpen ? task : null}
        onClose={() => setReviewOpen(false)}
        onReviewed={(updated) => {
          setTask(updated);
          setSuccessMessage(
            updated.status === 'COMPLETED'
              ? 'Task approved and marked Completed.'
              : 'Task returned to assignee for changes.',
          );
          if (canViewHistory) {
            tasksApi.getHistory(updated.id).then(setActivity).catch(() => {});
          }
        }}
      />

      <ConfirmDialog
        isOpen={cancelConfirmOpen}
        onClose={() => setCancelConfirmOpen(false)}
        onConfirm={() => void handleConfirmCancel()}
        title="Cancel Task"
        message={`Cancel ${task.taskNumber} ("${task.title}")? Cancelled tasks preserve all assignment history and comments.`}
        confirmLabel="Cancel Task"
        isLoading={cancelling}
        error={cancelError}
      />

      <ConfirmDialog
        isOpen={deleteConfirmOpen}
        onClose={() => {
          setDeleteConfirmOpen(false);
          setDeleteForceMode(false);
          setDeleteError(null);
        }}
        onConfirm={() => void handleConfirmDelete(false)}
        onForceConfirm={() => void handleConfirmDelete(true)}
        forceMode={deleteForceMode}
        forceConfirmText={task.taskNumber}
        title="Delete Task Permanently"
        message={`Permanently delete ${task.taskNumber}? This action cannot be undone.`}
        confirmLabel="Delete Permanently"
        isLoading={deleting}
        error={deleteError}
      />
    </div>
  );
};
