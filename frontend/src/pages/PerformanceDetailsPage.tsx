import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Award,
  History,
  Search,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  extractApiErrorMessage,
  performanceApi,
} from '../api/client';
import {
  KpiHistoryItem,
  KpiStatus,
  PerformanceProfileResponse,
} from '../types';
import { Avatar } from '../components/Avatar';

type DetailsTab = 'tasks' | 'weekly' | 'xp' | 'kpi';

const EVENT_LABELS: Record<
  string,
  { label: string; badgeClass: string }
> = {
  PM_EVALUATION_SUBMITTED: {
    label: 'PM Evaluation',
    badgeClass:
      'bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-300',
  },
  EXEC_READ_APPROVED: {
    label: 'C-Level Score',
    badgeClass:
      'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300',
  },
  CEO_TASK_DEDUCTION: {
    label: 'CEO Deduction',
    badgeClass:
      'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300',
  },
  DISCIPLINARY_DEDUCTION: {
    label: 'Disciplinary Deduction',
    badgeClass:
      'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300',
  },
  TASK_REOPENED_INVALIDATED: {
    label: 'Task Reopened',
    badgeClass:
      'bg-gray-100 text-gray-700 dark:bg-[#1A1E26] dark:text-gray-300',
  },
};

const XP_TX_LABELS: Record<string, string> = {
  TASK_COMPLETION: 'Task Completion',
  TASK_WEIGHT_ADJUSTMENT: 'Weight Modified',
  TASK_COMPLETION_REVERSAL: 'Task Reopened',
};

const BOILERPLATE_REASONS = new Set([
  'PM completed satisfaction evaluation',
  'PM satisfaction evaluation submitted',
  'PM satisfaction submitted with executive score adjustment',
  'Satisfaction evaluation submitted',
]);

const KpiBadge: React.FC<{
  status: KpiStatus | string;
  value: number | null;
}> = ({ status, value }) => {
  if (status === 'N_A') {
    return (
      <span className="inline-flex items-center gap-1 rounded-lg bg-rose-100 px-2 py-0.5 text-xs font-bold text-rose-700 dark:bg-rose-500/20 dark:text-rose-300">
        N/A
      </span>
    );
  }
  if (status === 'PENDING' || value === null) {
    return (
      <span className="inline-flex items-center rounded-lg bg-sky-100 px-2 py-0.5 text-xs font-semibold text-sky-700 dark:bg-sky-500/20 dark:text-sky-300">
        Pending
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-lg bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
      {value}
    </span>
  );
};

export const PerformanceDetailsPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const initialTab = (searchParams.get('tab') as DetailsTab) || 'tasks';
  const targetUserIdParam = searchParams.get('userId');
  const targetUserId = targetUserIdParam ? Number(targetUserIdParam) : undefined;

  const [tab, setTab] = useState<DetailsTab>(
    ['tasks', 'weekly', 'xp', 'kpi'].includes(initialTab) ? initialTab : 'tasks',
  );
  const [profile, setProfile] = useState<PerformanceProfileResponse | null>(null);
  const [kpiHistory, setKpiHistory] = useState<KpiHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [selectedPeriodKey, setSelectedPeriodKey] = useState<string>('');
  const [selectedTeam, setSelectedTeam] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [prof, kpi] = await Promise.all([
        targetUserId
          ? performanceApi.getEmployeePerformance(targetUserId)
          : performanceApi.getMyPerformance(),
        targetUserId
          ? performanceApi.getEmployeeKpiHistory(targetUserId).catch(() => [])
          : performanceApi.getMyKpiHistory().catch(() => []),
      ]);
      setProfile(prof);
      setKpiHistory(kpi);
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [targetUserId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const periodsList = useMemo(
    () => (profile?.weeklyTimeline ?? []).map((w) => w.evaluationPeriod),
    [profile],
  );

  const teamsList = useMemo(() => {
    const names = new Set<string>();
    for (const s of profile?.employee.squads ?? []) names.add(s.name);
    for (const t of profile?.taskPerformances ?? []) {
      if (t.project?.teamName) names.add(t.project.teamName);
    }
    return Array.from(names).sort();
  }, [profile]);

  const q = searchQuery.trim().toLowerCase();

  const filteredTasks = useMemo(() => {
    if (!profile) return [];
    return profile.taskPerformances.filter((tp) => {
      if (
        selectedPeriodKey &&
        tp.assignedPeriod?.periodKey !== selectedPeriodKey &&
        tp.satisfaction?.evaluationPeriod.periodKey !== selectedPeriodKey
      ) {
        return false;
      }
      if (selectedTeam && tp.project?.teamName !== selectedTeam) return false;
      if (
        q &&
        !tp.taskNumber.toLowerCase().includes(q) &&
        !tp.title.toLowerCase().includes(q) &&
        !(tp.project?.name.toLowerCase().includes(q) ?? false)
      ) {
        return false;
      }
      return true;
    });
  }, [profile, selectedPeriodKey, selectedTeam, q]);

  const filteredWeekly = useMemo(() => {
    if (!profile) return [];
    return [...profile.weeklyTimeline]
      .reverse()
      .filter((wk) => {
        if (selectedPeriodKey && wk.evaluationPeriod.periodKey !== selectedPeriodKey) {
          return false;
        }
        if (
          selectedTeam &&
          !wk.squads.some((s) => s.teamName === selectedTeam)
        ) {
          return false;
        }
        return true;
      });
  }, [profile, selectedPeriodKey, selectedTeam]);

  const filteredXp = useMemo(() => {
    if (!profile) return [];
    const matchedPeriod = periodsList.find(
      (p) => p.periodKey === selectedPeriodKey,
    );
    return profile.xpSummary.transactions.filter((tx) => {
      if (matchedPeriod) {
        const dt = new Date(tx.createdAt).getTime();
        if (
          dt < new Date(matchedPeriod.startAt).getTime() ||
          dt >= new Date(matchedPeriod.endAt).getTime()
        ) {
          return false;
        }
      }
      if (
        q &&
        !tx.taskNumber.toLowerCase().includes(q) &&
        !tx.taskTitle.toLowerCase().includes(q) &&
        !(tx.referenceNote?.toLowerCase().includes(q) ?? false)
      ) {
        return false;
      }
      return true;
    });
  }, [profile, periodsList, selectedPeriodKey, q]);

  const filteredKpiHistory = useMemo(() => {
    return kpiHistory.filter((h) => {
      if (selectedPeriodKey && h.evaluationPeriod.periodKey !== selectedPeriodKey) {
        return false;
      }
      if (selectedTeam && h.teamName !== selectedTeam) return false;
      if (
        q &&
        !(h.task?.taskNumber.toLowerCase().includes(q) ?? false) &&
        !(h.task?.title.toLowerCase().includes(q) ?? false) &&
        !(h.reason?.toLowerCase().includes(q) ?? false)
      ) {
        return false;
      }
      return true;
    });
  }, [kpiHistory, selectedPeriodKey, selectedTeam, q]);

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-2xl border border-gray-200/80 bg-white py-20 dark:border-[#242934] dark:bg-[#13161C]">
        <div className="h-7 w-7 animate-spin rounded-full border-2 border-gray-200 border-t-amber-500 dark:border-[#242934]" />
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="space-y-4">
        <Link
          to="/performance"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-600 hover:text-gray-900 dark:text-gray-300"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Performance &amp; HR
        </Link>
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300">
          {error ?? 'Unable to load detailed performance records.'}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Link
            to="/performance"
            className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50 dark:border-[#242934] dark:bg-[#13161C] dark:text-gray-200"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back
          </Link>
          <div className="flex items-center gap-2.5">
            <Avatar
              name={profile.employee.fullName}
              src={profile.employee.profilePicture}
              size="sm"
            />
            <div>
              <h2 className="text-base font-bold text-gray-900 dark:text-gray-100">
                {profile.employee.fullName} — Performance Details
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                {profile.employee.roleName} ·{' '}
                {profile.xpSummary.currentXpBalance.toLocaleString()} XP
              </p>
            </div>
          </div>
        </div>

        <div className="inline-flex flex-wrap rounded-xl border border-gray-200/80 bg-white p-1 shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
          {[
            { id: 'tasks' as const, label: `Tasks (${filteredTasks.length})`, icon: Award },
            { id: 'weekly' as const, label: `Weekly KPIs (${filteredWeekly.length})`, icon: TrendingUp },
            { id: 'xp' as const, label: `XP Ledger (${filteredXp.length})`, icon: Sparkles },
            { id: 'kpi' as const, label: `KPI Audit (${filteredKpiHistory.length})`, icon: History },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  tab === item.id
                    ? 'bg-[#111317] text-white dark:bg-amber-500 dark:text-[#111317]'
                    : 'text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-gray-200/80 bg-white p-3.5 shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
        <div className="relative min-w-[200px] flex-1">
          <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search task #, title, project, or note..."
            className="w-full rounded-xl border border-gray-200 bg-gray-50/70 py-1.5 pl-8 pr-3 text-xs dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-100"
          />
        </div>

        <select
          value={selectedPeriodKey}
          onChange={(e) => setSelectedPeriodKey(e.target.value)}
          className="rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-100"
        >
          <option value="">All Evaluation Weeks</option>
          {[...periodsList].reverse().map((p) => (
            <option key={p.id} value={p.periodKey}>
              {p.label}
            </option>
          ))}
        </select>

        {teamsList.length > 0 && (
          <select
            value={selectedTeam}
            onChange={(e) => setSelectedTeam(e.target.value)}
            className="rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-100"
          >
            <option value="">All Squads</option>
            {teamsList.map((tm) => (
              <option key={tm} value={tm}>
                {tm}
              </option>
            ))}
          </select>
        )}

        {(selectedPeriodKey || selectedTeam || searchQuery) && (
          <button
            type="button"
            onClick={() => {
              setSelectedPeriodKey('');
              setSelectedTeam('');
              setSearchQuery('');
            }}
            className="rounded-xl border border-gray-200 px-2.5 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-50 dark:border-[#242934] dark:text-gray-300"
          >
            Clear
          </button>
        )}
      </div>

      {/* Table Content */}
      <div className="overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
        {tab === 'tasks' && (
          <div className="overflow-x-auto">
            <table className="w-full divide-y divide-gray-100 text-left text-xs dark:divide-[#242934]">
              <thead className="bg-gray-50/80 text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:bg-[#0D0F14] dark:text-gray-400">
                <tr>
                  <th className="px-4 py-2.5">Task</th>
                  <th className="px-3 py-2.5">Week</th>
                  <th className="px-3 py-2.5">Squad / Project</th>
                  <th className="px-3 py-2.5">Weight &amp; XP</th>
                  <th className="px-3 py-2.5">Evaluator Components</th>
                  <th className="px-4 py-2.5 text-right">Official Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-[#242934]">
                {filteredTasks.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-gray-400">
                      No matching completed tasks found.
                    </td>
                  </tr>
                ) : (
                  filteredTasks.map((tp) => {
                    const execOverrides =
                      tp.satisfaction?.components.filter(
                        (c) => c.component !== 'PM',
                      ) ?? [];
                    return (
                      <tr key={tp.taskId}>
                        <td className="px-4 py-3">
                          <Link
                            to={`/tasks/${tp.taskId}`}
                            className="font-mono text-[10px] font-semibold text-amber-600 hover:underline"
                          >
                            {tp.taskNumber}
                          </Link>
                          <p className="font-semibold text-gray-900 dark:text-gray-100">
                            {tp.title}
                          </p>
                        </td>
                        <td className="px-3 py-3 text-gray-500 dark:text-gray-400">
                          {tp.assignedPeriod?.label ??
                            tp.satisfaction?.evaluationPeriod.label ??
                            '—'}
                        </td>
                        <td className="px-3 py-3 text-gray-600 dark:text-gray-300">
                          {tp.project
                            ? `${tp.project.teamName ?? ''} · ${tp.project.name}`
                            : 'General'}
                        </td>
                        <td className="px-3 py-3">
                          {tp.weight ? (
                            <div>
                              <span className="font-semibold text-gray-800 dark:text-gray-200">
                                {tp.weight.category} (
                                {tp.weight.approvedWeight ?? tp.weight.proposedWeight})
                              </span>
                              <p className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                                +{tp.xpEarned} XP{' '}
                                <span className="font-normal text-gray-400">
                                  ({tp.weight.status === 'APPROVED' ? 'Verified' : 'Provisional'})
                                </span>
                              </p>
                            </div>
                          ) : (
                            <span className="text-gray-400">—</span>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          {tp.satisfaction ? (
                            <div className="flex flex-wrap gap-1">
                              <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                                PM: {tp.satisfaction.pmScore}
                              </span>
                              {execOverrides.map((c) => (
                                <span
                                  key={c.component}
                                  className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-500/15 dark:text-amber-300"
                                >
                                  {c.component} ({Math.round(c.weight * 100)}%): {c.score}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-gray-400">Awaiting PM</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-gray-900 dark:text-gray-100">
                          {tp.satisfaction?.officialScore ?? 'Pending'}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'weekly' && (
          <div className="overflow-x-auto">
            <table className="w-full divide-y divide-gray-100 text-left text-xs dark:divide-[#242934]">
              <thead className="bg-gray-50/80 text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:bg-[#0D0F14] dark:text-gray-400">
                <tr>
                  <th className="px-4 py-2.5">Evaluation Week</th>
                  <th className="px-3 py-2.5">Squad Breakdown</th>
                  <th className="px-3 py-2.5">Pre-Deduction</th>
                  <th className="px-3 py-2.5">Disciplinary</th>
                  <th className="px-4 py-2.5 text-right">Final KPI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-[#242934]">
                {filteredWeekly.map((wk) => (
                  <tr key={wk.evaluationPeriod.id}>
                    <td className="px-4 py-3 font-medium text-gray-900 dark:text-gray-100">
                      {wk.evaluationPeriod.label}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        {wk.squads.length === 0 ? (
                          <span className="text-gray-400">—</span>
                        ) : (
                          wk.squads.map((sq) => (
                            <span
                              key={sq.teamId}
                              className="inline-flex items-center gap-1 rounded-md border border-gray-200 px-2 py-0.5 text-[11px] dark:border-[#242934]"
                            >
                              <span>{sq.teamName}:</span>
                              <strong>
                                {sq.status === 'N_A'
                                  ? 'N/A'
                                  : sq.status === 'PENDING'
                                    ? 'Pending'
                                    : sq.rawKpi}
                              </strong>
                            </span>
                          ))
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-3 font-medium text-gray-700 dark:text-gray-300">
                      {wk.preDeductionKpi ?? '—'}
                    </td>
                    <td className="px-3 py-3">
                      {wk.deductionTotal > 0 ? (
                        <div>
                          <span className="font-semibold text-rose-600 dark:text-rose-400">
                            -{wk.deductionTotal} pts
                          </span>
                          {wk.disciplinaryActions.map((d) => (
                            <p key={d.id} className="text-[11px] text-gray-500">
                              {d.reason} ({d.authorizedByName})
                            </p>
                          ))}
                        </div>
                      ) : (
                        <span className="text-gray-400">0</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <KpiBadge status={wk.status} value={wk.finalKpi} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'xp' && (
          <div className="overflow-x-auto">
            <table className="w-full divide-y divide-gray-100 text-left text-xs dark:divide-[#242934]">
              <thead className="bg-gray-50/80 text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:bg-[#0D0F14] dark:text-gray-400">
                <tr>
                  <th className="px-4 py-2.5">Date</th>
                  <th className="px-3 py-2.5">Task</th>
                  <th className="px-3 py-2.5">Type</th>
                  <th className="px-3 py-2.5">XP Delta</th>
                  <th className="px-3 py-2.5">Balance</th>
                  <th className="px-4 py-2.5">Authorized By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-[#242934]">
                {filteredXp.map((tx) => (
                  <tr key={tx.id}>
                    <td className="px-4 py-2.5 text-gray-500">
                      {new Date(tx.createdAt).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                      })}
                    </td>
                    <td className="px-3 py-2.5 font-medium text-gray-900 dark:text-gray-100">
                      {tx.taskNumber} · {tx.taskTitle}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-gray-700 dark:text-gray-300">
                      <span className="font-medium">
                        {XP_TX_LABELS[tx.transactionType] ?? tx.transactionType}
                      </span>
                      {tx.previousWeight !== null && tx.newWeight !== null && (
                        <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                          Wt {tx.previousWeight} → {tx.newWeight}
                        </span>
                      )}
                    </td>
                    <td
                      className={`px-3 py-2.5 font-bold ${
                        tx.xpDelta >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {tx.xpDelta >= 0 ? `+${tx.xpDelta}` : tx.xpDelta} XP
                    </td>
                    <td className="px-3 py-2.5 text-gray-700 dark:text-gray-300">
                      {tx.previousBalance} → <strong>{tx.newBalance}</strong>
                    </td>
                    <td className="px-4 py-2.5 text-gray-600 dark:text-gray-300">
                      {tx.authorizedBy?.fullName ?? 'System'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'kpi' && (
          <div className="overflow-x-auto">
            <table className="w-full divide-y divide-gray-100 text-left text-xs dark:divide-[#242934]">
              <thead className="bg-gray-50/80 text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:bg-[#0D0F14] dark:text-gray-400">
                <tr>
                  <th className="px-4 py-2.5">Date</th>
                  <th className="px-3 py-2.5">Event</th>
                  <th className="px-3 py-2.5">Task / Week</th>
                  <th className="px-3 py-2.5">Score Change</th>
                  <th className="px-3 py-2.5">By</th>
                  <th className="px-4 py-2.5">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-[#242934]">
                {filteredKpiHistory.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-gray-400">
                      No matching KPI history entries found.
                    </td>
                  </tr>
                ) : (
                  filteredKpiHistory.map((h) => {
                    const meta = EVENT_LABELS[h.eventType] ?? {
                      label: h.eventType.replace(/_/g, ' '),
                      badgeClass:
                        'bg-gray-100 text-gray-700 dark:bg-[#1A1E26] dark:text-gray-300',
                    };
                    const cleanNote =
                      h.reason && !BOILERPLATE_REASONS.has(h.reason.trim())
                        ? h.reason
                        : '—';

                    return (
                      <tr key={h.id}>
                        <td className="whitespace-nowrap px-4 py-3 text-gray-500 dark:text-gray-400">
                          {new Date(h.createdAt).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                          })}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3">
                          <span
                            className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}
                          >
                            {meta.label}
                          </span>
                        </td>
                        <td className="px-3 py-3">
                          {h.task ? (
                            <Link
                              to={`/tasks/${h.task.id}`}
                              className="font-mono text-[11px] font-semibold text-amber-600 hover:underline dark:text-amber-400"
                            >
                              {h.task.taskNumber}
                            </Link>
                          ) : (
                            <span className="font-medium text-gray-600 dark:text-gray-300">
                              Weekly KPI
                            </span>
                          )}
                          <p className="text-[11px] text-gray-400">
                            {h.evaluationPeriod.label}
                            {h.teamName ? ` · ${h.teamName}` : ''}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3">
                          <div className="flex items-center gap-1.5 font-semibold text-gray-900 dark:text-gray-100">
                            {h.previousScore !== null ? (
                              <>
                                <span className="text-gray-500">
                                  {h.previousScore}
                                </span>
                                <span className="text-gray-400">→</span>
                              </>
                            ) : null}
                            <strong>{h.updatedScore ?? '—'}</strong>
                            {h.scoreDelta !== null && (
                              <span
                                className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                  h.scoreDelta >= 0
                                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                                    : 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
                                }`}
                              >
                                {h.scoreDelta >= 0 ? '+' : ''}
                                {h.scoreDelta}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-3 text-gray-600 dark:text-gray-300">
                          {h.authorizedBy ? (
                            <span>
                              {h.authorizedBy.fullName}{' '}
                              <span className="text-[11px] text-gray-400">
                                ({h.authorizedBy.roleName})
                              </span>
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="max-w-[260px] truncate px-4 py-3 text-gray-500 dark:text-gray-400" title={cleanNote}>
                          {cleanNote}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
