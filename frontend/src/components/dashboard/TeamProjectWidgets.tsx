import React from 'react';
import { Briefcase, FolderKanban, Layers, UsersRound } from 'lucide-react';
import {
  DashboardExecutiveProjects,
  DashboardManagementTeams,
  DashboardPersonalProjectItem,
  DashboardPersonalTeamItem,
  DashboardPmProjects,
} from '../../types';
import { DashboardWidgetCard, WidgetMetric } from './DashboardWidgetCard';

export const PersonalTeamWidget: React.FC<{
  data: {
    teams: DashboardPersonalTeamItem[];
    activeCount: number;
    dissolvedCount: number;
  };
}> = ({ data }) => {
  const primary = data.teams[0];
  return (
    <DashboardWidgetCard
      title="My Squads"
      subtitle={`${data.activeCount} active · ${data.dissolvedCount} archived`}
      moduleLabel="Teams"
      icon={UsersRound}
      to="/teams"
      actionLabel="View Teams"
    >
      <div className="grid grid-cols-2 gap-2">
        <WidgetMetric label="Active Squads" value={data.activeCount} tone="positive" />
        <WidgetMetric
          label="My Role"
          value={primary ? primary.myRoleInTeam : '—'}
        />
        <WidgetMetric
          label="Members"
          value={primary ? primary.memberCount : 0}
        />
        <WidgetMetric
          label="Projects"
          value={primary ? primary.projectNames.length : 0}
        />
      </div>

      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs">
        {primary ? (
          <p className="truncate text-[var(--text-secondary)]">
            <strong className="text-[var(--text-primary)]">{primary.name}</strong> · PM:{' '}
            {primary.pmName}
          </p>
        ) : (
          <p className="text-[var(--text-muted)]">No active squad memberships.</p>
        )}
      </div>
    </DashboardWidgetCard>
  );
};

export const ManagementTeamsWidget: React.FC<{
  data: DashboardManagementTeams;
}> = ({ data }) => {
  const topNames = data.squads
    .slice(0, 3)
    .map((s) => s.name.replace(/^Team\s+/i, ''))
    .join(', ');

  return (
    <DashboardWidgetCard
      title="Squad Directory"
      subtitle="Active squads & memberships"
      moduleLabel="Teams"
      icon={UsersRound}
      to="/teams"
      actionLabel="Open Teams"
    >
      <div className="grid grid-cols-3 gap-2">
        <WidgetMetric label="Active" value={data.activeTeams} tone="positive" />
        <WidgetMetric label="Dissolved" value={data.dissolvedTeams} />
        <WidgetMetric label="Members" value={data.totalMemberships} />
      </div>

      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs">
        <p className="truncate text-[var(--text-secondary)]">
          Squads: <strong className="text-[var(--text-primary)]">{topNames || 'None'}</strong>
        </p>
      </div>
    </DashboardWidgetCard>
  );
};

export const PersonalProjectsWidget: React.FC<{
  data: {
    projects: DashboardPersonalProjectItem[];
    activeCount: number;
    archivedCount: number;
  };
}> = ({ data }) => {
  const primary = data.projects[0];
  return (
    <DashboardWidgetCard
      title="My Projects"
      subtitle={`${data.activeCount} active · ${data.archivedCount} archived`}
      moduleLabel="Projects"
      icon={Briefcase}
      to="/projects"
      actionLabel="View Projects"
    >
      <div className="grid grid-cols-2 gap-2">
        <WidgetMetric label="Active" value={data.activeCount} tone="positive" />
        <WidgetMetric label="Archived" value={data.archivedCount} />
        <WidgetMetric
          label="Milestones"
          value={
            primary ? `${primary.completedMilestones}/${primary.totalMilestones}` : '0/0'
          }
        />
        <WidgetMetric label="Status" value={primary ? primary.status : '—'} />
      </div>

      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs">
        {primary ? (
          <p className="truncate text-[var(--text-secondary)]">
            <strong className="text-[var(--text-primary)]">{primary.name}</strong>
            {primary.upcomingMilestoneTitle
              ? ` · Next: ${primary.upcomingMilestoneTitle}`
              : ''}
          </p>
        ) : (
          <p className="text-[var(--text-muted)]">No active squad projects.</p>
        )}
      </div>
    </DashboardWidgetCard>
  );
};

export const PmProjectsWidget: React.FC<{
  data: DashboardPmProjects;
}> = ({ data }) => {
  const primary = data.projects[0];
  return (
    <DashboardWidgetCard
      title="Squad Projects"
      subtitle="Projects led by your squad"
      moduleLabel="Projects · PM"
      icon={FolderKanban}
      to="/projects"
      actionLabel="Manage Projects"
      badge={
        data.overdue > 0 ? (
          <span className="rounded-lg bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
            {data.overdue} overdue
          </span>
        ) : undefined
      }
    >
      <div className="grid grid-cols-2 gap-2">
        <WidgetMetric label="Active" value={data.active} tone="positive" />
        <WidgetMetric
          label="On Hold"
          value={data.onHold}
          tone={data.onHold > 0 ? 'warning' : 'default'}
        />
        <WidgetMetric label="Completed" value={data.completed} />
        <WidgetMetric label="Milestones" value={data.upcomingMilestonesCount} />
      </div>

      {primary && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs">
          <span className="truncate font-medium text-[var(--text-primary)]">
            {primary.name}
          </span>
          <span
            className={`shrink-0 font-semibold ${
              primary.isOverdue
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            {primary.status}
          </span>
        </div>
      )}
    </DashboardWidgetCard>
  );
};

export const ExecutiveProjectsWidget: React.FC<{
  data: DashboardExecutiveProjects;
}> = ({ data }) => {
  return (
    <DashboardWidgetCard
      title="Project Portfolio"
      subtitle={`${data.total} total projects across squads`}
      moduleLabel="Projects"
      icon={Layers}
      to="/projects"
      actionLabel="Open Projects"
      badge={
        <span className="rounded-lg bg-[var(--surface-subtle)] px-2 py-0.5 text-[11px] text-[var(--text-muted)]">
          {data.archived} archived
        </span>
      }
    >
      <div className="grid grid-cols-2 gap-2">
        <WidgetMetric label="Active" value={data.active} tone="positive" />
        <WidgetMetric label="Completed" value={data.completed} />
        <WidgetMetric
          label="On Hold"
          value={data.onHold}
          tone={data.onHold > 0 ? 'warning' : 'default'}
        />
        <WidgetMetric
          label="Overdue"
          value={data.overdue}
          tone={data.overdue > 0 ? 'danger' : 'default'}
        />
      </div>

      <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--text-secondary)]">
        <span>
          Repos: <strong className="text-[var(--text-primary)]">{data.resourcesSummary.projectsWithRepository}</strong>
        </span>
        <span>
          Figma: <strong className="text-[var(--text-primary)]">{data.resourcesSummary.projectsWithFigma}</strong>
        </span>
        <span>
          Milestones:{' '}
          <strong className="text-[var(--text-primary)]">
            {data.resourcesSummary.completedMilestones}/{data.resourcesSummary.totalMilestones}
          </strong>
        </span>
      </div>
    </DashboardWidgetCard>
  );
};
