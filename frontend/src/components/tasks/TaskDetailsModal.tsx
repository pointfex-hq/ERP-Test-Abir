import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  Ban,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FolderKanban,
  History,
  Link2,
  MessageSquare,
  Pencil,
  Plus,
  Send,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  extractApiErrorMessage,
  isConflictError,
  tasksApi,
} from '../../api/client';
import {
  AuditLogDetail,
  PERMISSIONS,
  TaskDetail,
  TaskStatus,
} from '../../types';
import { hasAnyPermission } from '../../utils/permissions';
import { Avatar } from '../Avatar';
import { ConfirmDialog } from '../ConfirmDialog';
import {
  formatTaskDateTime,
  formatTaskDeadline,
  TaskPriorityBadge,
  TaskStatusBadge,
} from './TaskBadges';
import { TaskFormModal } from './TaskFormModal';
import {
  ReassignTaskModal,
  ReviewTaskModal,
  SubmitReviewModal,
} from './TaskActionModals';
import { TaskPerformancePanel } from '../performance/TaskPerformancePanel';

interface TaskDetailsModalProps {
  taskId: number | null;
  onClose: () => void;
  onTaskChanged: (message?: string) => void;
}

const INPUT_CLASS =
  'w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:border-amber-500 focus:outline-none dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-100';

export const TaskDetailsModal: React.FC<TaskDetailsModalProps> = ({
  taskId,
  onClose,
  onTaskChanged,
}) => {
  const { user } = useAuth();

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
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Advanced collapsible history
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [advancedTab, setAdvancedTab] = useState<'assignments' | 'activity'>(
    'assignments',
  );

  // Action sub-modals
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

  // Comments & Attachments
  const [commentInput, setCommentInput] = useState('');
  const [commentSubmitting, setCommentSubmitting] = useState(false);
  const [attachOpen, setAttachOpen] = useState(false);
  const [attachName, setAttachName] = useState('');
  const [attachUrl, setAttachUrl] = useState('');
  const [attachSubmitting, setAttachSubmitting] = useState(false);
  const [attachError, setAttachError] = useState<string | null>(null);

  const loadTask = useCallback(async () => {
    if (!taskId) return;
    setLoading(true);
    setError(null);
    try {
      const detail = await tasksApi.getById(taskId);
      setTask(detail);
      if (canViewHistory) {
        tasksApi.getHistory(taskId).then(setActivity).catch(() => setActivity([]));
      }
    } catch (err) {
      setError(extractApiErrorMessage(err));
      setTask(null);
    } finally {
      setLoading(false);
    }
  }, [taskId, canViewHistory]);

  useEffect(() => {
    if (!taskId) {
      setTask(null);
      setError(null);
      setFeedback(null);
      setShowAdvanced(false);
      setAttachOpen(false);
      return;
    }
    void loadTask();
  }, [taskId, loadTask]);

  useEffect(() => {
    if (!taskId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === 'Escape' &&
        !editOpen &&
        !reassignOpen &&
        !submitReviewOpen &&
        !reviewOpen &&
        !cancelConfirmOpen &&
        !deleteConfirmOpen
      ) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    taskId,
    onClose,
    editOpen,
    reassignOpen,
    submitReviewOpen,
    reviewOpen,
    cancelConfirmOpen,
    deleteConfirmOpen,
  ]);

  useEffect(() => {
    if (!feedback) return;
    const t = setTimeout(() => setFeedback(null), 4000);
    return () => clearTimeout(t);
  }, [feedback]);

  if (!taskId) return null;

  const handleStatusChange = async (nextStatus: TaskStatus) => {
    if (!task) return;
    setError(null);
    try {
      const updated = await tasksApi.changeStatus(task.id, nextStatus);
      setTask(updated);
      setFeedback(`Status updated to ${nextStatus.replace('_', ' ')}.`);
      onTaskChanged();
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
      setFeedback(`Task ${updated.taskNumber} cancelled.`);
      onTaskChanged();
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
      const num = task.taskNumber;
      await tasksApi.remove(task.id, force);
      setDeleteConfirmOpen(false);
      setDeleteForceMode(false);
      onTaskChanged(`Task ${num} permanently deleted.`);
      onClose();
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
    setError(null);
    try {
      await tasksApi.addComment(task.id, commentInput.trim());
      setCommentInput('');
      await loadTask();
      onTaskChanged();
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
      onTaskChanged();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    }
  };

  const handleAddAttachment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!task) return;
    setAttachSubmitting(true);
    setAttachError(null);
    try {
      await tasksApi.addAttachment(task.id, {
        fileName: attachName.trim(),
        fileUrl: attachUrl.trim(),
      });
      setAttachOpen(false);
      setAttachName('');
      setAttachUrl('');
      await loadTask();
      onTaskChanged();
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
      onTaskChanged();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    }
  };

  const caps = task?.capabilities;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-0 backdrop-blur-[2px] sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="flex h-full w-full flex-col overflow-hidden bg-white shadow-2xl dark:border-[#242934] dark:bg-[#13161C] sm:h-auto sm:max-h-[90vh] sm:max-w-3xl sm:rounded-2xl sm:border sm:border-gray-200"
        role="dialog"
        aria-modal="true"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-gray-100 px-5 py-4 dark:border-[#242934] sm:px-6">
          <div className="min-w-0 flex-1">
            {task ? (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-gray-100 px-2 py-0.5 font-mono text-xs font-semibold text-gray-700 dark:bg-[#1A1E26] dark:text-gray-300">
                    {task.taskNumber}
                  </span>
                  <TaskStatusBadge status={task.status} />
                  <TaskPriorityBadge priority={task.priority} />
                  {task.isOverdue && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
                      <AlertTriangle className="h-3 w-3" />
                      Overdue
                    </span>
                  )}
                </div>
                <h2 className="mt-2 text-lg font-bold leading-snug text-gray-900 dark:text-gray-100">
                  {task.title}
                </h2>
              </>
            ) : (
              <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                Task Details
              </h2>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {task && caps?.canEdit && (
              <button
                type="button"
                onClick={() => setEditOpen(true)}
                className="inline-flex items-center gap-1 rounded-xl border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700 transition hover:bg-gray-50 dark:border-[#242934] dark:bg-[#1A1E26] dark:text-gray-200"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>Edit</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-white/10 dark:hover:text-gray-200"
              aria-label="Close modal"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
          {loading && !task ? (
            <div className="flex items-center justify-center py-16">
              <div className="h-7 w-7 animate-spin rounded-full border-2 border-gray-200 border-t-amber-500 dark:border-[#242934]" />
            </div>
          ) : error && !task ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300">
              {error}
            </div>
          ) : task ? (
            <>
              {feedback && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
                  <span className="flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    {feedback}
                  </span>
                  <button
                    type="button"
                    onClick={() => setFeedback(null)}
                    className="rounded p-0.5 hover:bg-emerald-100"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {error && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300">
                  {error}
                </div>
              )}

              {/* Contextual Actions */}
              {caps &&
                (caps.canChangeStatus ||
                  caps.canSubmitReview ||
                  caps.canReview ||
                  caps.canReassign ||
                  caps.canCancel ||
                  caps.canDelete) && (
                  <div className="flex flex-wrap items-center gap-2 rounded-xl border border-gray-100 bg-gray-50/70 p-3 dark:border-[#242934] dark:bg-[#0D0F14]">
                    {caps.canChangeStatus && task.status === 'TODO' && (
                      <button
                        type="button"
                        onClick={() => void handleStatusChange('IN_PROGRESS')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
                      >
                        <Activity className="h-3.5 w-3.5" />
                        <span>Move to In Progress</span>
                      </button>
                    )}

                    {caps.canChangeStatus && task.status === 'BLOCKED' && (
                      <button
                        type="button"
                        onClick={() => void handleStatusChange('IN_PROGRESS')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
                      >
                        <Activity className="h-3.5 w-3.5" />
                        <span>Resume Work</span>
                      </button>
                    )}

                    {caps.canChangeStatus && task.status === 'IN_PROGRESS' && (
                      <button
                        type="button"
                        onClick={() => void handleStatusChange('BLOCKED')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300"
                      >
                        <AlertTriangle className="h-3.5 w-3.5" />
                        <span>Mark Blocked</span>
                      </button>
                    )}

                    {caps.canSubmitReview && (
                      <button
                        type="button"
                        onClick={() => setSubmitReviewOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-[#111317] hover:bg-amber-400"
                      >
                        <Send className="h-3.5 w-3.5" />
                        <span>Submit for Review</span>
                      </button>
                    )}

                    {caps.canReview && (
                      <button
                        type="button"
                        onClick={() => setReviewOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Review Work</span>
                      </button>
                    )}

                    {caps.canReassign && (
                      <button
                        type="button"
                        onClick={() => setReassignOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 dark:border-[#242934] dark:bg-[#13161C] dark:text-gray-200"
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        <span>Reassign</span>
                      </button>
                    )}

                    {caps.canCancel && (
                      <button
                        type="button"
                        onClick={() => {
                          setCancelError(null);
                          setCancelConfirmOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300"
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
                        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Delete</span>
                      </button>
                    )}
                  </div>
                )}

              {/* Main Info Grid */}
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-gray-200/80 bg-gray-50/40 p-4 text-xs dark:border-[#242934] dark:bg-[#0D0F14] sm:grid-cols-2">
                <div>
                  <span className="text-[11px] font-medium uppercase tracking-wide text-gray-400">
                    Project
                  </span>
                  <div className="mt-1">
                    {task.project ? (
                      <Link
                        to={`/projects/${task.project.id}`}
                        className="inline-flex items-center gap-1.5 font-semibold text-sky-700 hover:underline dark:text-sky-300"
                      >
                        <FolderKanban className="h-3.5 w-3.5" />
                        <span>{task.project.name}</span>
                      </Link>
                    ) : (
                      <span className="font-medium text-gray-700 dark:text-gray-300">
                        General / Company Task
                      </span>
                    )}
                  </div>
                </div>

                <div>
                  <span className="text-[11px] font-medium uppercase tracking-wide text-gray-400">
                    Deadline
                  </span>
                  <div className="mt-1 flex items-center gap-1.5 font-semibold text-gray-800 dark:text-gray-200">
                    <CalendarClock className="h-3.5 w-3.5 text-amber-500" />
                    <span
                      className={
                        task.isOverdue ? 'text-rose-600 dark:text-rose-400' : ''
                      }
                    >
                      {formatTaskDeadline(task.deadline)}
                    </span>
                  </div>
                </div>

                <div>
                  <span className="text-[11px] font-medium uppercase tracking-wide text-gray-400">
                    Current Assignee
                  </span>
                  <div className="mt-1.5 flex items-center gap-2">
                    <Avatar
                      name={task.assignedTo.fullName}
                      src={task.assignedTo.profilePicture}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-gray-900 dark:text-gray-100">
                        {task.assignedTo.fullName}
                      </p>
                      <p className="truncate text-[11px] text-gray-500">
                        {task.assignedTo.roleName}
                      </p>
                    </div>
                  </div>
                </div>

                <div>
                  <span className="text-[11px] font-medium uppercase tracking-wide text-gray-400">
                    Assigned By
                  </span>
                  {task.assignedBy ? (
                    <div className="mt-1.5 flex items-center gap-2">
                      <Avatar
                        name={task.assignedBy.fullName}
                        src={task.assignedBy.profilePicture}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-gray-900 dark:text-gray-100">
                          {task.assignedBy.fullName}
                        </p>
                        <p className="truncate text-[11px] text-gray-500">
                          {task.assignedBy.roleName}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-1 text-gray-500">—</p>
                  )}
                </div>
              </div>

              {/* Description */}
              {task.description && (
                <div className="rounded-xl border border-gray-200/80 bg-gray-50/80 p-3.5 dark:border-[#242934] dark:bg-[#0D0F14]">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                    Description
                  </h3>
                  <p className="mt-1.5 whitespace-pre-wrap text-sm font-medium leading-relaxed text-gray-800 dark:text-gray-200">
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
                  onTaskChanged();
                }}
              />

              {/* Attachments & Links */}
              <div className="border-t border-gray-100 pt-4 dark:border-[#242934]">
                <div className="mb-2.5 flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Link2 className="h-4 w-4 text-amber-500" />
                    <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                      Attachments & Links ({task.attachments.length})
                    </h3>
                  </div>
                  {caps?.canAttach && (
                    <button
                      type="button"
                      onClick={() => {
                        setAttachError(null);
                        setAttachOpen((p) => !p);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#111317] px-2.5 py-1 text-xs font-semibold text-white hover:bg-gray-800 dark:bg-amber-500 dark:text-[#111317]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add Link</span>
                    </button>
                  )}
                </div>

                {attachOpen && (
                  <form
                    onSubmit={handleAddAttachment}
                    className="mb-3 space-y-2.5 rounded-xl border border-gray-200 bg-gray-50/70 p-3 dark:border-[#242934] dark:bg-[#0D0F14]"
                  >
                    {attachError && (
                      <p className="text-xs font-medium text-rose-600">
                        {attachError}
                      </p>
                    )}
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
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
                        className="rounded-lg border border-gray-200 px-2.5 py-1 text-xs font-medium text-gray-600 dark:border-[#242934] dark:text-gray-300"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={attachSubmitting}
                        className="rounded-lg bg-amber-500 px-2.5 py-1 text-xs font-semibold text-[#111317]"
                      >
                        {attachSubmitting ? 'Saving...' : 'Save'}
                      </button>
                    </div>
                  </form>
                )}

                {task.attachments.length > 0 && (
                  <div className="divide-y divide-gray-100 dark:divide-[#242934]">
                    {task.attachments.map((att) => (
                      <div
                        key={att.id}
                        className="flex items-center justify-between gap-2 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <a
                            href={att.fileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-sky-700 hover:underline dark:text-sky-300"
                          >
                            <span className="truncate">{att.fileName}</span>
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </a>
                          <p className="truncate text-[11px] text-gray-500 dark:text-gray-400">
                            {att.fileUrl}
                          </p>
                        </div>
                        {(user?.isProtected ||
                          att.uploadedBy.id === user?.id) && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteAttachment(att.id)}
                            title="Remove attachment"
                            className="rounded p-1 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/15"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Comments & Updates */}
              <div className="border-t border-gray-100 pt-4 dark:border-[#242934]">
                <div className="mb-2.5 flex items-center gap-1.5">
                  <MessageSquare className="h-4 w-4 text-amber-500" />
                  <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                    Comments & Updates ({task.comments.length})
                  </h3>
                </div>

                <div className="space-y-2.5">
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
                              className="rounded p-1 text-gray-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                        <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-gray-700 dark:text-gray-300">
                          {c.content}
                        </p>
                      </div>
                    ))}

                  {caps?.canComment && (
                    <form onSubmit={handleAddComment} className="space-y-2 pt-1">
                      <textarea
                        rows={2}
                        value={commentInput}
                        onChange={(e) => setCommentInput(e.target.value)}
                        placeholder="Add a progress update or comment..."
                        className={INPUT_CLASS}
                      />
                      <div className="flex justify-end">
                        <button
                          type="submit"
                          disabled={commentSubmitting || !commentInput.trim()}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#111317] px-3 py-1.5 text-xs font-semibold text-white hover:bg-gray-800 disabled:opacity-50 dark:bg-amber-500 dark:text-[#111317]"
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

              {/* Collapsible Advanced History (Assignment History & Activity History) */}
              <div className="border-t border-gray-100 pt-3 dark:border-[#242934]">
                <button
                  type="button"
                  onClick={() => setShowAdvanced((prev) => !prev)}
                  className="flex w-full items-center justify-between rounded-xl px-2 py-2 text-xs font-semibold text-gray-600 transition hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-white/5"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <History className="h-4 w-4 text-gray-400" />
                    <span>
                      Assignment & Activity History ({task.assignments.length}{' '}
                      assignments{canViewHistory ? `, ${activity.length} events` : ''})
                    </span>
                  </span>
                  {showAdvanced ? (
                    <ChevronDown className="h-4 w-4" />
                  ) : (
                    <ChevronRight className="h-4 w-4" />
                  )}
                </button>

                {showAdvanced && (
                  <div className="mt-2 space-y-3 rounded-xl border border-gray-100 bg-gray-50/50 p-3.5 dark:border-[#242934] dark:bg-[#0D0F14]">
                    <div className="flex items-center gap-2 border-b border-gray-200/70 pb-2 dark:border-[#242934]">
                      <button
                        type="button"
                        onClick={() => setAdvancedTab('assignments')}
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                          advancedTab === 'assignments'
                            ? 'bg-[#111317] text-white dark:bg-amber-500 dark:text-[#111317]'
                            : 'text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-white/5'
                        }`}
                      >
                        <UserCheck className="h-3.5 w-3.5" />
                        <span>Assignment History</span>
                      </button>
                      {canViewHistory && (
                        <button
                          type="button"
                          onClick={() => setAdvancedTab('activity')}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                            advancedTab === 'activity'
                              ? 'bg-[#111317] text-white dark:bg-amber-500 dark:text-[#111317]'
                              : 'text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-white/5'
                          }`}
                        >
                          <History className="h-3.5 w-3.5" />
                          <span>Activity History</span>
                        </button>
                      )}
                    </div>

                    {advancedTab === 'assignments' ? (
                      <div className="space-y-2">
                        {task.assignments.map((a, idx) => (
                          <div
                            key={a.id}
                            className={`rounded-lg border p-2.5 text-xs ${
                              a.isCurrent
                                ? 'border-amber-300 bg-amber-50/70 dark:border-amber-500/40 dark:bg-amber-500/10'
                                : 'border-gray-200/70 bg-white dark:border-[#242934] dark:bg-[#13161C]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-gray-800 dark:text-gray-100">
                                {idx === 0
                                  ? 'Initial Assignment'
                                  : 'Reassignment'}
                              </span>
                              <span className="text-[10px] text-gray-400">
                                {formatTaskDateTime(a.assignedAt)}
                              </span>
                            </div>
                            <p className="mt-0.5 text-gray-700 dark:text-gray-300">
                              <strong>{a.assignedBy.fullName}</strong> →{' '}
                              <strong>{a.assignedTo.fullName}</strong>
                            </p>
                            {a.assignmentNote && (
                              <p className="mt-0.5 italic text-gray-500 dark:text-gray-400">
                                “{a.assignmentNote}”
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : activity.length === 0 ? null : (
                      <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                        {activity.map((log) => (
                          <div
                            key={log.id}
                            className="border-l-2 border-gray-200 pl-2.5 text-xs dark:border-[#242934]"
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
            </>
          ) : null}
        </div>
      </div>

      {/* Sub-Modals */}
      {task && (
        <>
          <TaskFormModal
            isOpen={editOpen}
            onClose={() => setEditOpen(false)}
            onSaved={(updated, msg) => {
              setTask(updated);
              setFeedback(msg);
              onTaskChanged();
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
              setFeedback(
                `Task reassigned to ${updated.assignedTo.fullName}.`,
              );
              onTaskChanged();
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
              setFeedback('Submitted work for review.');
              onTaskChanged();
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
              setFeedback(
                updated.status === 'COMPLETED'
                  ? 'Task approved and completed.'
                  : 'Task returned for changes.',
              );
              onTaskChanged();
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
            message={`Cancel ${task.taskNumber} ("${task.title}")? Cancelled tasks remain preserved in history.`}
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
        </>
      )}
    </div>
  );
};
