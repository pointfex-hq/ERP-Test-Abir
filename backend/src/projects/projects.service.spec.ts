import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { ProjectsService } from './projects.service';
import { ProjectAssignmentService } from './services/project-assignment.service';
import { ProjectSnapshotService } from './services/project-snapshot.service';
import { ProjectResourceService } from './services/project-resource.service';
import { ProjectMilestoneService } from './services/project-milestone.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { AuthorizationService } from '../authorization/authorization.service';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import { PERMISSIONS } from '../common/enums/permission.enum';
import { UserStatus } from '../common/enums/user-status.enum';

describe('ProjectsModule', () => {
  let projectsService: ProjectsService;
  let assignmentService: ProjectAssignmentService;
  let snapshotService: ProjectSnapshotService;
  let resourceService: ProjectResourceService;
  let milestoneService: ProjectMilestoneService;
  let prisma: {
    project: {
      findFirst: jest.Mock;
      findUnique: jest.Mock;
      findUniqueOrThrow: jest.Mock;
      findMany: jest.Mock;
      count: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
    team: { findUnique: jest.Mock; findMany: jest.Mock };
    projectTeamSnapshot: { upsert: jest.Mock };
    projectTeamMember: { deleteMany: jest.Mock; createMany: jest.Mock };
    projectResource: {
      findFirst: jest.Mock;
      findMany: jest.Mock;
      create: jest.Mock;
      createMany: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
    projectMilestone: {
      findFirst: jest.Mock;
      findMany: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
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
    permissions: Object.values(PERMISSIONS),
  };

  const ctx = { ipAddress: '127.0.0.1', userAgent: 'JestTest' };

  const activeTeam = {
    id: BigInt(10),
    name: 'DhakaPay FinTech Squad',
    description: 'FinTech squad',
    status: 'ACTIVE',
    pm: {
      id: BigInt(5),
      fullName: 'Rafiqul Alam',
      email: 'rafiq@pointfex.com.bd',
      profilePicture: null,
      status: UserStatus.ACTIVE,
      role: { id: BigInt(5), name: 'Project Manager' },
    },
    members: [
      {
        user: {
          id: BigInt(6),
          fullName: 'Tanvir Ahmed',
          email: 'tanvir@pointfex.com.bd',
          profilePicture: null,
          role: { id: BigInt(7), name: 'Developer' },
        },
      },
    ],
  };

  const baseProjectEntity = (overrides: Record<string, unknown> = {}) => ({
    id: BigInt(200),
    name: 'DhakaPay Gateway',
    slug: 'dhakapay-gateway',
    description: 'Merchant checkout',
    status: 'ACTIVE',
    teamId: BigInt(10),
    startDate: new Date('2026-11-01T00:00:00Z'),
    deadline: new Date('2026-12-20T00:00:00Z'),
    archivedAt: null,
    createdById: BigInt(1),
    createdAt: new Date('2026-11-01T00:00:00Z'),
    updatedAt: new Date('2026-11-01T00:00:00Z'),
    createdBy: { id: BigInt(1), fullName: 'Asaduzzaman Noor' },
    team: {
      id: BigInt(10),
      name: 'DhakaPay FinTech Squad',
      status: 'ACTIVE',
      pm: {
        id: BigInt(5),
        fullName: 'Rafiqul Alam',
        email: 'rafiq@pointfex.com.bd',
        profilePicture: null,
      },
      members: [
        { userId: BigInt(6) },
      ],
    },
    teamSnapshot: {
      id: BigInt(1),
      projectId: BigInt(200),
      teamId: BigInt(10),
      teamName: 'DhakaPay FinTech Squad',
      pmId: BigInt(5),
      pmName: 'Rafiqul Alam',
      pmEmail: 'rafiq@pointfex.com.bd',
      pmProfilePicture: null,
      createdAt: new Date('2026-11-01T00:00:00Z'),
      team: { status: 'ACTIVE' },
    },
    snapshotMembers: [
      {
        id: BigInt(1),
        projectId: BigInt(200),
        userId: BigInt(6),
        memberName: 'Tanvir Ahmed',
        memberEmail: 'tanvir@pointfex.com.bd',
        memberRole: 'Developer',
        memberProfilePicture: null,
        createdAt: new Date('2026-11-01T00:00:00Z'),
      },
    ],
    resources: [],
    milestones: [],
    _count: { resources: 0, milestones: 0, snapshotMembers: 1 },
    ...overrides,
  });

  beforeEach(() => {
    prisma = {
      project: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        findUniqueOrThrow: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      team: { findUnique: jest.fn(), findMany: jest.fn() },
      projectTeamSnapshot: { upsert: jest.fn() },
      projectTeamMember: { deleteMany: jest.fn(), createMany: jest.fn() },
      projectResource: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        createMany: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      projectMilestone: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      $transaction: jest.fn(async (cb) => cb(prisma)),
    };
    auditLogsService = { record: jest.fn().mockResolvedValue(undefined) };
    authorizationService = { hasPermission: jest.fn().mockResolvedValue(true) };

    snapshotService = new ProjectSnapshotService(
      prisma as unknown as PrismaService,
    );
    assignmentService = new ProjectAssignmentService(
      prisma as unknown as PrismaService,
      snapshotService,
      auditLogsService as unknown as AuditLogsService,
    );
    resourceService = new ProjectResourceService(
      prisma as unknown as PrismaService,
      auditLogsService as unknown as AuditLogsService,
    );
    milestoneService = new ProjectMilestoneService(
      prisma as unknown as PrismaService,
      auditLogsService as unknown as AuditLogsService,
    );
    projectsService = new ProjectsService(
      prisma as unknown as PrismaService,
      auditLogsService as unknown as AuditLogsService,
      authorizationService as unknown as AuthorizationService,
      assignmentService,
      snapshotService,
    );
  });

  describe('create, validation & my-projects', () => {
    it('creates an ACTIVE project with team snapshot & members', async () => {
      prisma.project.findFirst
        .mockResolvedValueOnce(null) // slug check
        .mockResolvedValueOnce(null); // team occupation check
      prisma.team.findUnique.mockResolvedValue(activeTeam);
      prisma.project.create.mockResolvedValue({ id: BigInt(200) });
      prisma.project.findUniqueOrThrow.mockResolvedValue(baseProjectEntity());

      const res = await projectsService.create(
        {
          name: 'DhakaPay Gateway',
          teamId: 10,
        },
        actor,
        ctx,
      );

      expect(res.id).toBe(200);
      expect(res.teamSnapshot?.teamName).toBe('DhakaPay FinTech Squad');
      expect(res.teamSnapshot?.members).toHaveLength(1);
      expect(prisma.projectTeamSnapshot.upsert).toHaveBeenCalled();
      expect(prisma.projectTeamMember.createMany).toHaveBeenCalled();
      expect(auditLogsService.record).toHaveBeenCalledWith(
        expect.objectContaining({
          module: 'PROJECTS',
          action: 'CREATE',
        }),
      );
    });

    it('rejects project creation when deadline is before startDate', async () => {
      await expect(
        projectsService.create(
          {
            name: 'Bad Dates',
            startDate: '2026-12-10T00:00:00Z',
            deadline: '2026-11-10T00:00:00Z',
          },
          actor,
          ctx,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('returns my projects with derived PM and MEMBER roles', async () => {
      const pmActor = { ...actor, id: 5, roleName: 'Project Manager' };
      const memberProject = baseProjectEntity({
        id: BigInt(201),
        name: 'Member Portal',
        team: {
          id: BigInt(11),
          name: 'Portal Squad',
          status: 'ACTIVE',
          pm: {
            id: BigInt(99),
            fullName: 'Other PM',
            email: 'other@pointfex.com.bd',
            profilePicture: null,
          },
          members: [{ userId: BigInt(5) }],
        },
        teamSnapshot: null,
        snapshotMembers: [],
      });
      prisma.project.findMany.mockResolvedValue([
        baseProjectEntity(),
        memberProject,
      ]);

      const myProjects = await projectsService.getMyProjects(pmActor);
      expect(myProjects).toHaveLength(2);
      expect(myProjects[0].myRole).toBe('PM');
      expect(myProjects[1].myRole).toBe('MEMBER');
    });

    it('blocks assigning an occupied or dissolved team', async () => {
      prisma.team.findUnique.mockResolvedValue({
        ...activeTeam,
        status: 'DISSOLVED',
      });
      await expect(
        assignmentService.validateTeamForAssignment(
          prisma as unknown as PrismaService,
          10,
        ),
      ).rejects.toThrow(BadRequestException);

      prisma.team.findUnique.mockResolvedValue(activeTeam);
      prisma.project.findFirst.mockResolvedValue({
        id: BigInt(99),
        name: 'Existing Active',
        status: 'ACTIVE',
      });
      await expect(
        assignmentService.validateTeamForAssignment(
          prisma as unknown as PrismaService,
          10,
        ),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('archive lifecycle & restore', () => {
    it('archives an ACTIVE project with archivedAt timestamp and preserves snapshot', async () => {
      prisma.project.findUnique.mockResolvedValue(baseProjectEntity());
      prisma.project.update.mockResolvedValue(
        baseProjectEntity({ status: 'ARCHIVED', archivedAt: new Date() }),
      );

      const res = await projectsService.archive(200, actor, ctx);

      expect(res.status).toBe('ARCHIVED');
      expect(res.archivedAt).toBeInstanceOf(Date);
      expect(auditLogsService.record).toHaveBeenCalledWith(
        expect.objectContaining({
          module: 'PROJECTS',
          action: 'ARCHIVED',
        }),
      );
    });

    it('rejects editing an ARCHIVED project', async () => {
      prisma.project.findUnique.mockResolvedValue(
        baseProjectEntity({ status: 'ARCHIVED', archivedAt: new Date() }),
      );

      await expect(
        projectsService.update(200, { name: 'Edited Name' }, actor, ctx),
      ).rejects.toThrow(BadRequestException);
    });

    it('blocks restoring an archived project if actor lacks projects.assign_team when swapping team', async () => {
      prisma.project.findUnique.mockResolvedValue(
        baseProjectEntity({ status: 'ARCHIVED', archivedAt: new Date() }),
      );
      authorizationService.hasPermission.mockResolvedValue(false);

      await expect(
        projectsService.unarchive(200, { teamId: 99 }, actor, ctx),
      ).rejects.toThrow(ForbiddenException);
    });

    it('restores an ARCHIVED project back to ACTIVE when team is available', async () => {
      prisma.project.findUnique.mockResolvedValue(
        baseProjectEntity({ status: 'ARCHIVED', archivedAt: new Date() }),
      );
      prisma.team.findUnique.mockResolvedValue(activeTeam);
      prisma.project.findFirst.mockResolvedValue(null);
      prisma.project.update.mockResolvedValue({ id: BigInt(200) });
      prisma.project.findUniqueOrThrow.mockResolvedValue(baseProjectEntity());

      const res = await projectsService.unarchive(200, undefined, actor, ctx);

      expect(res.status).toBe('ACTIVE');
      expect(res.archivedAt).toBeNull();
      expect(auditLogsService.record).toHaveBeenCalledWith(
        expect.objectContaining({
          module: 'PROJECTS',
          action: 'UNARCHIVED',
        }),
      );
    });
  });

  describe('deletion safeguards, resources & milestones', () => {
    it('blocks deleting ARCHIVED projects and records PROTECTED_ACTION_BLOCKED', async () => {
      prisma.project.findUnique.mockResolvedValue(
        baseProjectEntity({ status: 'ARCHIVED', archivedAt: new Date() }),
      );

      await expect(projectsService.remove(200, actor, ctx)).rejects.toThrow(
        ConflictException,
      );
      expect(prisma.project.delete).not.toHaveBeenCalled();
      expect(auditLogsService.record).toHaveBeenCalledWith(
        expect.objectContaining({
          module: 'PROJECTS',
          action: 'PROTECTED_ACTION_BLOCKED',
        }),
      );
    });

    it('blocks deleting an ACTIVE project that has associated tasks', async () => {
      prisma.project.findUnique.mockResolvedValue(
        baseProjectEntity({ status: 'ACTIVE', _count: { tasks: 2 } }),
      );

      await expect(projectsService.remove(200, actor, ctx)).rejects.toThrow(
        ConflictException,
      );
      expect(prisma.project.delete).not.toHaveBeenCalled();
      expect(auditLogsService.record).toHaveBeenCalledWith(
        expect.objectContaining({
          module: 'PROJECTS',
          action: 'PROTECTED_ACTION_BLOCKED',
        }),
      );
    });

    it('deletes an ACTIVE project with no tasks', async () => {
      prisma.project.findUnique.mockResolvedValue(
        baseProjectEntity({ status: 'ACTIVE', _count: { tasks: 0 } }),
      );
      prisma.project.delete.mockResolvedValue({ id: BigInt(200) });

      const res = await projectsService.remove(200, actor, ctx);
      expect(res.message).toContain('DhakaPay Gateway');
      expect(auditLogsService.record).toHaveBeenCalledWith(
        expect.objectContaining({
          module: 'PROJECTS',
          action: 'DELETE',
        }),
      );
    });

    it('rejects non-http/https resource URLs', async () => {
      prisma.project.findUnique.mockResolvedValue({
        id: BigInt(200),
        name: 'DhakaPay Gateway',
        status: 'ACTIVE',
      });

      await expect(
        resourceService.add(
          200,
          {
            resourceType: 'OTHER',
            displayName: 'Invalid Link',
            url: 'javascript:alert(1)',
          },
          actor,
          ctx,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('creates and completes milestones with completedAt tracking', async () => {
      prisma.project.findUnique.mockResolvedValue({
        id: BigInt(200),
        name: 'DhakaPay Gateway',
        status: 'ACTIVE',
      });
      prisma.projectMilestone.create.mockResolvedValue({
        id: BigInt(1),
        projectId: BigInt(200),
        title: 'Backend API',
        description: null,
        dueDate: new Date('2026-12-01T00:00:00Z'),
        status: 'COMPLETED',
        completedAt: new Date('2026-11-28T00:00:00Z'),
        createdBy: { id: BigInt(1), fullName: 'Asaduzzaman Noor' },
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      const ms = await milestoneService.create(
        200,
        {
          title: 'Backend API',
          dueDate: '2026-12-01T00:00:00Z',
          status: 'COMPLETED',
        },
        actor,
        ctx,
      );

      expect(ms.status).toBe('COMPLETED');
      expect(ms.completedAt).toBeInstanceOf(Date);
    });
  });
});
