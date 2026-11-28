import React, { useMemo, useState } from 'react';
import { Award, Search, Sparkles, Trophy } from 'lucide-react';
import {
  EmployeesPerformanceResponse,
  EvaluationPeriodRef,
  KpiStatus,
} from '../../types';
import { Avatar } from '../Avatar';

interface LeaderboardViewProps {
  data: EmployeesPerformanceResponse;
  periods: EvaluationPeriodRef[];
  teams: Array<{ id: number; name: string }>;
  selectedPeriodId: number | undefined;
  selectedTeamId: number | undefined;
  onPeriodChange: (periodId: number | undefined) => void;
  onTeamChange: (teamId: number | undefined) => void;
}

const KpiPill: React.FC<{ status: KpiStatus | string; value: number | null }> = ({
  status,
  value,
}) => {
  if (status === 'N_A') {
    return (
      <span className="inline-flex items-center rounded-lg bg-rose-100 px-2 py-0.5 text-xs font-bold text-rose-700 dark:bg-rose-500/20 dark:text-rose-300">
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
    <span className="inline-flex items-center rounded-lg bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
      {value}
    </span>
  );
};

export const LeaderboardView: React.FC<LeaderboardViewProps> = ({
  data,
  periods,
  teams,
  selectedPeriodId,
  selectedTeamId,
  onPeriodChange,
  onTeamChange,
}) => {
  const [sortBy, setSortBy] = useState<'xp' | 'kpi'>('xp');
  const [roleFilter, setRoleFilter] = useState<'ALL' | 'C_LEVEL' | 'PM' | 'DEV'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const ranked = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = data.employees.filter((row) => {
      const roleUpper = row.user.roleName.toUpperCase();
      if (
        roleFilter === 'C_LEVEL' &&
        !['CEO', 'CTO', 'CFO', 'CHRO', 'CPO'].includes(roleUpper)
      ) {
        return false;
      }
      if (roleFilter === 'PM' && roleUpper !== 'PROJECT MANAGER') return false;
      if (roleFilter === 'DEV' && roleUpper !== 'DEVELOPER') return false;
      if (
        q &&
        !row.user.fullName.toLowerCase().includes(q) &&
        !row.user.roleName.toLowerCase().includes(q) &&
        !row.squads.some((s) => s.teamName.toLowerCase().includes(q))
      ) {
        return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'kpi') {
        const ka = a.weeklyKpi.status === 'AVAILABLE' && a.weeklyKpi.finalKpi !== null ? a.weeklyKpi.finalKpi : -1;
        const kb = b.weeklyKpi.status === 'AVAILABLE' && b.weeklyKpi.finalKpi !== null ? b.weeklyKpi.finalKpi : -1;
        if (kb !== ka) return kb - ka;
      }
      if (b.xpBalance !== a.xpBalance) return b.xpBalance - a.xpBalance;
      return a.user.fullName.localeCompare(b.user.fullName);
    });
  }, [data.employees, sortBy, roleFilter, searchQuery]);

  const topThree = ranked.slice(0, 3);

  return (
    <div className="space-y-4">
      {/* Filter Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-gray-200/80 bg-white p-3.5 shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px]">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, role, or team..."
              className="w-full rounded-xl border border-gray-200 bg-gray-50/70 py-1.5 pl-8 pr-3 text-xs dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-100"
            />
          </div>

          <select
            value={selectedPeriodId ?? data.evaluationPeriod.id}
            onChange={(e) =>
              onPeriodChange(e.target.value ? Number(e.target.value) : undefined)
            }
            className="rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium dark:border-[#242934] dark:bg-[#0D0F14]"
          >
            {periods.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>

          <select
            value={selectedTeamId ?? ''}
            onChange={(e) =>
              onTeamChange(e.target.value ? Number(e.target.value) : undefined)
            }
            className="rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium dark:border-[#242934] dark:bg-[#0D0F14]"
          >
            <option value="">All Squads</option>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>

          <select
            value={roleFilter}
            onChange={(e) =>
              setRoleFilter(e.target.value as 'ALL' | 'C_LEVEL' | 'PM' | 'DEV')
            }
            className="rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium dark:border-[#242934] dark:bg-[#0D0F14]"
          >
            <option value="ALL">All Roles</option>
            <option value="DEV">Developers</option>
            <option value="PM">Project Managers</option>
            <option value="C_LEVEL">C-Level</option>
          </select>
        </div>

        <div className="inline-flex rounded-xl border border-gray-200 p-0.5 dark:border-[#242934]">
          <button
            type="button"
            onClick={() => setSortBy('xp')}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ${
              sortBy === 'xp'
                ? 'bg-[#111317] text-white dark:bg-amber-500 dark:text-[#111317]'
                : 'text-gray-500'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            XP Rank
          </button>
          <button
            type="button"
            onClick={() => setSortBy('kpi')}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ${
              sortBy === 'kpi'
                ? 'bg-[#111317] text-white dark:bg-amber-500 dark:text-[#111317]'
                : 'text-gray-500'
            }`}
          >
            <Award className="h-3.5 w-3.5" />
            Weekly KPI Rank
          </button>
        </div>
      </div>

      {/* Top 3 Podium Cards */}
      {topThree.length > 0 && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {topThree.map((entry, idx) => (
            <div
              key={entry.user.id}
              className={`rounded-2xl border p-4 shadow-xs ${
                idx === 0
                  ? 'border-amber-300 bg-amber-50/50 dark:border-amber-500/40 dark:bg-amber-500/10'
                  : 'border-gray-200/80 bg-white dark:border-[#242934] dark:bg-[#13161C]'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1 rounded-lg bg-amber-500/15 px-2 py-0.5 text-xs font-bold text-amber-700 dark:text-amber-300">
                  <Trophy className="h-3.5 w-3.5" />
                  #{idx + 1}
                </span>
                <KpiPill
                  status={entry.weeklyKpi.status}
                  value={entry.weeklyKpi.finalKpi}
                />
              </div>
              <div className="mt-3 flex items-center gap-2.5">
                <Avatar
                  name={entry.user.fullName}
                  src={entry.user.profilePicture}
                  size="sm"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-gray-900 dark:text-gray-100">
                    {entry.user.fullName}
                  </p>
                  <p className="text-[11px] text-gray-500">
                    {entry.user.roleName} ·{' '}
                    <strong className="text-amber-600 dark:text-amber-400">
                      {entry.xpBalance.toLocaleString()} XP
                    </strong>
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Full Leaderboard Table */}
      <div className="overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
        <div className="overflow-x-auto">
          <table className="w-full divide-y divide-gray-100 text-left text-xs dark:divide-[#242934]">
            <thead className="bg-gray-50/80 text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:bg-[#0D0F14] dark:text-gray-400">
              <tr>
                <th className="px-4 py-3">Rank</th>
                <th className="px-3 py-3">Employee</th>
                <th className="px-3 py-3">Squads</th>
                <th className="px-3 py-3">Completed Tasks</th>
                <th className="px-3 py-3">Weekly KPI</th>
                <th className="px-4 py-3 text-right">Lifetime XP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-[#242934]">
              {ranked.map((row, idx) => (
                <tr key={row.user.id}>
                  <td className="px-4 py-3 font-mono font-bold text-gray-500">
                    #{idx + 1}
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-2.5">
                      <Avatar
                        name={row.user.fullName}
                        src={row.user.profilePicture}
                        size="sm"
                      />
                      <div>
                        <p className="font-semibold text-gray-900 dark:text-gray-100">
                          {row.user.fullName}
                        </p>
                        <p className="text-[11px] text-gray-500">
                          {row.user.roleName}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex flex-wrap gap-1">
                      {row.squads.length === 0 ? (
                        <span className="text-gray-400">—</span>
                      ) : (
                        row.squads.map((sq) => (
                          <span
                            key={sq.teamId}
                            className="rounded border border-gray-200 px-1.5 py-0.5 text-[10px] dark:border-[#242934]"
                          >
                            {sq.teamName}
                          </span>
                        ))
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-3 font-medium text-gray-700 dark:text-gray-300">
                    {row.completedTasksCount}
                  </td>
                  <td className="px-3 py-3">
                    <KpiPill
                      status={row.weeklyKpi.status}
                      value={row.weeklyKpi.finalKpi}
                    />
                  </td>
                  <td className="px-4 py-3 text-right font-bold text-amber-600 dark:text-amber-400">
                    {row.xpBalance.toLocaleString()} XP
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
