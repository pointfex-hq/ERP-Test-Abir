import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Role, User } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { AuthorizationService } from '../authorization/authorization.service';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import { PERMISSIONS } from '../common/enums/permission.enum';
import { UserStatus } from '../common/enums/user-status.enum';
import { RequestContext } from '../common/utils/request-context.util';
import { CreateTeamDto } from './dto/create-team.dto';
import { UpdateTeamDto } from './dto/update-team.dto';
import { QueryTeamsDto, TeamStatus } from './dto/query-teams.dto';
import { AddTeamMembersDto } from './dto/add-team-members.dto';
import { ChangeTeamPmDto } from './dto/change-team-pm.dto';
import {
  PaginatedTeamsResponseDto,
  TeamDetailResponseDto,
  TeamResponseDto,
  TeamStatsDto,
  TeamUserSummaryDto,
} from './dto/team-response.dto';

const PM_ELIGIBLE_ROLE_NAMES = new Set([
  'project manager',
  'ceo',
  'cto',
  'cfo',
  'chro',
  'cpo',
]);
const PM_ELIGIBLE_ROLE_LABELS = [
  'Project Manager',
  'CEO',
  'CTO',
  'CFO',
  'CHRO',
  'CPO',
];

const TEAM_SUMMARY_INCLUDE = {
  pm: {
    include: {
      role: true,
    },
  },
  createdBy: {
    select: {
      id: true,
      fullName: true,
    },
  },
  _count: {
    select: {
      members: true,
    },
  },
  projects: {
    where: {
      status: 'ACTIVE',
    },
    select: {
      id: true,
      name: true,
      status: true,
    },
    take: 1,
  },
} satisfies Prisma.TeamInclude;

const TEAM_DETAIL_INCLUDE = {
  pm: {
    include: {
      role: true,
    },
  },
  createdBy: {
    select: {
      id: true,
      fullName: true,
    },
  },
  projects: {
    where: {
      status: 'ACTIVE',
    },
    select: {
      id: true,
      name: true,
      status: true,
    },
    take: 1,
  },
  members: {
    orderBy: {
      joinedAt: 'asc' as const,
    },
    include: {
      user: {
        include: {
          role: true,
        },
      },
      addedBy: {
        select: {
          id: true,
          fullName: true,
        },
      },
    },
  },
} satisfies Prisma.TeamInclude;

@Injectable()
export class TeamsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogsService: AuditLogsService,
    private readonly authorizationService: AuthorizationService,
  ) {}

  /**
   * Returns true when a team currently has an active assigned project.
   * A team cannot be dissolved while an active project exists.
   */
  async hasActiveProject(teamId: bigint): Promise<boolean> {
    const activeCount = await this.prisma.project.count({
      where: {
        teamId,
        status: 'ACTIVE',
      },
    });
    return activeCount > 0;
  }

  /**
   * Returns true when a team is referenced by any active or historical project.
   */
  async hasProjectReferences(teamId: bigint): Promise<boolean> {
    const [projectCount, snapshotCount] = await Promise.all([
      this.prisma.project.count({ where: { teamId } }),
      this.prisma.projectTeamSnapshot.count({ where: { teamId } }),
    ]);
    return projectCount > 0 || snapshotCount > 0;
  }

  private async validateProjectManager(
    pmId: number,
  ): Promise<User & { role: Role }> {
    const pm = await this.prisma.user.findUnique({
      where: { id: BigInt(pmId) },
      include: { role: true },
    });

    if (!pm) {
      throw new NotFoundException(
        `Project Manager account #${pmId} was not found`,
      );
    }

    if (pm.status !== UserStatus.ACTIVE) {
      throw new BadRequestException(
        `User "${pm.fullName}" must have ACTIVE status to be assigned as Project Manager`,
      );
    }

    if (!PM_ELIGIBLE_ROLE_NAMES.has(pm.role.name.trim().toLowerCase())) {
      throw new BadRequestException(
        `User "${pm.fullName}" has role "${pm.role.name}". Only users with Project Manager or C-level executive roles can lead a team`,
      );
    }

    return pm;
  }

  private async validateAssignableMembers(
    userIds: number[],
  ): Promise<Array<User & { role: Role }>> {
    if (userIds.length === 0) {
      return [];
    }

    const uniqueIds = Array.from(new Set(userIds));
    const users = await this.prisma.user.findMany({
      where: { id: { in: uniqueIds.map((id) => BigInt(id)) } },
      include: { role: true },
    });

    const userMap = new Map(users.map((u) => [Number(u.id), u]));
    const missingIds = uniqueIds.filter((id) => !userMap.has(id));
    if (missingIds.length > 0) {
      throw new BadRequestException(
        `Selected member account(s) not found: ${missingIds.join(', ')}`,
      );
    }

    const inactiveUsers = users.filter((u) => u.status !== UserStatus.ACTIVE);
    if (inactiveUsers.length > 0) {
      const names = inactiveUsers.map((u) => u.fullName).join(', ');
      throw new BadRequestException(
        `Inactive or suspended employees cannot be assigned to a team: ${names}`,
      );
    }

    return uniqueIds.map((id) => userMap.get(id)!);
  }

  private async ensureUniqueTeamName(
    name: string,
    excludeTeamId?: bigint,
  ): Promise<void> {
    const existing = await this.prisma.team.findFirst({
      where: {
        name: { equals: name, mode: 'insensitive' },
        ...(excludeTeamId ? { id: { not: excludeTeamId } } : {}),
      },
      select: { id: true, name: true },
    });

    if (existing) {
      throw new ConflictException(`A team named "${name}" already exists`);
    }
  }

  async getSummary(actorId?: number): Promise<TeamStatsDto> {
    const [
      totalTeams,
      activeTeams,
      dissolvedTeams,
      totalMemberships,
      myTeamsCount,
    ] = await Promise.all([
      this.prisma.team.count(),
      this.prisma.team.count({ where: { status: 'ACTIVE' } }),
      this.prisma.team.count({ where: { status: 'DISSOLVED' } }),
      this.prisma.teamMember.count(),
      actorId
        ? this.prisma.team.count({
            where: {
              OR: [
                { pmId: BigInt(actorId) },
                { members: { some: { userId: BigInt(actorId) } } },
              ],
            },
          })
        : Promise.resolve(0),
    ]);

    return {
      totalTeams,
      activeTeams,
      dissolvedTeams,
      totalMemberships,
      ...(actorId !== undefined ? { myTeamsCount } : {}),
    };
  }

  async findAll(
    query: QueryTeamsDto,
    actor?: AuthenticatedUser,
  ): Promise<PaginatedTeamsResponseDto> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const skip = (page - 1) * limit;

    const where: Prisma.TeamWhereInput = {};
    const andFilters: Prisma.TeamWhereInput[] = [];

    if (query.status) {
      where.status = query.status;
    }

    if (query.pmId) {
      where.pmId = BigInt(query.pmId);
    }

    if (query.mine && actor) {
      andFilters.push({
        OR: [
          { pmId: BigInt(actor.id) },
          { members: { some: { userId: BigInt(actor.id) } } },
        ],
      });
    }

    if (query.search) {
      andFilters.push({
        OR: [
          { name: { contains: query.search, mode: 'insensitive' } },
          { description: { contains: query.search, mode: 'insensitive' } },
          {
            pm: {
              fullName: { contains: query.search, mode: 'insensitive' },
            },
          },
        ],
      });
    }

    if (andFilters.length > 0) {
      where.AND = andFilters;
    }

    const [teams, total, stats] = await Promise.all([
      this.prisma.team.findMany({
        where,
        include: {
          ...TEAM_SUMMARY_INCLUDE,
          ...(actor
            ? {
                members: {
                  where: { userId: BigInt(actor.id) },
                  select: { userId: true },
                },
              }
            : {}),
        },
        orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
        skip,
        take: limit,
      }),
      this.prisma.team.count({ where }),
      this.getSummary(actor?.id),
    ]);

    return {
      data: teams.map((team) => TeamResponseDto.fromEntity(team, actor?.id)),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
      stats,
    };
  }

  async getMyTeams(actor: AuthenticatedUser): Promise<TeamResponseDto[]> {
    const teams = await this.prisma.team.findMany({
      where: {
        OR: [
          { pmId: BigInt(actor.id) },
          { members: { some: { userId: BigInt(actor.id) } } },
        ],
      },
      include: {
        ...TEAM_SUMMARY_INCLUDE,
        members: {
          where: { userId: BigInt(actor.id) },
          select: { userId: true },
        },
      },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    });

    return teams.map((team) => TeamResponseDto.fromEntity(team, actor.id));
  }

  async getAssignablePms(search?: string): Promise<TeamUserSummaryDto[]> {
    const roleOrClauses: Prisma.UserWhereInput[] = PM_ELIGIBLE_ROLE_LABELS.map(
      (roleName) => ({
        role: {
          name: {
            equals: roleName,
            mode: 'insensitive',
          },
        },
      }),
    );

    const where: Prisma.UserWhereInput = {
      status: UserStatus.ACTIVE,
      AND: [{ OR: roleOrClauses }],
    };

    if (search && search.trim()) {
      const term = search.trim();
      (where.AND as Prisma.UserWhereInput[]).push({
        OR: [
          { fullName: { contains: term, mode: 'insensitive' } },
          { email: { contains: term, mode: 'insensitive' } },
        ],
      });
    }

    const pms = await this.prisma.user.findMany({
      where,
      include: { role: true },
      orderBy: { fullName: 'asc' },
    });

    return pms.map((user) => TeamUserSummaryDto.fromEntity(user));
  }

  async getAssignableMembers(search?: string): Promise<TeamUserSummaryDto[]> {
    const where: Prisma.UserWhereInput = {
      status: UserStatus.ACTIVE,
    };

    if (search && search.trim()) {
      const term = search.trim();
      where.OR = [
        { fullName: { contains: term, mode: 'insensitive' } },
        { email: { contains: term, mode: 'insensitive' } },
        {
          role: {
            name: { contains: term, mode: 'insensitive' },
          },
        },
      ];
    }

    const users = await this.prisma.user.findMany({
      where,
      include: { role: true },
      orderBy: { fullName: 'asc' },
    });

    return users.map((user) => TeamUserSummaryDto.fromEntity(user));
  }

  async findOne(id: number): Promise<TeamDetailResponseDto> {
    const team = await this.prisma.team.findUnique({
      where: { id: BigInt(id) },
      include: TEAM_DETAIL_INCLUDE,
    });

    if (!team) {
      throw new NotFoundException(`Team #${id} was not found`);
    }

    return TeamDetailResponseDto.fromDetailEntity(team);
  }

  async create(
    dto: CreateTeamDto,
    actor: AuthenticatedUser,
    ctx: RequestContext,
  ): Promise<TeamDetailResponseDto> {
    await this.ensureUniqueTeamName(dto.name);
    const pm = await this.validateProjectManager(dto.pmId);
    const memberIds = dto.memberIds ?? [];

    if (memberIds.includes(Number(pm.id))) {
      throw new BadRequestException(
        `User "${pm.fullName}" is assigned as the Project Manager of this team and cannot also be added as a regular member`,
      );
    }

    const members = await this.validateAssignableMembers(memberIds);

    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const team = await tx.team.create({
          data: {
            name: dto.name,
            description: dto.description ?? null,
            pmId: pm.id,
            status: 'ACTIVE' satisfies TeamStatus,
            createdById: BigInt(actor.id),
          },
        });

        if (members.length > 0) {
          await tx.teamMember.createMany({
            data: members.map((member) => ({
              teamId: team.id,
              userId: member.id,
              addedById: BigInt(actor.id),
            })),
          });
        }

        const fullTeam = await tx.team.findUniqueOrThrow({
          where: { id: team.id },
          include: TEAM_DETAIL_INCLUDE,
        });

        return fullTeam;
      });

      await this.auditLogsService.record({
        userId: actor.id,
        userName: actor.fullName,
        userEmail: actor.email,
        userRole: actor.roleName,
        module: 'TEAMS',
        action: 'CREATE',
        entityType: 'TEAM',
        entityId: String(created.id),
        description: `Created team "${created.name}" led by PM ${pm.fullName} with ${members.length} member(s)`,
        newValues: {
          name: created.name,
          description: created.description,
          status: created.status,
          pmId: Number(pm.id),
          pmName: pm.fullName,
          memberIds: members.map((m) => Number(m.id)),
          memberNames: members.map((m) => m.fullName),
        },
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
      });

      return TeamDetailResponseDto.fromDetailEntity(created);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(`A team named "${dto.name}" already exists`);
      }
      throw error;
    }
  }

  async update(
    id: number,
    dto: UpdateTeamDto,
    actor: AuthenticatedUser,
    ctx: RequestContext,
  ): Promise<TeamDetailResponseDto> {
    const existing = await this.prisma.team.findUnique({
      where: { id: BigInt(id) },
      include: TEAM_DETAIL_INCLUDE,
    });

    if (!existing) {
      throw new NotFoundException(`Team #${id} was not found`);
    }

    if (existing.status === 'DISSOLVED') {
      throw new BadRequestException(
        'Dissolved teams are archived and cannot be edited',
      );
    }

    if (dto.name !== undefined && dto.name !== existing.name) {
      await this.ensureUniqueTeamName(dto.name, existing.id);
    }

    const isPmChange =
      dto.pmId !== undefined && BigInt(dto.pmId) !== existing.pmId;
    let nextPm: (User & { role: Role }) | null = null;

    if (isPmChange) {
      const canAssignPm = await this.authorizationService.hasPermission(
        actor.id,
        PERMISSIONS.TEAMS_ASSIGN_PM,
      );
      if (!canAssignPm) {
        void this.auditLogsService.record({
          userId: actor.id,
          userName: actor.fullName,
          userEmail: actor.email,
          userRole: actor.roleName,
          module: 'SECURITY',
          action: 'UNAUTHORIZED_ACCESS',
          entityType: 'TEAM',
          entityId: String(existing.id),
          description: `Rejected unauthorized PM change attempt on team "${existing.name}" (missing permission: ${PERMISSIONS.TEAMS_ASSIGN_PM})`,
          ipAddress: ctx.ipAddress,
          userAgent: ctx.userAgent,
        });
        throw new ForbiddenException(
          'You do not have permission to change a team Project Manager',
        );
      }

      nextPm = await this.validateProjectManager(dto.pmId!);
    }

    const targetPmId = nextPm ? nextPm.id : existing.pmId;

    let addedUsers: Array<User & { role: Role }> = [];
    let removedMemberships: typeof existing.members = [];

    if (dto.memberIds !== undefined) {
      if (dto.memberIds.includes(Number(targetPmId))) {
        const pmName = nextPm ? nextPm.fullName : existing.pm.fullName;
        throw new BadRequestException(
          `User "${pmName}" is the Project Manager of this team and cannot also be assigned as a regular member`,
        );
      }

      const existingMemberIds = new Set(
        existing.members.map((m) => Number(m.userId)),
      );
      const desiredMemberIds = Array.from(new Set(dto.memberIds));
      const desiredMemberIdSet = new Set(desiredMemberIds);

      const addedIds = desiredMemberIds.filter(
        (memberId) => !existingMemberIds.has(memberId),
      );
      removedMemberships = existing.members.filter(
        (m) => !desiredMemberIdSet.has(Number(m.userId)),
      );

      if (addedIds.length > 0 || removedMemberships.length > 0) {
        const canManageMembers = await this.authorizationService.hasPermission(
          actor.id,
          PERMISSIONS.TEAMS_MANAGE_MEMBERS,
        );
        if (!canManageMembers) {
          void this.auditLogsService.record({
            userId: actor.id,
            userName: actor.fullName,
            userEmail: actor.email,
            userRole: actor.roleName,
            module: 'SECURITY',
            action: 'UNAUTHORIZED_ACCESS',
            entityType: 'TEAM',
            entityId: String(existing.id),
            description: `Rejected unauthorized member change attempt on team "${existing.name}" (missing permission: ${PERMISSIONS.TEAMS_MANAGE_MEMBERS})`,
            ipAddress: ctx.ipAddress,
            userAgent: ctx.userAgent,
          });
          throw new ForbiddenException(
            'You do not have permission to manage team members',
          );
        }
      }

      addedUsers = await this.validateAssignableMembers(addedIds);

      if (removedMemberships.length > 0) {
        await this.assertMembersHaveNoActiveTeamTasks(
          existing.id,
          existing.name,
          removedMemberships.map((m) => m.userId),
        );
      }
    } else if (nextPm) {
      const promotedMembership = existing.members.find(
        (m) => m.userId === nextPm!.id,
      );
      if (promotedMembership) {
        removedMemberships = [promotedMembership];
      }
    }

    const hasMetadataChange =
      (dto.name !== undefined && dto.name !== existing.name) ||
      (dto.description !== undefined &&
        dto.description !== existing.description);

    try {
      const updated = await this.prisma.$transaction(async (tx) => {
        if (removedMemberships.length > 0) {
          await tx.teamMember.deleteMany({
            where: {
              teamId: existing.id,
              userId: { in: removedMemberships.map((m) => m.userId) },
            },
          });
        }

        if (addedUsers.length > 0) {
          await tx.teamMember.createMany({
            data: addedUsers.map((user) => ({
              teamId: existing.id,
              userId: user.id,
              addedById: BigInt(actor.id),
            })),
          });
        }

        return tx.team.update({
          where: { id: existing.id },
          data: {
            ...(dto.name !== undefined ? { name: dto.name } : {}),
            ...(dto.description !== undefined
              ? { description: dto.description }
              : {}),
            ...(nextPm ? { pmId: nextPm.id } : {}),
          },
          include: TEAM_DETAIL_INCLUDE,
        });
      });

      if (hasMetadataChange) {
        await this.auditLogsService.record({
          userId: actor.id,
          userName: actor.fullName,
          userEmail: actor.email,
          userRole: actor.roleName,
          module: 'TEAMS',
          action: 'UPDATE',
          entityType: 'TEAM',
          entityId: String(updated.id),
          description: `Updated details for team "${updated.name}"`,
          oldValues: {
            name: existing.name,
            description: existing.description,
          },
          newValues: {
            name: updated.name,
            description: updated.description,
          },
          ipAddress: ctx.ipAddress,
          userAgent: ctx.userAgent,
        });
      }

      if (nextPm) {
        const autoPromoted = removedMemberships.some(
          (m) => m.userId === nextPm!.id,
        );
        await this.auditLogsService.record({
          userId: actor.id,
          userName: actor.fullName,
          userEmail: actor.email,
          userRole: actor.roleName,
          module: 'TEAMS',
          action: 'PM_CHANGED',
          entityType: 'TEAM',
          entityId: String(updated.id),
          description: autoPromoted
            ? `Changed Project Manager of "${updated.name}" from ${existing.pm.fullName} to ${nextPm.fullName} and removed ${nextPm.fullName}'s regular membership from this team`
            : `Changed Project Manager of "${updated.name}" from ${existing.pm.fullName} to ${nextPm.fullName}`,
          oldValues: {
            pmId: Number(existing.pm.id),
            pmName: existing.pm.fullName,
            pmEmail: existing.pm.email,
          },
          newValues: {
            pmId: Number(nextPm.id),
            pmName: nextPm.fullName,
            pmEmail: nextPm.email,
          },
          ipAddress: ctx.ipAddress,
          userAgent: ctx.userAgent,
        });
      }

      if (addedUsers.length > 0) {
        await this.auditLogsService.record({
          userId: actor.id,
          userName: actor.fullName,
          userEmail: actor.email,
          userRole: actor.roleName,
          module: 'TEAMS',
          action: 'MEMBER_ADDED',
          entityType: 'TEAM',
          entityId: String(updated.id),
          description: `Added ${addedUsers.length} member(s) to team "${updated.name}": ${addedUsers.map((u) => u.fullName).join(', ')}`,
          newValues: {
            addedMembers: addedUsers.map((u) => ({
              userId: Number(u.id),
              fullName: u.fullName,
              role: u.role.name,
            })),
          },
          ipAddress: ctx.ipAddress,
          userAgent: ctx.userAgent,
        });
      }

      if (removedMemberships.length > 0) {
        await this.auditLogsService.record({
          userId: actor.id,
          userName: actor.fullName,
          userEmail: actor.email,
          userRole: actor.roleName,
          module: 'TEAMS',
          action: 'MEMBER_REMOVED',
          entityType: 'TEAM',
          entityId: String(updated.id),
          description: `Removed ${removedMemberships.length} member(s) from team "${updated.name}": ${removedMemberships.map((m) => m.user.fullName).join(', ')}`,
          oldValues: {
            removedMembers: removedMemberships.map((m) => ({
              userId: Number(m.user.id),
              fullName: m.user.fullName,
              role: m.user.role.name,
            })),
          },
          ipAddress: ctx.ipAddress,
          userAgent: ctx.userAgent,
        });
      }

      return TeamDetailResponseDto.fromDetailEntity(updated);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(`A team named "${dto.name}" already exists`);
      }
      throw error;
    }
  }

  async changePm(
    id: number,
    dto: ChangeTeamPmDto,
    actor: AuthenticatedUser,
    ctx: RequestContext,
  ): Promise<TeamDetailResponseDto> {
    const existing = await this.prisma.team.findUnique({
      where: { id: BigInt(id) },
      include: {
        pm: { include: { role: true } },
        members: {
          include: {
            user: { include: { role: true } },
          },
        },
      },
    });

    if (!existing) {
      throw new NotFoundException(`Team #${id} was not found`);
    }

    if (existing.status === 'DISSOLVED') {
      throw new BadRequestException(
        'Cannot change the Project Manager of a dissolved team',
      );
    }

    const nextPm = await this.validateProjectManager(dto.pmId);

    if (nextPm.id === existing.pmId) {
      return this.findOne(id);
    }

    const promotedMembership = existing.members.find(
      (m) => m.userId === nextPm.id,
    );

    const updated = await this.prisma.$transaction(async (tx) => {
      if (promotedMembership) {
        await tx.teamMember.deleteMany({
          where: {
            teamId: existing.id,
            userId: nextPm.id,
          },
        });
      }

      return tx.team.update({
        where: { id: existing.id },
        data: { pmId: nextPm.id },
        include: TEAM_DETAIL_INCLUDE,
      });
    });

    await this.auditLogsService.record({
      userId: actor.id,
      userName: actor.fullName,
      userEmail: actor.email,
      userRole: actor.roleName,
      module: 'TEAMS',
      action: 'PM_CHANGED',
      entityType: 'TEAM',
      entityId: String(updated.id),
      description: promotedMembership
        ? `Changed Project Manager of "${updated.name}" from ${existing.pm.fullName} to ${nextPm.fullName} and removed regular membership from this team`
        : `Changed Project Manager of "${updated.name}" from ${existing.pm.fullName} to ${nextPm.fullName}`,
      oldValues: {
        pmId: Number(existing.pm.id),
        pmName: existing.pm.fullName,
        pmEmail: existing.pm.email,
      },
      newValues: {
        pmId: Number(nextPm.id),
        pmName: nextPm.fullName,
        pmEmail: nextPm.email,
      },
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });

    if (promotedMembership) {
      await this.auditLogsService.record({
        userId: actor.id,
        userName: actor.fullName,
        userEmail: actor.email,
        userRole: actor.roleName,
        module: 'TEAMS',
        action: 'MEMBER_REMOVED',
        entityType: 'TEAM',
        entityId: String(updated.id),
        description: `Automatically removed ${nextPm.fullName} from regular members of "${updated.name}" upon assignment as Project Manager`,
        oldValues: {
          userId: Number(promotedMembership.user.id),
          fullName: promotedMembership.user.fullName,
          role: promotedMembership.user.role.name,
        },
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
      });
    }

    return TeamDetailResponseDto.fromDetailEntity(updated);
  }

  async addMembers(
    id: number,
    dto: AddTeamMembersDto,
    actor: AuthenticatedUser,
    ctx: RequestContext,
  ): Promise<TeamDetailResponseDto> {
    const existing = await this.prisma.team.findUnique({
      where: { id: BigInt(id) },
      include: { pm: { select: { id: true, fullName: true } } },
    });

    if (!existing) {
      throw new NotFoundException(`Team #${id} was not found`);
    }

    if (existing.status === 'DISSOLVED') {
      throw new BadRequestException(
        'Cannot add members to a dissolved team',
      );
    }

    if (dto.userIds.includes(Number(existing.pmId))) {
      throw new BadRequestException(
        `User "${existing.pm.fullName}" is currently the Project Manager of "${existing.name}" and cannot also be added as a regular member`,
      );
    }

    const usersToAdd = await this.validateAssignableMembers(dto.userIds);
    const userIdsBigInt = usersToAdd.map((u) => u.id);

    const existingMemberships = await this.prisma.teamMember.findMany({
      where: {
        teamId: existing.id,
        userId: { in: userIdsBigInt },
      },
      include: {
        user: { select: { id: true, fullName: true } },
      },
    });

    if (existingMemberships.length > 0) {
      const duplicateNames = existingMemberships
        .map((m) => m.user.fullName)
        .join(', ');
      throw new ConflictException(
        `Already a member of this team: ${duplicateNames}`,
      );
    }

    try {
      const updated = await this.prisma.$transaction(async (tx) => {
        await tx.teamMember.createMany({
          data: usersToAdd.map((user) => ({
            teamId: existing.id,
            userId: user.id,
            addedById: BigInt(actor.id),
          })),
        });

        const fullTeam = await tx.team.findUniqueOrThrow({
          where: { id: existing.id },
          include: TEAM_DETAIL_INCLUDE,
        });

        return fullTeam;
      });

      await this.auditLogsService.record({
        userId: actor.id,
        userName: actor.fullName,
        userEmail: actor.email,
        userRole: actor.roleName,
        module: 'TEAMS',
        action: 'MEMBER_ADDED',
        entityType: 'TEAM',
        entityId: String(existing.id),
        description: `Added ${usersToAdd.length} member(s) to team "${existing.name}": ${usersToAdd.map((u) => u.fullName).join(', ')}`,
        newValues: {
          addedMembers: usersToAdd.map((u) => ({
            userId: Number(u.id),
            fullName: u.fullName,
            role: u.role.name,
          })),
        },
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
      });

      return TeamDetailResponseDto.fromDetailEntity(updated);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'One or more users are already members of this team',
        );
      }
      throw error;
    }
  }

  private async assertMembersHaveNoActiveTeamTasks(
    teamId: bigint,
    teamName: string,
    userIds: bigint[],
  ): Promise<void> {
    if (userIds.length === 0) return;

    const blockingTasks = await this.prisma.task.findMany({
      where: {
        assignedToId: { in: userIds },
        status: { notIn: ['COMPLETED', 'CANCELLED'] },
        project: {
          teamId,
          status: 'ACTIVE',
        },
      },
      select: {
        taskNumber: true,
        assignedTo: { select: { fullName: true } },
      },
      take: 10,
    });

    if (blockingTasks.length > 0) {
      const taskRefs = blockingTasks
        .map((t) => `${t.taskNumber} (${t.assignedTo.fullName})`)
        .join(', ');
      throw new ConflictException(
        `Cannot remove member(s) from "${teamName}" while they have active assigned task(s): ${taskRefs}. Cancel, delete, or reassign those tasks first.`,
      );
    }
  }

  async removeMember(
    teamId: number,
    userId: number,
    actor: AuthenticatedUser,
    ctx: RequestContext,
  ): Promise<TeamDetailResponseDto> {
    const existing = await this.prisma.team.findUnique({
      where: { id: BigInt(teamId) },
    });

    if (!existing) {
      throw new NotFoundException(`Team #${teamId} was not found`);
    }

    if (existing.status === 'DISSOLVED') {
      throw new BadRequestException(
        'Cannot remove members from a dissolved team',
      );
    }

    const membership = await this.prisma.teamMember.findUnique({
      where: {
        teamId_userId: {
          teamId: existing.id,
          userId: BigInt(userId),
        },
      },
      include: {
        user: {
          include: { role: true },
        },
      },
    });

    if (!membership) {
      throw new NotFoundException(
        `User #${userId} is not a member of team "${existing.name}"`,
      );
    }

    await this.assertMembersHaveNoActiveTeamTasks(
      existing.id,
      existing.name,
      [membership.userId],
    );

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.teamMember.delete({
        where: { id: membership.id },
      });

      const fullTeam = await tx.team.findUniqueOrThrow({
        where: { id: existing.id },
        include: TEAM_DETAIL_INCLUDE,
      });

        return fullTeam;
      });

      await this.auditLogsService.record({
        userId: actor.id,
        userName: actor.fullName,
        userEmail: actor.email,
        userRole: actor.roleName,
        module: 'TEAMS',
        action: 'MEMBER_REMOVED',
        entityType: 'TEAM',
        entityId: String(existing.id),
        description: `Removed ${membership.user.fullName} from team "${existing.name}"`,
        oldValues: {
          userId: Number(membership.user.id),
          fullName: membership.user.fullName,
          role: membership.user.role.name,
        },
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
      });

      return TeamDetailResponseDto.fromDetailEntity(updated);
  }

  async dissolve(
    id: number,
    actor: AuthenticatedUser,
    ctx: RequestContext,
  ): Promise<TeamDetailResponseDto> {
    const existing = await this.prisma.team.findUnique({
      where: { id: BigInt(id) },
      include: TEAM_DETAIL_INCLUDE,
    });

    if (!existing) {
      throw new NotFoundException(`Team #${id} was not found`);
    }

    if (existing.status === 'DISSOLVED') {
      throw new BadRequestException('Team is already dissolved');
    }

    if (await this.hasActiveProject(existing.id)) {
      throw new ConflictException(
        'Cannot dissolve a team that has an active assigned project',
      );
    }

    const dissolvedAt = new Date();
    const dissolved = await this.prisma.team.update({
      where: { id: existing.id },
      data: {
        status: 'DISSOLVED' satisfies TeamStatus,
        dissolvedAt,
      },
      include: TEAM_DETAIL_INCLUDE,
    });

    await this.auditLogsService.record({
      userId: actor.id,
      userName: actor.fullName,
      userEmail: actor.email,
      userRole: actor.roleName,
      module: 'TEAMS',
      action: 'DISSOLVED',
      entityType: 'TEAM',
      entityId: String(dissolved.id),
      description: `Dissolved team "${dissolved.name}" while preserving PM (${dissolved.pm.fullName}) and ${dissolved.members.length} member record(s)`,
      oldValues: {
        status: existing.status,
        dissolvedAt: existing.dissolvedAt,
      },
      newValues: {
        status: dissolved.status,
        dissolvedAt: dissolved.dissolvedAt,
        preservedPmId: Number(dissolved.pmId),
        preservedMemberCount: dissolved.members.length,
      },
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });

    return TeamDetailResponseDto.fromDetailEntity(dissolved);
  }

  async undissolve(
    id: number,
    actor: AuthenticatedUser,
    ctx: RequestContext,
  ): Promise<TeamDetailResponseDto> {
    const existing = await this.prisma.team.findUnique({
      where: { id: BigInt(id) },
      include: TEAM_DETAIL_INCLUDE,
    });

    if (!existing) {
      throw new NotFoundException(`Team #${id} was not found`);
    }

    if (existing.status !== 'DISSOLVED') {
      throw new BadRequestException('Only dissolved teams can be undissolved');
    }

    // Re-validate PM eligibility before reactivating the team
    await this.validateProjectManager(Number(existing.pmId));

    const restored = await this.prisma.team.update({
      where: { id: existing.id },
      data: {
        status: 'ACTIVE' satisfies TeamStatus,
        dissolvedAt: null,
      },
      include: TEAM_DETAIL_INCLUDE,
    });

    await this.auditLogsService.record({
      userId: actor.id,
      userName: actor.fullName,
      userEmail: actor.email,
      userRole: actor.roleName,
      module: 'TEAMS',
      action: 'UNDISSOLVED',
      entityType: 'TEAM',
      entityId: String(restored.id),
      description: `Undissolved team "${restored.name}" and restored it to ACTIVE status`,
      oldValues: {
        status: existing.status,
        dissolvedAt: existing.dissolvedAt,
      },
      newValues: {
        status: restored.status,
        dissolvedAt: restored.dissolvedAt,
      },
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });

    return TeamDetailResponseDto.fromDetailEntity(restored);
  }

  async remove(
    id: number,
    actor: AuthenticatedUser,
    ctx: RequestContext,
    force = false,
  ): Promise<{ message: string }> {
    const existing = await this.prisma.team.findUnique({
      where: { id: BigInt(id) },
      include: {
        pm: { select: { id: true, fullName: true } },
        members: { select: { userId: true } },
        _count: { select: { members: true } },
      },
    });

    if (!existing) {
      throw new NotFoundException(`Team #${id} was not found`);
    }

    const hasRefs = await this.hasProjectReferences(existing.id);
    const blockers: string[] = [];
    if (existing.status === 'DISSOLVED') {
      blockers.push('the team is dissolved and preserves historical records');
    }
    if (hasRefs) {
      blockers.push('it is referenced by active or historical project records');
    }

    if (blockers.length > 0 && !force) {
      await this.auditLogsService.record({
        userId: actor.id,
        userName: actor.fullName,
        userEmail: actor.email,
        userRole: actor.roleName,
        module: 'TEAMS',
        action: 'PROTECTED_ACTION_BLOCKED',
        entityType: 'TEAM',
        entityId: String(existing.id),
        description: `Normal deletion of team "${existing.name}" requires force confirmation (${blockers.join('; ')})`,
        oldValues: {
          name: existing.name,
          status: existing.status,
          hasProjectReferences: hasRefs,
        },
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
      });
      throw new ConflictException(
        `Cannot delete team "${existing.name}" because ${blockers.join(' and ')}.`,
      );
    }

    await this.prisma.$transaction(async (tx) => {
      if (hasRefs) {
        await tx.project.updateMany({
          where: { teamId: existing.id },
          data: { teamId: null },
        });
      }
      await tx.teamMember.deleteMany({
        where: { teamId: existing.id },
      });
      await tx.team.delete({
        where: { id: existing.id },
      });
    });

    await this.auditLogsService.record({
      userId: actor.id,
      userName: actor.fullName,
      userEmail: actor.email,
      userRole: actor.roleName,
      module: 'TEAMS',
      action: 'DELETE',
      entityType: 'TEAM',
      entityId: String(existing.id),
      description: force
        ? `Force deleted team "${existing.name}" (detached project references)`
        : `Permanently deleted unused team "${existing.name}"`,
      oldValues: {
        name: existing.name,
        pmId: Number(existing.pm.id),
        pmName: existing.pm.fullName,
        memberCount: existing._count.members,
        memberIds: existing.members.map((m) => Number(m.userId)),
        forced: force,
      },
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });

    return { message: `Team "${existing.name}" deleted successfully` };
  }
}
