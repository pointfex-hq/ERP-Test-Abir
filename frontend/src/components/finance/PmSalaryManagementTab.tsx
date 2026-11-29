import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  PlusCircle,
  RefreshCw,
} from 'lucide-react';
import { extractApiErrorMessage, financeApi } from '../../api/client';
import {
  PmManagedTeamOption,
  TeamSalaryWorkspaceResponse,
} from '../../types';
import { Avatar } from '../Avatar';
import { Modal } from '../Modal';
import {
  formatBdt,
  formatFinanceDateTime,
  statusBadgeClass,
} from './formatBdt';

interface PmSalaryManagementTabProps {
  teams: PmManagedTeamOption[];
  selectedTeamId: number | null;
  onSelectTeam: (teamId: number) => void;
  canManagePayroll: boolean;
  canIssueAdjustments: boolean;
  onRequestBudgetRedirect: (teamId: number) => void;
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}

export const PmSalaryManagementTab: React.FC<PmSalaryManagementTabProps> = ({
  teams,
  selectedTeamId,
  onSelectTeam,
  canManagePayroll,
  canIssueAdjustments,
  onRequestBudgetRedirect,
  onSuccess,
  onError,
}) => {
  const [selectedPeriodId, setSelectedPeriodId] = useState<number | undefined>(
    undefined,
  );
  const [workspace, setWorkspace] =
    useState<TeamSalaryWorkspaceResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [approving, setApproving] = useState(false);

  // Anytime PM manual bonus/penalty modal
  const [adjOpen, setAdjOpen] = useState(false);
  const [adjUserId, setAdjUserId] = useState<number | ''>('');
  const [adjType, setAdjType] = useState<'BONUS' | 'PENALTY'>('BONUS');
  const [adjAmount, setAdjAmount] = useState('');
  const [adjReason, setAdjReason] = useState('');
  const [adjSubmitting, setAdjSubmitting] = useState(false);

  const loadWorkspace = useCallback(async () => {
    if (!selectedTeamId) {
      setWorkspace(null);
      return;
    }
    setLoading(true);
    try {
      const res = await financeApi.getTeamSalaryWorkspace(
        selectedTeamId,
        selectedPeriodId,
      );
      setWorkspace(res);
    } catch (err) {
      onError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [selectedTeamId, selectedPeriodId, onError]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const handlePreparePayroll = async () => {
    if (!selectedTeamId || !workspace) return;
    setPreparing(true);
    try {
      const updated = await financeApi.prepareTeamPayroll({
        teamId: selectedTeamId,
        evaluationPeriodId: workspace.period.id,
      });
      setWorkspace(updated);
      onSuccess(
        `Prepared weekly payroll for ${updated.team.name} (${updated.period.label}).`,
      );
      setReviewOpen(true);
    } catch (err) {
      onError(extractApiErrorMessage(err));
    } finally {
      setPreparing(false);
    }
  };

  const handleApprovePayroll = async () => {
    if (!workspace?.payrollRun) return;
    setApproving(true);
    try {
      const res = await financeApi.approveTeamPayroll(workspace.payrollRun.id);
      onSuccess(res.message);
      setReviewOpen(false);
      await loadWorkspace();
    } catch (err) {
      onError(extractApiErrorMessage(err));
    } finally {
      setApproving(false);
    }
  };

  const openMemberAdjModal = (
    userId: number | '',
    presetType: 'BONUS' | 'PENALTY' = 'BONUS',
  ) => {
    setAdjUserId(userId);
    setAdjType(presetType);
    setAdjAmount('');
    setAdjReason('');
    setAdjOpen(true);
  };

  const handleSubmitPmAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTeamId || !adjUserId) return;
    const amt = Number(adjAmount);
    if (!amt || amt <= 0) {
      onError('Amount must exceed 0.');
      return;
    }
    setAdjSubmitting(true);
    try {
      const res = await financeApi.issuePmManualAdjustment(selectedTeamId, {
        userId: Number(adjUserId),
        adjustmentType: adjType,
        amount: amt,
        reason: adjReason.trim(),
      });
      onSuccess(res.message);
      setAdjOpen(false);
      await loadWorkspace();
    } catch (err) {
      onError(extractApiErrorMessage(err));
    } finally {
      setAdjSubmitting(false);
    }
  };

  if (teams.length === 0) {
    return (
      <div className="rounded-2xl border border-gray-200/80 bg-white p-10 text-center text-sm text-gray-500 dark:border-[#242934] dark:bg-[#13161C] dark:text-gray-400">
        No active teams assigned to you for Salary Management.
      </div>
    );
  }

  const run = workspace?.payrollRun ?? null;
  const isCompleted = run?.status === 'COMPLETED';
  const rows =
    run && run.items.length > 0
      ? run.items
      : (workspace?.previewMembers ?? []);
  const activeTotalPayout = run
    ? run.totalNetPayout
    : (workspace?.previewTotalPayout ?? 0);
  const authorizedAvailable = workspace
    ? Math.max(
        0,
        workspace.budgetSummary.authorizedBudget -
          workspace.budgetSummary.releasedPaid,
      )
    : 0;
  const hasBudgetShortfall = activeTotalPayout > authorizedAvailable;
  const manualAdjustments = workspace?.manualAdjustments ?? [];

  return (
    <div className="space-y-5">
      {/* Controls Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gray-200/80 bg-white p-3.5 shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={selectedTeamId ?? ''}
            onChange={(e) => onSelectTeam(Number(e.target.value))}
            aria-label="Select team"
            className="rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-800 dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-100"
          >
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
                {t.project ? ` · ${t.project.name}` : ''}
              </option>
            ))}
          </select>

          {workspace && (
            <select
              value={selectedPeriodId ?? workspace.period.id}
              onChange={(e) => setSelectedPeriodId(Number(e.target.value))}
              aria-label="Select payroll week"
              className="rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-200"
            >
              {workspace.periods.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canIssueAdjustments && workspace?.project && (
            <button
              type="button"
              onClick={() => openMemberAdjModal(workspace.previewMembers[0]?.userId ?? '', 'BONUS')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2 text-xs font-semibold text-amber-800 transition hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              Apply Bonus / Penalty
            </button>
          )}

          {canManagePayroll && workspace && (
            <>
              {!isCompleted && workspace.project && (
                <button
                  type="button"
                  onClick={() => void handlePreparePayroll()}
                  disabled={preparing}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-[#242934] dark:bg-[#1A1E26] dark:text-gray-200"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${preparing ? 'animate-spin' : ''}`}
                  />
                  {run ? 'Recalculate Payroll' : 'Prepare Weekly Payroll'}
                </button>
              )}

              {run && !isCompleted && (
                <button
                  type="button"
                  onClick={() => setReviewOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#111317] px-4 py-2 text-xs font-semibold text-white hover:bg-black dark:bg-amber-500 dark:text-[#111317] dark:hover:bg-amber-400"
                >
                  <ClipboardCheck className="h-3.5 w-3.5" />
                  Approve Payroll ({formatBdt(run.totalNetPayout)})
                </button>
              )}

              {isCompleted && (
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Payroll Completed
                </span>
              )}
            </>
          )}
        </div>
      </div>

      {loading || !workspace ? (
        <div className="flex justify-center py-14">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-gray-200 border-t-amber-500" />
        </div>
      ) : (
        <>
          {/* Summary Cards */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="rounded-2xl border border-gray-200/80 bg-white p-4 shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
              <p className="text-xs font-semibold text-gray-500 dark:text-gray-400">
                Payroll Total ({workspace.period.label})
              </p>
              <p className="mt-1.5 text-2xl font-bold text-gray-900 dark:text-gray-100">
                {formatBdt(activeTotalPayout)}
              </p>
              <p className="mt-1 text-[11px] text-gray-500">
                {rows.length} member(s) · <strong>{run?.status ?? 'PREVIEW'}</strong>
              </p>
            </div>

            <div className="rounded-2xl border border-gray-200/80 bg-white p-4 shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
              <p className="text-xs font-semibold text-gray-500 dark:text-gray-400">
                Remaining Project Budget
              </p>
              <p
                className={`mt-1.5 text-2xl font-bold ${
                  hasBudgetShortfall && !isCompleted
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {formatBdt(authorizedAvailable)}
              </p>
              <p className="mt-1 text-[11px] text-gray-500">
                Authorized {formatBdt(workspace.budgetSummary.authorizedBudget)} − Paid{' '}
                {formatBdt(workspace.budgetSummary.releasedPaid)}
              </p>
            </div>

            <div className="rounded-2xl border border-gray-200/80 bg-white p-4 shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
              <p className="text-xs font-semibold text-gray-500 dark:text-gray-400">
                Active KPI Rules
              </p>
              <p className="mt-1.5 text-xs text-gray-700 dark:text-gray-200">
                <strong>Bonus:</strong> KPI &gt; {workspace.financeRules.kpiBonusThreshold} (+
                {workspace.financeRules.kpiBonusRatePerPoint}% / pt)
              </p>
              <p className="mt-1 text-xs text-gray-700 dark:text-gray-200">
                <strong>Penalty:</strong> KPI &lt; {workspace.financeRules.kpiPenaltyThreshold} (-
                {workspace.financeRules.kpiPenaltyRatePerPoint}% / pt)
              </p>
            </div>
          </div>

          {!workspace.project && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
              This team currently has no active project (archived or unassigned). Restore or assign an active project before running payroll or issuing project bonuses.
            </div>
          )}

          {hasBudgetShortfall && !isCompleted && workspace.project && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>
                  Project budget short by{' '}
                  <strong>{formatBdt(activeTotalPayout - authorizedAvailable)}</strong>.
                </span>
              </div>
              <button
                type="button"
                onClick={() => onRequestBudgetRedirect(workspace.team.id)}
                className="rounded-lg bg-rose-600 px-3 py-1.5 font-semibold text-white hover:bg-rose-700"
              >
                Request Budget
              </button>
            </div>
          )}

          {/* Weekly Payroll Breakdown Table */}
          <div className="overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
            <div className="border-b border-gray-100 px-4 py-3 dark:border-[#242934]">
              <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                Weekly Payroll — {workspace.team.name}
              </h3>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full divide-y divide-gray-100 text-left text-xs dark:divide-[#242934]">
                <thead className="bg-gray-50/80 text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:bg-[#0D0F14] dark:text-gray-400">
                  <tr>
                    <th className="px-4 py-3">Employee</th>
                    <th className="px-3 py-3">Base Salary</th>
                    <th className="px-3 py-3">KPI</th>
                    <th className="px-3 py-3 text-right">KPI Bonus</th>
                    <th className="px-3 py-3 text-right">KPI Penalty</th>
                    <th className="px-3 py-3 text-right">Scheduled Adj</th>
                    <th className="px-4 py-3 text-right">Net Salary</th>
                    {canIssueAdjustments && workspace.project && (
                      <th className="px-4 py-3 text-right">Anytime Action</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-[#242934]">
                  {rows.map((row) => (
                    <tr
                      key={row.userId}
                      className="hover:bg-gray-50/70 dark:hover:bg-white/[0.02]"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <Avatar
                            src={row.profilePicture}
                            name={row.fullName}
                            size="sm"
                          />
                          <div>
                            <p className="font-semibold text-gray-900 dark:text-gray-100">
                              {row.fullName}
                            </p>
                            <p className="text-[11px] text-gray-400">
                              {row.roleName}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 font-medium text-gray-800 dark:text-gray-200">
                        {formatBdt(row.baseSalary)}
                        {'isOverride' in row && row.isOverride && (
                          <span className="ml-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                            Override
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3">
                        {row.kpiStatus === 'AVAILABLE' &&
                        row.kpiScore !== null ? (
                          <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                            {row.kpiScore}
                          </span>
                        ) : (
                          <span className="rounded bg-gray-100 px-1.5 py-0.5 text-[10px] font-semibold text-gray-600 dark:bg-white/10 dark:text-gray-400">
                            {row.kpiStatus}
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-right font-semibold text-emerald-600 dark:text-emerald-400">
                        {row.kpiBonusAmount > 0
                          ? `+${formatBdt(row.kpiBonusAmount)}`
                          : '—'}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-right font-semibold text-rose-600 dark:text-rose-400">
                        {row.kpiPenaltyAmount > 0
                          ? `-${formatBdt(row.kpiPenaltyAmount)}`
                          : '—'}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-right text-gray-700 dark:text-gray-300">
                        {row.manualBonusAmount > 0 ||
                        row.manualPenaltyAmount > 0 ? (
                          <span>
                            {row.manualBonusAmount > 0 && (
                              <span className="text-emerald-600">
                                +{formatBdt(row.manualBonusAmount)}{' '}
                              </span>
                            )}
                            {row.manualPenaltyAmount > 0 && (
                              <span className="text-rose-600">
                                -{formatBdt(row.manualPenaltyAmount)}
                              </span>
                            )}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-bold text-gray-900 dark:text-gray-100">
                        {formatBdt(row.netEarnings)}
                      </td>
                      {canIssueAdjustments && workspace.project && (
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openMemberAdjModal(row.userId, 'BONUS')}
                              className="rounded-lg border border-emerald-200 px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50 dark:border-emerald-500/30 dark:text-emerald-300"
                            >
                              + Bonus
                            </button>
                            <button
                              type="button"
                              onClick={() => openMemberAdjModal(row.userId, 'PENALTY')}
                              className="rounded-lg border border-rose-200 px-2 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 dark:border-rose-500/30 dark:text-rose-400"
                            >
                              - Penalty
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Anytime Manual Bonuses & Penalties (PM Issued) */}
          {manualAdjustments.length > 0 && (
            <div className="overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
              <div className="border-b border-gray-100 px-4 py-3 dark:border-[#242934]">
                <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                  Team Manual Bonuses &amp; Penalties
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full divide-y divide-gray-100 text-left text-xs dark:divide-[#242934]">
                  <thead className="bg-gray-50/80 text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:bg-[#0D0F14] dark:text-gray-400">
                    <tr>
                      <th className="px-4 py-2.5">Date</th>
                      <th className="px-3 py-2.5">Employee</th>
                      <th className="px-3 py-2.5">Type</th>
                      <th className="px-3 py-2.5 text-right">Amount</th>
                      <th className="px-3 py-2.5">Reason</th>
                      <th className="px-3 py-2.5">CFO Review</th>
                      <th className="px-4 py-2.5 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-[#242934]">
                    {manualAdjustments.map((a) => (
                      <tr key={a.id}>
                        <td className="whitespace-nowrap px-4 py-2.5 text-gray-500">
                          {formatFinanceDateTime(a.createdAt)}
                        </td>
                        <td className="px-3 py-2.5 font-medium">{a.employeeName}</td>
                        <td className="px-3 py-2.5">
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
                        <td className="px-3 py-2.5 text-gray-600 dark:text-gray-300">
                          {a.reason}
                        </td>
                        <td className="px-3 py-2.5 text-[11px] text-gray-500">
                          {a.reviewNote ??
                            (a.approvedByName ? `Accepted by ${a.approvedByName}` : 'Pending review')}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-right">
                          <span
                            className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ${statusBadgeClass(
                              a.status === 'PROVISIONAL' ? 'PENDING' : a.status,
                            )}`}
                          >
                            {a.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Previous Completed Salary Payments */}
          {workspace.previousPayrolls.length > 0 && (
            <div className="overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
              <div className="flex items-center gap-2 border-b border-gray-100 px-4 py-3 dark:border-[#242934]">
                <CalendarClock className="h-4 w-4 text-gray-400" />
                <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                  Previous Team Payroll Runs
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full divide-y divide-gray-100 text-left text-xs dark:divide-[#242934]">
                  <thead className="bg-gray-50/80 text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:bg-[#0D0F14] dark:text-gray-400">
                    <tr>
                      <th className="px-4 py-2.5">Week</th>
                      <th className="px-4 py-2.5">Employees</th>
                      <th className="px-4 py-2.5 text-right">Base Total</th>
                      <th className="px-4 py-2.5 text-right">Bonus</th>
                      <th className="px-4 py-2.5 text-right">Penalty</th>
                      <th className="px-4 py-2.5 text-right">Net Released</th>
                      <th className="px-4 py-2.5">Approved By</th>
                      <th className="px-4 py-2.5 text-right">Processed</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-[#242934]">
                    {workspace.previousPayrolls.map((pr) => (
                      <tr key={pr.id}>
                        <td className="px-4 py-2.5 font-semibold">
                          {pr.periodLabel}
                        </td>
                        <td className="px-4 py-2.5">{pr.employeeCount}</td>
                        <td className="px-4 py-2.5 text-right">
                          {formatBdt(pr.totalBaseSalary)}
                        </td>
                        <td className="px-4 py-2.5 text-right text-emerald-600">
                          +{formatBdt(pr.totalKpiBonus)}
                        </td>
                        <td className="px-4 py-2.5 text-right text-rose-600">
                          -{formatBdt(pr.totalKpiPenalty)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-bold">
                          {formatBdt(pr.totalNetPayout)}
                        </td>
                        <td className="px-4 py-2.5">
                          {pr.approvedByName ?? '—'}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-right text-gray-500">
                          {formatFinanceDateTime(pr.processedAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* Anytime Manual Bonus / Penalty Modal */}
      <Modal
        isOpen={adjOpen}
        onClose={() => setAdjOpen(false)}
        title={`Apply Manual ${adjType === 'BONUS' ? 'Bonus' : 'Penalty'} — ${workspace?.team.name ?? ''}`}
      >
        <form onSubmit={handleSubmitPmAdjustment} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">
                Team Member
              </label>
              <select
                required
                value={adjUserId}
                onChange={(e) => setAdjUserId(Number(e.target.value))}
                className="w-full rounded-xl border border-gray-200 bg-white px-2.5 py-2 text-xs dark:border-[#242934] dark:bg-[#0D0F14]"
              >
                <option value="">Select Member</option>
                {(workspace?.previewMembers ?? []).map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.fullName} ({m.roleName})
                  </option>
                ))}
              </select>
            </div>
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
              placeholder="e.g. 500"
              className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm dark:border-[#242934] dark:bg-[#0D0F14]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">
              Reason (Required)
            </label>
            <textarea
              rows={2}
              required
              value={adjReason}
              onChange={(e) => setAdjReason(e.target.value)}
              placeholder="Explain why this bonus or penalty is applied..."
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
              className={`rounded-xl px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 ${
                adjType === 'BONUS'
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-rose-600 hover:bg-rose-700'
              }`}
            >
              {adjSubmitting
                ? 'Applying...'
                : adjType === 'BONUS'
                  ? 'Apply Bonus Now'
                  : 'Apply Penalty Now'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Weekly Payroll Approval Popup */}
      <Modal
        isOpen={reviewOpen && Boolean(run)}
        onClose={() => setReviewOpen(false)}
        title={`Weekly Payroll Approval — ${workspace?.team.name ?? ''}`}
        maxWidthClass="max-w-3xl"
      >
        {workspace && run && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-gray-200 bg-gray-50 p-3 text-xs dark:border-[#242934] dark:bg-[#0D0F14] sm:grid-cols-4">
              <div>
                <p className="text-gray-400">Payroll Week</p>
                <p className="font-semibold text-gray-900 dark:text-gray-100">
                  {workspace.period.label}
                </p>
              </div>
              <div>
                <p className="text-gray-400">Team</p>
                <p className="font-semibold text-gray-900 dark:text-gray-100">
                  {workspace.team.name}
                </p>
              </div>
              <div>
                <p className="text-gray-400">Employees</p>
                <p className="font-semibold text-gray-900 dark:text-gray-100">
                  {run.items.length}
                </p>
              </div>
              <div>
                <p className="text-gray-400">Total Payroll</p>
                <p className="font-bold text-amber-600 dark:text-amber-400">
                  {formatBdt(run.totalNetPayout)}
                </p>
              </div>
            </div>

            <div className="max-h-72 overflow-y-auto rounded-xl border border-gray-200 dark:border-[#242934]">
              <table className="w-full divide-y divide-gray-100 text-left text-xs dark:divide-[#242934]">
                <thead className="bg-gray-50 dark:bg-[#0D0F14]">
                  <tr>
                    <th className="px-3 py-2">Employee</th>
                    <th className="px-3 py-2 text-right">Base</th>
                    <th className="px-3 py-2 text-right">Bonus</th>
                    <th className="px-3 py-2 text-right">Penalty</th>
                    <th className="px-3 py-2 text-right">Net Payout</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-[#242934]">
                  {run.items.map((it) => (
                    <tr key={it.id}>
                      <td className="px-3 py-2 font-medium">{it.fullName}</td>
                      <td className="px-3 py-2 text-right">
                        {formatBdt(it.baseSalary)}
                      </td>
                      <td className="px-3 py-2 text-right text-emerald-600">
                        +{formatBdt(it.kpiBonusAmount + it.manualBonusAmount)}
                      </td>
                      <td className="px-3 py-2 text-right text-rose-600">
                        -{formatBdt(it.kpiPenaltyAmount + it.manualPenaltyAmount)}
                      </td>
                      <td className="px-3 py-2 text-right font-bold">
                        {formatBdt(it.netEarnings)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {hasBudgetShortfall && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                Insufficient remaining project budget ({formatBdt(authorizedAvailable)}). Request additional budget before approving.
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReviewOpen(false)}
                className="rounded-xl border border-gray-200 px-3.5 py-2 text-xs font-semibold text-gray-700 dark:border-[#242934] dark:text-gray-200"
              >
                Close
              </button>
              <button
                type="button"
                disabled={approving || hasBudgetShortfall}
                onClick={() => void handleApprovePayroll()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {approving
                  ? 'Processing Payout...'
                  : 'Approve Payroll & Credit Wallets'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
