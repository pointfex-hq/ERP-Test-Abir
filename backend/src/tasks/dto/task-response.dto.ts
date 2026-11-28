import {
  Project,
  Role,
  Task,
  TaskAssignment,
  TaskAttachment,
  TaskComment,
  User,
} from '@prisma/client';
import { TaskAttachmentType, TaskPriority, TaskStatus } from './task.constants';

export class TaskUserRefDto {
  id!: number;
  fullName!: string;
  email!: string;
  profilePicture!: string | null;
  roleName!: string;

  static fromEntity(
    user: Pick<User, 'id' | 'fullName' | 'email' | 'profilePicture'> & {
      role?: Pick<Role, 'name'> | null;
    },
  ): TaskUserRefDto {
    return {
      id: Number(user.id),
      fullName: user.fullName,
      email: user.email,
      profilePicture: user.profilePicture ?? null,
      roleName: user.role?.name ?? '',
    };
  }
}

export class TaskProjectRefDto {
  id!: number;
  name!: string;
  status!: string;
  teamId!: number | null;
  teamName!: string | null;
  pmId!: number | null;
  pmName!: string | null;

  static fromEntity(
    project: Pick<Project, 'id' | 'name' | 'status' | 'teamId'> & {
      team?: {
        id: bigint;
        name: string;
        pmId: bigint;
        pm: Pick<User, 'fullName'>;
      } | null;
      teamSnapshot?: {
        teamName: string;
        pmId: bigint | null;
        pmName: string;
      } | null;
    },
  ): TaskProjectRefDto {
    return {
      id: Number(project.id),
      name: project.name,
      status: project.status,
      teamId: project.teamId !== null ? Number(project.teamId) : null,
      teamName:
        project.team?.name ?? project.teamSnapshot?.teamName ?? null,
      pmId:
        project.team?.pmId !== undefined
          ? Number(project.team.pmId)
          : project.teamSnapshot?.pmId !== null &&
              project.teamSnapshot?.pmId !== undefined
            ? Number(project.teamSnapshot.pmId)
            : null,
      pmName:
        project.team?.pm.fullName ?? project.teamSnapshot?.pmName ?? null,
    };
  }
}

export class TaskAssignmentDto {
  id!: number;
  taskId!: number;
  assignedBy!: TaskUserRefDto;
  assignedTo!: TaskUserRefDto;
  assignmentNote!: string | null;
  assignedAt!: Date;
  isCurrent!: boolean;

  static fromEntity(
    a: TaskAssignment & {
      assignedBy: Pick<User, 'id' | 'fullName' | 'email' | 'profilePicture'> & {
        role?: Pick<Role, 'name'> | null;
      };
      assignedTo: Pick<User, 'id' | 'fullName' | 'email' | 'profilePicture'> & {
        role?: Pick<Role, 'name'> | null;
      };
    },
  ): TaskAssignmentDto {
    return {
      id: Number(a.id),
      taskId: Number(a.taskId),
      assignedBy: TaskUserRefDto.fromEntity(a.assignedBy),
      assignedTo: TaskUserRefDto.fromEntity(a.assignedTo),
      assignmentNote: a.assignmentNote ?? null,
      assignedAt: a.assignedAt,
      isCurrent: a.isCurrent,
    };
  }
}

export class TaskCommentDto {
  id!: number;
  taskId!: number;
  author!: TaskUserRefDto;
  content!: string;
  createdAt!: Date;
  updatedAt!: Date;

  static fromEntity(
    c: TaskComment & {
      user: Pick<User, 'id' | 'fullName' | 'email' | 'profilePicture'> & {
        role?: Pick<Role, 'name'> | null;
      };
    },
  ): TaskCommentDto {
    return {
      id: Number(c.id),
      taskId: Number(c.taskId),
      author: TaskUserRefDto.fromEntity(c.user),
      content: c.content,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
    };
  }
}

export class TaskAttachmentDto {
  id!: number;
  taskId!: number;
  uploadedBy!: TaskUserRefDto;
  fileName!: string;
  fileUrl!: string;
  fileType!: TaskAttachmentType;
  fileSize!: number | null;
  createdAt!: Date;

  static fromEntity(
    att: TaskAttachment & {
      uploadedBy: Pick<User, 'id' | 'fullName' | 'email' | 'profilePicture'> & {
        role?: Pick<Role, 'name'> | null;
      };
    },
  ): TaskAttachmentDto {
    return {
      id: Number(att.id),
      taskId: Number(att.taskId),
      uploadedBy: TaskUserRefDto.fromEntity(att.uploadedBy),
      fileName: att.fileName,
      fileUrl: att.fileUrl,
      fileType: att.fileType as TaskAttachmentType,
      fileSize: att.fileSize ?? null,
      createdAt: att.createdAt,
    };
  }
}

export interface TaskCapabilitiesDto {
  canEdit: boolean;
  canReassign: boolean;
  canChangeStatus: boolean;
  canSubmitReview: boolean;
  canReview: boolean;
  canDelete: boolean;
  canCancel: boolean;
  canComment: boolean;
  canAttach: boolean;
}

export type TaskSummaryEntity = Task & {
  project:
    | (Pick<Project, 'id' | 'name' | 'status' | 'teamId'> & {
        team?: {
          id: bigint;
          name: string;
          pmId: bigint;
          pm: Pick<User, 'fullName'>;
        } | null;
        teamSnapshot?: {
          teamName: string;
          pmId: bigint | null;
          pmName: string;
        } | null;
      })
    | null;
  assignedTo: Pick<User, 'id' | 'fullName' | 'email' | 'profilePicture'> & {
    role?: Pick<Role, 'name'> | null;
  };
  assignments: Array<
    TaskAssignment & {
      assignedBy: Pick<User, 'id' | 'fullName' | 'email' | 'profilePicture'> & {
        role?: Pick<Role, 'name'> | null;
      };
    }
  >;
  _count?: {
    comments: number;
    attachments: number;
    assignments: number;
  };
  taskWeight?: {
    id: bigint;
    category: string;
    proposedWeight: number;
    approvedWeight: number | null;
    status: string;
    reviewNote: string | null;
  } | null;
  satisfactionSummary?: {
    pmScore: number | null;
    officialScore: number | null;
    status: string;
  } | null;
};

export function isTaskOverdue(
  status: string,
  deadline: Date | null,
): boolean {
  if (!deadline) return false;
  if (status === 'COMPLETED' || status === 'CANCELLED') return false;
  return deadline.getTime() < Date.now();
}

export class TaskSummaryDto {
  id!: number;
  taskNumber!: string;
  title!: string;
  description!: string | null;
  projectId!: number | null;
  project!: TaskProjectRefDto | null;
  assignedToId!: number;
  assignedTo!: TaskUserRefDto;
  assignedBy!: TaskUserRefDto | null;
  priority!: TaskPriority;
  status!: TaskStatus;
  deadline!: Date | null;
  completedAt!: Date | null;
  cancelledAt!: Date | null;
  isOverdue!: boolean;
  commentCount!: number;
  attachmentCount!: number;
  assignmentCount!: number;
  createdAt!: Date;
  updatedAt!: Date;
  capabilities?: TaskCapabilitiesDto;
  taskWeight?: {
    id: number;
    category: string;
    proposedWeight: number;
    proposedXp: number;
    approvedWeight: number | null;
    approvedXp: number | null;
    status: string;
    reviewNote: string | null;
  } | null;
  satisfaction?: {
    pmScore: number | null;
    officialScore: number | null;
    status: string;
  } | null;

  static fromEntity(
    task: TaskSummaryEntity,
    capabilities?: TaskCapabilitiesDto,
  ): TaskSummaryDto {
    const currentAssignment =
      task.assignments.find((a) => a.isCurrent) ?? task.assignments[0] ?? null;

    return {
      id: Number(task.id),
      taskNumber: task.taskNumber,
      title: task.title,
      description: task.description ?? null,
      projectId: task.projectId !== null ? Number(task.projectId) : null,
      project: task.project ? TaskProjectRefDto.fromEntity(task.project) : null,
      assignedToId: Number(task.assignedToId),
      assignedTo: TaskUserRefDto.fromEntity(task.assignedTo),
      assignedBy: currentAssignment
        ? TaskUserRefDto.fromEntity(currentAssignment.assignedBy)
        : null,
      priority: task.priority as TaskPriority,
      status: task.status as TaskStatus,
      deadline: task.deadline ?? null,
      completedAt: task.completedAt ?? null,
      cancelledAt: task.cancelledAt ?? null,
      isOverdue: isTaskOverdue(task.status, task.deadline),
      commentCount: task._count?.comments ?? 0,
      attachmentCount: task._count?.attachments ?? 0,
      assignmentCount: task._count?.assignments ?? task.assignments.length,
      createdAt: task.createdAt,
      updatedAt: task.updatedAt,
      taskWeight: task.taskWeight
        ? {
            id: Number(task.taskWeight.id),
            category: task.taskWeight.category,
            proposedWeight: task.taskWeight.proposedWeight,
            proposedXp: Math.round(task.taskWeight.proposedWeight * 10),
            approvedWeight: task.taskWeight.approvedWeight,
            approvedXp:
              task.taskWeight.approvedWeight !== null
                ? Math.round(task.taskWeight.approvedWeight * 10)
                : null,
            status: task.taskWeight.status,
            reviewNote: task.taskWeight.reviewNote ?? null,
          }
        : null,
      satisfaction: task.satisfactionSummary
        ? {
            pmScore: task.satisfactionSummary.pmScore,
            officialScore: task.satisfactionSummary.officialScore,
            status: task.satisfactionSummary.status,
          }
        : null,
      ...(capabilities ? { capabilities } : {}),
    };
  }
}

export class TaskDetailDto extends TaskSummaryDto {
  assignments!: TaskAssignmentDto[];
  comments!: TaskCommentDto[];
  attachments!: TaskAttachmentDto[];
  declare capabilities: TaskCapabilitiesDto;
}

export class TaskOverviewStatsDto {
  totalTasks!: number;
  todoTasks!: number;
  inProgressTasks!: number;
  inReviewTasks!: number;
  completedTasks!: number;
  blockedTasks!: number;
  cancelledTasks!: number;
  overdueTasks!: number;
}

export class PaginatedTasksResponseDto {
  data!: TaskSummaryDto[];
  meta!: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
  stats!: TaskOverviewStatsDto;
}

export class TasksByAssigneeSummaryDto {
  user!: TaskUserRefDto;
  totalTasks!: number;
  todoTasks!: number;
  inProgressTasks!: number;
  inReviewTasks!: number;
  completedTasks!: number;
  overdueTasks!: number;
}

export class TasksByProjectSummaryDto {
  id!: number;
  name!: string;
  teamName!: string | null;
  totalTasks!: number;
  activeTasks!: number;
  inReviewTasks!: number;
  completedTasks!: number;
}

export class TaskManagementOverviewDto {
  scope!: 'COMPANY' | 'PROJECT_MANAGER' | 'DELEGATED';
  stats!: TaskOverviewStatsDto;
  tasksByAssignee!: TasksByAssigneeSummaryDto[];
  projectsSummary!: TasksByProjectSummaryDto[];
  recentAssignments!: Array<{
    id: number;
    taskId: number;
    taskNumber: string;
    taskTitle: string;
    projectName: string | null;
    assignedBy: TaskUserRefDto;
    assignedTo: TaskUserRefDto;
    assignedAt: Date;
  }>;
}

export class EligibleProjectDto {
  id!: number;
  name!: string;
  status!: string;
  teamId!: number | null;
  teamName!: string | null;
  pmId!: number | null;
  pmName!: string | null;
}

export class TaskDelegationGrantDto {
  id!: number;
  userId!: number;
  user!: TaskUserRefDto;
  projectId!: number;
  projectName!: string;
  permissionSlug!: string;
  permissionName!: string;
  grantedBy!: TaskUserRefDto | null;
  grantedAt!: Date;
  expiresAt!: Date | null;
  reason!: string;
  isExpired!: boolean;
}
