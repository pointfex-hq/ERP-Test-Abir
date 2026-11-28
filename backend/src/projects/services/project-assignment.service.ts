import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogsService } from '../../audit-logs/audit-logs.service';
import { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { UserStatus } from '../../common/enums/user-status.enum';
import { RequestContext } from '../../common/utils/request-context.util';
import {
  AssignableTeamDto,
  mapAssignableTeam,
} from '../dto/project-response.dto';
import {
  ProjectSnapshotService,
  SnapshotSourceTeam,
} from './project-snapshot.service';

@Injectable()
export class ProjectAssignmentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly snapshotService: ProjectSnapshotService,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  async getAvailableTeams(): Promise<AssignableTeamDto[]> {
    const teams = await this.prisma.team.findMany({
      where: { status: 'ACTIVE' },
      include: {
        pm: { include: { role: true } },
        members: {
          orderBy: { joinedAt: 'asc' },
          include: {
            user: { include: { role: true } },
          },
        },
        projects: {
          where: { status: 'ACTIVE' },
          select: { id: true, name: true, status: true },
          take: 1,
        },
      },
      orderBy: { name: 'asc' },
    });

    return teams.map((t) => mapAssignableTeam(t));
  }

  async validateTeamForAssignment(
    tx: Prisma.TransactionClient | PrismaService,
    teamId: number,
    excludeProjectId?: bigint,
  ): Promise<SnapshotSourceTeam> {
    const team = await tx.team.findUnique({
      where: { id: BigInt(teamId) },
      include: {
        pm: { include: { role: true } },
        members: {
          orderBy: { joinedAt: 'asc' },
          include: {
            user: { include: { role: true } },
          },
        },
      },
    });

    if (!team) {
      throw new NotFoundException(`Team #${teamId} was not found`);
    }

    if (team.status !== 'ACTIVE') {
      throw new BadRequestException(
        `Team "${team.name}" is ${team.status}. Dissolved teams cannot be assigned to projects`,
      );
    }

    const pmRoleNormalized = team.pm.role.name.trim().toLowerCase();
    const isEligiblePmRole = [
      'project manager',
      'ceo',
      'cto',
      'cfo',
      'chro',
      'cpo',
    ].includes(pmRoleNormalized);

    if (team.pm.status !== UserStatus.ACTIVE || !isEligiblePmRole) {
      throw new BadRequestException(
        `Team "${team.name}" does not have an active Project Manager`,
      );
    }

    const activeConflict = await tx.project.findFirst({
      where: {
        teamId: team.id,
        status: 'ACTIVE',
        ...(excludeProjectId ? { id: { not: excludeProjectId } } : {}),
      },
      select: { id: true, name: true, status: true },
    });

    if (activeConflict) {
      throw new ConflictException(
        `Team "${team.name}" is currently occupied by active project "${activeConflict.name}"`,
      );
    }

    return team;
  }

  async assignTeam(
    projectId: number,
    teamId: number,
    actor: AuthenticatedUser,
    ctx: RequestContext,
  ): Promise<void> {
    const project = await this.prisma.project.findUnique({
      where: { id: BigInt(projectId) },
      include: {
        teamSnapshot: true,
      },
    });

    if (!project) {
      throw new NotFoundException(`Project #${projectId} was not found`);
    }

    if (project.status === 'ARCHIVED') {
      throw new BadRequestException(
        'Archived projects are read-only. Restore the project before assigning or changing its team',
      );
    }

    const oldTeamId = project.teamId ? Number(project.teamId) : null;
    const oldTeamName = project.teamSnapshot?.teamName ?? null;

    const assignedTeam = await this.prisma.$transaction(async (tx) => {
      const team = await this.validateTeamForAssignment(
        tx,
        teamId,
        project.id,
      );

      await tx.project.update({
        where: { id: project.id },
        data: {
          teamId: team.id,
        },
      });

      await this.snapshotService.createOrReplaceSnapshotInTx(
        tx,
        project.id,
        team,
      );

      return team;
    });

    await this.auditLogsService.record({
      userId: actor.id,
      userName: actor.fullName,
      userEmail: actor.email,
      userRole: actor.roleName,
      module: 'PROJECTS',
      action: 'TEAM_ASSIGNED',
      entityType: 'PROJECT',
      entityId: String(project.id),
      description: `Assigned team "${assignedTeam.name}" (PM: ${assignedTeam.pm.fullName}, ${assignedTeam.members.length} member(s)) to project "${project.name}"`,
      oldValues: {
        teamId: oldTeamId,
        teamName: oldTeamName,
        status: project.status,
      },
      newValues: {
        teamId: Number(assignedTeam.id),
        teamName: assignedTeam.name,
        pmName: assignedTeam.pm.fullName,
        memberCount: assignedTeam.members.length,
        status: project.status,
      },
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });
  }
}
