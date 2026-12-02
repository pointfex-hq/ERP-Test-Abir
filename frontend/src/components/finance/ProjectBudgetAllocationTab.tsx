import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Layers,
  Pencil,
  PlusCircle,
  XCircle,
} from 'lucide-react';
import { extractApiErrorMessage, financeApi } from '../../api/client';
import {
  AllProjectBudgetsResponse,
  AuditFilterOptionsResponse,
  CfoProjectBudgetRow,
  ManualAdjustmentItem,
  ProjectBudgetRequestItem,
} from '../../types';
import { Modal } from '../Modal';
import {
  formatBdt,
  formatFinanceDateTime,
  statusBadgeClass,
} from './formatBdt';

interface ProjectBudgetAllocationTabProps {
  canManageBudgets: boolean;
  canIssueAdjustments: boolean;
  canApproveAdjustments: boolean;
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}

export const ProjectBudgetAllocationTab: React.FC<
  ProjectBudgetAllocationTabProps
> = ({
  canManageBudgets,
  canIssueAdjustments,
  canApproveAdjustments,
  onSuccess,
  onError,
}) => {
  const [data, setData] = useState<AllProjectBudgetsResponse | null>(null);
  const [filterMeta, setFilterMeta] =
    useState<AuditFilterOptionsResponse | null>(null);
  const [adjustments, setAdjustments] = useState<ManualAdjustmentItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Allocate project budget modal
  const [allocModalRow, setAllocModalRow] =
    useState<CfoProjectBudgetRow | null>(null);
  const [allocAmount, setAllocAmount] = useState('');
  const [allocReason, setAllocReason] = useState('');
  const [allocSubmitting, setAllocSubmitting] = useState(false);

  // Approve / Reject PM budget request modal
  const [reqReview, setReqReview] = useState<{
    item: ProjectBudgetRequestItem;
    mode: 'APPROVE' | 'REJECT';
  } | null>(null);
  const [reqNote, setReqNote] = useState('');
  const [reqSubmitting, setReqSubmitting] = useState(false);

  // Moved Issue Manual Bonus / Penalty modal (with Team -> Member selector)
  const [adjOpen, setAdjOpen] = useState(false);
  const [adjTeamId, setAdjTeamId] = useState('');
  const [adjUserId, setAdjUserId] = useState('');
  const [adjPeriodId, setAdjPeriodId] = useState('');
  const [adjType, setAdjType] = useState<'BONUS' | 'PENALTY'>('BONUS');
  const [adjTiming, setAdjTiming] = useState<'IMMEDIATE' | 'NEXT_PAYROLL'>(
    'IMMEDIATE',
  );
  const [adjAmount, setAdjAmount] = useState('');
  const [adjReason, setAdjReason] = useState('');
  const [adjSubmitting, setAdjSubmitting] = useState(false);

  // CFO Modify PM Manual Bonus/Penalty modal
  const [modifyTarget, setModifyTarget] = useState<ManualAdjustmentItem | null>(
    null,
  );
  const [modifyAmount, setModifyAmount] = useState('');
  const [modifyNote, setModifyNote] = useState('');
  const [modifySubmitting, setModifySubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [budgetRes, metaRes, adjRes] = await Promise.all([
        financeApi.listProjectBudgets(),
        financeApi.getAuditFilterOptions().catch(() => null),
        financeApi.listManualAdjustments().catch(() => []),
      ]);
      setData(budgetRes);
      if (metaRes) {
        setFilterMeta(metaRes);
        if (metaRes.periods[0]) {
          setAdjPeriodId((prev) => prev || String(metaRes.periods[0].id));
        }
      }
      setAdjustments(adjRes);
    } catch (err) {
      onError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [onError]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const adjMemberOptions = useMemo(() => {
    if (!filterMeta) return [];
    if (!adjTeamId) return filterMeta.employees;
    const found = filterMeta.teams.find((t) => String(t.id) === adjTeamId);
    return found ? found.members : filterMeta.employees;
  }, [filterMeta, adjTeamId]);

  const handleAllocateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!allocModalRow?.projectId) return;
    const amt = Number(allocAmount);
    if (!amt || amt <= 0) {
      onError('Allocation amount must be greater than 0.');
      return;
    }
    setAllocSubmitting(true);
    try {
      const res = await financeApi.allocateProjectBudget({
        projectId: allocModalRow.projectId,
        amount: amt,
        reason: allocReason.trim(),
      });
      onSuccess(res.message);
      setAllocModalRow(null);
      setAllocAmount('');
      setAllocReason('');
      await loadData();
    } catch (err) {
      onError(extractApiErrorMessage(err));
    } finally {
      setAllocSubmitting(false);
    }
  };

  const handleBudgetRequestDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reqReview) return;
    if (reqReview.mode === 'REJECT' && reqNote.trim().length < 3) {
      onError('Please enter a rejection reason.');
      return;
    }
    setReqSubmitting(true);
    try {
      if (reqReview.mode === 'APPROVE') {
        const res = await financeApi.approveBudgetRequest(
          reqReview.item.id,
          reqNote.trim() || undefined,
        );
        onSuccess(res.message);
      } else {
        const res = await financeApi.rejectBudgetRequest(
          reqReview.item.id,
          reqNote.trim(),
        );
        onSuccess(res.message);
      }
      setReqReview(null);
      setReqNote('');
      await loadData();
    } catch (err) {
      onError(extractApiErrorMessage(err));
    } finally {
      setReqSubmitting(false);
    }
  };

  const handleIssueAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjUserId || !adjAmount) return;
    setAdjSubmitting(true);
    try {
      const res = await financeApi.createManualAdjustment({
        userId: Number(adjUserId),
        teamId: adjTeamId ? Number(adjTeamId) : undefined,
        evaluationPeriodId: adjPeriodId ? Number(adjPeriodId) : undefined,
        adjustmentType: adjType,
        applyTiming: adjTiming,
        amount: Number(adjAmount),
        reason: adjReason.trim(),
      });
      onSuccess(res.message);
      setAdjOpen(false);
      setAdjAmount('');
      setAdjReason('');
      await loadData();
    } catch (err) {
      onError(extractApiErrorMessage(err));
    } finally {
      setAdjSubmitting(false);
    }
  };

  const handleAcceptAdjustment = async (id: number) => {
    try {
      const res = await financeApi.approveManualAdjustment(id);
      onSuccess(res.message);
      await loadData();
    } catch (err) {
      onError(extractApiErrorMessage(err));
    }
  };

  const handleModifyAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modifyTarget) return;
    const amt = Number(modifyAmount);
    if (Number.isNaN(amt) || amt < 0) {
      onError('Amount must be 0 or greater.');
      return;
    }
    setModifySubmitting(true);
    try {
      const res = await financeApi.modifyManualAdjustment(modifyTarget.id, {
        amount: amt,
        note: modifyNote.trim() || undefined,
      });
      onSuccess(res.message);
      setModifyTarget(null);
      setModifyNote('');
      await loadData();
    } catch (err) {
      onError(extractApiErrorMessage(err));
    } finally {
      setModifySubmitting(false);
    }
  };

  if (loading || !data) {
    return (
      <div className="flex justify-center py-14">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-gray-200 border-t-amber-500" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Top Action Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gray-200/80 bg-white p-4 shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
        <div className="flex items-center gap-2.5">
          <Layers className="h-4 w-4 text-amber-500" />
          <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
            Project Budget Allocation
          </h2>
          <span className="rounded-xl bg-gray-100 px-3 py-1 text-xs font-medium text-gray-600 dark:bg-[#0D0F14] dark:text-gray-300">
            Company Reserve:{' '}
            <strong className="text-amber-600 dark:text-amber-400">
              {formatBdt(data.remainingCompanyReserve)}
            </strong>
          </span>
        </div>

        {canIssueAdjustments && (
          <button
            type="button"
            onClick={() => setAdjOpen(true)}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#111317] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-black dark:bg-amber-500 dark:text-[#111317] dark:hover:bg-amber-400"
          >
            <PlusCircle className="h-3.5 w-3.5 shrink-0" />
            Issue Manual Bonus / Penalty
          </button>
        )}
      </div>

      {/* All Teams & Projects Budget Table (Authorized, Released, Remaining) */}
      <div className="overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
        <div className="overflow-x-auto">
          <table className="w-full divide-y divide-gray-100 text-left text-xs dark:divide-[#242934]">
            <thead className="bg-gray-50/80 text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:bg-[#0D0F14] dark:text-gray-400">
              <tr>
                <th className="px-4 py-3">Team</th>
                <th className="px-4 py-3">Project</th>
                <th className="px-4 py-3">PM</th>
                <th className="px-4 py-3 text-right">Authorized Budget</th>
                <th className="px-4 py-3 text-right">Released / Paid</th>
                <th className="px-4 py-3 text-right">Remaining</th>
                {canManageBudgets && (
                  <th className="px-4 py-3 text-right">Action</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-[#242934]">
              {data.projects.map((p) => {
                const remaining =
                  p.remainingBudget ??
                  Math.max(0, p.authorizedBudget - p.releasedPaid);
                return (
                  <tr
                    key={p.teamId}
                    className="hover:bg-gray-50/70 dark:hover:bg-white/[0.02]"
                  >
                    <td className="px-4 py-3 font-semibold text-gray-900 dark:text-gray-100">
                      {p.teamName}
                    </td>
                    <td className="px-4 py-3 text-gray-700 dark:text-gray-200">
                      {p.projectName}
                    </td>
                    <td className="px-4 py-3 text-gray-600 dark:text-gray-300">
                      {p.pm.fullName}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-bold text-gray-900 dark:text-gray-100">
                      {formatBdt(p.authorizedBudget)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-semibold text-emerald-600 dark:text-emerald-400">
                      {formatBdt(p.releasedPaid)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-semibold text-amber-600 dark:text-amber-400">
                      {formatBdt(remaining)}
                    </td>
                    {canManageBudgets && (
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        {p.projectId ? (
                          <button
                            type="button"
                            onClick={() => {
                              setAllocModalRow(p);
                              setAllocAmount('');
                              setAllocReason('');
                            }}
                            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-[#111317] px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-black dark:bg-amber-500 dark:text-[#111317] dark:hover:bg-amber-400"
                          >
                            <PlusCircle className="h-3.5 w-3.5 shrink-0" />
                            {p.authorizedBudget > 0
                              ? 'Add Budget'
                              : 'Allocate Budget'}
                          </button>
                        ) : (
                          <span className="text-[11px] text-gray-400">
                            Inactive / Archived
                          </span>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* CFO Manual Bonus & Penalty Approvals (Accept or Modify PM Provisional Adjustments) */}
      <div className="overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
        <div className="border-b border-gray-100 px-4 py-3 dark:border-[#242934]">
          <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
            Manual Bonus &amp; Penalty Approvals
          </h3>
        </div>

        {adjustments.length === 0 ? (
          <div className="px-4 py-10 text-center text-xs text-gray-500">
            No manual bonus or penalty entries recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full divide-y divide-gray-100 text-left text-xs dark:divide-[#242934]">
              <thead className="bg-gray-50/80 text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:bg-[#0D0F14] dark:text-gray-400">
                <tr>
                  <th className="px-4 py-2.5">Date</th>
                  <th className="px-3 py-2.5">Employee</th>
                  <th className="px-3 py-2.5">Team / Project</th>
                  <th className="px-3 py-2.5">Type</th>
                  <th className="px-3 py-2.5 text-right">Amount</th>
                  <th className="px-3 py-2.5">Reason</th>
                  <th className="px-3 py-2.5">Issued By</th>
                  <th className="px-3 py-2.5">Status</th>
                  {canApproveAdjustments && (
                    <th className="px-4 py-2.5 text-right">Review</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-[#242934]">
                {adjustments.map((a) => {
                  const needsReview =
                    a.status === 'PROVISIONAL' || a.status === 'PENDING';
                  return (
                    <tr
                      key={a.id}
                      className={
                        needsReview
                          ? 'bg-amber-50/40 dark:bg-amber-500/5'
                          : undefined
                      }
                    >
                      <td className="whitespace-nowrap px-4 py-2.5 text-gray-500">
                        {formatFinanceDateTime(a.createdAt)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 font-semibold text-gray-900 dark:text-gray-100">
                        {a.employeeName}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-gray-600 dark:text-gray-300">
                        {a.teamName
                          ? `${a.teamName}${a.projectName ? ` · ${a.projectName}` : ''}`
                          : a.periodLabel ?? 'Company'}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        <span
                          className={
                            a.adjustmentType === 'BONUS'
                              ? 'font-semibold text-emerald-600'
                              : 'font-semibold text-rose-600'
                          }
                        >
                          {a.adjustmentType}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right font-bold">
                        {a.adjustmentType === 'BONUS' ? '+' : '-'}
                        {formatBdt(a.amount)}
                      </td>
                      <td className="max-w-xs px-3 py-2.5 text-gray-600 dark:text-gray-300">
                        {a.reason}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-gray-500">
                        {a.issuedByName}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        <span
                          className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ${statusBadgeClass(
                            a.status === 'PROVISIONAL' ? 'PENDING' : a.status,
                          )}`}
                        >
                          {a.status}
                        </span>
                      </td>
                      {canApproveAdjustments && (
                        <td className="whitespace-nowrap px-4 py-2.5 text-right">
                          {needsReview ? (
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => void handleAcceptAdjustment(a.id)}
                                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-emerald-700"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                                Accept
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setModifyTarget(a);
                                  setModifyAmount(String(a.amount));
                                  setModifyNote('');
                                }}
                                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-amber-300 px-3 py-1.5 text-[11px] font-semibold text-amber-700 transition hover:bg-amber-50 dark:border-amber-500/30 dark:text-amber-300 dark:hover:bg-amber-500/10"
                              >
                                <Pencil className="h-3.5 w-3.5 shrink-0" />
                                Modify
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] text-gray-400">
                              {a.reviewNote ?? a.approvedByName ?? 'Reviewed'}
                            </span>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* PM Additional Budget Requests Queue */}
      <div className="overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
        <div className="border-b border-gray-100 px-4 py-3 dark:border-[#242934]">
          <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
            PM Additional Budget Requests
          </h3>
        </div>
        {data.budgetRequests.length === 0 ? (
          <div className="px-4 py-10 text-center text-xs text-gray-500">
            No additional budget requests yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full divide-y divide-gray-100 text-left text-xs dark:divide-[#242934]">
              <thead className="bg-gray-50/80 text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:bg-[#0D0F14] dark:text-gray-400">
                <tr>
                  <th className="px-4 py-2.5">Date</th>
                  <th className="px-4 py-2.5">Team / Project</th>
                  <th className="px-4 py-2.5">PM</th>
                  <th className="px-4 py-2.5">Requested</th>
                  <th className="px-4 py-2.5">Reason</th>
                  <th className="px-4 py-2.5">Status</th>
                  {canManageBudgets && (
                    <th className="px-4 py-2.5 text-right">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-[#242934]">
                {data.budgetRequests.map((r) => (
                  <tr key={r.id}>
                    <td className="whitespace-nowrap px-4 py-2.5 text-gray-500">
                      {formatFinanceDateTime(r.createdAt)}
                    </td>
                    <td className="px-4 py-2.5 font-medium">
                      {r.teamName}
                      {r.projectName ? ` · ${r.projectName}` : ''}
                    </td>
                    <td className="px-4 py-2.5">{r.requestedBy.fullName}</td>
                    <td className="whitespace-nowrap px-4 py-2.5 font-bold">
                      {formatBdt(r.amount)}
                    </td>
                    <td className="px-4 py-2.5 text-gray-600 dark:text-gray-300">
                      {r.reason}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5">
                      <span
                        className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ${statusBadgeClass(r.status)}`}
                      >
                        {r.status}
                      </span>
                    </td>
                    {canManageBudgets && (
                      <td className="whitespace-nowrap px-4 py-2.5 text-right">
                        {r.status === 'PENDING' ? (
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setReqReview({ item: r, mode: 'APPROVE' });
                                setReqNote('');
                              }}
                              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-emerald-700"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setReqReview({ item: r, mode: 'REJECT' });
                                setReqNote('');
                              }}
                              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-rose-200 px-3 py-1.5 text-[11px] font-semibold text-rose-600 transition hover:bg-rose-50 dark:border-rose-500/30 dark:text-rose-400 dark:hover:bg-rose-500/10"
                            >
                              <XCircle className="h-3.5 w-3.5 shrink-0" />
                              Reject
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-gray-400">
                            {r.reviewNote ?? 'Processed'}
                          </span>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Allocate / Add Project Budget Modal */}
      <Modal
        isOpen={Boolean(allocModalRow)}
        onClose={() => setAllocModalRow(null)}
        title={`Allocate Budget — ${allocModalRow?.projectName ?? ''}`}
      >
        {allocModalRow && (
          <form onSubmit={handleAllocateSubmit} className="space-y-4">
            <div className="rounded-xl bg-gray-50 p-3 text-xs text-gray-600 dark:bg-[#0D0F14] dark:text-gray-300">
              <p>
                Team: <strong>{allocModalRow.teamName}</strong> (PM:{' '}
                {allocModalRow.pm.fullName})
              </p>
              <p className="mt-1">
                Authorized:{' '}
                <strong>{formatBdt(allocModalRow.authorizedBudget)}</strong> ·
                Reserve:{' '}
                <strong>{formatBdt(data.remainingCompanyReserve)}</strong>
              </p>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-gray-700 dark:text-gray-200">
                Allocation Amount (৳)
              </label>
              <input
                type="number"
                min={1}
                step="1"
                required
                value={allocAmount}
                onChange={(e) => setAllocAmount(e.target.value)}
                placeholder="e.g. 50000"
                className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-gray-700 dark:text-gray-200">
                Reason
              </label>
              <textarea
                rows={3}
                required
                value={allocReason}
                onChange={(e) => setAllocReason(e.target.value)}
                placeholder="e.g. Sprint 2 payroll & KPI bonus reserve"
                className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-100"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAllocModalRow(null)}
                className="rounded-xl border border-gray-200 px-3.5 py-2 text-xs font-semibold text-gray-700 dark:border-[#242934] dark:text-gray-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={allocSubmitting}
                className="rounded-xl bg-[#111317] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 dark:bg-amber-500 dark:text-[#111317]"
              >
                {allocSubmitting ? 'Allocating...' : 'Confirm Allocation'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Issue Manual Bonus / Penalty Modal (CFO / Authorized) */}
      <Modal
        isOpen={adjOpen}
        onClose={() => setAdjOpen(false)}
        title="Issue Manual Bonus or Penalty"
      >
        <form onSubmit={handleIssueAdjustment} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">
                Team (Optional filter)
              </label>
              <select
                value={adjTeamId}
                onChange={(e) => {
                  setAdjTeamId(e.target.value);
                  setAdjUserId('');
                }}
                className="w-full rounded-xl border border-gray-200 bg-white px-2.5 py-2 text-xs dark:border-[#242934] dark:bg-[#0D0F14]"
              >
                <option value="">All Teams</option>
                {(filterMeta?.teams ?? []).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                    {t.projectName ? ` · ${t.projectName}` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">
                Employee
              </label>
              <select
                required
                value={adjUserId}
                onChange={(e) => setAdjUserId(e.target.value)}
                className="w-full rounded-xl border border-gray-200 bg-white px-2.5 py-2 text-xs dark:border-[#242934] dark:bg-[#0D0F14]"
              >
                <option value="">Select Employee</option>
                {adjMemberOptions.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullName} ({u.roleName})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Type</label>
              <select
                value={adjType}
                onChange={(e) =>
                  setAdjType(e.target.value as 'BONUS' | 'PENALTY')
                }
                className="w-full rounded-xl border border-gray-200 bg-white px-2.5 py-2 text-xs dark:border-[#242934] dark:bg-[#0D0F14]"
              >
                <option value="BONUS">Manual Bonus (+)</option>
                <option value="PENALTY">Manual Penalty (-)</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">Timing</label>
              <select
                value={adjTiming}
                onChange={(e) =>
                  setAdjTiming(e.target.value as 'IMMEDIATE' | 'NEXT_PAYROLL')
                }
                className="w-full rounded-xl border border-gray-200 bg-white px-2.5 py-2 text-xs dark:border-[#242934] dark:bg-[#0D0F14]"
              >
                <option value="IMMEDIATE">Apply Immediately</option>
                <option value="NEXT_PAYROLL">Next Weekly Payroll</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">
                Amount (৳)
              </label>
              <input
                type="number"
                min={1}
                step="1"
                required
                value={adjAmount}
                onChange={(e) => setAdjAmount(e.target.value)}
                className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs dark:border-[#242934] dark:bg-[#0D0F14]"
              />
            </div>
          </div>

          {adjTiming === 'NEXT_PAYROLL' && (
            <div>
              <label className="mb-1 block text-xs font-semibold">
                Payroll Week
              </label>
              <select
                value={adjPeriodId}
                onChange={(e) => setAdjPeriodId(e.target.value)}
                className="w-full rounded-xl border border-gray-200 bg-white px-2.5 py-2 text-xs dark:border-[#242934] dark:bg-[#0D0F14]"
              >
                {(filterMeta?.periods ?? []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold">Reason</label>
            <textarea
              rows={2}
              required
              value={adjReason}
              onChange={(e) => setAdjReason(e.target.value)}
              className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs dark:border-[#242934] dark:bg-[#0D0F14]"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAdjOpen(false)}
              className="rounded-xl border border-gray-200 px-3.5 py-2 text-xs font-semibold dark:border-[#242934]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={adjSubmitting}
              className="rounded-xl bg-[#111317] px-4 py-2 text-xs font-semibold text-white dark:bg-amber-500 dark:text-[#111317]"
            >
              {adjSubmitting ? 'Saving...' : 'Submit Adjustment'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modify PM Adjustment Modal */}
      <Modal
        isOpen={Boolean(modifyTarget)}
        onClose={() => setModifyTarget(null)}
        title={`Modify ${modifyTarget?.adjustmentType === 'BONUS' ? 'Bonus' : 'Penalty'} — ${modifyTarget?.employeeName ?? ''}`}
      >
        {modifyTarget && (
          <form onSubmit={handleModifyAdjustment} className="space-y-4">
            <div className="rounded-xl bg-gray-50 p-3 text-xs text-gray-700 dark:bg-[#0D0F14] dark:text-gray-200">
              <p>
                Original Amount:{' '}
                <strong>{formatBdt(modifyTarget.amount)}</strong> · Issued by{' '}
                {modifyTarget.issuedByName}
              </p>
              <p className="mt-1 text-gray-500">{modifyTarget.reason}</p>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">
                Approved Amount (৳)
              </label>
              <input
                type="number"
                min={0}
                step="1"
                required
                value={modifyAmount}
                onChange={(e) => setModifyAmount(e.target.value)}
                className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm dark:border-[#242934] dark:bg-[#0D0F14]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">
                CFO Review Note (Optional)
              </label>
              <textarea
                rows={2}
                value={modifyNote}
                onChange={(e) => setModifyNote(e.target.value)}
                placeholder="Explain why amount was adjusted..."
                className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs dark:border-[#242934] dark:bg-[#0D0F14]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModifyTarget(null)}
                className="rounded-xl border border-gray-200 px-3.5 py-2 text-xs font-semibold dark:border-[#242934]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={modifySubmitting}
                className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-[#111317] hover:bg-amber-400 disabled:opacity-50"
              >
                {modifySubmitting ? 'Updating...' : 'Save & Approve'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Approve / Reject PM Budget Request Modal */}
      <Modal
        isOpen={Boolean(reqReview)}
        onClose={() => setReqReview(null)}
        title={
          reqReview?.mode === 'APPROVE'
            ? 'Approve Additional Budget Request'
            : 'Reject Additional Budget Request'
        }
      >
        {reqReview && (
          <form onSubmit={handleBudgetRequestDecision} className="space-y-4">
            <div className="rounded-xl bg-gray-50 p-3 text-xs dark:bg-[#0D0F14]">
              <p>
                <strong>{reqReview.item.teamName}</strong> ·{' '}
                {reqReview.item.projectName ?? 'Project'} —{' '}
                <strong>{formatBdt(reqReview.item.amount)}</strong>
              </p>
              <p className="mt-1 text-gray-500">{reqReview.item.reason}</p>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-gray-700 dark:text-gray-200">
                {reqReview.mode === 'APPROVE'
                  ? 'Note (Optional)'
                  : 'Rejection Reason (Required)'}
              </label>
              <textarea
                rows={3}
                required={reqReview.mode === 'REJECT'}
                value={reqNote}
                onChange={(e) => setReqNote(e.target.value)}
                className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-100"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReqReview(null)}
                className="rounded-xl border border-gray-200 px-3.5 py-2 text-xs font-semibold text-gray-700 dark:border-[#242934] dark:text-gray-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={reqSubmitting}
                className={`rounded-xl px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 ${
                  reqReview.mode === 'APPROVE'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {reqSubmitting
                  ? 'Saving...'
                  : reqReview.mode === 'APPROVE'
                    ? 'Approve & Allocate'
                    : 'Reject Request'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
