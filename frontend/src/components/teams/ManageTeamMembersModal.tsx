import React, { useEffect, useMemo, useState } from 'react';
import { Check, Search } from 'lucide-react';
import { Modal } from '../Modal';
import { Avatar } from '../Avatar';
import { extractApiErrorMessage, teamsApi } from '../../api/client';
import { TeamDetail, TeamUserSummary } from '../../types';

interface ManageTeamMembersModalProps {
  isOpen: boolean;
  onClose: () => void;
  team: TeamDetail;
  onUpdated: (updatedTeam: TeamDetail) => void;
}

export const ManageTeamMembersModal: React.FC<ManageTeamMembersModalProps> = ({
  isOpen,
  onClose,
  team,
  onUpdated,
}) => {
  const [search, setSearch] = useState('');
  const [pool, setPool] = useState<TeamUserSummary[]>([]);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const existingMemberIds = useMemo(
    () => new Set(team.members.map((m) => m.userId)),
    [team.members],
  );

  useEffect(() => {
    if (!isOpen) return;
    setSearch('');
    setSelectedIds([]);
    setError(null);

    const loadMembers = async () => {
      setLoading(true);
      try {
        const users = await teamsApi.getAssignableMembers();
        setPool(users);
      } catch (err) {
        setError(extractApiErrorMessage(err));
      } finally {
        setLoading(false);
      }
    };

    void loadMembers();
  }, [isOpen]);

  const filteredPool = useMemo(() => {
    const q = search.trim().toLowerCase();
    return pool
      .filter((u) => u.id !== team.pmId)
      .filter((u) => {
        if (!q) return true;
        return (
          u.fullName.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          u.role.name.toLowerCase().includes(q)
        );
      });
  }, [pool, search, team.pmId]);

  const toggleUser = (userId: number) => {
    if (userId === team.pmId || existingMemberIds.has(userId)) return;
    setSelectedIds((prev) =>
      prev.includes(userId)
        ? prev.filter((id) => id !== userId)
        : [...prev, userId],
    );
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedIds.length === 0) {
      setError('Select at least one employee to add.');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const updated = await teamsApi.addMembers(team.id, selectedIds);
      onUpdated(updated);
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
      title="Add Team Members"
      subtitle={`Assign active employees to ${team.name}.`}
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={handleAdd} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300">
            {error}
          </div>
        )}

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search active employees by name, email, or role..."
            className="w-full rounded-xl border border-gray-200 bg-white py-2 pl-9 pr-3 text-sm text-gray-900 placeholder:text-gray-400 focus:border-amber-500 focus:outline-none dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-100"
          />
        </div>

        <div className="max-h-72 space-y-1.5 overflow-y-auto rounded-xl border border-gray-200 bg-gray-50/70 p-2 dark:border-[#242934] dark:bg-[#0D0F14]">
          {loading ? (
            <p className="py-6 text-center text-sm text-gray-500 dark:text-gray-400">
              Loading active employees...
            </p>
          ) : filteredPool.length === 0 ? (
            <p className="py-6 text-center text-sm text-gray-500 dark:text-gray-400">
              No active employees match your search.
            </p>
          ) : (
            filteredPool.map((u) => {
              const alreadyInTeam = existingMemberIds.has(u.id);
              const selected = selectedIds.includes(u.id);

              return (
                <button
                  key={u.id}
                  type="button"
                  disabled={alreadyInTeam}
                  onClick={() => toggleUser(u.id)}
                  className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left transition ${
                    alreadyInTeam
                      ? 'cursor-not-allowed border-transparent bg-gray-100/80 opacity-60 dark:bg-[#13161C]/60'
                      : selected
                        ? 'border-amber-500 bg-amber-50/80 dark:border-amber-500/50 dark:bg-amber-500/10'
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
                      <p className="truncate text-sm font-medium text-gray-900 dark:text-gray-100">
                        {u.fullName}
                      </p>
                      <p className="truncate text-xs text-gray-500 dark:text-gray-400">
                        {u.role.name} · {u.email}
                      </p>
                    </div>
                  </div>
                  {alreadyInTeam ? (
                    <span className="shrink-0 rounded-md bg-gray-200 px-2 py-0.5 text-[11px] font-medium text-gray-600 dark:bg-[#242934] dark:text-gray-400">
                      Member
                    </span>
                  ) : (
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                        selected
                          ? 'border-amber-500 bg-amber-500 text-[#111317]'
                          : 'border-gray-300 dark:border-[#323846]'
                      }`}
                    >
                      {selected && <Check className="h-3.5 w-3.5" />}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between pt-2">
          <span className="text-xs text-gray-500 dark:text-gray-400">
            {selectedIds.length} employee(s) selected
          </span>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50 disabled:opacity-50 dark:border-[#242934] dark:bg-[#1A1E26] dark:text-gray-200 dark:hover:bg-[#222733]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || selectedIds.length === 0}
              className="rounded-xl bg-[#111317] px-4 py-2 text-sm font-semibold text-white transition hover:bg-gray-800 disabled:opacity-50 dark:bg-amber-500 dark:text-[#111317] dark:hover:bg-amber-400"
            >
              {submitting ? 'Adding...' : 'Add Members'}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
};
