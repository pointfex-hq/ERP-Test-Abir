import { Role, Team, TeamMember, User } from '@prisma/client';
import { UserStatus } from '../../common/enums/user-status.enum';
import { TeamStatus } from './query-teams.dto';

export class TeamUserSummaryDto {
  id!: number;
  fullName!: string;
  email!: string;
  profilePicture!: string | null;
  status!: UserStatus;
  role!: {
    id: number;
    name: string;
  };

  static fromEntity(user: User & { role: Role }): TeamUserSummaryDto {
    return {
      id: Number(user.id),
      fullName: user.fullName,
      email: user.email,
      profilePicture: user.profilePicture ?? null,
      status: user.status as UserStatus,
      role: {
        id: Number(user.role.id),
        name: user.role.name,
      },
    };
  }
}

export class TeamActorSummaryDto {
  id!: number;
  fullName!: string;
}

export class TeamProjectPlaceholderDto {
  id!: number;
  name!: string;
  status!: string;
}

export class TeamMemberItemDto {
  id!: number;
  userId!: number;
  joinedAt!: Date;
  addedBy!: TeamActorSummaryDto | null;
  user!: TeamUserSummaryDto;

  static fromEntity(
    member: TeamMember & {
      user: User & { role: Role };
      addedBy?: Pick<User, 'id' | 'fullName'> | null;
    },
  ): TeamMemberItemDto {
    return {
      id: Number(member.id),
      userId: Number(member.userId),
      joinedAt: member.joinedAt,
      addedBy: member.addedBy
        ? {
            id: Number(member.addedBy.id),
            fullName: member.addedBy.fullName,
          }
        : null,
      user: TeamUserSummaryDto.fromEntity(member.user),
    };
  }
}

export class TeamStatsDto {
  totalTeams!: number;
  activeTeams!: number;
  dissolvedTeams!: number;
  totalMemberships!: number;
  myTeamsCount?: number;
}

type TeamWithSummaryRelations = Team & {
  pm: User & { role: Role };
  createdBy?: Pick<User, 'id' | 'fullName'> | null;
  _count?: { members: number };
  members?: Array<{ userId: bigint }>;
  projects?: Array<{ id: bigint; name: string; status: string }>;
};

export class TeamResponseDto {
  id!: number;
  name!: string;
  description!: string | null;
  status!: TeamStatus;
  pmId!: number;
  pm!: TeamUserSummaryDto;
  memberCount!: number;
  myRole?: 'PM' | 'MEMBER' | null;
  currentProject!: TeamProjectPlaceholderDto | null;
  createdBy!: TeamActorSummaryDto | null;
  dissolvedAt!: Date | null;
  createdAt!: Date;
  updatedAt!: Date;

  static fromEntity(
    team: TeamWithSummaryRelations,
    currentUserId?: number,
  ): TeamResponseDto {
    let myRole: 'PM' | 'MEMBER' | null | undefined;
    if (currentUserId !== undefined) {
      if (Number(team.pmId) === currentUserId) {
        myRole = 'PM';
      } else if (
        team.members?.some((m) => Number(m.userId) === currentUserId)
      ) {
        myRole = 'MEMBER';
      } else {
        myRole = null;
      }
    }

    const activeProj = team.projects?.[0] ?? null;

    return {
      id: Number(team.id),
      name: team.name,
      description: team.description ?? null,
      status: team.status as TeamStatus,
      pmId: Number(team.pmId),
      pm: TeamUserSummaryDto.fromEntity(team.pm),
      memberCount: team._count?.members ?? team.members?.length ?? 0,
      ...(myRole !== undefined ? { myRole } : {}),
      currentProject: activeProj
        ? {
            id: Number(activeProj.id),
            name: activeProj.name,
            status: activeProj.status,
          }
        : null,
      createdBy: team.createdBy
        ? {
            id: Number(team.createdBy.id),
            fullName: team.createdBy.fullName,
          }
        : null,
      dissolvedAt: team.dissolvedAt ?? null,
      createdAt: team.createdAt,
      updatedAt: team.updatedAt,
    };
  }
}

export class TeamDetailResponseDto extends TeamResponseDto {
  members!: TeamMemberItemDto[];

  static fromDetailEntity(
    team: Omit<TeamWithSummaryRelations, 'members'> & {
      members: Array<
        TeamMember & {
          user: User & { role: Role };
          addedBy?: Pick<User, 'id' | 'fullName'> | null;
        }
      >;
    },
  ): TeamDetailResponseDto {
    return {
      ...TeamResponseDto.fromEntity(team),
      members: team.members.map((member) => TeamMemberItemDto.fromEntity(member)),
    };
  }
}

export interface PaginatedTeamsResponseDto {
  data: TeamResponseDto[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
  stats: TeamStatsDto;
}
