import React from 'react';
import {
  Figma,
  FileCheck,
  FileText,
  GitBranch,
  Globe,
  Link as LinkIcon,
} from 'lucide-react';
import {
  ProjectMilestoneStatus,
  ProjectResourceType,
  ProjectStatus,
} from '../../types';

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  ACTIVE: 'Active',
  ARCHIVED: 'Archived',
};

const PROJECT_STATUS_STYLES: Record<
  ProjectStatus,
  { badge: string; dot: string }
> = {
  ACTIVE: {
    badge:
      'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
    dot: 'bg-emerald-500',
  },
  ARCHIVED: {
    badge:
      'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-500/15 dark:text-slate-300 dark:border-slate-500/30',
    dot: 'bg-slate-400',
  },
};

export const ProjectStatusBadge: React.FC<{ status: ProjectStatus }> = ({
  status,
}) => {
  const style = PROJECT_STATUS_STYLES[status] || PROJECT_STATUS_STYLES.ACTIVE;
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${style.badge}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
      {PROJECT_STATUS_LABELS[status]}
    </span>
  );
};

export const MILESTONE_STATUS_LABELS: Record<ProjectMilestoneStatus, string> = {
  PENDING: 'Pending',
  IN_PROGRESS: 'In Progress',
  COMPLETED: 'Completed',
};

const MILESTONE_STATUS_STYLES: Record<ProjectMilestoneStatus, string> = {
  PENDING:
    'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-500/15 dark:text-slate-300 dark:border-slate-500/30',
  IN_PROGRESS:
    'bg-sky-50 text-sky-700 border-sky-200/80 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30',
  COMPLETED:
    'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
};

export const MilestoneStatusBadge: React.FC<{
  status: ProjectMilestoneStatus;
}> = ({ status }) => (
  <span
    className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${MILESTONE_STATUS_STYLES[status]}`}
  >
    {MILESTONE_STATUS_LABELS[status]}
  </span>
);

export const PROJECT_RESOURCE_META: Record<
  ProjectResourceType,
  { label: string; Icon: React.FC<{ className?: string }>; badgeClass: string }
> = {
  GITHUB_REPOSITORY: {
    label: 'GitHub Repository',
    Icon: GitBranch,
    badgeClass:
      'bg-slate-100 text-slate-800 dark:bg-slate-500/20 dark:text-slate-200',
  },
  LIVE_DEMO: {
    label: 'Live Demo',
    Icon: Globe,
    badgeClass:
      'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  },
  SRS_DOCUMENT: {
    label: 'SRS Document',
    Icon: FileText,
    badgeClass:
      'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
  },
  PROJECT_CHARTER: {
    label: 'Project Charter',
    Icon: FileCheck,
    badgeClass:
      'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  },
  FIGMA_DESIGN: {
    label: 'Figma Design',
    Icon: Figma,
    badgeClass:
      'bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300',
  },
  OTHER: {
    label: 'Other Resource',
    Icon: LinkIcon,
    badgeClass:
      'bg-gray-100 text-gray-700 dark:bg-[#1A1E26] dark:text-gray-300',
  },
};

export function formatShortDate(dateIso: string | null): string {
  if (!dateIso) return '—';
  return new Date(dateIso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}
