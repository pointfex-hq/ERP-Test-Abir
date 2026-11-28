import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  TaskWeightCategory,
  TaskWeightReviewItem,
} from '../../types';
import { Modal } from '../Modal';

const WEIGHT_CATEGORY_OPTIONS: TaskWeightCategory[] = [
  'SMALL',
  'MEDIUM',
  'LARGE',
  'CRITICAL',
  'CUSTOM',
];

interface WeightReviewGridProps {
  items: TaskWeightReviewItem[];
  teams: Array<{ id: number; name: string }>;
  currentUserId?: number;
  canReviewWeights: boolean;
  canModifyWeights: boolean;
  statusFilter: string;
  onStatusFilterChange: (next: string) => void;
  onReviewWeight: (
    item: TaskWeightReviewItem,
    decision: 'APPROVE' | 'MODIFY',
    approvedWeight?: number,
    reviewNote?: string,
  ) => Promise<void>;
}

const CARDS_PER_PAGE = 21; // Fits cleanly in 7-col / 6-col / 5-col grids

export const WeightReviewGrid: React.FC<WeightReviewGridProps> = ({
  items,
  teams,
  currentUserId,
  canReviewWeights,
  canModifyWeights,
  statusFilter,
  onStatusFilterChange,
  onReviewWeight,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTeamId, setSelectedTeamId] = useState<number | 'ALL'>('ALL');
  const [roleScope, setRoleScope] = useState<'ALL' | 'PRIORITY' | 'DEVS'>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [page, setPage] = useState(1);

  const [detailItem, setDetailItem] = useState<TaskWeightReviewItem | null>(null);
  const [modifyWeightInput, setModifyWeightInput] = useState('');
  const [reviewNoteInput, setReviewNoteInput] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (selectedTeamId !== 'ALL' && item.project?.teamId !== selectedTeamId) {
        return false;
      }
      if (roleScope === 'PRIORITY' && !item.isPriorityHighlight) return false;
      if (roleScope === 'DEVS' && item.isPriorityHighlight) return false;
      if (categoryFilter !== 'ALL' && item.category !== categoryFilter) {
        return false;
      }
      if (
        q &&
        !item.taskNumber.toLowerCase().includes(q) &&
        !item.taskTitle.toLowerCase().includes(q) &&
        !item.assignee.fullName.toLowerCase().includes(q) &&
        !(item.project?.name.toLowerCase().includes(q) ?? false)
      ) {
        return false;
      }
      return true;
    });
  }, [items, selectedTeamId, roleScope, categoryFilter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / CARDS_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice(
    (safePage - 1) * CARDS_PER_PAGE,
    safePage * CARDS_PER_PAGE,
  );

  const openDetailModal = (item: TaskWeightReviewItem) => {
    setDetailItem(item);
    setModifyWeightInput(String(item.approvedWeight ?? item.proposedWeight));
    setReviewNoteInput(item.reviewNote ?? '');
  };

  const handleAction = async (
    item: TaskWeightReviewItem,
    decision: 'APPROVE' | 'MODIFY',
    weightVal?: number,
    noteVal?: string,
  ) => {
    setSubmitting(true);
    try {
      await onReviewWeight(item, decision, weightVal, noteVal);
      if (detailItem?.id === item.id) {
        setDetailItem(null);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-3.5">
      {/* Top Filter Bar */}
      <div className="space-y-2.5 rounded-2xl border border-gray-200/80 bg-white p-3.5 shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="relative min-w-[210px] flex-1">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search task #, title, assignee, or project..."
              className="w-full rounded-xl border border-gray-200 bg-gray-50/70 py-1.5 pl-8 pr-3 text-xs dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-100"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { value: '', label: 'All' },
              { value: 'PENDING', label: 'Provisional (Pending)' },
              { value: 'APPROVED', label: 'Verified' },
            ].map((st) => (
              <button
                key={st.value || 'ALL'}
                type="button"
                onClick={() => {
                  onStatusFilterChange(st.value);
                  setPage(1);
                }}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  statusFilter === st.value
                    ? 'bg-[#111317] text-white dark:bg-amber-500 dark:text-[#111317]'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-[#1A1E26] dark:text-gray-300'
                }`}
              >
                {st.label}
              </button>
            ))}

            <select
              value={roleScope}
              onChange={(e) => {
                setRoleScope(e.target.value as 'ALL' | 'PRIORITY' | 'DEVS');
                setPage(1);
              }}
              className="rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-xs font-medium dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-100"
            >
              <option value="ALL">All Roles ({items.length})</option>
              <option value="PRIORITY">PM &amp; C-Level Priority</option>
              <option value="DEVS">Developers Only</option>
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-xs font-medium dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-100"
            >
              <option value="ALL">All Categories</option>
              {WEIGHT_CATEGORY_OPTIONS.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Team Filter Buttons (Task-Management style) */}
        <div className="flex flex-wrap items-center gap-1.5 border-t border-gray-100 pt-2.5 dark:border-[#242934]">
          <span className="mr-1 text-[11px] font-semibold uppercase tracking-wide text-gray-400">
            Team:
          </span>
          <button
            type="button"
            onClick={() => {
              setSelectedTeamId('ALL');
              setPage(1);
            }}
            className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
              selectedTeamId === 'ALL'
                ? 'bg-[#111317] text-white dark:bg-amber-500 dark:text-[#111317]'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-[#1A1E26] dark:text-gray-300'
            }`}
          >
            All Teams
          </button>
          {teams.map((tm) => (
            <button
              key={tm.id}
              type="button"
              onClick={() => {
                setSelectedTeamId(tm.id);
                setPage(1);
              }}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                selectedTeamId === tm.id
                  ? 'bg-[#111317] text-white dark:bg-amber-500 dark:text-[#111317]'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-[#1A1E26] dark:text-gray-300'
              }`}
            >
              {tm.name}
            </button>
          ))}
        </div>
      </div>

      {/* Compact Rectangular Cards Grid (5–7 cards per row) */}
      {pageItems.length === 0 ? (
        <div className="rounded-2xl border border-gray-200/80 bg-white p-10 text-center text-xs text-gray-500 dark:border-[#242934] dark:bg-[#13161C]">
          No task weight records match the active filters.
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7">
          {pageItems.map((item) => {
            const isSelfProposed = item.proposedBy?.id === currentUserId;
            const canQuickApprove =
              canReviewWeights && !isSelfProposed && item.status === 'PENDING';
            const effectiveWt = item.approvedWeight ?? item.proposedWeight;
            const effectiveXp = item.approvedXp ?? item.proposedXp;

            return (
              <div
                key={item.id}
                className={`flex flex-col justify-between rounded-xl border p-2.5 shadow-xs transition hover:shadow-sm ${
                  item.isPriorityHighlight
                    ? 'border-amber-300 bg-amber-50/40 dark:border-amber-500/50 dark:bg-amber-500/10'
                    : 'border-gray-200/80 bg-white dark:border-[#242934] dark:bg-[#13161C]'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono text-[10px] font-semibold text-gray-500 dark:text-gray-400">
                      {item.taskNumber}
                    </span>
                    <div className="flex items-center gap-1">
                      {item.isPriorityHighlight && (
                        <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-amber-800 dark:bg-amber-400/20 dark:text-amber-300">
                          {item.highlightReason === 'C_LEVEL' ? 'C-Lvl' : 'PM'}
                        </span>
                      )}
                      <span
                        className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${
                          item.status === 'APPROVED'
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                            : 'bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300'
                        }`}
                      >
                        {item.status === 'APPROVED' ? 'Verified' : 'Provisional'}
                      </span>
                    </div>
                  </div>

                  <h4
                    title={item.taskTitle}
                    className="line-clamp-2 min-h-[2rem] text-xs font-semibold leading-snug text-gray-900 dark:text-gray-100"
                  >
                    {item.taskTitle}
                  </h4>

                  <p className="truncate text-[11px] font-medium text-gray-600 dark:text-gray-300">
                    {item.assignee.fullName}
                  </p>
                  <p className="truncate text-[10px] text-gray-400">
                    {item.project?.teamName ?? 'General'}
                  </p>
                </div>

                <div className="mt-2.5 space-y-2 border-t border-gray-100 pt-2 dark:border-[#242934]">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-gray-700 dark:text-gray-200">
                      Wt {effectiveWt}
                    </span>
                    <span className="inline-flex items-center gap-0.5 font-bold text-amber-600 dark:text-amber-400">
                      <Sparkles className="h-3 w-3" />
                      {effectiveXp} XP
                    </span>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openDetailModal(item)}
                      className="flex-1 rounded-lg bg-[#111317] px-2 py-1 text-[11px] font-semibold text-white hover:bg-gray-800 dark:bg-amber-500 dark:text-[#111317]"
                    >
                      Details
                    </button>
                    {canQuickApprove && (
                      <button
                        type="button"
                        disabled={submitting}
                        title={`Verify (${item.proposedWeight} = ${item.proposedXp} XP)`}
                        onClick={() => void handleAction(item, 'APPROVE')}
                        className="rounded-lg bg-emerald-600 p-1 text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination Footer */}
      {filtered.length > CARDS_PER_PAGE && (
        <div className="flex items-center justify-between rounded-2xl border border-gray-200/80 bg-white px-4 py-2.5 text-xs dark:border-[#242934] dark:bg-[#13161C]">
          <span className="text-gray-500 dark:text-gray-400">
            Showing {(safePage - 1) * CARDS_PER_PAGE + 1}–
            {Math.min(safePage * CARDS_PER_PAGE, filtered.length)} of{' '}
            <strong>{filtered.length}</strong> tasks
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-1 font-medium text-gray-700 disabled:opacity-40 dark:border-[#242934] dark:text-gray-200"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </button>
            <span className="px-2 font-semibold">
              Page {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-1 font-medium text-gray-700 disabled:opacity-40 dark:border-[#242934] dark:text-gray-200"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Weight Details & Verification / Modify Modal */}
      <Modal
        isOpen={Boolean(detailItem)}
        onClose={() => setDetailItem(null)}
        title={
          detailItem
            ? `${detailItem.taskNumber} — ${detailItem.taskTitle}`
            : ''
        }
        subtitle={
          detailItem
            ? `${detailItem.assignee.fullName} (${detailItem.assignee.roleName}) · ${
                detailItem.project
                  ? `${detailItem.project.name} (${detailItem.project.teamName ?? '—'})`
                  : 'General'
              }`
            : ''
        }
        maxWidthClass="max-w-xl"
      >
        {detailItem && (
          <div className="space-y-4 text-xs">
            {detailItem.taskDescription && (
              <p className="rounded-xl border border-gray-100 bg-gray-50 p-3 text-gray-600 dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-300">
                {detailItem.taskDescription}
              </p>
            )}

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-xl border border-gray-200 p-2.5 dark:border-[#242934]">
                <p className="text-[11px] text-gray-400">Category</p>
                <p className="font-bold text-gray-900 dark:text-gray-100">
                  {detailItem.category}
                </p>
              </div>
              <div className="rounded-xl border border-gray-200 p-2.5 dark:border-[#242934]">
                <p className="text-[11px] text-gray-400">Proposed Weight</p>
                <p className="font-bold text-gray-900 dark:text-gray-100">
                  {detailItem.proposedWeight} ({detailItem.proposedXp} XP)
                </p>
              </div>
              <div className="rounded-xl border border-gray-200 p-2.5 dark:border-[#242934]">
                <p className="text-[11px] text-gray-400">Verified Weight</p>
                <p className="font-bold text-emerald-600 dark:text-emerald-400">
                  {detailItem.approvedWeight !== null
                    ? `${detailItem.approvedWeight} (${detailItem.approvedXp} XP)`
                    : 'Provisional'}
                </p>
              </div>
              <div className="rounded-xl border border-gray-200 p-2.5 dark:border-[#242934]">
                <p className="text-[11px] text-gray-400">XP Credited</p>
                <p className="font-bold text-amber-600 dark:text-amber-400">
                  {detailItem.xpAwardedTotal} XP
                </p>
              </div>
            </div>

            {canReviewWeights &&
              detailItem.proposedBy?.id !== currentUserId &&
              (detailItem.status === 'PENDING' || canModifyWeights) && (
                <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/40 p-3 dark:border-amber-500/30 dark:bg-[#0D0F14]">
                  {canModifyWeights && (
                    <div className="space-y-2">
                      <label className="block font-semibold text-gray-700 dark:text-gray-200">
                        Modify Weight (0.5 – 100) &amp; CHRO Note
                      </label>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="number"
                          min={0.5}
                          max={100}
                          step="0.5"
                          value={modifyWeightInput}
                          onChange={(e) => setModifyWeightInput(e.target.value)}
                          className="w-28 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 dark:border-[#242934] dark:bg-[#13161C]"
                        />
                        <input
                          type="text"
                          value={reviewNoteInput}
                          onChange={(e) => setReviewNoteInput(e.target.value)}
                          placeholder="Review note (optional)..."
                          className="min-w-[180px] flex-1 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 dark:border-[#242934] dark:bg-[#13161C]"
                        />
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap justify-end gap-2">
                    {detailItem.status === 'PENDING' && (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() =>
                          void handleAction(
                            detailItem,
                            'APPROVE',
                            undefined,
                            reviewNoteInput.trim() || undefined,
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Approve As Proposed ({detailItem.proposedWeight})
                      </button>
                    )}
                    {canModifyWeights && (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() =>
                          void handleAction(
                            detailItem,
                            'MODIFY',
                            Number(modifyWeightInput),
                            reviewNoteInput.trim() || undefined,
                          )
                        }
                        className="rounded-lg bg-amber-500 px-3 py-1.5 font-semibold text-[#111317] hover:bg-amber-600 disabled:opacity-50"
                      >
                        Save Modified Weight (
                        {Math.round((Number(modifyWeightInput) || 0) * 10)} XP)
                      </button>
                    )}
                  </div>
                </div>
              )}

            {detailItem.history.length > 0 && (
              <div className="space-y-1.5">
                <p className="font-semibold text-gray-700 dark:text-gray-200">
                  Weight Verification History
                </p>
                <div className="max-h-40 space-y-1 overflow-y-auto">
                  {detailItem.history.map((h) => (
                    <div
                      key={h.id}
                      className="flex items-center justify-between rounded-lg bg-gray-50 px-2.5 py-1.5 text-[11px] dark:bg-[#0D0F14]"
                    >
                      <span>
                        <strong>{h.action}</strong> ({h.approvedWeight ?? h.proposedWeight}) ·{' '}
                        {h.actor?.fullName ?? 'System'}
                      </span>
                      <span className="text-gray-400">
                        {new Date(h.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};
