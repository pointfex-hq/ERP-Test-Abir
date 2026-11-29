import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Award,
  BadgeDollarSign,
  Coins,
  Gift,
  ShieldAlert,
  TrendingDown,
  Wallet,
} from 'lucide-react';
import { financeApi, extractApiErrorMessage } from '../../api/client';
import {
  EvaluationPeriodRef,
  PersonalWalletResponse,
} from '../../types';
import {
  formatBdt,
  formatFinanceDateTime,
  formatTxTypeLabel,
  statusBadgeClass,
} from './formatBdt';

interface PersonalEarningsTabProps {
  periods: EvaluationPeriodRef[];
}

export const PersonalEarningsTab: React.FC<PersonalEarningsTabProps> = ({
  periods,
}) => {
  const [data, setData] = useState<PersonalWalletResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [txType, setTxType] = useState('');
  const [evaluationPeriodId, setEvaluationPeriodId] = useState<string>('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const loadWallet = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await financeApi.getMyWallet({
        txType: txType || undefined,
        evaluationPeriodId: evaluationPeriodId
          ? Number(evaluationPeriodId)
          : undefined,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
      });
      setData(res);
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [txType, evaluationPeriodId, fromDate, toDate]);

  useEffect(() => {
    void loadWallet();
  }, [loadWallet]);

  const summary = data?.summary ?? {
    currentBalance: 0,
    totalEarned: 0,
    totalPenalty: 0,
    totalBonus: 0,
    spending: 0,
  };
  const salary = data?.salaryDetails;

  return (
    <div className="space-y-5">
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* 5 Compact Overview Cards in the same row */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-2xl border border-amber-300/80 bg-amber-50/40 p-4 shadow-xs dark:border-amber-500/30 dark:bg-amber-500/10">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-amber-800 dark:text-amber-300">
              Current Balance
            </span>
            <Wallet className="h-4 w-4 text-amber-600 dark:text-amber-400" />
          </div>
          <p className="mt-2 text-2xl font-bold text-gray-900 dark:text-gray-100">
            {formatBdt(summary.currentBalance)}
          </p>
          <p className="mt-1 text-[11px] text-amber-700/80 dark:text-amber-300/80">
            Available wallet funds
          </p>
        </div>

        <div className="rounded-2xl border border-gray-200/80 bg-white p-4 shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
              Total Earned
            </span>
            <Coins className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-gray-900 dark:text-gray-100">
            {formatBdt(summary.totalEarned)}
          </p>
          <p className="mt-1 text-[11px] text-gray-500 dark:text-gray-400">
            Salaries &amp; adjustments
          </p>
        </div>

        <div className="rounded-2xl border border-gray-200/80 bg-white p-4 shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
              Total Bonus
            </span>
            <Gift className="h-4 w-4 text-amber-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
            {formatBdt(summary.totalBonus)}
          </p>
          <p className="mt-1 text-[11px] text-gray-500 dark:text-gray-400">
            KPI &amp; manual bonuses
          </p>
        </div>

        <div className="rounded-2xl border border-gray-200/80 bg-white p-4 shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
              Total Penalty
            </span>
            <TrendingDown className="h-4 w-4 text-rose-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-rose-600 dark:text-rose-400">
            {formatBdt(summary.totalPenalty)}
          </p>
          <p className="mt-1 text-[11px] text-gray-500 dark:text-gray-400">
            KPI &amp; manual penalties
          </p>
        </div>

        <div className="rounded-2xl border border-dashed border-gray-300 bg-gray-50/70 p-4 dark:border-[#2B3240] dark:bg-[#11141B]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
              Spending
            </span>
            <ShieldAlert className="h-4 w-4 text-gray-400" />
          </div>
          <p className="mt-2 text-2xl font-bold text-gray-700 dark:text-gray-200">
            {formatBdt(summary.spending)}
          </p>
          <p className="mt-1 text-[11px] text-gray-500 dark:text-gray-400">
            Reserved for future use
          </p>
        </div>
      </div>

      {/* Personal Salary & KPI Compensation Details Card */}
      {salary && (
        <div className="rounded-2xl border border-gray-200/80 bg-white p-4 shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-2.5 dark:border-[#242934]">
            <div className="flex items-center gap-2">
              <BadgeDollarSign className="h-4 w-4 text-amber-500" />
              <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                Salary &amp; Compensation Details
              </h2>
            </div>
            <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-[11px] font-semibold text-gray-700 dark:bg-white/10 dark:text-gray-300">
              {salary.roleName} · {salary.paymentFrequency}
            </span>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl bg-gray-50/80 px-3.5 py-2.5 dark:bg-[#0D0F14]">
              <p className="text-[11px] font-medium text-gray-500 dark:text-gray-400">
                Weekly Base Salary
              </p>
              <div className="mt-1 flex items-center gap-2">
                <span className="text-base font-bold text-gray-900 dark:text-gray-100">
                  {formatBdt(salary.weeklyBaseSalary)}
                </span>
                {salary.isOverride && (
                  <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                    Individual Override
                  </span>
                )}
              </div>
            </div>

            <div className="rounded-xl bg-emerald-50/50 px-3.5 py-2.5 dark:bg-emerald-500/10">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                <Award className="h-3.5 w-3.5" />
                KPI Bonus Rule
              </div>
              <p className="mt-1 text-xs font-semibold text-gray-900 dark:text-gray-100">
                KPI &gt; {salary.kpiBonusThreshold}: +{salary.kpiBonusRatePerPoint}% / pt
              </p>
              <p className="mt-0.5 text-[11px] text-gray-500 dark:text-gray-400">
                {salary.maxBonusPercent !== null
                  ? `Max ${salary.maxBonusPercent}%`
                  : 'No % cap'}
                {salary.maxBonusAmount !== null
                  ? ` · Cap ${formatBdt(salary.maxBonusAmount)}`
                  : ''}
              </p>
            </div>

            <div className="rounded-xl bg-rose-50/50 px-3.5 py-2.5 dark:bg-rose-500/10">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-rose-700 dark:text-rose-300">
                <TrendingDown className="h-3.5 w-3.5" />
                KPI Penalty Rule
              </div>
              <p className="mt-1 text-xs font-semibold text-gray-900 dark:text-gray-100">
                KPI &lt; {salary.kpiPenaltyThreshold}: -{salary.kpiPenaltyRatePerPoint}% / pt
              </p>
              <p className="mt-0.5 text-[11px] text-gray-500 dark:text-gray-400">
                {salary.maxPenaltyPercent !== null
                  ? `Max ${salary.maxPenaltyPercent}%`
                  : 'No % cap'}
                {salary.maxPenaltyAmount !== null
                  ? ` · Cap ${formatBdt(salary.maxPenaltyAmount)}`
                  : ''}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Filters + Transaction Ledger */}
      <div className="overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-4 py-3 dark:border-[#242934]">
          <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
            Transaction Ledger
          </h2>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={txType}
              onChange={(e) => setTxType(e.target.value)}
              aria-label="Filter by transaction type"
              className="rounded-xl border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700 dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-200"
            >
              <option value="">All Types</option>
              <option value="SALARY">Salary</option>
              <option value="KPI_BONUS">KPI Bonus</option>
              <option value="MANUAL_BONUS">Manual Bonus</option>
              <option value="KPI_PENALTY">KPI Penalty</option>
              <option value="MANUAL_PENALTY">Manual Penalty</option>
              <option value="ADJUSTMENT">Adjustment</option>
              <option value="REVERSAL">Reversal</option>
            </select>

            <select
              value={evaluationPeriodId}
              onChange={(e) => setEvaluationPeriodId(e.target.value)}
              aria-label="Filter by round"
              className="rounded-xl border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700 dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-200"
            >
              <option value="">All Weeks</option>
              {periods.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>

            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              aria-label="From date"
              className="rounded-xl border border-gray-200 bg-white px-2.5 py-1.5 text-xs text-gray-700 dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-200"
            />
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              aria-label="To date"
              className="rounded-xl border border-gray-200 bg-white px-2.5 py-1.5 text-xs text-gray-700 dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-200"
            />
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center py-14">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-gray-200 border-t-amber-500" />
          </div>
        ) : !data || data.transactions.length === 0 ? (
          <div className="px-4 py-12 text-center text-xs text-gray-500 dark:text-gray-400">
            No wallet transactions recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full divide-y divide-gray-100 text-left text-xs dark:divide-[#242934]">
              <thead className="bg-gray-50/80 text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:bg-[#0D0F14] dark:text-gray-400">
                <tr>
                  <th className="px-4 py-3">Transaction ID</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Description</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-[#242934]">
                {data.transactions.map((tx) => {
                  const isCredit = tx.direction === 'CREDIT';
                  return (
                    <tr
                      key={tx.id}
                      className="hover:bg-gray-50/70 dark:hover:bg-white/[0.02]"
                    >
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] font-semibold text-gray-700 dark:text-gray-300">
                        {tx.txReference}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-gray-500 dark:text-gray-400">
                        {formatFinanceDateTime(tx.createdAt)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-semibold text-gray-700 dark:bg-white/10 dark:text-gray-200">
                          {isCredit ? (
                            <ArrowDownLeft className="h-3 w-3 text-emerald-500" />
                          ) : (
                            <ArrowUpRight className="h-3 w-3 text-rose-500" />
                          )}
                          {formatTxTypeLabel(tx.txType)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-gray-700 dark:text-gray-200">
                        <p>{tx.description}</p>
                        {(tx.teamName || tx.periodLabel) && (
                          <p className="mt-0.5 text-[11px] text-gray-400">
                            {[tx.teamName, tx.projectName, tx.periodLabel]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        )}
                      </td>
                      <td
                        className={`whitespace-nowrap px-4 py-3 text-right font-bold ${
                          isCredit
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {isCredit ? '+' : '-'}
                        {formatBdt(tx.amount)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <span
                          className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ${statusBadgeClass(tx.status)}`}
                        >
                          {tx.status}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
