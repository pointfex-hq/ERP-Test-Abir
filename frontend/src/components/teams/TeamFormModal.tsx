import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  Info,
  Search,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { Modal } from '../Modal';
import { Avatar } from '../Avatar';
import { extractApiErrorMessage, teamsApi } from '../../api/client';
import { TeamDetail, TeamSummary, TeamUserSummary } from '../../types';

interface TeamFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: (team: TeamDetail, message: string) => void;
  mode: 'create' | 'edit';
  initialTeam?: TeamSummary | TeamDetail | null;
  canAssignPm?: boolean;
  canManageMembers?: boolean;
}

function areIdListsEqual(a: number[], b: number[]): boolean {
  if (a.length !== b.length) return false;
  const setA = new Set(a);
  return b.every((id) => setA.has(id));
}

export const TeamFormModal: React.FC<TeamFormModalProps> = ({
  isOpen,
  onClose,
  onSaved,
  mode,
  initialTeam = null,
  canAssignPm = true,
  canManageMembers = true,
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [pmId, setPmId] = useState<number | ''>('');
  const [selectedMemberIds, setSelectedMemberIds] = useState<number[]>([]);

  const [initialSnapshot, setInitialSnapshot] = useState<{
    name: string;
    description: string;
    pmId: number | '';
    memberIds: number[];
  }>({ name: '', description: '', pmId: '', memberIds: [] });

  const [pmSearch, setPmSearch] = useState('');
  const [memberSearch, setMemberSearch] = useState('');

  const [pms, setPms] = useState<TeamUserSummary[]>([]);
  const [membersPool, setMembersPool] = useState<TeamUserSummary[]>([]);
  const [loadedMembersMap, setLoadedMembersMap] = useState<
    Record<number, TeamUserSummary>
  >({});

  const [loadingOptions, setLoadingOptions] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conflictNotice, setConflictNotice] = useState<string | null>(null);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);

  useEffect(() => {
    if (!isOpen) return;

    setError(null);
    setConflictNotice(null);
    setConfirmDiscardOpen(false);
    setPmSearch('');
    setMemberSearch('');

    const initName = mode === 'edit' && initialTeam ? initialTeam.name : '';
    const initDesc =
      mode === 'edit' && initialTeam ? (initialTeam.description ?? '') : '';
    const initPmId: number | '' =
      mode === 'edit' && initialTeam ? initialTeam.pmId : '';
    const initMembersFromProp =
      mode === 'edit' &&
      initialTeam &&
      Array.isArray((initialTeam as TeamDetail).members)
        ? (initialTeam as TeamDetail).members.map((m) => m.userId)
        : [];

    setName(initName);
    setDescription(initDesc);
    setPmId(initPmId);
    setSelectedMemberIds(initMembersFromProp);
    setInitialSnapshot({
      name: initName,
      description: initDesc,
      pmId: initPmId,
      memberIds: initMembersFromProp,
    });

    const loadData = async () => {
      setLoadingOptions(true);
      try {
        if (mode === 'create') {
          const [pmList, memberList] = await Promise.all([
            teamsApi.getAssignablePms(),
            teamsApi.getAssignableMembers(),
          ]);
          setPms(pmList);
          setMembersPool(memberList);
          const map: Record<number, TeamUserSummary> = {};
          for (const u of [...pmList, ...memberList]) map[u.id] = u;
          setLoadedMembersMap(map);

          const defaultPmId = pmList.length === 1 ? pmList[0].id : '';
          setPmId(defaultPmId);
          setInitialSnapshot({
            name: '',
            description: '',
            pmId: defaultPmId,
            memberIds: [],
          });
        } else if (initialTeam) {
          const detailPromise = teamsApi.getById(initialTeam.id);
          const pmPromise = canAssignPm
            ? teamsApi.getAssignablePms()
            : Promise.resolve([initialTeam.pm]);
          const memberPromise = canManageMembers
            ? teamsApi.getAssignableMembers()
            : Promise.resolve<TeamUserSummary[]>([]);

          const [detail, pmList, memberList] = await Promise.all([
            detailPromise,
            pmPromise,
            memberPromise,
          ]);

          const map: Record<number, TeamUserSummary> = {};
          map[detail.pm.id] = detail.pm;
          for (const m of detail.members) map[m.userId] = m.user;
          for (const u of [...pmList, ...memberList]) map[u.id] = u;
          setLoadedMembersMap(map);

          // Ensure current PM remains selectable even if inactive/historical fallback
          const mergedPms = pmList.some((p) => p.id === detail.pm.id)
            ? pmList
            : [detail.pm, ...pmList];
          setPms(mergedPms);
          setMembersPool(memberList);

          const memberIds = detail.members.map((m) => m.userId);
          setName(detail.name);
          setDescription(detail.description ?? '');
          setPmId(detail.pmId);
          setSelectedMemberIds(memberIds);
          setInitialSnapshot({
            name: detail.name,
            description: detail.description ?? '',
            pmId: detail.pmId,
            memberIds,
          });
        }
      } catch (err) {
        setError(extractApiErrorMessage(err));
      } finally {
        setLoadingOptions(false);
      }
    };

    void loadData();
  }, [isOpen, mode, initialTeam, canAssignPm, canManageMembers]);

  const isDirty = useMemo(() => {
    return (
      name.trim() !== initialSnapshot.name.trim() ||
      description.trim() !== initialSnapshot.description.trim() ||
      pmId !== initialSnapshot.pmId ||
      !areIdListsEqual(selectedMemberIds, initialSnapshot.memberIds)
    );
  }, [name, description, pmId, selectedMemberIds, initialSnapshot]);

  const handleRequestClose = useCallback(() => {
    if (submitting) return;
    if (isDirty) {
      setConfirmDiscardOpen(true);
      return;
    }
    onClose();
  }, [isDirty, onClose, submitting]);

  const selectedPmObj = useMemo(() => {
    if (!pmId) return null;
    return (
      pms.find((p) => p.id === Number(pmId)) ||
      loadedMembersMap[Number(pmId)] ||
      null
    );
  }, [pmId, pms, loadedMembersMap]);

  const selectedMemberObjects = useMemo(() => {
    return selectedMemberIds
      .map((id) => loadedMembersMap[id])
      .filter((u): u is TeamUserSummary => Boolean(u));
  }, [selectedMemberIds, loadedMembersMap]);

  const handleSelectPm = (newPmId: number) => {
    setPmId(newPmId);
    setError(null);

    if (selectedMemberIds.includes(newPmId)) {
      const userObj =
        pms.find((p) => p.id === newPmId) || loadedMembersMap[newPmId];
      setSelectedMemberIds((prev) => prev.filter((id) => id !== newPmId));
      setConflictNotice(
        `${userObj?.fullName ?? 'Selected employee'} was removed from the regular members list because a team's Project Manager cannot also be a regular member of the same team.`,
      );
    } else {
      setConflictNotice(null);
    }
  };

  const filteredPms = useMemo(() => {
    const q = pmSearch.trim().toLowerCase();
    if (!q) return pms;
    return pms.filter(
      (pm) =>
        pm.fullName.toLowerCase().includes(q) ||
        pm.email.toLowerCase().includes(q),
    );
  }, [pms, pmSearch]);

  // Exclude the currently assigned PM from the regular members picker
  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return membersPool
      .filter((u) => u.id !== Number(pmId))
      .filter((u) => {
        if (!q) return true;
        return (
          u.fullName.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          u.role.name.toLowerCase().includes(q)
        );
      });
  }, [membersPool, memberSearch, pmId]);

  const toggleMember = (userId: number) => {
    if (userId === Number(pmId)) {
      setError(
        'The assigned Project Manager cannot also be added as a regular member of the same team.',
      );
      return;
    }
    setError(null);
    setSelectedMemberIds((prev) =>
      prev.includes(userId)
        ? prev.filter((id) => id !== userId)
        : [...prev, userId],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Team name is required.');
      return;
    }

    if (!pmId) {
      setError('Please select a Project Manager for this team.');
      return;
    }

    if (selectedMemberIds.includes(Number(pmId))) {
      setError(
        'A user assigned as Project Manager cannot also be a regular member of the same team.',
      );
      return;
    }

    setSubmitting(true);
    try {
      let saved: TeamDetail;
      if (mode === 'create') {
        saved = await teamsApi.create({
          name: trimmedName,
          description: description.trim() || null,
          pmId: Number(pmId),
          memberIds: selectedMemberIds,
        });
        onSaved(saved, `Team "${saved.name}" created successfully.`);
      } else if (initialTeam) {
        const membersChanged = !areIdListsEqual(
          selectedMemberIds,
          initialSnapshot.memberIds,
        );
        saved = await teamsApi.update(initialTeam.id, {
          name: trimmedName,
          description: description.trim() || null,
          ...(canAssignPm && Number(pmId) !== initialTeam.pmId
            ? { pmId: Number(pmId) }
            : {}),
          ...(canManageMembers && membersChanged
            ? { memberIds: selectedMemberIds }
            : {}),
        });
        onSaved(saved, `Changes to "${saved.name}" saved successfully.`);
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

  const showMemberEditor = mode === 'create' || canManageMembers;

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleRequestClose}
      title={mode === 'create' ? 'Create Team' : 'Edit Team'}
      subtitle={
        mode === 'create'
          ? 'Create a project-based team with one Project Manager and regular members.'
          : 'Update team details, Project Manager, and regular members in one place.'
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

          {conflictNotice && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300">
              <Info className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{conflictNotice}</span>
            </div>
          )}

          {/* Name & Description */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-gray-600 dark:text-gray-400">
                Team Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Team Alpha"
                maxLength={120}
                className="w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:border-amber-500 focus:outline-none dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-100"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-gray-600 dark:text-gray-400">
                Description
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional scope or purpose of this project team"
                maxLength={1000}
                className="w-full resize-none rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:border-amber-500 focus:outline-none dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-100"
              />
            </div>
          </div>

          {/* Current Assignment Review Summary */}
          <div className="rounded-xl border border-gray-200/80 bg-gray-50/70 p-3.5 dark:border-[#242934] dark:bg-[#0D0F14]">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
              Current Selection Summary
            </p>
            <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
              <div>
                <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
                  Assigned Project Manager
                </span>
                {selectedPmObj ? (
                  <div className="mt-1.5 flex items-center gap-2 rounded-lg border border-amber-200/80 bg-amber-50/70 px-2.5 py-1.5 dark:border-amber-500/30 dark:bg-amber-500/10">
                    <Avatar
                      name={selectedPmObj.fullName}
                      src={selectedPmObj.profilePicture}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-gray-900 dark:text-gray-100">
                        {selectedPmObj.fullName}
                      </p>
                      <p className="truncate text-[11px] text-gray-500 dark:text-gray-400">
                        {selectedPmObj.email}
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="mt-1.5 text-xs text-gray-400">
                    No Project Manager selected
                  </p>
                )}
              </div>

              <div>
                <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
                  Regular Members ({selectedMemberObjects.length})
                </span>
                {selectedMemberObjects.length === 0 ? (
                  <p className="mt-1.5 text-xs text-gray-400">
                    No regular members assigned
                  </p>
                ) : (
                  <div className="mt-1.5 flex max-h-20 flex-wrap gap-1.5 overflow-y-auto">
                    {selectedMemberObjects.map((m) => (
                      <span
                        key={m.id}
                        className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-xs font-medium text-sky-800 dark:border-sky-500/30 dark:bg-sky-500/15 dark:text-sky-300"
                      >
                        <span className="max-w-[130px] truncate">
                          {m.fullName}
                        </span>
                        {showMemberEditor && (
                          <button
                            type="button"
                            onClick={() => toggleMember(m.id)}
                            aria-label={`Remove ${m.fullName}`}
                            className="rounded-full p-0.5 hover:bg-sky-200/70 dark:hover:bg-sky-500/30"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        )}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Project Manager Selection */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-gray-600 dark:text-gray-400">
                <ShieldCheck className="h-3.5 w-3.5 text-amber-500" />
                Project Manager <span className="text-rose-500">*</span>
              </label>
              {mode === 'edit' && !canAssignPm && (
                <span className="text-xs text-gray-400 dark:text-gray-500">
                  Requires Assign PM permission
                </span>
              )}
            </div>

            {mode === 'edit' && !canAssignPm && initialTeam ? (
              <div className="flex items-center gap-3 rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2.5 dark:border-[#242934] dark:bg-[#0D0F14]">
                <Avatar
                  name={initialTeam.pm.fullName}
                  src={initialTeam.pm.profilePicture}
                  size="sm"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-gray-900 dark:text-gray-100">
                    {initialTeam.pm.fullName}
                  </p>
                  <p className="truncate text-xs text-gray-500 dark:text-gray-400">
                    {initialTeam.pm.email}
                  </p>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-2.5 dark:border-[#242934] dark:bg-[#0D0F14]">
                <div className="relative mb-2">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
                  <input
                    type="text"
                    value={pmSearch}
                    onChange={(e) => setPmSearch(e.target.value)}
                    placeholder="Search active Project Managers..."
                    className="w-full rounded-lg border border-gray-200 bg-white py-1.5 pl-8 pr-3 text-xs text-gray-900 placeholder:text-gray-400 focus:border-amber-500 focus:outline-none dark:border-[#242934] dark:bg-[#13161C] dark:text-gray-100"
                  />
                </div>

                {loadingOptions ? (
                  <p className="py-3 text-center text-xs text-gray-500 dark:text-gray-400">
                    Loading Project Managers...
                  </p>
                ) : filteredPms.length === 0 ? (
                  <p className="py-3 text-center text-xs text-gray-500 dark:text-gray-400">
                    {pms.length === 0
                      ? 'No active users with the Project Manager role are available.'
                      : 'No Project Managers match your search.'}
                  </p>
                ) : (
                  <div className="max-h-36 space-y-1 overflow-y-auto pr-1">
                    {filteredPms.map((pm) => {
                      const selected = Number(pmId) === pm.id;
                      const isCurrentlyRegularMember =
                        selectedMemberIds.includes(pm.id);
                      return (
                        <button
                          key={pm.id}
                          type="button"
                          onClick={() => handleSelectPm(pm.id)}
                          className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-2 text-left transition ${
                            selected
                              ? 'border-amber-500 bg-amber-50/80 dark:border-amber-500/60 dark:bg-amber-500/10'
                              : 'border-transparent bg-white hover:border-gray-200 dark:bg-[#13161C] dark:hover:border-[#242934]'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <Avatar
                              name={pm.fullName}
                              src={pm.profilePicture}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-gray-900 dark:text-gray-100">
                                {pm.fullName}
                              </p>
                              <p className="truncate text-xs text-gray-500 dark:text-gray-400">
                                {pm.email}
                              </p>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            {isCurrentlyRegularMember && (
                              <span className="rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-medium text-sky-700 dark:bg-sky-500/15 dark:text-sky-300">
                                Current member
                              </span>
                            )}
                            {selected && (
                              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-amber-500 text-[#111317]">
                                <Check className="h-3.5 w-3.5" />
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Regular Members Selection (Create & Edit) */}
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-gray-600 dark:text-gray-400">
                <Users className="h-3.5 w-3.5 text-sky-500" />
                Regular Team Members ({selectedMemberIds.length})
              </label>
              <span className="text-[11px] text-gray-400 dark:text-gray-500">
                The assigned PM is excluded from regular membership
              </span>
            </div>

            {!showMemberEditor ? (
              <div className="rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2.5 text-xs text-gray-500 dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-400">
                Requires Manage Team Members permission to add or remove members.
              </div>
            ) : (
              <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-2.5 dark:border-[#242934] dark:bg-[#0D0F14]">
                <div className="relative mb-2">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
                  <input
                    type="text"
                    value={memberSearch}
                    onChange={(e) => setMemberSearch(e.target.value)}
                    placeholder="Search active employees by name, email, or role..."
                    className="w-full rounded-lg border border-gray-200 bg-white py-1.5 pl-8 pr-3 text-xs text-gray-900 placeholder:text-gray-400 focus:border-amber-500 focus:outline-none dark:border-[#242934] dark:bg-[#13161C] dark:text-gray-100"
                  />
                </div>

                {loadingOptions ? (
                  <p className="py-3 text-center text-xs text-gray-500 dark:text-gray-400">
                    Loading employees...
                  </p>
                ) : filteredMembers.length === 0 ? (
                  <p className="py-3 text-center text-xs text-gray-500 dark:text-gray-400">
                    No eligible active employees match your search.
                  </p>
                ) : (
                  <div className="max-h-44 space-y-1 overflow-y-auto pr-1">
                    {filteredMembers.map((member) => {
                      const checked = selectedMemberIds.includes(member.id);
                      return (
                        <button
                          key={member.id}
                          type="button"
                          onClick={() => toggleMember(member.id)}
                          className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-2 text-left transition ${
                            checked
                              ? 'border-sky-500/70 bg-sky-50/70 dark:border-sky-500/40 dark:bg-sky-500/10'
                              : 'border-transparent bg-white hover:border-gray-200 dark:bg-[#13161C] dark:hover:border-[#242934]'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <Avatar
                              name={member.fullName}
                              src={member.profilePicture}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-gray-900 dark:text-gray-100">
                                {member.fullName}
                              </p>
                              <p className="truncate text-xs text-gray-500 dark:text-gray-400">
                                {member.role.name} · {member.email}
                              </p>
                            </div>
                          </div>
                          <span
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border text-xs ${
                              checked
                                ? 'border-sky-600 bg-sky-600 text-white'
                                : 'border-gray-300 dark:border-[#323846]'
                            }`}
                          >
                            {checked && <Check className="h-3.5 w-3.5" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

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
                  ? 'Create Team'
                  : 'Save Changes'}
            </button>
          </div>
        </form>

        {/* Unsaved Changes Confirmation Overlay */}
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
                    You have unsaved updates to this team. Leaving now will lose those edits.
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
