import React from 'react';
import { UserStatus } from '../types';

const STATUS_STYLES: Record<
  UserStatus,
  { badge: string; dot: string; label: string }
> = {
  ACTIVE: {
    badge:
      'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
    dot: 'bg-emerald-500 dark:bg-emerald-400',
    label: 'Active',
  },
  INACTIVE: {
    badge:
      'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-500/15 dark:text-slate-300 dark:border-slate-500/30',
    dot: 'bg-slate-400',
    label: 'Inactive',
  },
  SUSPENDED: {
    badge:
      'bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
    dot: 'bg-rose-500 dark:bg-rose-400',
    label: 'Suspended',
  },
};

export const StatusBadge: React.FC<{ status: UserStatus }> = ({ status }) => {
  const style = STATUS_STYLES[status] || STATUS_STYLES.INACTIVE;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${style.badge}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
      {style.label}
    </span>
  );
};
