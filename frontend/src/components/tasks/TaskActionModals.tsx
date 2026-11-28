import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Infinity as InfinityIcon,
  RotateCcw,
  Search,
  Send,
} from 'lucide-react';
import { Modal } from '../Modal';
import { Avatar } from '../Avatar';
import { extractApiErrorMessage, tasksApi } from '../../api/client';
import {
  EligibleTaskProject,
  TaskDelegationGrant,
  TaskDetail,
  TaskSummary,
  TaskUserRef,
} from '../../types';

const INPUT_CLASS =
  'w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:border-amber-500 focus:outline-none dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-100';

// ==================== Reassign / Delegate Modal ====================

export const ReassignTaskModal: React.FC<{
  task: TaskSummary | TaskDetail | null;
  onClose: () => void;
  onReassigned: (updated: TaskDetail) => void;
}> = ({ task, onClose, onReassigned }) => {
  const [assignees, setAssignees] = useState<TaskUserRef[]>([]);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<number | ''>('');
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!task) return;
    setError(null);
    setSearch('');
    setSelectedId('');
    setNote('');
    setLoading(true);

    void tasksApi
      .getEligibleAssignees(task.projectId)
      .then(setAssignees)
      .catch(() => setAssignees([]))
      .finally(() => setLoading(false));
  }, [task]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return assignees.filter((u) => {
      if (task && u.id === task.assignedToId) return false;
      if (!q) return true;
      return (
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.roleName.toLowerCase().includes(q)
      );
    });
  }, [assignees, search, task]);

  if (!task) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId) {
      setError('Please select a new assignee.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const updated = await tasksApi.assign(
        task.id,
        Number(selectedId),
        note.trim() || null,
      );
      onReassigned(updated);
      onClose();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={Boolean(task)}
      onClose={onClose}
      title="Reassign / Delegate Task"
      subtitle={`Reassign ${task.taskNumber} ("${task.title}"). Previous assignment history is preserved automatically.`}
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300">
            {error}
          </div>
        )}

        <div className="rounded-xl border border-gray-200/80 bg-gray-50/70 px-3.5 py-2.5 text-xs dark:border-[#242934] dark:bg-[#0D0F14]">
          <span className="text-gray-500 dark:text-gray-400">
            Current Assignee:{' '}
          </span>
          <strong className="font-semibold text-gray-900 dark:text-gray-100">
            {task.assignedTo.fullName}
          </strong>{' '}
          <span className="text-gray-500">({task.assignedTo.roleName})</span>
        </div>

        <div>
          <div className="relative mb-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search eligible assignee..."
              className="w-full rounded-xl border border-gray-200 bg-gray-50/60 py-2 pl-9 pr-3 text-xs text-gray-900 focus:border-amber-500 focus:bg-white focus:outline-none dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-100"
            />
          </div>

          <div className="max-h-48 space-y-1 overflow-y-auto rounded-xl border border-gray-200 bg-gray-50/50 p-1.5 dark:border-[#242934] dark:bg-[#0D0F14]">
            {loading ? (
              <p className="py-4 text-center text-xs text-gray-500">
                Loading eligible employees...
              </p>
            ) : filtered.length === 0 ? (
              <p className="py-4 text-center text-xs text-gray-500">
                No other eligible assignees available in this scope.
              </p>
            ) : (
              filtered.map((u) => {
                const selected = Number(selectedId) === u.id;
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => setSelectedId(u.id)}
                    className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-2 text-left transition ${
                      selected
                        ? 'border-amber-500 bg-amber-50/90 dark:border-amber-500/60 dark:bg-amber-500/15'
                        : 'border-transparent bg-white hover:border-gray-200 dark:bg-[#13161C] dark:hover:border-[#242934]'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Avatar
                        name={u.fullName}
                        src={u.profilePicture}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-gray-900 dark:text-gray-100">
                          {u.fullName}
                        </p>
                        <p className="truncate text-[11px] text-gray-500 dark:text-gray-400">
                          {u.roleName} · {u.email}
                        </p>
                      </div>
                    </div>
                    {selected && (
                      <Check className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
            Delegation / Reassignment Note
          </label>
          <input
            type="text"
            maxLength={500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Reason or instructions for the new assignee..."
            className={INPUT_CLASS}
          />
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-gray-100 pt-3 dark:border-[#242934]">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-[#242934] dark:bg-[#1A1E26] dark:text-gray-200"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting || !selectedId}
            className="rounded-xl bg-[#111317] px-4 py-2 text-sm font-semibold text-white hover:bg-gray-800 disabled:opacity-50 dark:bg-amber-500 dark:text-[#111317] dark:hover:bg-amber-400"
          >
            {submitting ? 'Reassigning...' : 'Confirm Assignment'}
          </button>
        </div>
      </form>
    </Modal>
  );
};

// ==================== Submit For Review Modal ====================

export const SubmitReviewModal: React.FC<{
  task: TaskSummary | TaskDetail | null;
  onClose: () => void;
  onSubmitted: (updated: TaskDetail) => void;
}> = ({ task, onClose, onSubmitted }) => {
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (task) {
      setNote('');
      setError(null);
    }
  }, [task]);

  if (!task) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const updated = await tasksApi.submitReview(task.id, note.trim() || null);
      onSubmitted(updated);
      onClose();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={Boolean(task)}
      onClose={onClose}
      title="Submit Work for Review"
      subtitle={`Submit ${task.taskNumber} ("${task.title}") to move it to In Review.`}
      maxWidthClass="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300">
            {error}
          </div>
        )}
        <div>
          <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            Submission Summary (Optional)
          </label>
          <textarea
            rows={3}
            maxLength={1000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Summarize what was completed, PR links, or test notes..."
            className={INPUT_CLASS}
          />
        </div>
        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-[#242934] dark:bg-[#1A1E26] dark:text-gray-200"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-sm font-semibold text-[#111317] hover:bg-amber-400 disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            {submitting ? 'Submitting...' : 'Submit for Review'}
          </button>
        </div>
      </form>
    </Modal>
  );
};

// ==================== Review (Approve / Reject) Modal ====================

export const ReviewTaskModal: React.FC<{
  task: TaskSummary | TaskDetail | null;
  onClose: () => void;
  onReviewed: (updated: TaskDetail) => void;
}> = ({ task, onClose, onReviewed }) => {
  const [decision, setDecision] = useState<'APPROVE' | 'REJECT'>('APPROVE');
  const [feedback, setFeedback] = useState('');
  const [satisfactionScore, setSatisfactionScore] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (task) {
      setDecision('APPROVE');
      setFeedback('');
      setSatisfactionScore('');
      setError(null);
    }
  }, [task]);

  if (!task) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (decision === 'REJECT' && !feedback.trim()) {
      setError('Please provide feedback explaining why changes are requested.');
      return;
    }
    let parsedScore: number | undefined;
    if (decision === 'APPROVE' && satisfactionScore.trim() !== '') {
      const n = Number(satisfactionScore);
      if (Number.isNaN(n) || n < 0 || n > 100) {
        setError('Satisfaction score must be between 0 and 100.');
        return;
      }
      parsedScore = n;
    }
    setSubmitting(true);
    setError(null);
    try {
      const updated = await tasksApi.review(
        task.id,
        decision,
        feedback.trim() || null,
        parsedScore,
        feedback.trim() || null,
      );
      onReviewed(updated);
      onClose();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={Boolean(task)}
      onClose={onClose}
      title="Review Submitted Task"
      subtitle={`${task.taskNumber}: ${task.title} (Submitted by ${task.assignedTo.fullName})`}
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300">
            {error}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setDecision('APPROVE')}
            className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-left text-xs font-medium transition ${
              decision === 'APPROVE'
                ? 'border-emerald-500 bg-emerald-50 text-emerald-800 dark:border-emerald-500/60 dark:bg-emerald-500/15 dark:text-emerald-300'
                : 'border-gray-200 text-gray-600 hover:bg-gray-50 dark:border-[#242934] dark:text-gray-300'
            }`}
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <div>
              <p className="font-semibold">Approve</p>
              <p className="text-[11px] opacity-80">Mark task Completed</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setDecision('REJECT')}
            className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-left text-xs font-medium transition ${
              decision === 'REJECT'
                ? 'border-rose-500 bg-rose-50 text-rose-800 dark:border-rose-500/60 dark:bg-rose-500/15 dark:text-rose-300'
                : 'border-gray-200 text-gray-600 hover:bg-gray-50 dark:border-[#242934] dark:text-gray-300'
            }`}
          >
            <RotateCcw className="h-4 w-4 shrink-0" />
            <div>
              <p className="font-semibold">Return for Changes</p>
              <p className="text-[11px] opacity-80">Return to In Progress</p>
            </div>
          </button>
        </div>

        {decision === 'APPROVE' && (
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              PM Satisfaction Score (0–100, Recommended)
            </label>
            <input
              type="number"
              min={0}
              max={100}
              step="0.5"
              value={satisfactionScore}
              onChange={(e) => setSatisfactionScore(e.target.value)}
              placeholder="e.g., 88 (prepopulates executive components as Provisional)"
              className={INPUT_CLASS}
            />
          </div>
        )}

        <div>
          <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            Review Feedback{' '}
            {decision === 'REJECT' && <span className="text-rose-500">*</span>}
          </label>
          <textarea
            rows={3}
            maxLength={1000}
            value={feedback}
            onChange={(e) => setFeedback(e.target.value)}
            placeholder={
              decision === 'APPROVE'
                ? 'Optional approval comments...'
                : 'Describe required fixes or adjustments...'
            }
            className={INPUT_CLASS}
          />
        </div>

        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-[#242934] dark:bg-[#1A1E26] dark:text-gray-200"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className={`rounded-xl px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 ${
              decision === 'APPROVE'
                ? 'bg-emerald-600 hover:bg-emerald-700'
                : 'bg-rose-600 hover:bg-rose-700'
            }`}
          >
            {submitting
              ? 'Submitting...'
              : decision === 'APPROVE'
                ? 'Approve & Complete'
                : 'Return to Developer'}
          </button>
        </div>
      </form>
    </Modal>
  );
};

// ==================== Grant Project Delegation Modal ====================

export const GrantDelegationModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  onGranted: (grant: TaskDelegationGrant) => void;
}> = ({ isOpen, onClose, onGranted }) => {
  const [projects, setProjects] = useState<EligibleTaskProject[]>([]);
  const [projectId, setProjectId] = useState<number | ''>('');
  const [members, setMembers] = useState<TaskUserRef[]>([]);
  const [userId, setUserId] = useState<number | ''>('');
  const [permissionSlug, setPermissionSlug] = useState<
    'tasks.delegate' | 'tasks.manage_team_tasks'
  >('tasks.delegate');
  const [grantMode, setGrantMode] = useState<'TEMPORARY' | 'PERMANENT'>(
    'TEMPORARY',
  );
  const [expiresAtLocal, setExpiresAtLocal] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setReason('');
    setUserId('');
    setPermissionSlug('tasks.delegate');
    setGrantMode('TEMPORARY');

    const nextWeek = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const pad = (n: number) => String(n).padStart(2, '0');
    setExpiresAtLocal(
      `${nextWeek.getFullYear()}-${pad(nextWeek.getMonth() + 1)}-${pad(nextWeek.getDate())}T${pad(nextWeek.getHours())}:${pad(nextWeek.getMinutes())}`,
    );

    void tasksApi
      .getAssignableProjects()
      .then((list) => {
        setProjects(list);
        if (list.length > 0) {
          setProjectId(list[0].id);
        }
      })
      .catch(() => setProjects([]));
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !projectId) {
      setMembers([]);
      return;
    }
    const selectedProj = projects.find((p) => p.id === Number(projectId));
    void tasksApi
      .getEligibleAssignees(Number(projectId))
      .then((list) =>
        setMembers(list.filter((u) => u.id !== selectedProj?.pmId)),
      )
      .catch(() => setMembers([]));
  }, [isOpen, projectId, projects]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!projectId || !userId) {
      setError('Please select a project and a team member.');
      return;
    }
    if (!reason.trim()) {
      setError('Please provide a reason for granting project delegation.');
      return;
    }

    let isoExpiry: string | null = null;
    if (grantMode === 'TEMPORARY') {
      const parsed = new Date(expiresAtLocal);
      if (!expiresAtLocal || Number.isNaN(parsed.getTime()) || parsed <= new Date()) {
        setError('Expiration date must be in the future.');
        return;
      }
      isoExpiry = parsed.toISOString();
    }

    setSubmitting(true);
    try {
      const grant = await tasksApi.grantDelegation({
        userId: Number(userId),
        projectId: Number(projectId),
        permissionSlug,
        expiresAt: isoExpiry,
        reason: reason.trim(),
      });
      onGranted(grant);
      onClose();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Delegate Team Task Authority"
      subtitle="Temporarily authorize a team member to delegate or coordinate tasks strictly within one project."
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300">
            {error}
          </div>
        )}

        <div>
          <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            Project Scope <span className="text-rose-500">*</span>
          </label>
          <select
            value={projectId}
            onChange={(e) => {
              setProjectId(e.target.value ? Number(e.target.value) : '');
              setUserId('');
            }}
            className={INPUT_CLASS}
          >
            {projects.length === 0 ? (
              <option value="">No active projects available</option>
            ) : (
              projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.teamName ?? 'No Team'})
                </option>
              ))
            )}
          </select>
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            Team Member <span className="text-rose-500">*</span>
          </label>
          <select
            value={userId}
            onChange={(e) =>
              setUserId(e.target.value ? Number(e.target.value) : '')
            }
            className={INPUT_CLASS}
          >
            <option value="">Select team member...</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.fullName} ({m.roleName})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            Delegated Capability
          </label>
          <select
            value={permissionSlug}
            onChange={(e) =>
              setPermissionSlug(
                e.target.value as 'tasks.delegate' | 'tasks.manage_team_tasks',
              )
            }
            className={INPUT_CLASS}
          >
            <option value="tasks.delegate">
              Delegate Tasks (Create & assign within this project team)
            </option>
            <option value="tasks.manage_team_tasks">
              Manage Team Tasks (Full task coordination within this project)
            </option>
          </select>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => setGrantMode('TEMPORARY')}
            className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-medium ${
              grantMode === 'TEMPORARY'
                ? 'border-gray-900 bg-gray-50 text-gray-900 dark:border-amber-400 dark:bg-amber-500/15 dark:text-amber-300'
                : 'border-gray-200 text-gray-600 dark:border-[#242934] dark:text-gray-300'
            }`}
          >
            <Clock className="h-4 w-4 shrink-0" />
            <span>Temporary</span>
          </button>
          <button
            type="button"
            onClick={() => setGrantMode('PERMANENT')}
            className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-medium ${
              grantMode === 'PERMANENT'
                ? 'border-gray-900 bg-gray-50 text-gray-900 dark:border-amber-400 dark:bg-amber-500/15 dark:text-amber-300'
                : 'border-gray-200 text-gray-600 dark:border-[#242934] dark:text-gray-300'
            }`}
          >
            <InfinityIcon className="h-4 w-4 shrink-0" />
            <span>Until Revoked</span>
          </button>
        </div>

        {grantMode === 'TEMPORARY' && (
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
              Expires At <span className="text-rose-500">*</span>
            </label>
            <input
              type="datetime-local"
              value={expiresAtLocal}
              onChange={(e) => setExpiresAtLocal(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
        )}

        <div>
          <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            Reason <span className="text-rose-500">*</span>
          </label>
          <input
            type="text"
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g., Coordinate DhakaPay webhook sprint while PM is on travel"
            className={INPUT_CLASS}
          />
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-gray-100 pt-3 dark:border-[#242934]">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-[#242934] dark:bg-[#1A1E26] dark:text-gray-200"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting || !userId || !projectId}
            className="rounded-xl bg-[#111317] px-4 py-2 text-sm font-semibold text-white hover:bg-gray-800 disabled:opacity-50 dark:bg-amber-500 dark:text-[#111317] dark:hover:bg-amber-400"
          >
            {submitting ? 'Granting...' : 'Grant Delegation'}
          </button>
        </div>
      </form>
    </Modal>
  );
};
