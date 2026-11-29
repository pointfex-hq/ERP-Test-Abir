import React, { useCallback, useEffect, useState } from 'react';
import {
  Banknote,
  History,
  PlusCircle,
  Send,
  Users,
} from 'lucide-react';
import { extractApiErrorMessage, financeApi } from '../../api/client';
import {
  PmManagedTeamOption,
  TeamBudgetWorkspaceResponse,
  TeamMemberPaymentHistoryResponse,
} from '../../types';
import { Avatar } from '../Avatar';
import { Modal } from '../Modal';
import {
  formatBdt,
  formatFinanceDateTime,
  formatTxTypeLabel,
  statusBadgeClass,
} from './formatBdt';

interface PmProjectBudgetTabProps {
  teams: PmManagedTeamOption[];
  selectedTeamId: number | null;
  onSelectTeam: (teamId: number) => void;
  canRequestBudget: boolean;
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}

export const PmProjectBudgetTab: React.FC<PmProjectBudgetTabProps> = ({
  teams,
  selectedTeamId,
  onSelectTeam,
  canRequestBudget,
  onSuccess,
  onError,
}) => {
  const [workspace, setWorkspace] =
    useState<TeamBudgetWorkspaceResponse | null>(null);
  const [loading, setLoading] = useState(false);

  const [reqOpen, setReqOpen] = useState(false);
  const [reqAmount, setReqAmount] = useState('');
  const [reqReason, setReqReason] = useState('');
  const [reqSubmitting, setReqSubmitting] = useState(false);

  const [memberHistory, setMemberHistory] =
    useState<TeamMemberPaymentHistoryResponse | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);

  const loadWorkspace = useCallback(async () => {
    if (!selectedTeamId) {
      setWorkspace(null);
      return;
    }
    setLoading(true);
    try {
      const res = await financeApi.getTeamBudgetWorkspace(selectedTeamId);
      setWorkspace(res);
    } catch (err) {
      onError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [selectedTeamId, onError]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const handleRequestAdditionalBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTeamId) return;
    const amt = Number(reqAmount);
    if (!amt || amt <= 0) {
      onError('Requested budget amount must be greater than 0.');
      return;
    }
    setReqSubmitting(true);
    try {
      await financeApi.requestAdditionalBudget({
        teamId: selectedTeamId,
        projectId: workspace?.project?.id,
        amount: amt,
        reason: reqReason.trim(),
      });
      onSuccess(
        `Submitted additional budget request (${formatBdt(amt)}) to CFO.`,
      );
      setReqOpen(false);
      setReqAmount('');
      setReqReason('');
      await loadWorkspace();
    } catch (err) {
      onError(extractApiErrorMessage(err));
    } finally {
      setReqSubmitting(false);
    }
  };

  const handleOpenMemberHistory = async (userId: number) => {
    if (!selectedTeamId) return;
    setHistoryLoading(true);
    try {
      const res = await financeApi.getTeamMemberPaymentHistory(
        selectedTeamId,
        userId,
      );
      setMemberHistory(res);
    } catch (err) {
      onError(extractApiErrorMessage(err));
    } finally {
      setHistoryLoading(false);
    }
  };

  if (teams.length === 0) {
    return (
      <div className="rounded-2xl border border-gray-200/80 bg-white p-10 text-center text-sm text-gray-500 dark:border-[#242934] dark:bg-[#13161C] dark:text-gray-400">
        No active teams assigned to you for Project Budget Management.
      </div>
    );
  }

  const remainingBudget = workspace
    ? (workspace.summary.remainingBudget ??
      Math.max(
        0,
        workspace.summary.authorizedBudget - workspace.summary.releasedPaid,
      ))
    : 0;

  return (
    <div className="space-y-5">
      {/* Top Action Strip: Team Selector left, Request Budget right */}
      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-gray-200/80 bg-white p-3.5 shadow-xs dark:border-[#242934] dark:bg-[#13161C] sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-gray-400">
            Team:
          </span>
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
          {workspace?.project ? (
            <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
              {workspace.project.name}
            </span>
          ) : (
            <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-500 dark:bg-white/10 dark:text-gray-400">
              No active project
            </span>
          )}
        </div>

        {canRequestBudget && workspace?.project && (
          <button
            type="button"
            onClick={() => setReqOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#111317] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-black dark:bg-amber-500 dark:text-[#111317] dark:hover:bg-amber-400"
          >
            <PlusCircle className="h-3.5 w-3.5" />
            Request Additional Budget
          </button>
        )}
      </div>

      {loading || !workspace ? (
        <div className="flex justify-center py-14">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-gray-200 border-t-amber-500" />
        </div>
      ) : (
        <>
          {/* 3 Project Budget Summary Cards (Authorized, Paid, Remaining) */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-gray-200/80 bg-white p-4 shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
              <p className="text-xs font-medium text-gray-500 dark:text-gray-400">
                Authorized Budget
              </p>
              <p className="mt-2 text-2xl font-bold text-gray-900 dark:text-gray-100">
                {formatBdt(workspace.summary.authorizedBudget)}
              </p>
              <p className="mt-1 text-[11px] text-gray-500 dark:text-gray-400">
                Total approved by CFO
              </p>
            </div>

            <div className="rounded-2xl border border-gray-200/80 bg-white p-4 shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
              <p className="text-xs font-medium text-gray-500 dark:text-gray-400">
                Released / Paid
              </p>
              <p className="mt-2 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                {formatBdt(workspace.summary.releasedPaid)}
              </p>
              <p className="mt-1 text-[11px] text-gray-500 dark:text-gray-400">
                Transferred to wallets
              </p>
            </div>

            <div className="rounded-2xl border border-gray-200/80 bg-white p-4 shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
              <p className="text-xs font-medium text-gray-500 dark:text-gray-400">
                Remaining Budget
              </p>
              <p className="mt-2 text-2xl font-bold text-amber-600 dark:text-amber-400">
                {formatBdt(remainingBudget)}
              </p>
              <p className="mt-1 text-[11px] text-gray-500 dark:text-gray-400">
                Authorized − Paid
              </p>
            </div>
          </div>

          {/* Team Members Breakdown */}
          <div className="overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
            <div className="flex items-center gap-2 border-b border-gray-100 px-4 py-3 dark:border-[#242934]">
              <Users className="h-4 w-4 text-amber-500" />
              <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                Team Members
              </h3>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full divide-y divide-gray-100 text-left text-xs dark:divide-[#242934]">
                <thead className="bg-gray-50/80 text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:bg-[#0D0F14] dark:text-gray-400">
                  <tr>
                    <th className="px-4 py-3">Member</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3 text-right">Weekly Base Salary</th>
                    <th className="px-4 py-3 text-right">Total Paid</th>
                    <th className="px-4 py-3 text-right">History</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-[#242934]">
                  {workspace.members.map((m) => (
                    <tr
                      key={m.userId}
                      className="hover:bg-gray-50/70 dark:hover:bg-white/[0.02]"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <Avatar
                            src={m.profilePicture}
                            name={m.fullName}
                            size="sm"
                          />
                          <div>
                            <p className="font-semibold text-gray-900 dark:text-gray-100">
                              {m.fullName}
                            </p>
                            <p className="text-[11px] text-gray-400">{m.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-700 dark:bg-white/10 dark:text-gray-300">
                          {m.roleName}
                          {m.isPm ? ' (PM)' : ''}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-gray-700 dark:text-gray-200">
                        {formatBdt(m.currentSalaryAllowance)}
                        {m.isSalaryOverride && (
                          <span className="ml-1 text-[10px] text-amber-600 dark:text-amber-400">
                            (Override)
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-emerald-600 dark:text-emerald-400">
                        {formatBdt(m.totalPaid)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => void handleOpenMemberHistory(m.userId)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#111317] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-black dark:bg-amber-500 dark:text-[#111317]"
                        >
                          <History className="h-3 w-3" />
                          History
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Additional Budget Requests Status */}
          {workspace.budgetRequests.length > 0 && (
            <div className="overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
              <div className="border-b border-gray-100 px-4 py-3 dark:border-[#242934]">
                <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                  Additional Budget Requests
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full divide-y divide-gray-100 text-left text-xs dark:divide-[#242934]">
                  <thead className="bg-gray-50/80 text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:bg-[#0D0F14] dark:text-gray-400">
                    <tr>
                      <th className="px-4 py-2.5">Submitted</th>
                      <th className="px-4 py-2.5">Amount</th>
                      <th className="px-4 py-2.5">Reason</th>
                      <th className="px-4 py-2.5">Reviewer Note</th>
                      <th className="px-4 py-2.5 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-[#242934]">
                    {workspace.budgetRequests.map((r) => (
                      <tr key={r.id}>
                        <td className="whitespace-nowrap px-4 py-2.5 text-gray-500">
                          {formatFinanceDateTime(r.createdAt)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5 font-bold text-gray-900 dark:text-gray-100">
                          {formatBdt(r.amount)}
                        </td>
                        <td className="px-4 py-2.5 text-gray-700 dark:text-gray-200">
                          {r.reason}
                        </td>
                        <td className="px-4 py-2.5 text-gray-500 dark:text-gray-400">
                          {r.reviewNote ?? '—'}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-right">
                          <span
                            className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ${statusBadgeClass(r.status)}`}
                          >
                            {r.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Budget Allocation & Payment Ledger */}
          <div className="overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
            <div className="flex items-center gap-2 border-b border-gray-100 px-4 py-3 dark:border-[#242934]">
              <Banknote className="h-4 w-4 text-amber-500" />
              <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                Budget Allocation &amp; Payment Ledger
              </h3>
            </div>

            {workspace.ledger.length === 0 ? (
              <div className="px-4 py-10 text-center text-xs text-gray-500">
                No budget allocations or payment ledger entries yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full divide-y divide-gray-100 text-left text-xs dark:divide-[#242934]">
                  <thead className="bg-gray-50/80 text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:bg-[#0D0F14] dark:text-gray-400">
                    <tr>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Transaction ID</th>
                      <th className="px-4 py-3">Recipient</th>
                      <th className="px-4 py-3">Type</th>
                      <th className="px-4 py-3 text-right">Amount</th>
                      <th className="px-4 py-3">Description</th>
                      <th className="px-4 py-3 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-[#242934]">
                    {workspace.ledger.map((tx) => (
                      <tr key={tx.id}>
                        <td className="whitespace-nowrap px-4 py-3 text-gray-500">
                          {formatFinanceDateTime(tx.createdAt)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] font-semibold text-gray-700 dark:text-gray-300">
                          {tx.txReference}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 font-medium text-gray-800 dark:text-gray-200">
                          {tx.employeeName ?? tx.destinationAccount}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-700 dark:bg-white/10 dark:text-gray-200">
                            {formatTxTypeLabel(tx.txType)}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right font-bold text-gray-900 dark:text-gray-100">
                          {formatBdt(tx.amount)}
                        </td>
                        <td className="px-4 py-3 text-gray-600 dark:text-gray-300">
                          {tx.description}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          <span
                            className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ${statusBadgeClass(tx.status)}`}
                          >
                            {tx.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* Request Additional Budget Modal */}
      <Modal
        isOpen={reqOpen}
        onClose={() => setReqOpen(false)}
        title="Request Additional Budget"
      >
        <form onSubmit={handleRequestAdditionalBudget} className="space-y-4">
          <div className="rounded-xl bg-gray-50 p-3 text-xs text-gray-600 dark:bg-[#0D0F14] dark:text-gray-300">
            Team: <strong>{workspace?.team.name}</strong> · Project:{' '}
            <strong>{workspace?.project?.name ?? 'N/A'}</strong>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-gray-700 dark:text-gray-200">
              Requested Amount (৳)
            </label>
            <input
              type="number"
              min={1}
              step="1"
              required
              value={reqAmount}
              onChange={(e) => setReqAmount(e.target.value)}
              placeholder="e.g. 25000"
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
              value={reqReason}
              onChange={(e) => setReqReason(e.target.value)}
              placeholder="Explain payroll coverage or sprint scope..."
              className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-100"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setReqOpen(false)}
              className="rounded-xl border border-gray-200 px-3.5 py-2 text-xs font-semibold text-gray-700 dark:border-[#242934] dark:text-gray-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={reqSubmitting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#111317] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 dark:bg-amber-500 dark:text-[#111317]"
            >
              <Send className="h-3.5 w-3.5" />
              {reqSubmitting ? 'Submitting...' : 'Submit Request'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Team Member Payment History Modal (Scoped ONLY to selected team) */}
      <Modal
        isOpen={Boolean(memberHistory) || historyLoading}
        onClose={() => setMemberHistory(null)}
        title={
          memberHistory?.member
            ? `${memberHistory.member.fullName} — ${memberHistory.teamName}`
            : 'Member Payment History'
        }
        maxWidthClass="max-w-3xl"
      >
        {historyLoading ? (
          <div className="flex justify-center py-10">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-gray-200 border-t-amber-500" />
          </div>
        ) : (
          memberHistory && (
            <div className="space-y-4">
              {memberHistory.payrollPayments.length > 0 && (
                <div>
                  <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-gray-500">
                    Payroll Payouts
                  </h4>
                  <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-[#242934]">
                    <table className="w-full divide-y divide-gray-100 text-left text-xs dark:divide-[#242934]">
                      <thead className="bg-gray-50 dark:bg-[#0D0F14]">
                        <tr>
                          <th className="px-3 py-2">Week</th>
                          <th className="px-3 py-2 text-right">Base</th>
                          <th className="px-3 py-2 text-right">Bonus</th>
                          <th className="px-3 py-2 text-right">Penalty</th>
                          <th className="px-3 py-2 text-right">Net Paid</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 dark:divide-[#242934]">
                        {memberHistory.payrollPayments.map((p) => (
                          <tr key={p.id}>
                            <td className="px-3 py-2 font-medium">
                              {p.periodLabel}
                            </td>
                            <td className="px-3 py-2 text-right">
                              {formatBdt(p.baseSalary)}
                            </td>
                            <td className="px-3 py-2 text-right text-emerald-600">
                              +{formatBdt(p.kpiBonus + p.manualBonus)}
                            </td>
                            <td className="px-3 py-2 text-right text-rose-600">
                              -{formatBdt(p.kpiPenalty + p.manualPenalty)}
                            </td>
                            <td className="px-3 py-2 text-right font-bold">
                              {formatBdt(p.netEarnings)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div>
                <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-gray-500">
                  Team Transactions
                </h4>
                {memberHistory.transactions.length === 0 ? (
                  <p className="text-xs text-gray-500">
                    No payments recorded in {memberHistory.teamName} yet.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-[#242934]">
                    <table className="w-full divide-y divide-gray-100 text-left text-xs dark:divide-[#242934]">
                      <thead className="bg-gray-50 dark:bg-[#0D0F14]">
                        <tr>
                          <th className="px-3 py-2">Date</th>
                          <th className="px-3 py-2">Type</th>
                          <th className="px-3 py-2">Description</th>
                          <th className="px-3 py-2 text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 dark:divide-[#242934]">
                        {memberHistory.transactions.map((tx) => (
                          <tr key={tx.id}>
                            <td className="whitespace-nowrap px-3 py-2 text-gray-500">
                              {formatFinanceDateTime(tx.createdAt)}
                            </td>
                            <td className="px-3 py-2">
                              {formatTxTypeLabel(tx.txType)}
                            </td>
                            <td className="px-3 py-2">{tx.description}</td>
                            <td
                              className={`whitespace-nowrap px-3 py-2 text-right font-bold ${
                                tx.direction === 'CREDIT'
                                  ? 'text-emerald-600'
                                  : 'text-rose-600'
                              }`}
                            >
                              {tx.direction === 'CREDIT' ? '+' : '-'}
                              {formatBdt(tx.amount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )
        )}
      </Modal>
    </div>
  );
};
