import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { TeamsService } from './teams.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { AuthorizationService } from '../authorization/authorization.service';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import { PERMISSIONS } from '../common/enums/permission.enum';
import { UserStatus } from '../common/enums/user-status.enum';

describe('TeamsService', () => {
  let service: TeamsService;
  let prisma: {
    user: {
      findUnique: jest.Mock;
      findMany: jest.Mock;
    };
    team: {
      findFirst: jest.Mock;
      findUnique: jest.Mock;
      findUniqueOrThrow: jest.Mock;
      findMany: jest.Mock;
      count: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
    teamMember: {
      findUnique: jest.Mock;
      findMany: jest.Mock;
      count: jest.Mock;
      createMany: jest.Mock;
      delete: jest.Mock;
      deleteMany: jest.Mock;
    };
    project: { count: jest.Mock; updateMany: jest.Mock };
    projectTeamSnapshot: { count: jest.Mock };
    task: { findMany: jest.Mock };
    $transaction: jest.Mock;
  };
  let auditLogsService: { record: jest.Mock };
  let authorizationService: { hasPermission: jest.Mock };

  const actor: AuthenticatedUser = {
    id: 1,
    fullName: 'Asaduzzaman Noor',
    email: 'noor@seu.edu.bd',
    phone: null,
    profilePicture: null,
    roleId: 1,
    roleName: 'CEO',
    status: UserStatus.ACTIVE,
    isProtected: true,
    permissions: [
      PERMISSIONS.TEAMS_VIEW,
      PERMISSIONS.TEAMS_CREATE,
      PERMISSIONS.TEAMS_UPDATE,
      PERMISSIONS.TEAMS_DELETE,
      PERMISSIONS.TEAMS_MANAGE_MEMBERS,
      PERMISSIONS.TEAMS_ASSIGN_PM,
      PERMISSIONS.TEAMS_DISSOLVE,
    ],
  };

  const ctx = { ipAddress: '127.0.0.1', userAgent: 'JestTest' };

  const pmUser = {
    id: BigInt(10),
    fullName: 'Alice PM',
    email: 'alice.pm@pointfex.com',
    profilePicture: null,
    status: UserStatus.ACTIVE,
    roleId: BigInt(5),
    role: { id: BigInt(5), name: 'Project Manager' },
  };

  const secondPmUser = {
    id: BigInt(11),
    fullName: 'Bob PM',
    email: 'bob.pm@pointfex.com',
    profilePicture: null,
    status: UserStatus.ACTIVE,
    roleId: BigInt(5),
    role: { id: BigInt(5), name: 'Project Manager' },
  };

  const devUser = {
    id: BigInt(20),
    fullName: 'Charlie Dev',
    email: 'charlie@pointfex.com',
    profilePicture: null,
    status: UserStatus.ACTIVE,
    roleId: BigInt(7),
    role: { id: BigInt(7), name: 'Developer' },
  };

  const inactiveDevUser = {
    id: BigInt(21),
    fullName: 'Inactive Dev',
    email: 'inactive@pointfex.com',
    profilePicture: null,
    status: UserStatus.INACTIVE,
    roleId: BigInt(7),
    role: { id: BigInt(7), name: 'Developer' },
  };

  const makeTeamEntity = (overrides: Record<string, unknown> = {}) => ({
    id: BigInt(100),
    name: 'Team Alpha',
    description: 'Core ERP rollout team',
    pmId: pmUser.id,
    status: 'ACTIVE',
    createdById: BigInt(1),
    dissolvedAt: null,
    createdAt: new Date('2026-11-27T10:00:00Z'),
    updatedAt: new Date('2026-11-27T10:00:00Z'),
    pm: pmUser,
    createdBy: { id: BigInt(1), fullName: 'Asaduzzaman Noor' },
    members: [
      {
        id: BigInt(1),
        teamId: BigInt(100),
        userId: devUser.id,
        addedById: BigInt(1),
        joinedAt: new Date('2026-11-27T10:00:00Z'),
        user: devUser,
        addedBy: { id: BigInt(1), fullName: 'Asaduzzaman Noor' },
      },
    ],
    ...overrides,
  });

  beforeEach(() => {
    prisma = {
      user: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
      },
      team: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        findUniqueOrThrow: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      teamMember: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
        createMany: jest.fn(),
        delete: jest.fn(),
        deleteMany: jest.fn(),
      },
      project: { count: jest.fn().mockResolvedValue(0), updateMany: jest.fn() },
      projectTeamSnapshot: { count: jest.fn().mockResolvedValue(0) },
      task: { findMany: jest.fn().mockResolvedValue([]) },
      $transaction: jest.fn(async (cb) => cb(prisma)),
    };
    auditLogsService = { record: jest.fn().mockResolvedValue(undefined) };
    authorizationService = { hasPermission: jest.fn().mockResolvedValue(true) };

    service = new TeamsService(
      prisma as unknown as PrismaService,
      auditLogsService as unknown as AuditLogsService,
      authorizationService as unknown as AuthorizationService,
    );
  });

  describe('create', () => {
    it('creates an active team with a valid PM and does not auto-add PM as member', async () => {
      prisma.team.findFirst.mockResolvedValue(null);
      prisma.user.findUnique.mockResolvedValue(pmUser);
      prisma.user.findMany.mockResolvedValue([devUser]);
      prisma.team.create.mockResolvedValue({ id: BigInt(100) });
      prisma.teamMember.createMany.mockResolvedValue({ count: 1 });
      prisma.team.findUniqueOrThrow.mockResolvedValue(makeTeamEntity());

      const result = await service.create(
        {
          name: 'Team Alpha',
          description: 'Core ERP rollout team',
          pmId: 10,
          memberIds: [20],
        },
        actor,
        ctx,
      );

      expect(result.id).toBe(100);
      expect(result.pm.id).toBe(10);
      expect(result.members).toHaveLength(1);
      expect(prisma.teamMember.createMany).toHaveBeenCalledWith({
        data: [{ teamId: BigInt(100), userId: BigInt(20), addedById: BigInt(1) }],
      });
      expect(auditLogsService.record).toHaveBeenCalledWith(
        expect.objectContaining({
          module: 'TEAMS',
          action: 'CREATE',
          entityId: '100',
        }),
      );
    });

    it('rejects creating a team when PM is a regular Developer (allows PM & C-level)', async () => {
      prisma.team.findFirst.mockResolvedValue(null);
      prisma.user.findUnique.mockResolvedValue(devUser);

      await expect(
        service.create({ name: 'Team Invalid PM', pmId: 20 }, actor, ctx),
      ).rejects.toThrow(BadRequestException);
    });

    it('allows a C-level executive (e.g., CFO) to be assigned as team PM', async () => {
      const cfoPm = {
        ...pmUser,
        id: BigInt(15),
        fullName: 'MD. Ferdous Hasan Rahid',
        roleId: BigInt(3),
        role: { id: BigInt(3), name: 'CFO' },
      };
      prisma.team.findFirst.mockResolvedValue(null);
      prisma.user.findUnique.mockResolvedValue(cfoPm);
      prisma.user.findMany.mockResolvedValue([devUser]);
      prisma.team.create.mockResolvedValue({ id: BigInt(105) });
      prisma.teamMember.createMany.mockResolvedValue({ count: 1 });
      prisma.team.findUniqueOrThrow.mockResolvedValue(
        makeTeamEntity({
          id: BigInt(105),
          name: 'Team Boron',
          pmId: cfoPm.id,
          pm: cfoPm,
        }),
      );

      const res = await service.create(
        { name: 'Team Boron', pmId: 15, memberIds: [20] },
        actor,
        ctx,
      );
      expect(res.name).toBe('Team Boron');
      expect(res.pm.id).toBe(15);
    });

    it('rejects creating a team with an inactive PM or inactive member', async () => {
      prisma.team.findFirst.mockResolvedValue(null);
      prisma.user.findUnique.mockResolvedValue({
        ...pmUser,
        status: UserStatus.INACTIVE,
      });

      await expect(
        service.create({ name: 'Team Inactive PM', pmId: 10 }, actor, ctx),
      ).rejects.toThrow(BadRequestException);

      prisma.user.findUnique.mockResolvedValue(pmUser);
      prisma.user.findMany.mockResolvedValue([inactiveDevUser]);

      await expect(
        service.create(
          { name: 'Team Inactive Member', pmId: 10, memberIds: [21] },
          actor,
          ctx,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects duplicate team names', async () => {
      prisma.team.findFirst.mockResolvedValue({ id: BigInt(5), name: 'Team Alpha' });

      await expect(
        service.create({ name: 'Team Alpha', pmId: 10 }, actor, ctx),
      ).rejects.toThrow(ConflictException);
    });

    it('rejects assigning the same user as both PM and regular member on create', async () => {
      prisma.team.findFirst.mockResolvedValue(null);
      prisma.user.findUnique.mockResolvedValue(pmUser);

      await expect(
        service.create(
          { name: 'Conflict Team', pmId: 10, memberIds: [10, 20] },
          actor,
          ctx,
        ),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('changePm & update', () => {
    it('changes PM without altering team memberships when new PM is not a member', async () => {
      prisma.team.findUnique.mockResolvedValue(makeTeamEntity());
      prisma.user.findUnique.mockResolvedValue(secondPmUser);
      prisma.team.update.mockResolvedValue(
        makeTeamEntity({ pmId: secondPmUser.id, pm: secondPmUser }),
      );

      const result = await service.changePm(100, { pmId: 11 }, actor, ctx);

      expect(result.pm.id).toBe(11);
      expect(result.members).toHaveLength(1);
      expect(prisma.teamMember.deleteMany).not.toHaveBeenCalled();
      expect(auditLogsService.record).toHaveBeenCalledWith(
        expect.objectContaining({
          module: 'TEAMS',
          action: 'PM_CHANGED',
        }),
      );
    });

    it('automatically removes regular membership on the same team when an existing member becomes PM', async () => {
      const entityWithSecondPmAsMember = makeTeamEntity({
        members: [
          {
            id: BigInt(1),
            teamId: BigInt(100),
            userId: devUser.id,
            addedById: BigInt(1),
            joinedAt: new Date('2026-11-27T10:00:00Z'),
            user: devUser,
            addedBy: { id: BigInt(1), fullName: 'Asaduzzaman Noor' },
          },
          {
            id: BigInt(2),
            teamId: BigInt(100),
            userId: secondPmUser.id,
            addedById: BigInt(1),
            joinedAt: new Date('2026-11-27T10:00:00Z'),
            user: secondPmUser,
            addedBy: { id: BigInt(1), fullName: 'Asaduzzaman Noor' },
          },
        ],
      });
      prisma.team.findUnique.mockResolvedValue(entityWithSecondPmAsMember);
      prisma.user.findUnique.mockResolvedValue(secondPmUser);
      prisma.teamMember.deleteMany.mockResolvedValue({ count: 1 });
      prisma.team.update.mockResolvedValue(
        makeTeamEntity({ pmId: secondPmUser.id, pm: secondPmUser }),
      );

      const result = await service.changePm(100, { pmId: 11 }, actor, ctx);

      expect(result.pm.id).toBe(11);
      expect(prisma.teamMember.deleteMany).toHaveBeenCalledWith({
        where: { teamId: BigInt(100), userId: BigInt(11) },
      });
      expect(auditLogsService.record).toHaveBeenCalledWith(
        expect.objectContaining({
          module: 'TEAMS',
          action: 'MEMBER_REMOVED',
        }),
      );
    });

    it('updates name, description, PM, and reconciles memberIds atomically in a transaction', async () => {
      prisma.team.findUnique.mockResolvedValue(makeTeamEntity());
      prisma.team.findFirst.mockResolvedValue(null);
      prisma.user.findUnique.mockResolvedValue(secondPmUser);
      prisma.user.findMany.mockResolvedValue([]);
      prisma.teamMember.deleteMany.mockResolvedValue({ count: 1 });
      prisma.team.update.mockResolvedValue(
        makeTeamEntity({
          name: 'Team Alpha v2',
          description: 'Updated scope',
          pmId: secondPmUser.id,
          pm: secondPmUser,
          members: [],
        }),
      );

      const result = await service.update(
        100,
        {
          name: 'Team Alpha v2',
          description: 'Updated scope',
          pmId: 11,
          memberIds: [],
        },
        actor,
        ctx,
      );

      expect(result.name).toBe('Team Alpha v2');
      expect(result.pm.id).toBe(11);
      expect(prisma.$transaction).toHaveBeenCalled();
      expect(prisma.teamMember.deleteMany).toHaveBeenCalledWith({
        where: { teamId: BigInt(100), userId: { in: [devUser.id] } },
      });
    });

    it('rejects update() if memberIds includes the assigned PM', async () => {
      prisma.team.findUnique.mockResolvedValue(makeTeamEntity());

      await expect(
        service.update(100, { memberIds: [10, 20] }, actor, ctx),
      ).rejects.toThrow(BadRequestException);
    });

    it('blocks PM change inside update() when actor lacks teams.assign_pm', async () => {
      prisma.team.findUnique.mockResolvedValue(makeTeamEntity());
      authorizationService.hasPermission.mockResolvedValue(false);

      await expect(
        service.update(100, { pmId: 11 }, actor, ctx),
      ).rejects.toThrow(ForbiddenException);
    });

    it('rejects editing a dissolved team', async () => {
      prisma.team.findUnique.mockResolvedValue(
        makeTeamEntity({ status: 'DISSOLVED', dissolvedAt: new Date() }),
      );

      await expect(
        service.update(100, { name: 'Renamed' }, actor, ctx),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('memberships', () => {
    it('prevents adding the team PM as a regular member via addMembers', async () => {
      prisma.team.findUnique.mockResolvedValue(makeTeamEntity());

      await expect(
        service.addMembers(100, { userIds: [10] }, actor, ctx),
      ).rejects.toThrow(BadRequestException);
    });

    it('prevents duplicate membership records on the same team', async () => {
      prisma.team.findUnique.mockResolvedValue(makeTeamEntity());
      prisma.user.findMany.mockResolvedValue([devUser]);
      prisma.teamMember.findMany.mockResolvedValue([
        { id: BigInt(1), user: { id: devUser.id, fullName: devUser.fullName } },
      ]);

      await expect(
        service.addMembers(100, { userIds: [20] }, actor, ctx),
      ).rejects.toThrow(ConflictException);
    });

    it('rejects adding or removing members on a dissolved team', async () => {
      prisma.team.findUnique.mockResolvedValue(
        makeTeamEntity({ status: 'DISSOLVED', dissolvedAt: new Date() }),
      );

      await expect(
        service.addMembers(100, { userIds: [20] }, actor, ctx),
      ).rejects.toThrow(BadRequestException);

      await expect(service.removeMember(100, 20, actor, ctx)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('throws NotFoundException when removing a user not in the team', async () => {
      prisma.team.findUnique.mockResolvedValue(makeTeamEntity());
      prisma.teamMember.findUnique.mockResolvedValue(null);

      await expect(service.removeMember(100, 999, actor, ctx)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('blocks removing a member who has active assigned tasks on the team project', async () => {
      prisma.team.findUnique.mockResolvedValue(makeTeamEntity());
      prisma.teamMember.findUnique.mockResolvedValue({
        id: BigInt(1),
        teamId: BigInt(100),
        userId: devUser.id,
        user: devUser,
      });
      prisma.task.findMany.mockResolvedValueOnce([
        { taskNumber: 'TSK-1003', assignedTo: { fullName: devUser.fullName } },
      ]);

      await expect(
        service.removeMember(100, Number(devUser.id), actor, ctx),
      ).rejects.toThrow(ConflictException);
      expect(prisma.teamMember.delete).not.toHaveBeenCalled();
    });
  });

  describe('dissolve & remove', () => {
    it('dissolves an active team while preserving PM and member history', async () => {
      prisma.team.findUnique.mockResolvedValue(makeTeamEntity());
      prisma.team.update.mockResolvedValue(
        makeTeamEntity({
          status: 'DISSOLVED',
          dissolvedAt: new Date('2026-11-28T00:00:00Z'),
        }),
      );

      const result = await service.dissolve(100, actor, ctx);

      expect(result.status).toBe('DISSOLVED');
      expect(result.dissolvedAt).toBeInstanceOf(Date);
      expect(result.pm.id).toBe(10);
      expect(result.members).toHaveLength(1);
      expect(auditLogsService.record).toHaveBeenCalledWith(
        expect.objectContaining({
          module: 'TEAMS',
          action: 'DISSOLVED',
        }),
      );
    });

    it('blocks dissolving a team with an active assigned project', async () => {
      prisma.team.findUnique.mockResolvedValue(makeTeamEntity());
      jest.spyOn(service, 'hasActiveProject').mockResolvedValue(true);

      await expect(service.dissolve(100, actor, ctx)).rejects.toThrow(
        ConflictException,
      );
    });

    it('blocks physical deletion of a dissolved team and logs rejected attempt', async () => {
      prisma.team.findUnique.mockResolvedValue(
        makeTeamEntity({
          status: 'DISSOLVED',
          dissolvedAt: new Date(),
          _count: { members: 1 },
        }),
      );

      await expect(service.remove(100, actor, ctx)).rejects.toThrow(
        ConflictException,
      );
      expect(prisma.team.delete).not.toHaveBeenCalled();
      expect(auditLogsService.record).toHaveBeenCalledWith(
        expect.objectContaining({
          module: 'TEAMS',
          action: 'PROTECTED_ACTION_BLOCKED',
        }),
      );
    });

    it('blocks deletion when team has project history and logs rejected attempt', async () => {
      prisma.team.findUnique.mockResolvedValue(
        makeTeamEntity({ _count: { members: 1 } }),
      );
      jest.spyOn(service, 'hasProjectReferences').mockResolvedValue(true);

      await expect(service.remove(100, actor, ctx)).rejects.toThrow(
        ConflictException,
      );
      expect(prisma.team.delete).not.toHaveBeenCalled();
      expect(auditLogsService.record).toHaveBeenCalledWith(
        expect.objectContaining({
          module: 'TEAMS',
          action: 'PROTECTED_ACTION_BLOCKED',
        }),
      );
    });

    it('deletes an unused team and its memberships safely inside a transaction', async () => {
      prisma.team.findUnique.mockResolvedValue(
        makeTeamEntity({ _count: { members: 1 } }),
      );
      prisma.teamMember.deleteMany.mockResolvedValue({ count: 1 });
      prisma.team.delete.mockResolvedValue({ id: BigInt(100) });

      const result = await service.remove(100, actor, ctx);

      expect(result.message).toContain('Team Alpha');
      expect(prisma.teamMember.deleteMany).toHaveBeenCalledWith({
        where: { teamId: BigInt(100) },
      });
      expect(prisma.team.delete).toHaveBeenCalledWith({
        where: { id: BigInt(100) },
      });
      expect(auditLogsService.record).toHaveBeenCalledWith(
        expect.objectContaining({
          module: 'TEAMS',
          action: 'DELETE',
        }),
      );
    });

    it('undissolves a dissolved team when its PM is still eligible', async () => {
      prisma.team.findUnique.mockResolvedValue(
        makeTeamEntity({ status: 'DISSOLVED', dissolvedAt: new Date() }),
      );
      prisma.user.findUnique.mockResolvedValue(pmUser);
      prisma.team.update.mockResolvedValue(
        makeTeamEntity({ status: 'ACTIVE', dissolvedAt: null }),
      );

      const result = await service.undissolve(100, actor, ctx);

      expect(result.status).toBe('ACTIVE');
      expect(result.dissolvedAt).toBeNull();
      expect(auditLogsService.record).toHaveBeenCalledWith(
        expect.objectContaining({
          module: 'TEAMS',
          action: 'UNDISSOLVED',
        }),
      );
    });

    it('rejects undissolving a team that is already active', async () => {
      prisma.team.findUnique.mockResolvedValue(makeTeamEntity({ status: 'ACTIVE' }));

      await expect(service.undissolve(100, actor, ctx)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('returns teams where actor is PM or member with myRole in getMyTeams', async () => {
      prisma.team.findMany.mockResolvedValue([
        makeTeamEntity({ id: BigInt(1), pmId: BigInt(1), _count: { members: 2 }, members: [] }),
        makeTeamEntity({
          id: BigInt(2),
          pmId: BigInt(10),
          _count: { members: 1 },
          members: [{ userId: BigInt(1) }],
        }),
      ]);

      const result = await service.getMyTeams(actor);

      expect(result).toHaveLength(2);
      expect(result[0].myRole).toBe('PM');
      expect(result[1].myRole).toBe('MEMBER');
    });
  });
});
