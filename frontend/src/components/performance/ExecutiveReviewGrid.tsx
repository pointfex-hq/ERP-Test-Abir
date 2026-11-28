import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Gavel,
  Search,
} from 'lucide-react';
import {
  EvaluationPeriodRef,
  ExecutiveTaskQueueItem,
} from '../../types';
import { Modal } from '../Modal';

interface ExecutiveReviewGridProps {
  taskQueue: ExecutiveTaskQueueItem[];
  periods: EvaluationPeriodRef[];
  teams: Array<{ id: number; name: string }>;
  onAdjustTaskScore: (
    taskId: number,
    score: number,
    note?: string | null,
  ) => Promise<void>;
  onApplyCeoDeduction: (
    taskId: number,
    deductionPoints: number,
    note?: string | null,
  ) => Promise<void>;
}

const CARDS_PER_PAGE = 21;

export const ExecutiveReviewGrid: React.FC<ExecutiveReviewGridProps> = ({
  taskQueue,
  periods,
  teams,
  onAdjustTaskScore,
  onApplyCeoDeduction,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTeamId, setSelectedTeamId] = useState<number | 'ALL'>('ALL');
  const [filterMode, setFilterMode] = useState<
    'ALL' | 'PRIORITY' | 'DEFAULT' | 'ADJUSTED'
  >('ALL');
  const [queuePeriodKey, setQueuePeriodKey] = useState<string>('ALL');
  const [page, setPage] = useState(1);

  const [detailTask, setDetailTask] = useState<ExecutiveTaskQueueItem | null>(
    null,
  );
  const [scoreInput, setScoreInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [savingTaskScore, setSavingTaskScore] = useState(false);

  const [ceoDeductPoints, setCeoDeductPoints] = useState('');
  const [ceoDeductNote, setCeoDeductNote] = useState('');
  const [savingDeduction, setSavingDeduction] = useState(false);

  const filteredQueue = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return taskQueue.filter((item) => {
      if (selectedTeamId !== 'ALL' && item.teamId !== selectedTeamId) {
        return false;
      }
      if (
        queuePeriodKey !== 'ALL' &&
        item.evaluationPeriod?.periodKey !== queuePeriodKey
      ) {
        return false;
      }
      if (filterMode === 'PRIORITY' && !item.isPriorityHighlight) return false;
      if (filterMode === 'DEFAULT' && item.hasExecutiveAdjustment) return false;
      if (filterMode === 'ADJUSTED' && !item.hasExecutiveAdjustment) {
        return false;
      }
      if (
        q &&
        !item.taskNumber.toLowerCase().includes(q) &&
        !item.taskTitle.toLowerCase().includes(q) &&
        !item.employee.fullName.toLowerCase().includes(q) &&
        !item.projectName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [taskQueue, selectedTeamId, queuePeriodKey, filterMode, searchQuery]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredQueue.length / CARDS_PER_PAGE),
  );
  const safePage = Math.min(page, totalPages);
  const pageItems = filteredQueue.slice(
    (safePage - 1) * CARDS_PER_PAGE,
    safePage * CARDS_PER_PAGE,
  );

  const openDetails = (item: ExecutiveTaskQueueItem) => {
    setDetailTask(item);
    setScoreInput(
      String(item.myAdjustedScore ?? item.pmScore ?? item.officialTaskScore ?? 85),
    );
    setNoteInput('');
    setCeoDeductPoints(String(item.ceoDeduction ?? 0));
    setCeoDeductNote(item.ceoDeductionNote ?? '');
  };

  const handleSaveTaskAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailTask) return;
    const val = Number(scoreInput);
    if (Number.isNaN(val) || val < 0 || val > 100) return;
    setSavingTaskScore(true);
    try {
      await onAdjustTaskScore(detailTask.taskId, val, noteInput.trim() || null);
      setDetailTask(null);
    } finally {
      setSavingTaskScore(false);
    }
  };

  const handleSaveCeoDeduction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailTask) return;
    const pts = Number(ceoDeductPoints);
    if (Number.isNaN(pts) || pts < 0 || pts > 100) return;
    setSavingDeduction(true);
    try {
      await onApplyCeoDeduction(
        detailTask.taskId,
        pts,
        ceoDeductNote.trim() || null,
      );
      setDetailTask(null);
    } finally {
      setSavingDeduction(false);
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
              placeholder="Search task #, title, employee, or project..."
              className="w-full rounded-xl border border-gray-200 bg-gray-50/70 py-1.5 pl-8 pr-3 text-xs dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-100"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { key: 'ALL' as const, label: `All (${taskQueue.length})` },
              { key: 'PRIORITY' as const, label: 'PM & C-Level Priority' },
              { key: 'DEFAULT' as const, label: 'PM Default' },
              { key: 'ADJUSTED' as const, label: 'C-Level Scored' },
            ].map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => {
                  setFilterMode(opt.key);
                  setPage(1);
                }}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  filterMode === opt.key
                    ? 'bg-[#111317] text-white dark:bg-amber-500 dark:text-[#111317]'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-[#1A1E26] dark:text-gray-300'
                }`}
              >
                {opt.label}
              </button>
            ))}

            <select
              value={queuePeriodKey}
              onChange={(e) => {
                setQueuePeriodKey(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-xs font-medium dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-100"
            >
              <option value="ALL">All Weeks</option>
              {[...periods].reverse().map((p) => (
                <option key={p.id} value={p.periodKey}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
        </div>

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

      {/* Compact Rectangular Cards Grid (5-7 per row) */}
      {pageItems.length === 0 ? (
        <div className="rounded-2xl border border-gray-200/80 bg-white p-10 text-center text-xs text-gray-500 dark:border-[#242934] dark:bg-[#13161C]">
          No task satisfaction evaluations match the active filters.
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7">
          {pageItems.map((q) => {
            const count = q.execAdjustmentCount ?? 0;
            const statusText = q.isCLevelTask
              ? count === 0
                ? 'Pending'
                : count < 4
                  ? `${count}/4 Prov`
                  : '4/4 Final'
              : q.hasExecutiveAdjustment
                ? 'Adjusted'
                : 'PM Def';

            return (
              <div
                key={q.id}
                className={`flex flex-col justify-between rounded-xl border p-2.5 shadow-xs transition hover:shadow-sm ${
                  q.isPriorityHighlight
                    ? 'border-amber-300 bg-amber-50/40 dark:border-amber-500/50 dark:bg-amber-500/10'
                    : 'border-gray-200/80 bg-white dark:border-[#242934] dark:bg-[#13161C]'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono text-[10px] font-semibold text-gray-500">
                      {q.taskNumber}
                    </span>
                    <div className="flex items-center gap-1">
                      {q.isPriorityHighlight && (
                        <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-amber-800 dark:bg-amber-400/20 dark:text-amber-300">
                          {q.highlightReason === 'C_LEVEL' ? 'C-Lvl' : 'PM'}
                        </span>
                      )}
                      <span
                        className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${
                          statusText === 'Adjusted' || statusText === '4/4 Final'
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                            : statusText.includes('Prov')
                              ? 'bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300'
                              : 'bg-gray-100 text-gray-600 dark:bg-[#1A1E26] dark:text-gray-300'
                        }`}
                      >
                        {statusText}
                      </span>
                    </div>
                  </div>

                  <h4
                    title={q.taskTitle}
                    className="line-clamp-2 min-h-[2rem] text-xs font-semibold leading-snug text-gray-900 dark:text-gray-100"
                  >
                    {q.taskTitle}
                  </h4>

                  <p className="truncate text-[11px] font-medium text-gray-600 dark:text-gray-300">
                    {q.employee.fullName}
                  </p>
                  <p className="truncate text-[10px] text-gray-400">
                    {q.teamName ?? q.projectName}
                  </p>
                </div>

                <div className="mt-2.5 space-y-2 border-t border-gray-100 pt-2 dark:border-[#242934]">
                  <div className="flex items-center justify-between text-[11px]">
                    {q.isCLevelTask ? (
                      <span className="text-gray-500">
                        C-Suite ({count}/4)
                      </span>
                    ) : (
                      <span className="text-gray-500">
                        PM: <strong>{q.pmScore ?? '—'}</strong>
                      </span>
                    )}
                    <span className="font-bold text-emerald-700 dark:text-emerald-400">
                      {q.officialTaskScore !== null
                        ? `KPI: ${q.officialTaskScore}`
                        : 'Pending'}
                    </span>
                  </div>
                  {(q.ceoDeduction ?? 0) > 0 && (
                    <p className="text-[10px] font-semibold text-rose-600 dark:text-rose-400">
                      CEO Deduction: -{q.ceoDeduction} pts
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={() => openDetails(q)}
                    className="w-full rounded-lg bg-[#111317] px-2 py-1 text-[11px] font-semibold text-white hover:bg-gray-800 dark:bg-amber-500 dark:text-[#111317]"
                  >
                    Details
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {filteredQueue.length > CARDS_PER_PAGE && (
        <div className="flex items-center justify-between rounded-2xl border border-gray-200/80 bg-white px-4 py-2.5 text-xs dark:border-[#242934] dark:bg-[#13161C]">
          <span className="text-gray-500 dark:text-gray-400">
            Showing {(safePage - 1) * CARDS_PER_PAGE + 1}–
            {Math.min(safePage * CARDS_PER_PAGE, filteredQueue.length)} of{' '}
            <strong>{filteredQueue.length}</strong> tasks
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

      {/* Task Satisfaction Details, C-Level Score & CEO Deduction Modal */}
      <Modal
        isOpen={Boolean(detailTask)}
        onClose={() => setDetailTask(null)}
        title={
          detailTask
            ? `${detailTask.taskNumber} — ${detailTask.taskTitle}`
            : ''
        }
        subtitle={
          detailTask
            ? `${detailTask.employee.fullName} (${detailTask.employee.roleName}) · ${detailTask.projectName}${
                detailTask.evaluationPeriod
                  ? ` · ${detailTask.evaluationPeriod.label}`
                  : ''
              }`
            : ''
        }
        maxWidthClass="max-w-xl"
      >
        {detailTask && (
          <div className="space-y-4 text-xs">
            {detailTask.taskDescription && (
              <p className="rounded-xl border border-gray-100 bg-gray-50 p-3 text-gray-600 dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-300">
                {detailTask.taskDescription}
              </p>
            )}

            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-xl border border-gray-200 p-2.5 dark:border-[#242934]">
                <p className="text-[11px] text-gray-400">
                  {detailTask.isCLevelTask ? 'Evaluators Scored' : 'PM Score'}
                </p>
                <p className="text-base font-bold text-gray-900 dark:text-gray-100">
                  {detailTask.isCLevelTask
                    ? `${detailTask.execAdjustmentCount ?? 0} / 4 C-Level`
                    : (detailTask.pmScore ?? '—')}
                </p>
              </div>
              <div className="rounded-xl border border-gray-200 p-2.5 dark:border-[#242934]">
                <p className="text-[11px] text-gray-400">Official Score</p>
                <p className="text-base font-bold text-emerald-600 dark:text-emerald-400">
                  {detailTask.officialTaskScore ?? 'Pending'}
                </p>
                {(detailTask.ceoDeduction ?? 0) > 0 && (
                  <p className="text-[10px] font-semibold text-rose-600">
                    After -{detailTask.ceoDeduction} CEO deduction
                  </p>
                )}
              </div>
              <div className="rounded-xl border border-gray-200 p-2.5 dark:border-[#242934]">
                <p className="text-[11px] text-gray-400">Weight Rule</p>
                <p className="font-semibold text-gray-800 dark:text-gray-200">
                  {detailTask.isCLevelTask
                    ? 'Equal C-Level (25% target)'
                    : detailTask.hasExecutiveAdjustment
                      ? 'PM 40% + C-Level 60%'
                      : 'Default: PM 100%'}
                </p>
              </div>
            </div>

            {detailTask.execComponents && detailTask.execComponents.length > 0 && (
              <div className="space-y-1.5">
                <p className="font-semibold text-gray-700 dark:text-gray-200">
                  {detailTask.isCLevelTask
                    ? 'C-Level Scores'
                    : 'Active C-Level Adjustments'}
                </p>
                <div className="flex flex-wrap gap-2">
                  {detailTask.execComponents.map((c) => (
                    <span
                      key={c.component}
                      className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 font-semibold text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200"
                    >
                      {c.component} ({Math.round(c.weight * 100)}%): {c.score}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {detailTask.canReadApprove && (
              <form
                onSubmit={handleSaveTaskAdjustment}
                className="space-y-2.5 rounded-xl border border-gray-200 bg-gray-50 p-3 dark:border-[#242934] dark:bg-[#0D0F14]"
              >
                <p className="font-semibold text-gray-800 dark:text-gray-100">
                  {detailTask.isCLevelTask
                    ? `${detailTask.component} Score (0–100 · Equal share across C-Level evaluators)`
                    : `Optional ${detailTask.component} Score Adjustment (PM 40% / C-Level 60%)`}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="0.5"
                    required
                    value={scoreInput}
                    onChange={(e) => setScoreInput(e.target.value)}
                    className="w-24 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 dark:border-[#242934] dark:bg-[#13161C]"
                  />
                  <input
                    type="text"
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    placeholder="Optional note..."
                    className="min-w-[180px] flex-1 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 dark:border-[#242934] dark:bg-[#13161C]"
                  />
                  <button
                    type="submit"
                    disabled={savingTaskScore}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {savingTaskScore ? 'Saving...' : 'Save Score'}
                  </button>
                </div>
              </form>
            )}

            {detailTask.canCeoDeduct && (
              <form
                onSubmit={handleSaveCeoDeduction}
                className="space-y-2.5 rounded-xl border border-rose-200 bg-rose-50/50 p-3 dark:border-rose-500/30 dark:bg-rose-500/10"
              >
                <p className="font-semibold text-rose-800 dark:text-rose-200">
                  CEO Task Score Deduction (0–100 points)
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="0.5"
                    required
                    value={ceoDeductPoints}
                    onChange={(e) => setCeoDeductPoints(e.target.value)}
                    className="w-24 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 dark:border-[#242934] dark:bg-[#13161C]"
                  />
                  <input
                    type="text"
                    value={ceoDeductNote}
                    onChange={(e) => setCeoDeductNote(e.target.value)}
                    placeholder="Reason for deduction (optional)..."
                    className="min-w-[180px] flex-1 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 dark:border-[#242934] dark:bg-[#13161C]"
                  />
                  <button
                    type="submit"
                    disabled={savingDeduction}
                    className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                  >
                    <Gavel className="h-3.5 w-3.5" />
                    {savingDeduction ? 'Applying...' : 'Apply Deduction'}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};
