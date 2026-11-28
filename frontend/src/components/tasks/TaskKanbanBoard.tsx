import React, { useState } from 'react';
import { Calendar, FolderKanban, GripVertical } from 'lucide-react';
import { TaskStatus, TaskSummary } from '../../types';
import { Avatar } from '../Avatar';
import { formatTaskDeadline, TaskPriorityBadge } from './TaskBadges';

export interface KanbanColumnDef {
  status: TaskStatus;
  label: string;
  dotClass: string;
}

const KANBAN_COLUMNS: KanbanColumnDef[] = [
  { status: 'TODO', label: 'To Do', dotClass: 'bg-slate-400' },
  { status: 'IN_PROGRESS', label: 'In Progress', dotClass: 'bg-sky-500' },
  { status: 'IN_REVIEW', label: 'In Review', dotClass: 'bg-amber-500' },
  { status: 'COMPLETED', label: 'Completed', dotClass: 'bg-emerald-500' },
  { status: 'BLOCKED', label: 'Blocked', dotClass: 'bg-rose-500' },
];

interface TaskKanbanBoardProps {
  tasks: TaskSummary[];
  showAssigneeOnCard?: boolean;
  onCardClick: (taskId: number) => void;
  onStatusDrop: (task: TaskSummary, targetStatus: TaskStatus) => Promise<void>;
}

export const TaskKanbanBoard: React.FC<TaskKanbanBoardProps> = ({
  tasks,
  showAssigneeOnCard = false,
  onCardClick,
  onStatusDrop,
}) => {
  const [draggingTask, setDraggingTask] = useState<TaskSummary | null>(null);
  const [dragOverStatus, setDragOverStatus] = useState<TaskStatus | null>(null);
  const [busyTaskId, setBusyTaskId] = useState<number | null>(null);

  const tasksByStatus = KANBAN_COLUMNS.reduce<Record<TaskStatus, TaskSummary[]>>(
    (acc, col) => {
      acc[col.status] = tasks.filter((t) => t.status === col.status);
      return acc;
    },
    {
      TODO: [],
      IN_PROGRESS: [],
      IN_REVIEW: [],
      COMPLETED: [],
      BLOCKED: [],
      CANCELLED: [],
    },
  );

  const canDragTask = (task: TaskSummary) =>
    Boolean(
      task.capabilities?.canChangeStatus || task.capabilities?.canSubmitReview,
    );

  const handleDrop = async (e: React.DragEvent, targetStatus: TaskStatus) => {
    e.preventDefault();
    setDragOverStatus(null);
    const task = draggingTask;
    setDraggingTask(null);

    if (!task || task.status === targetStatus) return;

    setBusyTaskId(task.id);
    try {
      await onStatusDrop(task, targetStatus);
    } finally {
      setBusyTaskId(null);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-5">
      {KANBAN_COLUMNS.map((col) => {
        const columnTasks = tasksByStatus[col.status];
        const isDropTarget =
          dragOverStatus === col.status &&
          draggingTask !== null &&
          draggingTask.status !== col.status;

        return (
          <div
            key={col.status}
            onDragOver={(e) => {
              if (!draggingTask) return;
              e.preventDefault();
              if (dragOverStatus !== col.status) {
                setDragOverStatus(col.status);
              }
            }}
            onDragLeave={() => {
              if (dragOverStatus === col.status) {
                setDragOverStatus(null);
              }
            }}
            onDrop={(e) => void handleDrop(e, col.status)}
            className={`flex flex-col rounded-2xl border bg-gray-50/70 transition-colors dark:bg-[#0D0F14]/80 ${
              isDropTarget
                ? 'border-amber-400 bg-amber-50/40 dark:border-amber-500/60 dark:bg-amber-500/10'
                : 'border-gray-200/80 dark:border-[#242934]'
            }`}
          >
            {/* Column Header */}
            <div className="flex items-center justify-between border-b border-gray-200/70 px-3.5 py-2.5 dark:border-[#242934]">
              <div className="flex items-center gap-2">
                <span className={`h-2 w-2 rounded-full ${col.dotClass}`} />
                <span className="text-xs font-semibold text-gray-800 dark:text-gray-100">
                  {col.label}
                </span>
              </div>
              <span className="rounded-md bg-white px-2 py-0.5 text-[11px] font-bold text-gray-600 shadow-xs dark:bg-[#13161C] dark:text-gray-300">
                {columnTasks.length}
              </span>
            </div>

            {/* Column Cards with contained scroll */}
            <div className="max-h-[62vh] min-h-[220px] flex-1 space-y-2.5 overflow-y-auto p-2.5">
              {columnTasks.length === 0 ? (
                <div className="flex h-28 items-center justify-center rounded-xl border border-dashed border-gray-200/80 px-3 text-center text-[11px] text-gray-400 dark:border-[#242934] dark:text-gray-500">
                  No tasks in {col.label}
                </div>
              ) : (
                columnTasks.map((task) => {
                  const draggable = canDragTask(task);
                  const isBusy = busyTaskId === task.id;

                  return (
                    <div
                      key={task.id}
                      draggable={draggable}
                      onDragStart={() => setDraggingTask(task)}
                      onDragEnd={() => {
                        setDraggingTask(null);
                        setDragOverStatus(null);
                      }}
                      onClick={() => onCardClick(task.id)}
                      className={`group cursor-pointer rounded-xl border border-gray-200/90 bg-white p-3 shadow-xs transition hover:border-amber-400/80 hover:shadow-sm dark:border-[#242934] dark:bg-[#13161C] dark:hover:border-amber-500/50 ${
                        isBusy ? 'opacity-60' : ''
                      }`}
                    >
                      {/* Top Row: ID + Priority + Drag Handle */}
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5">
                          <span className="rounded bg-gray-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-gray-600 dark:bg-[#1A1E26] dark:text-gray-300">
                            {task.taskNumber}
                          </span>
                          <TaskPriorityBadge priority={task.priority} />
                        </div>
                        {draggable && (
                          <GripVertical className="h-3.5 w-3.5 text-gray-300 opacity-0 transition group-hover:opacity-100 dark:text-gray-600" />
                        )}
                      </div>

                      {/* Title */}
                      <h4 className="mt-2 line-clamp-2 text-xs font-semibold leading-snug text-gray-900 group-hover:text-amber-600 dark:text-gray-100 dark:group-hover:text-amber-400">
                        {task.title}
                      </h4>

                      {/* Project + Weight Status */}
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-1 text-[11px] text-gray-500 dark:text-gray-400">
                        <span className="inline-flex min-w-0 items-center gap-1">
                          <FolderKanban className="h-3 w-3 shrink-0 text-gray-400" />
                          <span className="truncate">
                            {task.project
                              ? task.project.name
                              : 'General / Company Task'}
                          </span>
                        </span>
                        {task.taskWeight && (
                          <span
                            className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                              task.taskWeight.status === 'APPROVED'
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                                : task.taskWeight.status === 'REJECTED'
                                  ? 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
                                  : 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300'
                            }`}
                          >
                            {task.taskWeight.approvedXp ??
                              task.taskWeight.proposedXp}{' '}
                            XP · {task.taskWeight.status}
                          </span>
                        )}
                      </div>

                      {/* Footer: Deadline & Assigned By / Assignee */}
                      <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-gray-100 pt-2 text-[11px] dark:border-[#242934]">
                        <span
                          className={`inline-flex items-center gap-1 truncate ${
                            task.isOverdue
                              ? 'font-semibold text-rose-600 dark:text-rose-400'
                              : 'text-gray-500 dark:text-gray-400'
                          }`}
                        >
                          <Calendar className="h-3 w-3 shrink-0" />
                          {task.deadline
                            ? formatTaskDeadline(task.deadline)
                            : 'No due'}
                        </span>

                        {showAssigneeOnCard ? (
                          <div
                            className="flex min-w-0 items-center gap-1.5"
                            title={`Assigned to ${task.assignedTo.fullName}`}
                          >
                            <Avatar
                              name={task.assignedTo.fullName}
                              src={task.assignedTo.profilePicture}
                              size="sm"
                            />
                            <span className="max-w-[78px] truncate font-medium text-gray-700 dark:text-gray-200">
                              {task.assignedTo.fullName.split(' ')[0]}
                            </span>
                          </div>
                        ) : (
                          task.assignedBy && (
                            <span
                              className="max-w-[95px] truncate text-gray-500 dark:text-gray-400"
                              title={`Assigned by ${task.assignedBy.fullName}`}
                            >
                              By {task.assignedBy.fullName.split(' ')[0]}
                            </span>
                          )
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
