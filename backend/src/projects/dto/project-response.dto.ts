import {
  Project,
  ProjectMilestone,
  ProjectResource,
  ProjectTeamMember,
  ProjectTeamSnapshot,
  Role,
  Team,
  User,
} from '@prisma/client';
import {
  ProjectMilestoneStatus,
  ProjectResourceType,
  ProjectStatus,
} from './project.constants';

export class ProjectTeamSnapshotMemberDto {
  id!: number;
  userId!: number | null;
  memberName!: string;
  memberEmail!: string;
  memberRole!: string;
  memberProfilePicture!: string | null;
  createdAt!: Date;

  static fromEntity(member: ProjectTeamMember): ProjectTeamSnapshotMemberDto {
    return {
      id: Number(member.id),
      userId: member.userId !== null ? Number(member.userId) : null,
      memberName: member.memberName,
      memberEmail: member.memberEmail,
      memberRole: member.memberRole,
      memberProfilePicture: member.memberProfilePicture ?? null,
      createdAt: member.createdAt,
    };
  }
}

export class ProjectTeamSnapshotDto {
  id!: number;
  teamId!: number | null;
  teamName!: string;
  pmId!: number | null;
  pmName!: string;
  pmEmail!: string | null;
  pmProfilePicture!: string | null;
  teamCurrentStatus?: string | null;
  createdAt!: Date;
  members!: ProjectTeamSnapshotMemberDto[];

  static fromEntities(
    snapshot: ProjectTeamSnapshot & { team?: Pick<Team, 'status'> | null },
    members: ProjectTeamMember[] = [],
  ): ProjectTeamSnapshotDto {
    return {
      id: Number(snapshot.id),
      teamId: snapshot.teamId !== null ? Number(snapshot.teamId) : null,
      teamName: snapshot.teamName,
      pmId: snapshot.pmId !== null ? Number(snapshot.pmId) : null,
      pmName: snapshot.pmName,
      pmEmail: snapshot.pmEmail ?? null,
      pmProfilePicture: snapshot.pmProfilePicture ?? null,
      teamCurrentStatus: snapshot.team?.status ?? null,
      createdAt: snapshot.createdAt,
      members: members.map((m) => ProjectTeamSnapshotMemberDto.fromEntity(m)),
    };
  }
}

export class ProjectResourceDto {
  id!: number;
  projectId!: number;
  resourceType!: ProjectResourceType;
  displayName!: string;
  url!: string;
  description!: string | null;
  createdBy!: { id: number; fullName: string } | null;
  createdAt!: Date;
  updatedAt!: Date;

  static fromEntity(
    resource: ProjectResource & {
      createdBy?: Pick<User, 'id' | 'fullName'> | null;
    },
  ): ProjectResourceDto {
    return {
      id: Number(resource.id),
      projectId: Number(resource.projectId),
      resourceType: resource.resourceType as ProjectResourceType,
      displayName: resource.displayName,
      url: resource.url,
      description: resource.description ?? null,
      createdBy: resource.createdBy
        ? {
            id: Number(resource.createdBy.id),
            fullName: resource.createdBy.fullName,
          }
        : null,
      createdAt: resource.createdAt,
      updatedAt: resource.updatedAt,
    };
  }
}

export class ProjectMilestoneDto {
  id!: number;
  projectId!: number;
  title!: string;
  description!: string | null;
  dueDate!: Date;
  status!: ProjectMilestoneStatus;
  completedAt!: Date | null;
  isOverdue!: boolean;
  createdBy!: { id: number; fullName: string } | null;
  createdAt!: Date;
  updatedAt!: Date;

  static fromEntity(
    ms: ProjectMilestone & {
      createdBy?: Pick<User, 'id' | 'fullName'> | null;
    },
  ): ProjectMilestoneDto {
    const isOverdue =
      ms.status !== 'COMPLETED' && ms.dueDate.getTime() < Date.now();
    return {
      id: Number(ms.id),
      projectId: Number(ms.projectId),
      title: ms.title,
      description: ms.description ?? null,
      dueDate: ms.dueDate,
      status: ms.status as ProjectMilestoneStatus,
      completedAt: ms.completedAt ?? null,
      isOverdue,
      createdBy: ms.createdBy
        ? {
            id: Number(ms.createdBy.id),
            fullName: ms.createdBy.fullName,
          }
        : null,
      createdAt: ms.createdAt,
      updatedAt: ms.updatedAt,
    };
  }
}

type ProjectSummaryEntity = Project & {
  createdBy?: Pick<User, 'id' | 'fullName'> | null;
  team?:
    | (Pick<Team, 'id' | 'name' | 'status' | 'pmId'> & {
        pm: Pick<User, 'id' | 'fullName' | 'email' | 'profilePicture'>;
        members?: Array<{ userId: bigint }>;
      })
    | null;
  teamSnapshot?:
    | (ProjectTeamSnapshot & { team?: Pick<Team, 'status'> | null })
    | null;
  snapshotMembers?: Array<{ userId: bigint | null }>;
  _count?: {
    resources: number;
    milestones: number;
    snapshotMembers: number;
  };
};

export function isProjectOverdue(project: {
  status: string;
  deadline: Date | null;
}): boolean {
  if (!project.deadline) return false;
  if (project.status !== 'ACTIVE') {
    return false;
  }
  return project.deadline.getTime() < Date.now();
}

export class ProjectSummaryDto {
  id!: number;
  name!: string;
  slug!: string;
  description!: string | null;
  status!: ProjectStatus;
  teamId!: number | null;
  teamName!: string | null;
  pmName!: string | null;
  pmEmail!: string | null;
  pmProfilePicture!: string | null;
  myRole?: 'PM' | 'MEMBER' | null;
  startDate!: Date | null;
  deadline!: Date | null;
  archivedAt!: Date | null;
  isOverdue!: boolean;
  hasSnapshot!: boolean;
  resourceCount!: number;
  milestoneCount!: number;
  createdBy!: { id: number; fullName: string } | null;
  createdAt!: Date;
  updatedAt!: Date;

  static fromEntity(
    project: ProjectSummaryEntity,
    currentUserId?: number,
  ): ProjectSummaryDto {
    const teamName =
      project.teamSnapshot?.teamName ?? project.team?.name ?? null;
    const pmName =
      project.teamSnapshot?.pmName ?? project.team?.pm.fullName ?? null;
    const pmEmail =
      project.teamSnapshot?.pmEmail ?? project.team?.pm.email ?? null;
    const pmProfilePicture =
      project.teamSnapshot?.pmProfilePicture ??
      project.team?.pm.profilePicture ??
      null;

    let myRole: 'PM' | 'MEMBER' | null | undefined;
    if (currentUserId !== undefined) {
      const uid = BigInt(currentUserId);
      if (
        project.team?.pmId === uid ||
        project.teamSnapshot?.pmId === uid
      ) {
        myRole = 'PM';
      } else if (
        project.team?.members?.some((m) => m.userId === uid) ||
        project.snapshotMembers?.some((m) => m.userId === uid)
      ) {
        myRole = 'MEMBER';
      } else {
        myRole = null;
      }
    }

    return {
      id: Number(project.id),
      name: project.name,
      slug: project.slug,
      description: project.description ?? null,
      status: project.status as ProjectStatus,
      teamId: project.teamId !== null ? Number(project.teamId) : null,
      teamName,
      pmName,
      pmEmail,
      pmProfilePicture,
      ...(myRole !== undefined ? { myRole } : {}),
      startDate: project.startDate ?? null,
      deadline: project.deadline ?? null,
      archivedAt: project.archivedAt ?? null,
      isOverdue: isProjectOverdue(project),
      hasSnapshot: Boolean(project.teamSnapshot),
      resourceCount: project._count?.resources ?? 0,
      milestoneCount: project._count?.milestones ?? 0,
      createdBy: project.createdBy
        ? {
            id: Number(project.createdBy.id),
            fullName: project.createdBy.fullName,
          }
        : null,
      createdAt: project.createdAt,
      updatedAt: project.updatedAt,
    };
  }
}

export class ProjectDetailDto extends ProjectSummaryDto {
  teamSnapshot!: ProjectTeamSnapshotDto | null;
  resources!: ProjectResourceDto[];
  milestones!: ProjectMilestoneDto[];

  static fromDetailEntity(
    project: Omit<ProjectSummaryEntity, 'snapshotMembers'> & {
      snapshotMembers: ProjectTeamMember[];
      resources: Array<
        ProjectResource & {
          createdBy?: Pick<User, 'id' | 'fullName'> | null;
        }
      >;
      milestones: Array<
        ProjectMilestone & {
          createdBy?: Pick<User, 'id' | 'fullName'> | null;
        }
      >;
    },
  ): ProjectDetailDto {
    return {
      ...ProjectSummaryDto.fromEntity(project),
      teamSnapshot: project.teamSnapshot
        ? ProjectTeamSnapshotDto.fromEntities(
            project.teamSnapshot,
            project.snapshotMembers,
          )
        : null,
      resources: project.resources.map((r) => ProjectResourceDto.fromEntity(r)),
      milestones: project.milestones.map((m) =>
        ProjectMilestoneDto.fromEntity(m),
      ),
    };
  }
}

export interface ProjectOverviewStatsDto {
  totalProjects: number;
  activeProjects: number;
  archivedProjects: number;
  overdueProjects: number;
  myProjectsCount?: number;
}

export interface PaginatedProjectsResponseDto {
  data: ProjectSummaryDto[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
  stats: ProjectOverviewStatsDto;
}

export interface AssignableTeamDto {
  id: number;
  name: string;
  description: string | null;
  status: string;
  pm: {
    id: number;
    fullName: string;
    email: string;
    profilePicture: string | null;
    role: string;
  };
  members: Array<{
    id: number;
    fullName: string;
    email: string;
    profilePicture: string | null;
    role: string;
  }>;
  isOccupied: boolean;
  currentProject: {
    id: number;
    name: string;
    status: ProjectStatus;
  } | null;
}

export function mapAssignableTeam(
  team: Team & {
    pm: User & { role: Role };
    members: Array<{ user: User & { role: Role } }>;
    projects: Array<Pick<Project, 'id' | 'name' | 'status'>>;
  },
): AssignableTeamDto {
  const activeProject = team.projects[0] ?? null;
  return {
    id: Number(team.id),
    name: team.name,
    description: team.description ?? null,
    status: team.status,
    pm: {
      id: Number(team.pm.id),
      fullName: team.pm.fullName,
      email: team.pm.email,
      profilePicture: team.pm.profilePicture ?? null,
      role: team.pm.role.name,
    },
    members: team.members.map((m) => ({
      id: Number(m.user.id),
      fullName: m.user.fullName,
      email: m.user.email,
      profilePicture: m.user.profilePicture ?? null,
      role: m.user.role.name,
    })),
    isOccupied: Boolean(activeProject),
    currentProject: activeProject
      ? {
          id: Number(activeProject.id),
          name: activeProject.name,
          status: activeProject.status as ProjectStatus,
        }
      : null,
  };
}
