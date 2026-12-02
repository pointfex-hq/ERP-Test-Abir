import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, FileText, ShieldCheck, Users } from 'lucide-react';
import {
  DashboardAccessControlOverview,
  DashboardAuditLogsOverview,
  DashboardNotificationsSummary,
  DashboardPeopleOverview,
} from '../../types';
import { formatFinanceDate } from '../finance/formatBdt';
import { DashboardWidgetCard, WidgetMetric } from './DashboardWidgetCard';

export const PeopleOverviewWidget: React.FC<{
  data: DashboardPeopleOverview;
}> = ({ data }) => {
  const topRoles = data.roleDistribution
    .slice(0, 3)
    .map((r) => `${r.roleName}: ${r.count}`)
    .join(' · ');

  return (
    <DashboardWidgetCard
      title="People Directory"
      subtitle="Organization members & status"
      moduleLabel="People"
      icon={Users}
      to="/people"
      actionLabel="View People"
    >
      <div className="grid grid-cols-3 gap-2">
        <WidgetMetric label="Total" value={data.totalUsers} />
        <WidgetMetric label="Active" value={data.activeUsers} tone="positive" />
        <WidgetMetric
          label="Inactive"
          value={data.inactiveUsers + data.suspendedUsers}
          tone={data.suspendedUsers > 0 ? 'warning' : 'default'}
        />
      </div>

      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs">
        <p className="truncate text-[var(--text-secondary)]">
          {topRoles || 'No role breakdown'}
        </p>
      </div>
    </DashboardWidgetCard>
  );
};

export const RolesPermissionsWidget: React.FC<{
  data: DashboardAccessControlOverview;
}> = ({ data }) => {
  return (
    <DashboardWidgetCard
      title="Roles & Permissions"
      subtitle="RBAC roles & user overrides"
      moduleLabel="Security"
      icon={ShieldCheck}
      to="/roles-permissions"
      actionLabel="Manage Access"
    >
      <div className="grid grid-cols-2 gap-2">
        <WidgetMetric label="Roles" value={data.totalRoles} />
        <WidgetMetric label="Modules" value={data.totalModules} />
        <WidgetMetric label="Permissions" value={data.totalActivePermissions} />
        <WidgetMetric
          label="Overrides"
          value={data.activeIndividualOverrides}
          tone={data.activeIndividualOverrides > 0 ? 'warning' : 'default'}
        />
      </div>

      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--text-secondary)]">
        Hybrid RBAC policy active across {data.totalModules} modules.
      </div>
    </DashboardWidgetCard>
  );
};

export const AuditLogsWidget: React.FC<{
  data: DashboardAuditLogsOverview;
}> = ({ data }) => {
  const latest = data.recentLogs[0];
  return (
    <DashboardWidgetCard
      title="Audit Logs"
      subtitle={`${data.totalLogs.toLocaleString()} recorded events`}
      moduleLabel="Security"
      icon={FileText}
      to="/audit-logs"
      actionLabel="Open Audit Logs"
    >
      <div className="grid grid-cols-2 gap-2">
        <WidgetMetric label="Total Logs" value={data.totalLogs.toLocaleString()} />
        <WidgetMetric
          label="Latest Module"
          value={latest ? latest.module : '—'}
        />
      </div>

      <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs">
        {latest ? (
          <>
            <span className="truncate text-[var(--text-secondary)]">
              {latest.userName ? `${latest.userName}: ` : ''}
              {latest.description}
            </span>
            <span className="shrink-0 text-[var(--text-muted)]">
              {formatFinanceDate(latest.createdAt)}
            </span>
          </>
        ) : (
          <span className="text-[var(--text-muted)]">No recent audit logs.</span>
        )}
      </div>
    </DashboardWidgetCard>
  );
};

export const NotificationsSummaryWidget: React.FC<{
  data: DashboardNotificationsSummary;
}> = ({ data }) => {
  const navigate = useNavigate();
  const latest = data.recent[0];

  return (
    <DashboardWidgetCard
      title="Notifications"
      subtitle={
        data.unreadCount > 0 ? `${data.unreadCount} unread updates` : 'All caught up'
      }
      moduleLabel="Inbox"
      icon={Bell}
      to={latest?.link || '/tasks'}
      actionLabel="View Activity"
      badge={
        data.unreadCount > 0 ? (
          <span className="rounded-lg bg-[var(--brand-accent-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--brand-accent-text)]">
            {data.unreadCount} new
          </span>
        ) : undefined
      }
    >
      <div className="grid grid-cols-2 gap-2">
        <WidgetMetric
          label="Unread"
          value={data.unreadCount}
          tone={data.unreadCount > 0 ? 'warning' : 'default'}
        />
        <WidgetMetric label="Recent Items" value={data.recent.length} />
      </div>

      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs">
        {latest ? (
          <button
            type="button"
            onClick={(e) => {
              if (latest.link) {
                e.stopPropagation();
                navigate(latest.link);
              }
            }}
            className="flex w-full items-center justify-between gap-2 text-left hover:opacity-80"
          >
            <span className="truncate font-medium text-[var(--text-primary)]">
              {latest.title}
            </span>
            <span className="shrink-0 text-[var(--text-muted)]">
              {formatFinanceDate(latest.createdAt)}
            </span>
          </button>
        ) : (
          <span className="text-[var(--text-muted)]">No notifications right now.</span>
        )}
      </div>
    </DashboardWidgetCard>
  );
};
