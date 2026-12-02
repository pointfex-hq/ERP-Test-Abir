import React from 'react';
import { CheckSquare, ClipboardCheck, ListTodo } from 'lucide-react';
import {
  DashboardExecutiveTasks,
  DashboardPersonalTasks,
  DashboardPmTasks,
} from '../../types';
import { DashboardWidgetCard, WidgetMetric } from './DashboardWidgetCard';

function formatShortDate(iso: string | null): string {
  if (!iso) return 'No deadline';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export const PersonalTasksWidget: React.FC<{
  data: DashboardPersonalTasks;
}> = ({ data }) => {
  const nextTask = data.upcomingDeadlines[0];
  return (
    <DashboardWidgetCard
      title="My Tasks"
      subtitle={`${data.counts.completed} completed of ${data.counts.total}`}
      moduleLabel="Tasks"
      icon={CheckSquare}
      to="/tasks"
      actionLabel="Open Tasks"
      badge={
        data.counts.overdue > 0 ? (
          <span className="rounded-lg bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
            {data.counts.overdue} overdue
          </span>
        ) : undefined
      }
    >
      <div className="grid grid-cols-2 gap-2">
        <WidgetMetric label="To Do" value={data.counts.todo} />
        <WidgetMetric label="In Progress" value={data.counts.inProgress} />
        <WidgetMetric
          label="In Review"
          value={data.awaitingVerificationCount}
          tone={data.awaitingVerificationCount > 0 ? 'warning' : 'default'}
        />
        <WidgetMetric label="Completed" value={data.counts.completed} tone="positive" />
      </div>

      <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs">
        {nextTask ? (
          <>
            <span className="truncate font-medium text-[var(--text-primary)]">
              {nextTask.taskNumber}: {nextTask.title}
            </span>
            <span
              className={`shrink-0 font-semibold ${
                nextTask.isOverdue
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-[var(--text-muted)]'
              }`}
            >
              {formatShortDate(nextTask.deadline)}
            </span>
          </>
        ) : (
          <span className="text-[var(--text-muted)]">All deliverables completed.</span>
        )}
      </div>
    </DashboardWidgetCard>
  );
};

export const PmTasksWidget: React.FC<{
  data: DashboardPmTasks;
}> = ({ data }) => {
  const topAttention = data.attentionTasks[0];
  return (
    <DashboardWidgetCard
      title="Squad Tasks"
      subtitle="Team workload & verification queue"
      moduleLabel="Tasks · PM"
      icon={ClipboardCheck}
      to="/tasks"
      actionLabel="Review Tasks"
      badge={
        data.awaitingVerificationCount > 0 ? (
          <span className="rounded-lg bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
            {data.awaitingVerificationCount} in review
          </span>
        ) : undefined
      }
    >
      <div className="grid grid-cols-2 gap-2">
        <WidgetMetric label="Total" value={data.counts.total} />
        <WidgetMetric label="Completed" value={data.counts.completed} tone="positive" />
        <WidgetMetric
          label="Blocked"
          value={data.counts.blocked}
          tone={data.counts.blocked > 0 ? 'danger' : 'default'}
        />
        <WidgetMetric
          label="Overdue"
          value={data.counts.overdue}
          tone={data.counts.overdue > 0 ? 'danger' : 'default'}
        />
      </div>

      <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs">
        {topAttention ? (
          <>
            <span className="truncate font-medium text-[var(--text-primary)]">
              {topAttention.title} · {topAttention.assigneeName}
            </span>
            <span className="shrink-0 font-semibold text-[var(--text-secondary)]">
              {topAttention.status}
            </span>
          </>
        ) : (
          <span className="text-[var(--text-muted)]">No blocked or overdue tasks.</span>
        )}
      </div>
    </DashboardWidgetCard>
  );
};

export const ExecutiveTasksWidget: React.FC<{
  data: DashboardExecutiveTasks;
}> = ({ data }) => {
  const topProj = data.teamDistribution[0];
  return (
    <DashboardWidgetCard
      title="Company Tasks"
      subtitle={`${data.counts.total} tasks across active squads`}
      moduleLabel="Tasks"
      icon={ListTodo}
      to="/tasks"
      actionLabel="Open Tasks"
      badge={
        data.awaitingExecutiveReviewCount !== null &&
        data.awaitingExecutiveReviewCount > 0 ? (
          <span className="rounded-lg bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
            {data.awaitingExecutiveReviewCount} exec review
          </span>
        ) : undefined
      }
    >
      <div className="grid grid-cols-2 gap-2">
        <WidgetMetric label="Completed" value={data.counts.completed} tone="positive" />
        <WidgetMetric label="In Progress" value={data.counts.inProgress} />
        <WidgetMetric
          label="In Review"
          value={data.counts.inReview}
          tone={data.counts.inReview > 0 ? 'warning' : 'default'}
        />
        <WidgetMetric
          label="Overdue"
          value={data.counts.overdue}
          tone={data.counts.overdue > 0 ? 'danger' : 'default'}
        />
      </div>

      <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs">
        {topProj ? (
          <>
            <span className="truncate font-medium text-[var(--text-primary)]">
              {topProj.projectName}
            </span>
            <span className="shrink-0 font-semibold text-[var(--text-secondary)]">
              {topProj.completed}/{topProj.total} done
            </span>
          </>
        ) : (
          <span className="text-[var(--text-muted)]">No active project tasks yet.</span>
        )}
      </div>
    </DashboardWidgetCard>
  );
};
