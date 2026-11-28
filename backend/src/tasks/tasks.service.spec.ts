import {
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { TasksService } from './tasks.service';
import { TaskAuthorizationService } from './services/task-authorization.service';
import { TaskCollaborationService } from './services/task-collaboration.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { AuthorizationService } from '../authorization/authorization.service';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import { PERMISSIONS } from '../common/enums/permission.enum';
import { UserStatus } from '../common/enums/user-status.enum';

describe('TasksModule (20 Authorization & Workflow Scenarios)', () => {
  let tasksService: TasksService;
  let taskAuth: TaskAuthorizationService;
  let collaborationService: TaskCollaborationService;
  let prisma: {
    user: { findUnique: jest.Mock; findMany: jest.Mock };
    project: { findUnique: jest.Mock; findMany: jest.Mock };
    task: {
      findUnique: jest.Mock;
      findMany: jest.Mock;
      count: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
    taskAssignment: {
      create: jest.Mock;
      updateMany: jest.Mock;
      findMany: jest.Mock;
    };
    taskComment: {
      findFirst: jest.Mock;
      findMany: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
    taskAttachment: {
      findFirst: jest.Mock;
      findMany: jest.Mock;
      create: jest.Mock;
      delete: jest.Mock;
    };
    userPermission: {
      findFirst: jest.Mock;
      findUnique: jest.Mock;
      findMany: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
    permission: { findUnique: jest.Mock };
    auditLog: { create: jest.Mock; findMany: jest.Mock };
    $transaction: jest.Mock;
  };
  let auditLogsService: { record: jest.Mock };
  let authorizationService: {
    getEffectivePermissions: jest.Mock;
    getScopedProjectIds: jest.Mock;
  };

  const makeActor = (
    id: number,
    fullName: string,
    roleName: string,
    isProtected = false,
  ): AuthenticatedUser => ({
    id,
    fullName,
    email: `${fullName.toLowerCase().replace(/\s+/g, '.')}@pointfex.com.bd`,
    phone: null,
    profilePicture: null,
    roleId: id,
    roleName,
    status: UserStatus.ACTIVE,
    isProtected,
    permissions: [],
  });

  const ceoActor = makeActor(1, 'Asaduzzaman Noor', 'CEO', true);
  const ctoActor = makeActor(2, 'Tariqul Islam', 'CTO');
  const cfoActor = makeActor(3, 'Kamrul Hasan', 'CFO');
  const pmRafiq = makeActor(4, 'Rafiqul Alam', 'Project Manager');
  const pmOther = makeActor(5, 'Farhana Yasmin', 'Project Manager');
  const devTanvir = makeActor(6, 'Tanvir Ahmed', 'Developer');
  const devSadia = makeActor(7, 'Sadia Rahman', 'Developer');
  const devOutsider = makeActor(8, 'Mehedi Hasan', 'Developer');

  const ctx = { ipAddress: '127.0.0.1', userAgent: 'JestSpec' };

  const activeProject10 = {
    id: BigInt(10),
    name: 'DhakaPay Gateway',
    status: 'ACTIVE',
    teamId: BigInt(100),
    team: {
      id: BigInt(100),
      name: 'DhakaPay Squad',
      status: 'ACTIVE',
      pmId: BigInt(pmRafiq.id),
      pm: { fullName: pmRafiq.fullName },
      members: [
        { userId: BigInt(devTanvir.id) },
        { userId: BigInt(devSadia.id) },
      ],
    },
    teamSnapshot: null,
  };

  const makeTaskEntity = (overrides: Record<string, unknown> = {}) => {
    const assignedToId =
      (overrides.assignedToId as bigint | undefined) ?? BigInt(devTanvir.id);
    const assignedToUser =
      (overrides.assignedTo as Record<string, unknown> | undefined) ?? {
        id: BigInt(devTanvir.id),
        fullName: devTanvir.fullName,
        email: devTanvir.email,
        profilePicture: null,
        role: { name: 'Developer' },
      };
    const projectVal =
      'project' in overrides ? overrides.project : activeProject10;
    const projectIdVal =
      'projectId' in overrides
        ? (overrides.projectId as bigint | null)
        : BigInt(10);

    return {
      id: BigInt(500),
      taskNumber: 'TSK-1500',
      title: 'Implement Webhook Security',
      description: 'Verify bKash HMAC callbacks',
      projectId: projectIdVal,
      assignedToId,
      priority: 'HIGH',
      status: 'TODO',
      deadline: new Date('2026-12-20T17:00:00Z'),
      completedAt: null,
      cancelledAt: null,
      createdAt: new Date('2026-11-27T10:00:00Z'),
      updatedAt: new Date('2026-11-27T10:00:00Z'),
      project: projectVal,
      assignedTo: assignedToUser,
      assignments:
        (overrides.assignments as Array<Record<string, unknown>> | undefined) ?? [
        {
          id: BigInt(1),
          taskId: BigInt(500),
          assignedById: BigInt(pmRafiq.id),
          assignedToId,
          assignmentNote: 'Initial PM assignment',
          assignedAt: new Date('2026-11-27T10:00:00Z'),
          isCurrent: true,
          assignedBy: {
            id: BigInt(pmRafiq.id),
            fullName: pmRafiq.fullName,
            email: pmRafiq.email,
            profilePicture: null,
            role: { name: 'Project Manager' },
          },
          assignedTo: assignedToUser,
        },
      ],
      comments: [],
      attachments: [],
      _count: (overrides._count as Record<string, number>) ?? {
        comments: 0,
        attachments: 0,
        assignments: 1,
      },
      ...overrides,
    };
  };

  const userEntityFor = (actor: AuthenticatedUser) => ({
    id: BigInt(actor.id),
    fullName: actor.fullName,
    email: actor.email,
    profilePicture: null,
    status: UserStatus.ACTIVE,
    isProtected: actor.isProtected,
    role: { id: BigInt(actor.roleId), name: actor.roleName },
  });

  const configureActorPermissions = (
    actorId: number,
    slugs: string[],
    scopedManageProjects: 'ALL' | number[] = [],
    scopedDelegateProjects: 'ALL' | number[] = [],
    pmProjects: Array<{ id: bigint }> = [],
  ) => {
    authorizationService.getEffectivePermissions.mockImplementation(
      async (uid: number) => (uid === actorId ? slugs : []),
    );
    authorizationService.getScopedProjectIds.mockImplementation(
      async (uid: number, slug: string) => {
        if (uid !== actorId) return [];
        if (slug === PERMISSIONS.TASKS_MANAGE_TEAM_TASKS)
          return scopedManageProjects;
        if (slug === PERMISSIONS.TASKS_DELEGATE) return scopedDelegateProjects;
        return [];
      },
    );
    prisma.project.findMany.mockResolvedValue(pmProjects);
  };

  beforeEach(() => {
    prisma = {
      user: {
        findUnique: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
      },
      project: {
        findUnique: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
      },
      task: {
        findUnique: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      taskAssignment: {
        create: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findMany: jest.fn().mockResolvedValue([]),
      },
      taskComment: {
        findFirst: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      taskAttachment: {
        findFirst: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn(),
        delete: jest.fn(),
      },
      userPermission: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      permission: { findUnique: jest.fn() },
      auditLog: {
        create: jest.fn().mockResolvedValue({ id: BigInt(1) }),
        findMany: jest.fn().mockResolvedValue([]),
      },
      $transaction: jest.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb(prisma),
      ),
    };

    auditLogsService = {
      record: jest.fn().mockResolvedValue(undefined),
    };

    authorizationService = {
      getEffectivePermissions: jest.fn().mockResolvedValue([]),
      getScopedProjectIds: jest.fn().mockResolvedValue([]),
    };

    taskAuth = new TaskAuthorizationService(
      prisma as unknown as PrismaService,
      authorizationService as unknown as AuthorizationService,
    );
    tasksService = new TasksService(
      prisma as unknown as PrismaService,
      auditLogsService as unknown as AuditLogsService,
      taskAuth,
    );
    collaborationService = new TaskCollaborationService(
      prisma as unknown as PrismaService,
      taskAuth,
    );
  });

  // Scenario 1: CEO assigns a task to CTO (general task)
  it('1. CEO assigns a general company task to CTO', async () => {
    configureActorPermissions(
      ceoActor.id,
      Object.values(PERMISSIONS),
      'ALL',
      'ALL',
    );
    prisma.user.findUnique.mockResolvedValue(userEntityFor(ctoActor));
    prisma.task.create.mockResolvedValue({ id: BigInt(101) });
    prisma.task.update.mockResolvedValue({ id: BigInt(101) });
    prisma.task.findUnique.mockResolvedValue(
      makeTaskEntity({
        id: BigInt(101),
        taskNumber: 'TSK-1101',
        projectId: null,
        project: null,
        assignedToId: BigInt(ctoActor.id),
        assignedTo: userEntityFor(ctoActor),
      }),
    );

    const created = await tasksService.create(
      {
        title: 'Cloud DR Architecture Review',
        assignedToId: ctoActor.id,
        projectId: null,
        priority: 'HIGH',
      },
      ceoActor,
      ctx,
    );

    expect(created.projectId).toBeNull();
    expect(created.assignedToId).toBe(ctoActor.id);
    expect(prisma.taskAssignment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          assignedById: BigInt(ceoActor.id),
          assignedToId: BigInt(ctoActor.id),
          isCurrent: true,
        }),
      }),
    );
  });

  // Scenario 2: CTO assigns a task to CFO
  it('2. CTO with executive task permissions assigns a task to CFO', async () => {
    configureActorPermissions(
      ctoActor.id,
      [
        PERMISSIONS.TASKS_VIEW,
        PERMISSIONS.TASKS_VIEW_ALL,
        PERMISSIONS.TASKS_CREATE,
        PERMISSIONS.TASKS_ASSIGN_TO_PM,
        PERMISSIONS.TASKS_ASSIGN_GENERAL,
      ],
    );
    prisma.user.findUnique.mockResolvedValue(userEntityFor(cfoActor));
    prisma.task.create.mockResolvedValue({ id: BigInt(102) });
    prisma.task.findUnique.mockResolvedValue(
      makeTaskEntity({
        id: BigInt(102),
        taskNumber: 'TSK-1102',
        projectId: null,
        project: null,
        assignedToId: BigInt(cfoActor.id),
        assignedTo: userEntityFor(cfoActor),
      }),
    );

    const res = await tasksService.create(
      { title: 'Approve Q1 AWS Spend', assignedToId: cfoActor.id },
      ctoActor,
      ctx,
    );
    expect(res.assignedToId).toBe(cfoActor.id);
  });

  // Scenario 3 & 4: CTO assigns to PM and directly to Developer
  it('3 & 4. CTO assigns tasks to PM and directly to Developer', async () => {
    configureActorPermissions(ctoActor.id, [
      PERMISSIONS.TASKS_VIEW,
      PERMISSIONS.TASKS_VIEW_ALL,
      PERMISSIONS.TASKS_CREATE,
      PERMISSIONS.TASKS_ASSIGN_TO_PM,
      PERMISSIONS.TASKS_ASSIGN_TO_MEMBER,
    ]);

    prisma.project.findUnique.mockResolvedValue(activeProject10);
    prisma.user.findUnique.mockResolvedValueOnce(userEntityFor(pmRafiq));
    prisma.task.create.mockResolvedValue({ id: BigInt(103) });
    prisma.task.findUnique.mockResolvedValue(
      makeTaskEntity({
        id: BigInt(103),
        assignedToId: BigInt(pmRafiq.id),
        assignedTo: userEntityFor(pmRafiq),
      }),
    );

    const pmTask = await tasksService.create(
      { title: 'Coordinate Release', projectId: 10, assignedToId: pmRafiq.id },
      ctoActor,
      ctx,
    );
    expect(pmTask.assignedToId).toBe(pmRafiq.id);

    prisma.user.findUnique.mockResolvedValueOnce(userEntityFor(devTanvir));
    prisma.task.findUnique.mockResolvedValue(
      makeTaskEntity({
        id: BigInt(104),
        assignedToId: BigInt(devTanvir.id),
      }),
    );
    const devTask = await tasksService.create(
      { title: 'Direct Security Patch', projectId: 10, assignedToId: devTanvir.id },
      ctoActor,
      ctx,
    );
    expect(devTask.assignedToId).toBe(devTanvir.id);
  });

  // Scenario 5 & 18: PM assigns project task to team member; rejects non-team outsider
  it('5 & 18. PM assigns project task to team member and enforces project-team membership', async () => {
    configureActorPermissions(
      pmRafiq.id,
      [
        PERMISSIONS.TASKS_VIEW,
        PERMISSIONS.TASKS_CREATE,
        PERMISSIONS.TASKS_ASSIGN_TO_MEMBER,
      ],
      [],
      [],
      [{ id: BigInt(10) }],
    );

    prisma.project.findUnique.mockResolvedValue(activeProject10);

    // Outsider rejected
    prisma.user.findUnique.mockResolvedValueOnce(userEntityFor(devOutsider));
    await expect(
      tasksService.create(
        { title: 'Invalid Assignee Task', projectId: 10, assignedToId: devOutsider.id },
        pmRafiq,
        ctx,
      ),
    ).rejects.toThrow(BadRequestException);

    // Team member accepted
    prisma.user.findUnique.mockResolvedValueOnce(userEntityFor(devTanvir));
    prisma.task.create.mockResolvedValue({ id: BigInt(105) });
    prisma.task.findUnique.mockResolvedValue(makeTaskEntity({ id: BigInt(105) }));
    const created = await tasksService.create(
      { title: 'Build Webhook Handler', projectId: 10, assignedToId: devTanvir.id },
      pmRafiq,
      ctx,
    );
    expect(created.assignedToId).toBe(devTanvir.id);
  });

  // Scenario 6 & 16: PM delegates/reassigns task preserving previous assignment records
  it('6 & 16. Reassignment marks old assignment not current and inserts new assignment record', async () => {
    configureActorPermissions(
      pmRafiq.id,
      [
        PERMISSIONS.TASKS_VIEW,
        PERMISSIONS.TASKS_ASSIGN_TO_MEMBER,
        PERMISSIONS.TASKS_DELEGATE,
      ],
      [],
      [],
      [{ id: BigInt(10) }],
    );

    const existing = makeTaskEntity({ assignedToId: BigInt(devTanvir.id) });
    const reassigned = makeTaskEntity({
      assignedToId: BigInt(devSadia.id),
      assignedTo: userEntityFor(devSadia),
      assignments: [
        ...existing.assignments.map((a) => ({ ...a, isCurrent: false })),
        {
          id: BigInt(2),
          taskId: BigInt(500),
          assignedById: BigInt(pmRafiq.id),
          assignedToId: BigInt(devSadia.id),
          assignmentNote: 'Handoff to Sadia',
          assignedAt: new Date(),
          isCurrent: true,
          assignedBy: userEntityFor(pmRafiq),
          assignedTo: userEntityFor(devSadia),
        },
      ],
    });

    prisma.task.findUnique
      .mockResolvedValueOnce(existing)
      .mockResolvedValueOnce(reassigned);
    prisma.project.findUnique.mockResolvedValue(activeProject10);
    prisma.user.findUnique.mockResolvedValue(userEntityFor(devSadia));

    const res = await tasksService.assign(
      500,
      { assignedToId: devSadia.id, assignmentNote: 'Handoff to Sadia' },
      pmRafiq,
      ctx,
    );

    expect(prisma.taskAssignment.updateMany).toHaveBeenCalledWith({
      where: { taskId: existing.id, isCurrent: true },
      data: { isCurrent: false },
    });
    expect(prisma.taskAssignment.create).toHaveBeenCalled();
    expect(res.assignments.length).toBe(2);
    expect(res.assignedToId).toBe(devSadia.id);
  });

  // Scenario 7 & 8: Developer updates own task, blocked from another developer's task
  it('7 & 8. Developer updates own task status, blocked from updating another developer task', async () => {
    configureActorPermissions(devTanvir.id, [
      PERMISSIONS.TASKS_VIEW,
      PERMISSIONS.TASKS_CHANGE_STATUS,
    ]);

    const ownTask = makeTaskEntity({
      assignedToId: BigInt(devTanvir.id),
      status: 'TODO',
    });
    const ownUpdated = makeTaskEntity({
      assignedToId: BigInt(devTanvir.id),
      status: 'IN_PROGRESS',
    });

    prisma.task.findUnique
      .mockResolvedValueOnce(ownTask)
      .mockResolvedValueOnce(ownUpdated);
    const updated = await tasksService.changeStatus(
      500,
      { status: 'IN_PROGRESS' },
      devTanvir,
      ctx,
    );
    expect(updated.status).toBe('IN_PROGRESS');

    // Another developer's task
    const otherTask = makeTaskEntity({
      assignedToId: BigInt(devSadia.id),
      assignedTo: userEntityFor(devSadia),
      status: 'TODO',
    });
    prisma.task.findUnique.mockResolvedValueOnce(otherTask);
    await expect(
      tasksService.changeStatus(500, { status: 'IN_PROGRESS' }, devTanvir, ctx),
    ).rejects.toThrow(ForbiddenException);
  });

  // Scenario 9 & 10: Scoped delegation allows developer to assign within Project 10, blocked without grant or on Project 20
  it('9 & 10. Developer with scoped delegation can delegate in Project 10 but not without grant or in another project', async () => {
    // Dev Tanvir with scoped tasks.delegate on project 10 ONLY
    configureActorPermissions(
      devTanvir.id,
      [PERMISSIONS.TASKS_VIEW, PERMISSIONS.TASKS_DELEGATE],
      [],
      [10],
    );

    prisma.project.findUnique.mockResolvedValue(activeProject10);
    prisma.user.findUnique.mockResolvedValue(userEntityFor(devSadia));
    const existing = makeTaskEntity({ assignedToId: BigInt(devTanvir.id) });
    prisma.task.findUnique
      .mockResolvedValueOnce(existing)
      .mockResolvedValueOnce(
        makeTaskEntity({
          assignedToId: BigInt(devSadia.id),
          assignedTo: userEntityFor(devSadia),
        }),
      );

    const res = await tasksService.assign(
      500,
      { assignedToId: devSadia.id, assignmentNote: 'Peer delegation' },
      devTanvir,
      ctx,
    );
    expect(res.assignedToId).toBe(devSadia.id);

    // Same developer attempting to create/delegate in Project 20 (NOT in scope)
    prisma.project.findUnique.mockResolvedValueOnce({
      ...activeProject10,
      id: BigInt(20),
      name: 'Other Project',
    });
    await expect(
      tasksService.create(
        { title: 'Unauthorized Project Task', projectId: 20, assignedToId: devSadia.id },
        devTanvir,
        ctx,
      ),
    ).rejects.toThrow(ForbiddenException);

    // Sadia WITHOUT delegation permission attempting reassignment
    configureActorPermissions(devSadia.id, [
      PERMISSIONS.TASKS_VIEW,
      PERMISSIONS.TASKS_CHANGE_STATUS,
    ]);
    prisma.task.findUnique.mockResolvedValueOnce(
      makeTaskEntity({ assignedToId: BigInt(devSadia.id) }),
    );
    await expect(
      tasksService.assign(500, { assignedToId: devTanvir.id }, devSadia, ctx),
    ).rejects.toThrow(ForbiddenException);
  });

  // Scenario 11: PM attempts to manage a project they do not manage
  it('11. PM cannot manage tasks in a project they do not manage', async () => {
    configureActorPermissions(
      pmOther.id,
      [
        PERMISSIONS.TASKS_VIEW,
        PERMISSIONS.TASKS_CREATE,
        PERMISSIONS.TASKS_ASSIGN_TO_MEMBER,
        PERMISSIONS.TASKS_REVIEW,
      ],
      [],
      [],
      [{ id: BigInt(99) }], // pmOther only manages project 99, NOT 10
    );

    prisma.project.findUnique.mockResolvedValue(activeProject10);
    prisma.user.findUnique.mockResolvedValue(userEntityFor(devTanvir));

    await expect(
      tasksService.create(
        { title: 'Cross-PM Intrusion', projectId: 10, assignedToId: devTanvir.id },
        pmOther,
        ctx,
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  // Scenario 12, 13, 14: Review workflow & self-approval for PM/delegated vs regular dev
  it('12, 13 & 14. Regular dev cannot self-approve, whereas PM/C-level/delegated dev can approve own task', async () => {
    // 12: Regular developer submits for review
    configureActorPermissions(devTanvir.id, [
      PERMISSIONS.TASKS_VIEW,
      PERMISSIONS.TASKS_CHANGE_STATUS,
      PERMISSIONS.TASKS_SUBMIT_REVIEW,
    ]);

    const inProg = makeTaskEntity({ status: 'IN_PROGRESS' });
    const inRev = makeTaskEntity({ status: 'IN_REVIEW' });
    prisma.task.findUnique
      .mockResolvedValueOnce(inProg)
      .mockResolvedValueOnce(inRev);

    const submitted = await tasksService.submitForReview(
      500,
      { note: 'Ready for QA' },
      devTanvir,
      ctx,
    );
    expect(submitted.status).toBe('IN_REVIEW');

    // 13: Regular developer self-approval is blocked
    prisma.task.findUnique.mockResolvedValueOnce(inRev);
    await expect(
      tasksService.reviewTask(500, { decision: 'APPROVE' }, devTanvir, ctx),
    ).rejects.toThrow(ForbiddenException);

    // 13b: PM self-approval on own project task is allowed
    configureActorPermissions(
      pmRafiq.id,
      [PERMISSIONS.TASKS_VIEW, PERMISSIONS.TASKS_REVIEW],
      [],
      [],
      [{ id: BigInt(10) }],
    );
    const pmOwnInRev = makeTaskEntity({
      assignedToId: BigInt(pmRafiq.id),
      assignedTo: userEntityFor(pmRafiq),
      status: 'IN_REVIEW',
    });
    const pmOwnCompleted = makeTaskEntity({
      assignedToId: BigInt(pmRafiq.id),
      assignedTo: userEntityFor(pmRafiq),
      status: 'COMPLETED',
      completedAt: new Date(),
    });
    prisma.task.findUnique
      .mockResolvedValueOnce(pmOwnInRev)
      .mockResolvedValueOnce(pmOwnCompleted);

    const selfApproved = await tasksService.reviewTask(
      500,
      { decision: 'APPROVE' },
      pmRafiq,
      ctx,
    );
    expect(selfApproved.status).toBe('COMPLETED');

    // 14: PM approves developer's submitted task
    const completedTask = makeTaskEntity({
      status: 'COMPLETED',
      completedAt: new Date(),
    });
    prisma.task.findUnique
      .mockResolvedValueOnce(inRev)
      .mockResolvedValueOnce(completedTask);

    const approved = await tasksService.reviewTask(
      500,
      { decision: 'APPROVE', feedback: 'LGTM' },
      pmRafiq,
      ctx,
    );
    expect(approved.status).toBe('COMPLETED');
  });

  // Scenario 15: Unauthorized employee accessing a task directly via API
  it('15. Unauthorized employee receives ForbiddenException and logs UNAUTHORIZED_ACCESS', async () => {
    configureActorPermissions(devOutsider.id, [PERMISSIONS.TASKS_VIEW]);
    prisma.task.findUnique.mockResolvedValueOnce(
      makeTaskEntity({ assignedToId: BigInt(devTanvir.id) }),
    );

    await expect(
      tasksService.findOne(500, devOutsider, ctx),
    ).rejects.toThrow(ForbiddenException);
    expect(auditLogsService.record).toHaveBeenCalledWith(
      expect.objectContaining({
        module: 'TASKS',
        action: 'UNAUTHORIZED_ACCESS',
      }),
    );
  });

  // Scenario 17: General/company task without project works cleanly
  it('17. General/company tasks work without projectId', async () => {
    configureActorPermissions(
      ctoActor.id,
      [
        PERMISSIONS.TASKS_VIEW,
        PERMISSIONS.TASKS_VIEW_ALL,
        PERMISSIONS.TASKS_CREATE,
        PERMISSIONS.TASKS_ASSIGN_TO_MEMBER,
        PERMISSIONS.TASKS_ASSIGN_GENERAL,
      ],
    );
    prisma.user.findUnique.mockResolvedValue(userEntityFor(devTanvir));
    prisma.task.create.mockResolvedValue({ id: BigInt(177) });
    prisma.task.findUnique.mockResolvedValue(
      makeTaskEntity({
        id: BigInt(177),
        projectId: null,
        project: null,
      }),
    );

    const generalTask = await tasksService.create(
      {
        title: 'Security Audit Readiness',
        projectId: null,
        assignedToId: devTanvir.id,
      },
      ctoActor,
      ctx,
    );
    expect(generalTask.projectId).toBeNull();
    expect(generalTask.project).toBeNull();
  });

  // Scenario 19 & 20: My Tasks scopes strictly to logged-in user; unauthorized users blocked from Task Management
  it('19 & 20. My Tasks filters strictly by assignedToId and Task Management rejects users without management permissions', async () => {
    configureActorPermissions(devTanvir.id, [PERMISSIONS.TASKS_VIEW]);

    await tasksService.getMyTasks({}, devTanvir);
    expect(prisma.task.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { AND: [{ assignedToId: BigInt(devTanvir.id) }] },
      }),
    );

    await expect(
      tasksService.getManagedTasks({}, devTanvir),
    ).rejects.toThrow(ForbiddenException);
  });

  // Collaboration check: Comment & Attachment permissions
  it('Collaboration: allows authorized assignee to post comment and rejects invalid attachment URL', async () => {
    configureActorPermissions(devTanvir.id, [
      PERMISSIONS.TASKS_VIEW,
      PERMISSIONS.TASKS_MANAGE_COMMENTS,
      PERMISSIONS.TASKS_MANAGE_ATTACHMENTS,
    ]);
    prisma.task.findUnique.mockResolvedValue(makeTaskEntity());
    prisma.taskComment.create.mockResolvedValue({
      id: BigInt(1),
      taskId: BigInt(500),
      userId: BigInt(devTanvir.id),
      content: 'Implemented HMAC verification',
      createdAt: new Date(),
      updatedAt: new Date(),
      user: userEntityFor(devTanvir),
    });

    const comment = await collaborationService.addComment(
      500,
      { content: 'Implemented HMAC verification' },
      devTanvir,
      ctx,
    );
    expect(comment.content).toBe('Implemented HMAC verification');

    await expect(
      collaborationService.addAttachment(
        500,
        { fileName: 'Bad Link', fileUrl: 'javascript:alert(1)' },
        devTanvir,
        ctx,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('C-level & PM filters: supports assignedByMe, assignedToRoleId, and pre-populates team members in PM overview', async () => {
    configureActorPermissions(ctoActor.id, [
      PERMISSIONS.TASKS_VIEW,
      PERMISSIONS.TASKS_VIEW_ALL,
    ]);

    await tasksService.getManagedTasks(
      { assignedByMe: true, assignedToRoleId: 7 },
      ctoActor,
    );

    expect(prisma.task.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          AND: expect.arrayContaining([
            { assignedTo: { roleId: BigInt(7) } },
            {
              assignments: {
                some: { isCurrent: true, assignedById: BigInt(ctoActor.id) },
              },
            },
          ]),
        },
      }),
    );

    configureActorPermissions(
      pmRafiq.id,
      [
        PERMISSIONS.TASKS_VIEW,
        PERMISSIONS.TASKS_CREATE,
        PERMISSIONS.TASKS_MANAGE_TEAM_TASKS,
      ],
      'ALL',
      [],
      [{ id: BigInt(10) }],
    );
    prisma.project.findMany
      .mockResolvedValueOnce([{ id: BigInt(10) }])
      .mockResolvedValueOnce([
        {
          team: {
            members: [
              { user: userEntityFor(devTanvir) },
              { user: userEntityFor(devSadia) },
            ],
          },
        },
      ]);
    prisma.task.findMany.mockResolvedValueOnce([]);

    const ov = await tasksService.getManagementOverview(pmRafiq);
    expect(ov.scope).toBe('PROJECT_MANAGER');
    expect(ov.tasksByAssignee.map((a) => a.user.id)).toEqual(
      expect.arrayContaining([devTanvir.id, devSadia.id]),
    );
  });
});
