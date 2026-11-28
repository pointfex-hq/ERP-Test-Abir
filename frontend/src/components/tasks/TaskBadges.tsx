import React from 'react';
import { TaskPriority, TaskStatus } from '../../types';

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  TODO: 'To Do',
  IN_PROGRESS: 'In Progress',
  IN_REVIEW: 'In Review',
  COMPLETED: 'Completed',
  BLOCKED: 'Blocked',
  CANCELLED: 'Cancelled',
};

export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = {
  LOW: 'Low',
  MEDIUM: 'Medium',
  HIGH: 'High',
  URGENT: 'Urgent',
};

export const TaskStatusBadge: React.FC<{ status: TaskStatus }> = ({ status }) => {
  const styles: Record<TaskStatus, string> = {
    TODO: 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-600/40 dark:bg-slate-500/15 dark:text-slate-300',
    IN_PROGRESS:
      'border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/15 dark:text-sky-300',
    IN_REVIEW:
      'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300',
    COMPLETED:
      'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300',
    BLOCKED:
      'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300',
    CANCELLED:
      'border-gray-200 bg-gray-100 text-gray-500 dark:border-[#242934] dark:bg-[#1A1E26] dark:text-gray-400',
  };

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${styles[status]}`}
    >
      {TASK_STATUS_LABELS[status]}
    </span>
  );
};

export const TaskPriorityBadge: React.FC<{ priority: TaskPriority }> = ({
  priority,
}) => {
  const styles: Record<TaskPriority, string> = {
    LOW: 'bg-gray-100 text-gray-600 dark:bg-[#1A1E26] dark:text-gray-300',
    MEDIUM:
      'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
    HIGH: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
    URGENT:
      'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300',
  };

  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${styles[priority]}`}
    >
      {TASK_PRIORITY_LABELS[priority]}
    </span>
  );
};

export function formatTaskDeadline(dateIso: string | null): string {
  if (!dateIso) return 'No deadline';
  return new Date(dateIso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatTaskDateTime(dateIso: string | null): string {
  if (!dateIso) return '—';
  return new Date(dateIso).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}
