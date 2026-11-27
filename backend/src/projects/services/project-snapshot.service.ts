import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ProjectTeamSnapshotDto } from '../dto/project-response.dto';

export interface SnapshotSourceTeam {
  id: bigint;
  name: string;
  pm: {
    id: bigint;
    fullName: string;
    email: string;
    profilePicture: string | null;
  };
  members: Array<{
    user: {
      id: bigint;
      fullName: string;
      email: string;
      profilePicture: string | null;
      role: {
        name: string;
      };
    };
  }>;
}

@Injectable()
export class ProjectSnapshotService {
  constructor(private readonly prisma: PrismaService) {}

  async createOrReplaceSnapshotInTx(
    tx: Prisma.TransactionClient,
    projectId: bigint,
    team: SnapshotSourceTeam,
  ): Promise<void> {
    await tx.projectTeamMember.deleteMany({
      where: { projectId },
    });

    await tx.projectTeamSnapshot.upsert({
      where: { projectId },
      update: {
        teamId: team.id,
        teamName: team.name,
        pmId: team.pm.id,
        pmName: team.pm.fullName,
        pmEmail: team.pm.email,
        pmProfilePicture: team.pm.profilePicture,
      },
      create: {
        projectId,
        teamId: team.id,
        teamName: team.name,
        pmId: team.pm.id,
        pmName: team.pm.fullName,
        pmEmail: team.pm.email,
        pmProfilePicture: team.pm.profilePicture,
      },
    });

    if (team.members.length > 0) {
      await tx.projectTeamMember.createMany({
        data: team.members.map((m) => ({
          projectId,
          userId: m.user.id,
          memberName: m.user.fullName,
          memberEmail: m.user.email,
          memberRole: m.user.role.name,
          memberProfilePicture: m.user.profilePicture,
        })),
      });
    }
  }

  async getProjectTeamSnapshot(
    projectId: number,
  ): Promise<ProjectTeamSnapshotDto | null> {
    const project = await this.prisma.project.findUnique({
      where: { id: BigInt(projectId) },
      include: {
        teamSnapshot: {
          include: {
            team: {
              select: { status: true },
            },
          },
        },
        snapshotMembers: {
          orderBy: { id: 'asc' },
        },
      },
    });

    if (!project) {
      throw new NotFoundException(`Project #${projectId} was not found`);
    }

    if (!project.teamSnapshot) {
      return null;
    }

    return ProjectTeamSnapshotDto.fromEntities(
      project.teamSnapshot,
      project.snapshotMembers,
    );
  }
}
