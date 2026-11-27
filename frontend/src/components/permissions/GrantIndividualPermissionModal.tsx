import React, { useEffect, useState } from 'react';
import { Check, Clock, Infinity as InfinityIcon, Search, UserPlus } from 'lucide-react';
import { Modal } from '../Modal';
import { extractApiErrorMessage, permissionsApi } from '../../api/client';
import {
  AssignableUserSummary,
  IndividualGrantItem,
  PermissionMatrixItem,
} from '../../types';

interface GrantIndividualPermissionModalProps {
  permission: PermissionMatrixItem | null;
  onClose: () => void;
  onGranted: (grant: IndividualGrantItem) => void;
}

export const GrantIndividualPermissionModal: React.FC<
  GrantIndividualPermissionModalProps
> = ({ permission, onClose, onGranted }) => {
  const [search, setSearch] = useState('');
  const [users, setUsers] = useState<AssignableUserSummary[]>([]);
  const [searching, setSearching] = useState(false);
  const [selectedUser, setSelectedUser] =
    useState<AssignableUserSummary | null>(null);

  const [grantMode, setGrantMode] = useState<'PERMANENT' | 'TEMPORARY'>(
    'TEMPORARY',
  );
  const [expiresAtLocal, setExpiresAtLocal] = useState('');
  const [reason, setReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!permission) return;
    setSearch('');
    setSelectedUser(null);
    setGrantMode('TEMPORARY');
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const pad = (n: number) => String(n).padStart(2, '0');
    const defaultVal = `${tomorrow.getFullYear()}-${pad(tomorrow.getMonth() + 1)}-${pad(tomorrow.getDate())}T${pad(tomorrow.getHours())}:${pad(tomorrow.getMinutes())}`;
    setExpiresAtLocal(defaultVal);
    setReason('');
    setError(null);
  }, [permission]);

  useEffect(() => {
    if (!permission) return;
    const timer = setTimeout(() => {
      setSearching(true);
      void permissionsApi
        .searchUsers(search.trim() || undefined)
        .then(setUsers)
        .catch(() => setUsers([]))
        .finally(() => setSearching(false));
    }, 250);
    return () => clearTimeout(timer);
  }, [permission, search]);

  if (!permission) return null;

  const activeGrantedUserIds = new Set(
    permission.individualGrants
      .filter((g) => !g.isExpired)
      .map((g) => g.userId),
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!selectedUser) {
      setError('Please select a registered active company member.');
      return;
    }

    if (!reason.trim()) {
      setError('Please provide a clear reason for granting additional access.');
      return;
    }

    let isoExpiry: string | null = null;
    if (grantMode === 'TEMPORARY') {
      if (!expiresAtLocal) {
        setError('Please select an expiration date and time.');
        return;
      }
      const parsed = new Date(expiresAtLocal);
      if (Number.isNaN(parsed.getTime()) || parsed <= new Date()) {
        setError('Expiration date and time must be in the future.');
        return;
      }
      isoExpiry = parsed.toISOString();
    }

    setIsSubmitting(true);
    try {
      const grant = await permissionsApi.grantIndividual({
        userId: selectedUser.id,
        permissionId: permission.id,
        expiresAt: isoExpiry,
        reason: reason.trim(),
      });
      onGranted(grant);
      onClose();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={Boolean(permission)}
      onClose={onClose}
      title="Grant Individual Permission"
      subtitle={`Assign "${permission.name}" (${permission.slug}) directly to a company member.`}
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300">
            {error}
          </div>
        )}

        {/* User Search & Selection */}
        <div>
          <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            Select registered member <span className="text-rose-500">*</span>
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by full name or email..."
              className="w-full rounded-xl border border-gray-200 bg-gray-50/60 py-2 pl-9 pr-3.5 text-sm text-gray-900 outline-none focus:border-gray-900 focus:bg-white dark:border-[#242934] dark:bg-[#1A1E26] dark:text-gray-100 dark:focus:border-amber-400"
            />
          </div>

          <div className="mt-2 max-h-44 overflow-y-auto rounded-xl border border-gray-200 dark:border-[#242934]">
            {searching ? (
              <p className="p-3 text-center text-xs text-gray-400">
                Searching members...
              </p>
            ) : users.length === 0 ? (
              <p className="p-3 text-center text-xs text-gray-400">
                No eligible active members found.
              </p>
            ) : (
              <div className="divide-y divide-gray-100 dark:divide-[#242934]">
                {users.map((u) => {
                  const alreadyGranted = activeGrantedUserIds.has(u.id);
                  const isSelected = selectedUser?.id === u.id;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      disabled={alreadyGranted}
                      onClick={() => setSelectedUser(u)}
                      className={`flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs transition ${
                        alreadyGranted
                          ? 'cursor-not-allowed bg-gray-50 opacity-50 dark:bg-[#111317]'
                          : isSelected
                            ? 'bg-amber-50/80 dark:bg-amber-500/15'
                            : 'hover:bg-gray-50 dark:hover:bg-[#1A1E26]'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-gray-900 dark:text-gray-100">
                          {u.fullName}
                        </p>
                        <p className="truncate text-gray-500 dark:text-gray-400">
                          {u.email}
                        </p>
                      </div>
                      <div className="ml-2 flex shrink-0 items-center gap-2">
                        <span className="rounded-md bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-700 dark:bg-[#1A1E26] dark:text-gray-300">
                          {u.role.name}
                        </span>
                        {alreadyGranted ? (
                          <span className="text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                            Active
                          </span>
                        ) : (
                          isSelected && (
                            <Check className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                          )
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Access Duration */}
        <div>
          <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
            Access duration
          </label>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setGrantMode('TEMPORARY')}
              className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-left text-xs font-medium transition ${
                grantMode === 'TEMPORARY'
                  ? 'border-gray-900 bg-gray-50 text-gray-900 dark:border-amber-400 dark:bg-amber-500/15 dark:text-amber-300'
                  : 'border-gray-200 text-gray-600 hover:bg-gray-50 dark:border-[#242934] dark:text-gray-300 dark:hover:bg-[#1A1E26]'
              }`}
            >
              <Clock className="h-4 w-4 shrink-0" />
              <div>
                <p className="font-semibold">Temporary</p>
                <p className="text-[11px] opacity-75">Expires automatically</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setGrantMode('PERMANENT')}
              className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-left text-xs font-medium transition ${
                grantMode === 'PERMANENT'
                  ? 'border-gray-900 bg-gray-50 text-gray-900 dark:border-amber-400 dark:bg-amber-500/15 dark:text-amber-300'
                  : 'border-gray-200 text-gray-600 hover:bg-gray-50 dark:border-[#242934] dark:text-gray-300 dark:hover:bg-[#1A1E26]'
              }`}
            >
              <InfinityIcon className="h-4 w-4 shrink-0" />
              <div>
                <p className="font-semibold">Permanent</p>
                <p className="text-[11px] opacity-75">Active until revoked</p>
              </div>
            </button>
          </div>
        </div>

        {grantMode === 'TEMPORARY' && (
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
              Expires at <span className="text-rose-500">*</span>
            </label>
            <input
              type="datetime-local"
              required
              value={expiresAtLocal}
              onChange={(e) => setExpiresAtLocal(e.target.value)}
              className="w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-sm text-gray-900 outline-none focus:border-gray-900 dark:border-[#242934] dark:bg-[#1A1E26] dark:text-gray-100 dark:focus:border-amber-400"
            />
          </div>
        )}

        {/* Reason */}
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            Reason for granting access <span className="text-rose-500">*</span>
          </label>
          <textarea
            rows={2}
            required
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Covering onboarding responsibilities while CTO is away"
            className="w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-sm text-gray-900 outline-none focus:border-gray-900 dark:border-[#242934] dark:bg-[#1A1E26] dark:text-gray-100 dark:placeholder-gray-500 dark:focus:border-amber-400"
          />
        </div>

        <div className="flex justify-end gap-2.5 border-t border-gray-100 pt-4 dark:border-[#242934]">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-[#242934] dark:text-gray-200 dark:hover:bg-[#1A1E26]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting || !selectedUser}
            className="inline-flex items-center gap-2 rounded-xl bg-[#111317] px-5 py-2 text-sm font-semibold text-white hover:bg-black disabled:opacity-50 dark:bg-amber-500 dark:text-[#111317] dark:hover:bg-amber-400"
          >
            <UserPlus className="h-4 w-4" />
            <span>{isSubmitting ? 'Granting...' : 'Grant Permission'}</span>
          </button>
        </div>
      </form>
    </Modal>
  );
};
