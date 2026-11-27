import React from 'react';
import { TeamStatus } from '../../types';

const TEAM_STATUS_STYLES: Record<
  TeamStatus,
  { badge: string; dot: string; label: string }
> = {
  ACTIVE: {
    badge:
      'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
    dot: 'bg-emerald-500 dark:bg-emerald-400',
    label: 'Active',
  },
  DISSOLVED: {
    badge:
      'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-500/15 dark:text-slate-300 dark:border-slate-500/30',
    dot: 'bg-slate-400 dark:bg-slate-400',
    label: 'Dissolved',
  },
};

export const TeamStatusBadge: React.FC<{ status: TeamStatus }> = ({
  status,
}) => {
  const style = TEAM_STATUS_STYLES[status] || TEAM_STATUS_STYLES.DISSOLVED;
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${style.badge}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
      {style.label}
    </span>
  );
};
