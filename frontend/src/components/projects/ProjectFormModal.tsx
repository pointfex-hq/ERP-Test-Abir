import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Link2,
  Plus,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import { Modal } from '../Modal';
import { Avatar } from '../Avatar';
import {
  extractApiErrorMessage,
  InitialProjectResourcePayload,
  projectsApi,
} from '../../api/client';
import {
  AssignableTeam,
  ProjectDetail,
  ProjectResourceType,
  ProjectSummary,
} from '../../types';
import { PROJECT_RESOURCE_META } from './ProjectBadges';

interface ProjectFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: (project: ProjectDetail, message: string) => void;
  mode: 'create' | 'edit';
  initialProject?: ProjectSummary | ProjectDetail | null;
  canAssignTeam?: boolean;
}

const INPUT_CLASS =
  'w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:border-amber-500 focus:outline-none dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-100';

const LABEL_CLASS =
  'mb-1.5 block text-xs font-semibold uppercase tracking-wide text-gray-600 dark:text-gray-400';

function toDateInputValue(iso: string | null | undefined): string {
  if (!iso) return '';
  return iso.slice(0, 10);
}

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export const ProjectFormModal: React.FC<ProjectFormModalProps> = ({
  isOpen,
  onClose,
  onSaved,
  mode,
  initialProject = null,
  canAssignTeam = true,
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [teamId, setTeamId] = useState<number | ''>('');
  const [startDate, setStartDate] = useState('');
  const [deadline, setDeadline] = useState('');
  const [resources, setResources] = useState<InitialProjectResourcePayload[]>(
    [],
  );

  const [teams, setTeams] = useState<AssignableTeam[]>([]);
  const [loadingOptions, setLoadingOptions] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const [snapshotKey, setSnapshotKey] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setConfirmDiscardOpen(false);

    const initName =
      mode === 'edit' && initialProject ? initialProject.name : '';
    const initDesc =
      mode === 'edit' && initialProject
        ? (initialProject.description ?? '')
        : '';
    const initTeamId: number | '' =
      mode === 'edit' && initialProject && initialProject.teamId
        ? initialProject.teamId
        : '';
    const initStart =
      mode === 'edit' && initialProject
        ? toDateInputValue(initialProject.startDate)
        : '';
    const initDeadline =
      mode === 'edit' && initialProject
        ? toDateInputValue(initialProject.deadline)
        : '';

    setName(initName);
    setDescription(initDesc);
    setTeamId(initTeamId);
    setResources([]);
    setStartDate(initStart);
    setDeadline(initDeadline);

    setSnapshotKey(
      JSON.stringify({
        initName,
        initDesc,
        initTeamId,
        initStart,
        initDeadline,
      }),
    );

    if (mode !== 'create') {
      setTeams([]);
      return;
    }

    const loadTeams = async () => {
      setLoadingOptions(true);
      try {
        const teamList = await projectsApi.getAvailableTeams();
        setTeams(teamList);
      } catch (err) {
        setError(extractApiErrorMessage(err));
      } finally {
        setLoadingOptions(false);
      }
    };

    void loadTeams();
  }, [isOpen, mode, initialProject]);

  const isDirty = useMemo(() => {
    const currentKey = JSON.stringify({
      initName: name,
      initDesc: description,
      initTeamId: teamId,
      initStart: startDate,
      initDeadline: deadline,
    });
    return currentKey !== snapshotKey || resources.length > 0;
  }, [
    name,
    description,
    teamId,
    startDate,
    deadline,
    snapshotKey,
    resources.length,
  ]);

  const handleRequestClose = useCallback(() => {
    if (submitting) return;
    if (isDirty) {
      setConfirmDiscardOpen(true);
      return;
    }
    onClose();
  }, [isDirty, onClose, submitting]);

  const selectedTeam = useMemo(
    () => teams.find((t) => t.id === Number(teamId)) || null,
    [teams, teamId],
  );

  const handleAddResourceRow = () => {
    setResources((prev) => [
      ...prev,
      {
        resourceType: 'GITHUB_REPOSITORY',
        displayName: '',
        url: '',
        description: '',
      },
    ]);
  };

  const handleUpdateResourceRow = (
    index: number,
    patch: Partial<InitialProjectResourcePayload>,
  ) => {
    setResources((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, ...patch } : row)),
    );
  };

  const handleRemoveResourceRow = (index: number) => {
    setResources((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Project name is required.');
      return;
    }

    if (startDate && deadline && deadline < startDate) {
      setError('Deadline cannot be earlier than start date.');
      return;
    }

    if (mode === 'create' && teamId && selectedTeam?.isOccupied) {
      setError(
        `Team "${selectedTeam.name}" is occupied by an active project.`,
      );
      return;
    }

    for (let i = 0; i < resources.length; i++) {
      const r = resources[i];
      if (!r.displayName.trim()) {
        setError(`Resource row #${i + 1} requires a display name.`);
        return;
      }
      if (!isValidHttpUrl(r.url)) {
        setError(
          `Resource "${r.displayName}" must have a valid http:// or https:// URL.`,
        );
        return;
      }
    }

    setSubmitting(true);
    try {
      let saved: ProjectDetail;
      if (mode === 'create') {
        saved = await projectsApi.create({
          name: trimmedName,
          description: description.trim() || null,
          teamId: teamId ? Number(teamId) : null,
          startDate: startDate ? `${startDate}T00:00:00.000Z` : null,
          deadline: deadline ? `${deadline}T23:59:59.000Z` : null,
          resources: resources.map((r) => ({
            resourceType: r.resourceType,
            displayName: r.displayName.trim(),
            url: r.url.trim(),
            description: r.description?.trim() || null,
          })),
        });
        onSaved(saved, `Project "${saved.name}" created successfully.`);
      } else if (initialProject) {
        saved = await projectsApi.update(initialProject.id, {
          name: trimmedName,
          description: description.trim() || null,
          startDate: startDate ? `${startDate}T00:00:00.000Z` : null,
          deadline: deadline ? `${deadline}T23:59:59.000Z` : null,
        });
        onSaved(saved, `Project "${saved.name}" updated successfully.`);
      } else {
        return;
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
      onClose={handleRequestClose}
      title={mode === 'create' ? 'Create Project' : 'Edit Project'}
      subtitle={
        mode === 'create'
          ? 'Configure project scope, timeline, team assignment, and reference links.'
          : 'Update project name, description, and timeline.'
      }
      maxWidthClass="max-w-3xl"
    >
      <div className="relative max-h-[78vh] overflow-y-auto pr-1">
        <form onSubmit={handleSubmit} className="space-y-5">
          {error && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Basic Information */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className={LABEL_CLASS}>
                Project Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., DhakaPay Merchant Portal v2"
                maxLength={160}
                className={INPUT_CLASS}
              />
            </div>

            <div className="sm:col-span-2">
              <label className={LABEL_CLASS}>Description</label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Project scope, deliverables, and high-level context"
                maxLength={3000}
                className={`${INPUT_CLASS} resize-none`}
              />
            </div>

            <div>
              <label className={LABEL_CLASS}>Start Date</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className={LABEL_CLASS}>Deadline</label>
              <input
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
          </div>

          {/* Team Assignment (Create mode) */}
          {mode === 'create' && (
            <div className="rounded-xl border border-gray-200/80 bg-gray-50/70 p-4 dark:border-[#242934] dark:bg-[#0D0F14]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-gray-600 dark:text-gray-300">
                  <Users className="h-3.5 w-3.5 text-amber-500" />
                  Assign Team{' '}
                  <span className="text-[11px] font-normal lowercase text-gray-400">
                    (optional)
                  </span>
                </span>
              </div>

              {!canAssignTeam ? (
                <p className="mt-2.5 text-xs text-gray-500 dark:text-gray-400">
                  Team assignment is restricted by your role permissions; an authorized lead can assign a team from Project Details.
                </p>
              ) : (
                <div className="mt-3 space-y-3">
                  <select
                    value={teamId}
                    onChange={(e) =>
                      setTeamId(e.target.value ? Number(e.target.value) : '')
                    }
                    className={INPUT_CLASS}
                  >
                    <option value="">No team assigned yet (optional)</option>
                    {teams.map((t) => (
                      <option
                        key={t.id}
                        value={t.id}
                        disabled={t.isOccupied}
                      >
                        {t.name} — PM: {t.pm.fullName} ({t.members.length}{' '}
                        members)
                        {t.isOccupied
                          ? ` [Occupied: ${t.currentProject?.name}]`
                          : ' [Available]'}
                      </option>
                    ))}
                  </select>

                  {selectedTeam && (
                    <div className="rounded-xl border border-gray-200 bg-white p-3 dark:border-[#242934] dark:bg-[#13161C]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <ShieldCheck className="h-4 w-4 text-amber-500" />
                          <span className="text-xs font-semibold text-gray-900 dark:text-gray-100">
                            PM: {selectedTeam.pm.fullName}
                          </span>
                          <span className="text-xs text-gray-400">
                            ({selectedTeam.pm.email})
                          </span>
                        </div>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            selectedTeam.isOccupied
                              ? 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
                              : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                          }`}
                        >
                          {selectedTeam.isOccupied
                            ? `Occupied (${selectedTeam.currentProject?.name})`
                            : 'Available for Assignment'}
                        </span>
                      </div>

                      {selectedTeam.members.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {selectedTeam.members.map((m) => (
                            <span
                              key={m.id}
                              className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-gray-50 px-2 py-0.5 text-[11px] text-gray-700 dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-300"
                            >
                              <Avatar
                                name={m.fullName}
                                src={m.profilePicture}
                                size="sm"
                              />
                              <span>
                                {m.fullName} ({m.role})
                              </span>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Initial Project Resources & Links (Create mode) */}
          {mode === 'create' && (
            <div className="rounded-xl border border-gray-200/80 bg-gray-50/70 p-4 dark:border-[#242934] dark:bg-[#0D0F14]">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-gray-600 dark:text-gray-300">
                  <Link2 className="h-3.5 w-3.5 text-sky-500" />
                  Resources & Links ({resources.length})
                </span>
                <button
                  type="button"
                  onClick={handleAddResourceRow}
                  className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50 dark:border-[#242934] dark:bg-[#13161C] dark:text-gray-200"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Link
                </button>
              </div>

              {resources.length === 0 ? (
                <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
                  Optional — attach GitHub repos, Live Demos, SRS docs, Charter, or Figma links now or add them later.
                </p>
              ) : (
                <div className="mt-3 space-y-2.5">
                  {resources.map((row, idx) => (
                    <div
                      key={idx}
                      className="grid gap-2 rounded-xl border border-gray-200 bg-white p-3 dark:border-[#242934] dark:bg-[#13161C] sm:grid-cols-12"
                    >
                      <div className="sm:col-span-4">
                        <select
                          value={row.resourceType}
                          onChange={(e) =>
                            handleUpdateResourceRow(idx, {
                              resourceType: e.target
                                .value as ProjectResourceType,
                            })
                          }
                          className={INPUT_CLASS}
                        >
                          {(
                            Object.keys(
                              PROJECT_RESOURCE_META,
                            ) as ProjectResourceType[]
                          ).map((rt) => (
                            <option key={rt} value={rt}>
                              {PROJECT_RESOURCE_META[rt].label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-4">
                        <input
                          type="text"
                          placeholder="Display Name *"
                          value={row.displayName}
                          onChange={(e) =>
                            handleUpdateResourceRow(idx, {
                              displayName: e.target.value,
                            })
                          }
                          className={INPUT_CLASS}
                        />
                      </div>
                      <div className="flex gap-1.5 sm:col-span-4">
                        <input
                          type="url"
                          placeholder="https://..."
                          value={row.url}
                          onChange={(e) =>
                            handleUpdateResourceRow(idx, {
                              url: e.target.value,
                            })
                          }
                          className={INPUT_CLASS}
                        />
                        <button
                          type="button"
                          onClick={() => handleRemoveResourceRow(idx)}
                          aria-label="Remove resource row"
                          className="rounded-xl p-2 text-rose-500 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/15"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="sm:col-span-12">
                        <input
                          type="text"
                          placeholder="Optional description"
                          value={row.description ?? ''}
                          onChange={(e) =>
                            handleUpdateResourceRow(idx, {
                              description: e.target.value,
                            })
                          }
                          className={INPUT_CLASS}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 border-t border-gray-100 pt-4 dark:border-[#242934]">
            <button
              type="button"
              onClick={handleRequestClose}
              disabled={submitting}
              className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50 disabled:opacity-50 dark:border-[#242934] dark:bg-[#1A1E26] dark:text-gray-200 dark:hover:bg-[#222733]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || loadingOptions}
              className="rounded-xl bg-[#111317] px-4 py-2 text-sm font-semibold text-white transition hover:bg-gray-800 disabled:opacity-50 dark:bg-amber-500 dark:text-[#111317] dark:hover:bg-amber-400"
            >
              {submitting
                ? mode === 'create'
                  ? 'Creating...'
                  : 'Saving...'
                : mode === 'create'
                  ? 'Create Project'
                  : 'Save Changes'}
            </button>
          </div>
        </form>

        {confirmDiscardOpen && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]">
            <div className="w-full max-w-sm rounded-2xl border border-gray-200 bg-white p-5 shadow-2xl dark:border-[#242934] dark:bg-[#13161C]">
              <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400">
                  <AlertTriangle className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                    Discard unsaved changes?
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-gray-500 dark:text-gray-400">
                    You have unsaved project changes. Closing now will discard them.
                  </p>
                </div>
              </div>
              <div className="mt-5 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDiscardOpen(false)}
                  className="rounded-xl border border-gray-200 bg-white px-3.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 dark:border-[#242934] dark:bg-[#1A1E26] dark:text-gray-200"
                >
                  Keep Editing
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmDiscardOpen(false);
                    onClose();
                  }}
                  className="rounded-xl bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                >
                  Discard Changes
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};
