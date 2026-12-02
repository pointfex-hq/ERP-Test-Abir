import React from 'react';
import { Award, Gauge, TrendingUp, Trophy, Users } from 'lucide-react';
import {
  DashboardExecutivePerformance,
  DashboardLeaderboard,
  DashboardPersonalPerformance,
  DashboardPmPerformance,
} from '../../types';
import { DashboardWidgetCard, WidgetMetric } from './DashboardWidgetCard';

function formatKpi(value: number | null): string {
  return value === null ? 'Pending' : `${value.toFixed(1)}%`;
}

function kpiTone(value: number | null): 'positive' | 'warning' | 'danger' | 'default' {
  if (value === null) return 'default';
  if (value >= 80) return 'positive';
  if (value >= 60) return 'warning';
  return 'danger';
}

export const PersonalPerformanceWidget: React.FC<{
  data: DashboardPersonalPerformance;
}> = ({ data }) => {
  const latestTask = data.recentEvaluatedTasks[0];
  return (
    <DashboardWidgetCard
      title="My Performance & XP"
      subtitle={data.currentPeriodLabel ?? 'Current evaluation period'}
      moduleLabel="Performance"
      icon={Gauge}
      to="/performance?tab=my"
      actionLabel="View Performance"
      badge={
        <span className="rounded-lg bg-[var(--brand-accent-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--brand-accent-text)]">
          {data.xpBalance.toLocaleString()} XP
        </span>
      }
    >
      <div className="grid grid-cols-2 gap-2">
        <WidgetMetric
          label="Current KPI"
          value={formatKpi(data.currentKpi)}
          tone={kpiTone(data.currentKpi)}
        />
        <WidgetMetric
          label="XP Balance"
          value={data.xpBalance.toLocaleString()}
        />
        <WidgetMetric
          label="Weekly XP"
          value={`+${data.recentXpEarned}`}
          tone={data.recentXpEarned > 0 ? 'positive' : 'default'}
        />
        <WidgetMetric
          label="Deductions"
          value={data.deductionTotal > 0 ? `-${data.deductionTotal.toFixed(1)}` : '0'}
          tone={data.deductionTotal > 0 ? 'danger' : 'default'}
        />
      </div>

      <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs">
        {latestTask ? (
          <>
            <span className="truncate font-medium text-[var(--text-primary)]">
              {latestTask.taskNumber}: {latestTask.title}
            </span>
            <span className="shrink-0 font-semibold text-emerald-600 dark:text-emerald-400">
              +{latestTask.xpEarned} XP
            </span>
          </>
        ) : (
          <span className="text-[var(--text-muted)]">No evaluated tasks this period.</span>
        )}
      </div>
    </DashboardWidgetCard>
  );
};

export const PmPerformanceWidget: React.FC<{
  data: DashboardPmPerformance;
}> = ({ data }) => {
  const topMember = data.topMembers[0];
  return (
    <DashboardWidgetCard
      title="Squad Performance"
      subtitle={data.periodLabel}
      moduleLabel="Performance · PM"
      icon={Users}
      to="/performance?tab=team"
      actionLabel="Team Evaluations"
      badge={
        data.pendingPmEvaluationsCount > 0 ? (
          <span className="rounded-lg bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
            {data.pendingPmEvaluationsCount} to rate
          </span>
        ) : undefined
      }
    >
      <div className="grid grid-cols-3 gap-2">
        <WidgetMetric
          label="Squad Avg KPI"
          value={formatKpi(data.teamAverageKpi)}
          tone={kpiTone(data.teamAverageKpi)}
        />
        <WidgetMetric label="Evaluated" value={data.availableCount} tone="positive" />
        <WidgetMetric
          label="Pending Ratings"
          value={data.pendingPmEvaluationsCount}
          tone={data.pendingPmEvaluationsCount > 0 ? 'warning' : 'default'}
        />
      </div>

      <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs">
        {topMember ? (
          <>
            <span className="truncate font-medium text-[var(--text-primary)]">
              Top: {topMember.fullName}
            </span>
            <span className="shrink-0 font-semibold text-[var(--text-secondary)]">
              {formatKpi(topMember.finalKpi)} · {topMember.xpBalance.toLocaleString()} XP
            </span>
          </>
        ) : (
          <span className="text-[var(--text-muted)]">No evaluation snapshot yet.</span>
        )}
      </div>
    </DashboardWidgetCard>
  );
};

export const ExecutivePerformanceWidget: React.FC<{
  data: DashboardExecutivePerformance;
}> = ({ data }) => {
  const company = data.companySummary;
  const pendingTotal =
    (data.pendingExecutiveReviewsCount ?? 0) + (data.pendingWeightReviewsCount ?? 0);
  const topSquad = company?.squadKpiSummaries[0];

  const targetUrl =
    data.pendingWeightReviewsCount && data.pendingWeightReviewsCount > 0
      ? '/performance?tab=weights'
      : data.pendingExecutiveReviewsCount && data.pendingExecutiveReviewsCount > 0
        ? '/performance?tab=executive'
        : '/performance?tab=team';

  return (
    <DashboardWidgetCard
      title="Company Performance"
      subtitle={company?.periodLabel ?? 'Governance & evaluations'}
      moduleLabel="Performance · Executive"
      icon={TrendingUp}
      to={targetUrl}
      actionLabel="Open Performance"
      badge={
        pendingTotal > 0 ? (
          <span className="rounded-lg bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
            {pendingTotal} reviews
          </span>
        ) : undefined
      }
    >
      <div className="grid grid-cols-2 gap-2">
        <WidgetMetric
          label="Avg Weekly KPI"
          value={formatKpi(company?.averageWeeklyKpi ?? null)}
          tone={kpiTone(company?.averageWeeklyKpi ?? null)}
        />
        <WidgetMetric
          label="Total Org XP"
          value={company ? company.totalXp.toLocaleString() : '—'}
        />
        <WidgetMetric
          label="Evaluated / Inactive"
          value={company ? `${company.availableCount} / ${company.inactiveCount}` : '—'}
        />
        <WidgetMetric
          label="Pending Reviews"
          value={pendingTotal}
          tone={pendingTotal > 0 ? 'warning' : 'default'}
        />
      </div>

      <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--text-secondary)]">
        <span className="truncate">
          {topSquad
            ? `Top Squad: ${topSquad.teamName} (${formatKpi(topSquad.averageKpi)})`
            : 'Performance overview active'}
        </span>
        {data.disciplinarySummary && (
          <span className="shrink-0 font-semibold text-[var(--text-primary)]">
            {data.disciplinarySummary.totalActions} disc.
          </span>
        )}
      </div>
    </DashboardWidgetCard>
  );
};

export const LeaderboardWidget: React.FC<{
  data: DashboardLeaderboard;
  viewerUserId?: number;
}> = ({ data, viewerUserId }) => {
  const leader = data.topEntries[0];
  return (
    <DashboardWidgetCard
      title="XP Leaderboard"
      subtitle={data.periodLabel}
      moduleLabel="Performance"
      icon={Trophy}
      to="/performance?tab=leaderboard"
      actionLabel="View Leaderboard"
      badge={
        data.myRank !== null ? (
          <span className="inline-flex items-center gap-1 rounded-lg bg-[var(--brand-accent-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--brand-accent-text)]">
            <Award className="h-3 w-3" />
            #{data.myRank}
          </span>
        ) : undefined
      }
    >
      <div className="grid grid-cols-2 gap-2">
        <WidgetMetric
          label="Your Rank"
          value={data.myRank !== null ? `#${data.myRank}` : '—'}
          tone="positive"
        />
        <WidgetMetric
          label="Your XP"
          value={data.myXpBalance.toLocaleString()}
        />
      </div>

      <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs">
        {leader ? (
          <>
            <span className="truncate font-medium text-[var(--text-primary)]">
              #1 {leader.fullName}
              {viewerUserId === leader.userId ? ' (You)' : ''}
            </span>
            <span className="shrink-0 font-semibold text-[var(--brand-accent-text)]">
              {leader.xpBalance.toLocaleString()} XP
            </span>
          </>
        ) : (
          <span className="text-[var(--text-muted)]">No rankings available yet.</span>
        )}
      </div>
    </DashboardWidgetCard>
  );
};
