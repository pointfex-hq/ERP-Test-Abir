import React, { useEffect, useMemo, useState } from 'react';
import { Briefcase, Check, Search, UsersRound } from 'lucide-react';
import { Modal } from '../Modal';
import { Avatar } from '../Avatar';
import { extractApiErrorMessage, tasksApi } from '../../api/client';
import {
  EligibleTaskProject,
  TASK_WEIGHT_PRESET_MAP,
  TaskDetail,
  TaskPriority,
  TaskSummary,
  TaskUserRef,
  TaskWeightCategory,
} from '../../types';

interface TaskFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: (task: TaskDetail, message: string) => void;
  mode: 'create' | 'edit';
  initialTask?: TaskSummary | TaskDetail | null;
  allowGeneralTasks?: boolean;
}

function toDateInputValue(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

const INPUT_CLASS =
  'w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:border-amber-500 focus:outline-none dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-100';

export const TaskFormModal: React.FC<TaskFormModalProps> = ({
  isOpen,
  onClose,
  onSaved,
  mode,
  initialTask = null,
  allowGeneralTasks = true,
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [projectId, setProjectId] = useState<number | ''>('');
  const [assignedToId, setAssignedToId] = useState<number | ''>('');
  const [priority, setPriority] = useState<TaskPriority>('MEDIUM');
  const [deadline, setDeadline] = useState('');
  const [weightCategory, setWeightCategory] =
    useState<TaskWeightCategory>('MEDIUM');
  const [customWeight, setCustomWeight] = useState<string>('2');

  const [projects, setProjects] = useState<EligibleTaskProject[]>([]);
  const [assignees, setAssignees] = useState<TaskUserRef[]>([]);
  const [assigneeSearch, setAssigneeSearch] = useState('');
  const [loadingOptions, setLoadingOptions] = useState(false);
  const [loadingAssignees, setLoadingAssignees] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setAssigneeSearch('');

    if (mode === 'edit' && initialTask) {
      setTitle(initialTask.title);
      setDescription(initialTask.description ?? '');
      setProjectId(initialTask.projectId ?? '');
      setAssignedToId(initialTask.assignedToId);
      setPriority(initialTask.priority);
      setDeadline(toDateInputValue(initialTask.deadline));
      return;
    }

    setTitle('');
    setDescription('');
    setProjectId('');
    setAssignedToId('');
    setPriority('MEDIUM');
    setDeadline('');
    setWeightCategory('MEDIUM');
    setCustomWeight('2');

    setLoadingOptions(true);
    void tasksApi
      .getAssignableProjects()
      .then((list) => {
        setProjects(list);
        if (!allowGeneralTasks && list.length > 0) {
          setProjectId(list[0].id);
        }
      })
      .catch(() => setProjects([]))
      .finally(() => setLoadingOptions(false));
  }, [isOpen, mode, initialTask, allowGeneralTasks]);

  useEffect(() => {
    if (!isOpen || mode !== 'create') return;
    const pid = projectId === '' ? null : Number(projectId);
    if (!allowGeneralTasks && pid === null) {
      setAssignees([]);
      return;
    }

    setLoadingAssignees(true);
    void tasksApi
      .getEligibleAssignees(pid)
      .then((list) => {
        setAssignees(list);
        setAssignedToId((prev) =>
          prev && list.some((u) => u.id === prev) ? prev : '',
        );
      })
      .catch(() => setAssignees([]))
      .finally(() => setLoadingAssignees(false));
  }, [isOpen, mode, projectId, allowGeneralTasks]);

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === Number(projectId)) ?? null,
    [projects, projectId],
  );

  const filteredAssignees = useMemo(() => {
    const q = assigneeSearch.trim().toLowerCase();
    if (!q) return assignees;
    return assignees.filter(
      (u) =>
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.roleName.toLowerCase().includes(q),
    );
  }, [assignees, assigneeSearch]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!title.trim()) {
      setError('Task title is required.');
      return;
    }

    if (mode === 'create' && !assignedToId) {
      setError('Please select a responsible assignee.');
      return;
    }

    const effectiveWeight =
      weightCategory === 'CUSTOM'
        ? Number(customWeight)
        : TASK_WEIGHT_PRESET_MAP[weightCategory];

    if (
      mode === 'create' &&
      weightCategory === 'CUSTOM' &&
      (Number.isNaN(effectiveWeight) || effectiveWeight < 0.5 || effectiveWeight > 100)
    ) {
      setError('Custom weight must be between 0.5 and 100.');
      return;
    }

    const deadlineIso = deadline ? `${deadline}T17:00:00.000Z` : null;

    setSubmitting(true);
    try {
      if (mode === 'create') {
        const created = await tasksApi.create({
          title: title.trim(),
          description: description.trim() || null,
          projectId: projectId === '' ? null : Number(projectId),
          assignedToId: Number(assignedToId),
          priority,
          deadline: deadlineIso,
          weightCategory,
          ...(weightCategory === 'CUSTOM'
            ? { proposedWeight: effectiveWeight }
            : {}),
        });
        onSaved(created, `Task ${created.taskNumber} created and assigned.`);
      } else if (initialTask) {
        const updated = await tasksApi.update(initialTask.id, {
          title: title.trim(),
          description: description.trim() || null,
          priority,
          deadline: deadlineIso,
        });
        onSaved(updated, `Task ${updated.taskNumber} updated.`);
      }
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
      title={mode === 'create' ? 'Create & Assign Task' : 'Edit Task'}
      subtitle={
        mode === 'create'
          ? 'Assign a project-linked task or a general company task with full accountability.'
          : `Update details, priority, or deadline for ${initialTask?.taskNumber ?? 'task'}.`
      }
      maxWidthClass="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300">
            {error}
          </div>
        )}

        <div>
          <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            Task Title <span className="text-rose-500">*</span>
          </label>
          <input
            type="text"
            required
            maxLength={200}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Implement bKash Webhook Signature Check"
            className={INPUT_CLASS}
          />
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            Description
          </label>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Add requirements, acceptance criteria, or context..."
            className={INPUT_CLASS}
          />
        </div>

        {mode === 'create' && (
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              Project Association
            </label>
            <select
              value={projectId}
              disabled={loadingOptions}
              onChange={(e) =>
                setProjectId(e.target.value ? Number(e.target.value) : '')
              }
              className={INPUT_CLASS}
            >
              {allowGeneralTasks && (
                <option value="">General / Company Task (No Project)</option>
              )}
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>

            {selectedProject ? (
              <div className="mt-2 flex flex-wrap items-center gap-3 rounded-xl border border-amber-200/80 bg-amber-50/70 px-3 py-2 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                <span className="inline-flex items-center gap-1 font-medium">
                  <UsersRound className="h-3.5 w-3.5" />
                  Team: {selectedProject.teamName ?? '—'}
                </span>
                <span className="inline-flex items-center gap-1 font-medium">
                  <Briefcase className="h-3.5 w-3.5" />
                  PM: {selectedProject.pmName ?? '—'}
                </span>
              </div>
            ) : (
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                Tracked as a company-wide / executive general task.
              </p>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              Priority
            </label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as TaskPriority)}
              className={INPUT_CLASS}
            >
              <option value="LOW">Low</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
              <option value="URGENT">Urgent</option>
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              Deadline
            </label>
            <input
              type="date"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
        </div>

        {mode === 'create' && (
          <>
            <div className="rounded-xl border border-gray-200/80 bg-gray-50/70 p-3 dark:border-[#242934] dark:bg-[#0D0F14]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-semibold uppercase tracking-wide text-gray-600 dark:text-gray-300">
                  Task Weight Proposal <span className="text-rose-500">*</span>
                </label>
                <span className="rounded-lg bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                  Proposed XP:{' '}
                  {weightCategory === 'CUSTOM'
                    ? Number.isFinite(Number(customWeight)) && Number(customWeight) > 0
                      ? Math.round(Number(customWeight) * 10)
                      : 0
                    : TASK_WEIGHT_PRESET_MAP[weightCategory] * 10}{' '}
                  XP (CHRO Review)
                </span>
              </div>

              <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-5">
                {(
                  [
                    { key: 'SMALL', label: 'Small', sub: 'W:1 · 10 XP' },
                    { key: 'MEDIUM', label: 'Medium', sub: 'W:3 · 30 XP' },
                    { key: 'LARGE', label: 'Large', sub: 'W:5 · 50 XP' },
                    { key: 'CRITICAL', label: 'Critical', sub: 'W:7 · 70 XP' },
                    { key: 'CUSTOM', label: 'Custom', sub: 'Weight × 10' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setWeightCategory(opt.key)}
                    className={`rounded-lg border px-2 py-1.5 text-left transition ${
                      weightCategory === opt.key
                        ? 'border-amber-500 bg-amber-50 text-amber-900 dark:border-amber-500/60 dark:bg-amber-500/15 dark:text-amber-200'
                        : 'border-gray-200 bg-white text-gray-700 hover:border-gray-300 dark:border-[#242934] dark:bg-[#13161C] dark:text-gray-300'
                    }`}
                  >
                    <p className="text-xs font-semibold">{opt.label}</p>
                    <p className="text-[10px] opacity-80">{opt.sub}</p>
                  </button>
                ))}
              </div>

              {weightCategory === 'CUSTOM' && (
                <div className="mt-2.5">
                  <input
                    type="number"
                    min={0.5}
                    max={100}
                    step="0.5"
                    value={customWeight}
                    onChange={(e) => setCustomWeight(e.target.value)}
                    placeholder="Custom numeric weight (e.g., 4)"
                    className={INPUT_CLASS}
                  />
                </div>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                Assign To <span className="text-rose-500">*</span>
              </label>

              <div className="relative mb-2">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  value={assigneeSearch}
                  onChange={(e) => setAssigneeSearch(e.target.value)}
                  placeholder="Search eligible employees..."
                  className="w-full rounded-xl border border-gray-200 bg-gray-50/70 py-2 pl-9 pr-3 text-xs text-gray-900 placeholder:text-gray-400 focus:border-amber-500 focus:bg-white focus:outline-none dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-100"
                />
              </div>

              <div className="max-h-44 space-y-1 overflow-y-auto rounded-xl border border-gray-200 bg-gray-50/50 p-1.5 dark:border-[#242934] dark:bg-[#0D0F14]">
                {loadingAssignees ? (
                  <p className="py-4 text-center text-xs text-gray-500">
                    Loading eligible assignees...
                  </p>
                ) : filteredAssignees.length === 0 ? (
                  <p className="py-4 text-center text-xs text-gray-500">
                    No eligible employees within your permitted scope for this selection.
                  </p>
                ) : (
                  filteredAssignees.map((u) => {
                    const selected = Number(assignedToId) === u.id;
                    return (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => setAssignedToId(u.id)}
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
          </>
        )}

        <div className="flex items-center justify-end gap-2.5 border-t border-gray-100 pt-4 dark:border-[#242934]">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50 disabled:opacity-50 dark:border-[#242934] dark:bg-[#1A1E26] dark:text-gray-200"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-xl bg-[#111317] px-4 py-2 text-sm font-semibold text-white transition hover:bg-gray-800 disabled:opacity-50 dark:bg-amber-500 dark:text-[#111317] dark:hover:bg-amber-400"
          >
            {submitting
              ? 'Saving...'
              : mode === 'create'
                ? 'Create Task'
                : 'Save Changes'}
          </button>
        </div>
      </form>
    </Modal>
  );
};
