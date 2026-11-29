import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
} from 'lucide-react';
import { extractApiErrorMessage, financeApi } from '../../api/client';
import {
  AuditFilterOptionsResponse,
  AuditTransactionItem,
} from '../../types';
import {
  formatBdt,
  formatFinanceDateTime,
  formatTxTypeLabel,
  statusBadgeClass,
} from './formatBdt';

interface AuditHistoryTabProps {
  onError: (msg: string) => void;
}

export const AuditHistoryTab: React.FC<AuditHistoryTabProps> = ({
  onError,
}) => {
  const [filtersMeta, setFiltersMeta] =
    useState<AuditFilterOptionsResponse | null>(null);
  const [transactions, setTransactions] = useState<AuditTransactionItem[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  const [teamId, setTeamId] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [txType, setTxType] = useState('');
  const [periodId, setPeriodId] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  useEffect(() => {
    financeApi
      .getAuditFilterOptions()
      .then((res) => setFiltersMeta(res))
      .catch(() => {});
  }, []);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    try {
      const auditRes = await financeApi.getAuditHistory({
        teamId: teamId ? Number(teamId) : undefined,
        employeeId: employeeId ? Number(employeeId) : undefined,
        txType: txType || undefined,
        evaluationPeriodId: periodId ? Number(periodId) : undefined,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        page,
        limit: 25,
      });
      setTransactions(auditRes.data);
      setTotalPages(auditRes.meta.totalPages);
      setTotal(auditRes.meta.total);
    } catch (err) {
      onError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [teamId, employeeId, txType, periodId, fromDate, toDate, page, onError]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const selectedTeamMembers = useMemo(() => {
    if (!filtersMeta || !teamId) return [];
    const found = filtersMeta.teams.find((t) => String(t.id) === teamId);
    return found ? found.members : [];
  }, [filtersMeta, teamId]);

  const hasFilters = Boolean(
    teamId || employeeId || txType || periodId || fromDate || toDate,
  );

  return (
    <div className="space-y-4">
      <div className="space-y-3 rounded-2xl border border-gray-200/80 bg-white p-4 shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ClipboardList className="h-4 w-4 text-amber-500" />
            <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
              Audit History
            </h2>
            <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-[11px] font-semibold text-gray-600 dark:bg-white/10 dark:text-gray-300">
              {total} records
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={txType}
              onChange={(e) => {
                setTxType(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by transaction type"
              className="rounded-xl border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-medium dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-200"
            >
              <option value="">All Types</option>
              <option value="CAPITAL_DEPOSIT">Capital Deposit</option>
              <option value="PROJECT_BUDGET_ALLOCATION">Budget Allocation</option>
              <option value="ADDITIONAL_BUDGET_ALLOCATION">Additional Budget</option>
              <option value="SALARY">Salary</option>
              <option value="KPI_BONUS">KPI Bonus</option>
              <option value="KPI_PENALTY">KPI Penalty</option>
              <option value="MANUAL_BONUS">Manual Bonus</option>
              <option value="MANUAL_PENALTY">Manual Penalty</option>
              <option value="ADJUSTMENT">Adjustment</option>
              <option value="REVERSAL">Reversal</option>
            </select>

            <select
              value={periodId}
              onChange={(e) => {
                setPeriodId(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by payroll week"
              className="rounded-xl border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-medium dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-200"
            >
              <option value="">All Weeks</option>
              {(filtersMeta?.periods ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>

            <input
              type="date"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                setPage(1);
              }}
              aria-label="From date"
              className="rounded-xl border border-gray-200 bg-white px-2.5 py-1.5 text-xs dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-200"
            />
            <input
              type="date"
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
                setPage(1);
              }}
              aria-label="To date"
              className="rounded-xl border border-gray-200 bg-white px-2.5 py-1.5 text-xs dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-200"
            />

            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setTeamId('');
                  setEmployeeId('');
                  setTxType('');
                  setPeriodId('');
                  setFromDate('');
                  setToDate('');
                  setPage(1);
                }}
                className="rounded-xl border border-gray-200 px-2.5 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-50 dark:border-[#242934] dark:text-gray-300"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Merged Team * Project Pills */}
        {(filtersMeta?.teams.length ?? 0) > 0 && (
          <div className="space-y-2 border-t border-gray-100 pt-2.5 dark:border-[#242934]">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setTeamId('');
                  setEmployeeId('');
                  setPage(1);
                }}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  teamId === ''
                    ? 'bg-[#111317] text-white dark:bg-amber-500 dark:text-[#111317]'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-[#1A1E26] dark:text-gray-300'
                }`}
              >
                All Teams
              </button>
              {filtersMeta!.teams.map((t) => {
                const active = teamId === String(t.id);
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setTeamId(active ? '' : String(t.id));
                      setEmployeeId('');
                      setPage(1);
                    }}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                      active
                        ? 'bg-[#111317] text-white dark:bg-amber-500 dark:text-[#111317]'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-[#1A1E26] dark:text-gray-300'
                    }`}
                  >
                    {t.name}
                    {t.projectName ? ` · ${t.projectName}` : ''}
                  </button>
                );
              })}
            </div>

            {/* Cascading Team Member Pills */}
            {teamId !== '' && selectedTeamMembers.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setEmployeeId('');
                    setPage(1);
                  }}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                    employeeId === ''
                      ? 'bg-amber-500 text-[#111317]'
                      : 'bg-gray-50 text-gray-600 ring-1 ring-gray-200 hover:bg-gray-100 dark:bg-[#0D0F14] dark:text-gray-300 dark:ring-[#242934]'
                  }`}
                >
                  All Members
                </button>
                {selectedTeamMembers.map((m) => {
                  const active = employeeId === String(m.id);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setEmployeeId(active ? '' : String(m.id));
                        setPage(1);
                      }}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                        active
                          ? 'bg-amber-500 text-[#111317]'
                          : 'bg-gray-50 text-gray-700 ring-1 ring-gray-200 hover:bg-gray-100 dark:bg-[#0D0F14] dark:text-gray-300 dark:ring-[#242934]'
                      }`}
                    >
                      {m.fullName}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Clean Structured Audit Table */}
      <div className="overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
        {loading ? (
          <div className="flex justify-center py-14">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-gray-200 border-t-amber-500" />
          </div>
        ) : transactions.length === 0 ? (
          <div className="px-4 py-12 text-center text-xs text-gray-500">
            No audit records match the selected filters.
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full divide-y divide-gray-100 text-left text-xs dark:divide-[#242934]">
                <thead className="bg-gray-50/80 text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:bg-[#0D0F14] dark:text-gray-400">
                  <tr>
                    <th className="px-4 py-3">Date &amp; Ref</th>
                    <th className="px-3 py-3">Type</th>
                    <th className="px-3 py-3">Team / Project</th>
                    <th className="px-3 py-3">Employee</th>
                    <th className="px-3 py-3">Note / Flow</th>
                    <th className="px-3 py-3 text-right">Amount</th>
                    <th className="px-3 py-3">Authorized By</th>
                    <th className="px-4 py-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-[#242934]">
                  {transactions.map((tx) => {
                    const isDebit = tx.direction === 'DEBIT';
                    return (
                      <tr
                        key={tx.id}
                        className="hover:bg-gray-50/70 dark:hover:bg-white/[0.02]"
                      >
                        <td className="whitespace-nowrap px-4 py-3">
                          <p className="font-medium text-gray-800 dark:text-gray-200">
                            {formatFinanceDateTime(tx.createdAt)}
                          </p>
                          <p className="font-mono text-[10px] text-gray-400">
                            {tx.txReference}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3">
                          <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-700 dark:bg-white/10 dark:text-gray-200">
                            {isDebit ? (
                              <ArrowUpRight className="h-3 w-3 text-rose-500" />
                            ) : (
                              <ArrowDownLeft className="h-3 w-3 text-emerald-500" />
                            )}
                            {formatTxTypeLabel(tx.txType)}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 font-medium text-gray-700 dark:text-gray-200">
                          {tx.team
                            ? `${tx.team.name}${tx.project ? ` · ${tx.project.name}` : ''}`
                            : tx.project?.name ?? 'Company Fund'}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-gray-700 dark:text-gray-200">
                          {tx.employee?.fullName ?? '—'}
                        </td>
                        <td className="max-w-xs px-3 py-3">
                          <p className="truncate font-medium text-gray-800 dark:text-gray-200" title={tx.description}>
                            {tx.description}
                          </p>
                          <p className="truncate text-[10px] text-gray-400">
                            {tx.sourceAccount} → {tx.destinationAccount}
                          </p>
                        </td>
                        <td
                          className={`whitespace-nowrap px-3 py-3 text-right font-bold ${
                            isDebit
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {isDebit ? '-' : '+'}
                          {formatBdt(tx.amount)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-[11px] text-gray-500">
                          {tx.approvedBy?.fullName ?? tx.initiatedBy?.fullName ?? 'System'}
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

            {totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-gray-100 px-4 py-3 text-xs text-gray-500 dark:border-[#242934]">
                <span>
                  Page {page} of {totalPages}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-1 disabled:opacity-40 dark:border-[#242934]"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" /> Prev
                  </button>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-1 disabled:opacity-40 dark:border-[#242934]"
                  >
                    Next <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
