import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import {
  computeXpForWeight,
  getEvaluationPeriodBounds,
  TASK_WEIGHT_PRESETS,
} from './performance.constants';
import { XpCalculationService } from './services/xp-calculation.service';
import { TaskEvaluationService } from './services/task-evaluation.service';
import { TaskWeightReviewService } from './services/task-weight-review.service';
import { WeeklyKpiService } from './services/weekly-kpi.service';
import { DisciplinaryService } from './services/disciplinary.service';
import { ExecutiveEvaluationService } from './services/executive-evaluation.service';
import { PERMISSIONS } from '../common/enums/permission.enum';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import { UserStatus } from '../common/enums/user-status.enum';

describe('Performance & HR Module (Business Rules, Calculations & Security)', () => {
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
  const chroActor = makeActor(3, 'Nusrat Jahan', 'CHRO');
  const cpoActor = makeActor(4, 'Farhan Mahmud', 'CPO');
  const pmRafiq = makeActor(5, 'Rafiqul Alam', 'Project Manager');
  const pmOther = makeActor(6, 'Farhana Yasmin', 'Project Manager');
  const devTanvir = makeActor(7, 'Tanvir Ahmed', 'Developer');

  describe('1. Evaluation Week Boundary (Wednesday 6:30 PM Asia/Dhaka)', () => {
    it('routes Wednesday 18:29 Dhaka to the previous week and 18:30 Dhaka to the new week', () => {
      // 18:29 Asia/Dhaka = 12:29 UTC on Wed 2026-11-25
      const justBefore = new Date(Date.UTC(2026, 10, 25, 12, 29, 0));
      const beforeBounds = getEvaluationPeriodBounds(justBefore);
      expect(beforeBounds.periodKey).toBe('2026-11-18');
      expect(beforeBounds.timezone).toBe('Asia/Dhaka');

      // 18:30 Asia/Dhaka = 12:30 UTC on Wed 2026-11-25
      const exactBoundary = new Date(Date.UTC(2026, 10, 25, 12, 30, 0));
      const newBounds = getEvaluationPeriodBounds(exactBoundary);
      expect(newBounds.periodKey).toBe('2026-11-25');
      expect(
        newBounds.endAt.getTime() - newBounds.startAt.getTime(),
      ).toBe(7 * 24 * 60 * 60 * 1000);
    });
  });

  describe('2. Task Weight Presets & XP Calculation', () => {
    it('computes exact preset weights and XP formulas', () => {
      expect(TASK_WEIGHT_PRESETS.SMALL).toBe(1);
      expect(TASK_WEIGHT_PRESETS.MEDIUM).toBe(3);
      expect(TASK_WEIGHT_PRESETS.LARGE).toBe(5);
      expect(TASK_WEIGHT_PRESETS.CRITICAL).toBe(7);

      expect(computeXpForWeight(1)).toBe(10);
      expect(computeXpForWeight(3)).toBe(30);
      expect(computeXpForWeight(5)).toBe(50);
      expect(computeXpForWeight(7)).toBe(70);
      expect(computeXpForWeight(4.5)).toBe(45);
    });

    it('reconciles XP idempotently (no double award), posts +20/-40 deltas on weight change, and reverses on reopen', async () => {
      const createdTxs: Array<Record<string, unknown>> = [];
      let currentUserBalance = 100;
      let netCreditedForTask = 0;
      let currentTaskStatus = 'COMPLETED';
      let currentWeightStatus = 'APPROVED';
      let currentApprovedWeight: number | null = 5;
      let lastNewWeight: number | null = null;

      const txMock = {
        $queryRaw: jest.fn().mockResolvedValue([{ id: BigInt(10) }]),
        task: {
          findUnique: jest.fn().mockImplementation(async () => ({
            id: BigInt(10),
            taskNumber: 'TSK-1010',
            status: currentTaskStatus,
            assignedToId: BigInt(devTanvir.id),
            taskWeight: {
              status: currentWeightStatus,
              approvedWeight: currentApprovedWeight,
            },
            assignedTo: {
              id: BigInt(devTanvir.id),
              fullName: devTanvir.fullName,
              xpBalance: currentUserBalance,
            },
          })),
        },
        xpTransaction: {
          aggregate: jest
            .fn()
            .mockImplementation(async () => ({ _sum: { xpDelta: netCreditedForTask } })),
          findFirst: jest.fn().mockImplementation(async () =>
            lastNewWeight !== null ? { newWeight: lastNewWeight } : null,
          ),
          create: jest.fn().mockImplementation(async ({ data }) => {
            createdTxs.push(data);
            netCreditedForTask += data.xpDelta;
            lastNewWeight = data.newWeight;
            return { id: BigInt(createdTxs.length), ...data };
          }),
        },
        user: {
          update: jest.fn().mockImplementation(async ({ data }) => {
            currentUserBalance = data.xpBalance;
            return {};
          }),
        },
        auditLog: { create: jest.fn().mockResolvedValue({}) },
      };

      const service = new XpCalculationService({} as never);
      const actorCtx = {
        id: BigInt(chroActor.id),
        fullName: chroActor.fullName,
        email: chroActor.email,
        roleName: chroActor.roleName,
      };

      // First reconciliation awards +50 XP
      await service.reconcileTaskXpInTx(txMock as never, BigInt(10), actorCtx);
      expect(currentUserBalance).toBe(150);
      expect(createdTxs[0].transactionType).toBe('TASK_COMPLETION');
      expect(createdTxs[0].xpDelta).toBe(50);

      // Concurrent duplicate call writes nothing
      const dup = await service.reconcileTaskXpInTx(
        txMock as never,
        BigInt(10),
        actorCtx,
      );
      expect(dup).toBeNull();
      expect(createdTxs).toHaveLength(1);
      expect(currentUserBalance).toBe(150);

      // Weight raised 5 -> 7 => +20 XP adjustment
      currentApprovedWeight = 7;
      await service.reconcileTaskXpInTx(txMock as never, BigInt(10), actorCtx);
      expect(currentUserBalance).toBe(170);
      expect(createdTxs[1].transactionType).toBe('TASK_WEIGHT_ADJUSTMENT');
      expect(createdTxs[1].xpDelta).toBe(20);

      // Weight lowered 7 -> 3 => -40 XP adjustment
      currentApprovedWeight = 3;
      await service.reconcileTaskXpInTx(txMock as never, BigInt(10), actorCtx);
      expect(currentUserBalance).toBe(130);
      expect(createdTxs[2].transactionType).toBe('TASK_WEIGHT_ADJUSTMENT');
      expect(createdTxs[2].xpDelta).toBe(-40);

      // Task reopened => TASK_COMPLETION_REVERSAL (-30 XP)
      currentTaskStatus = 'IN_PROGRESS';
      await service.reconcileTaskXpInTx(txMock as never, BigInt(10), actorCtx);
      expect(currentUserBalance).toBe(100);
      expect(createdTxs[3].transactionType).toBe('TASK_COMPLETION_REVERSAL');
      expect(createdTxs[3].xpDelta).toBe(-30);

      // Completed task with PENDING weight also awards provisional XP immediately
      currentTaskStatus = 'COMPLETED';
      currentWeightStatus = 'PENDING';
      currentApprovedWeight = null;
      (txMock.task.findUnique as jest.Mock).mockImplementationOnce(async () => ({
        id: BigInt(11),
        taskNumber: 'TSK-1011',
        status: 'COMPLETED',
        assignedToId: BigInt(devTanvir.id),
        taskWeight: {
          status: 'PENDING',
          proposedWeight: 5,
          approvedWeight: null,
        },
        assignedTo: {
          id: BigInt(devTanvir.id),
          fullName: devTanvir.fullName,
          xpBalance: currentUserBalance,
        },
      }));
      netCreditedForTask = 0;
      lastNewWeight = null;
      await service.reconcileTaskXpInTx(txMock as never, BigInt(11), actorCtx);
      expect(currentUserBalance).toBe(150);
      expect(createdTxs[4].transactionType).toBe('TASK_COMPLETION');
      expect(createdTxs[4].xpDelta).toBe(50);
    });

    it('blocks PM from approving their own proposed task weight', async () => {
      const authService = {
        getEffectivePermissions: jest
          .fn()
          .mockResolvedValue([PERMISSIONS.PERFORMANCE_REVIEW_TASK_WEIGHTS]),
      };
      const prismaMock = {
        taskWeight: {
          findUnique: jest.fn().mockResolvedValue({
            id: BigInt(1),
            taskId: BigInt(10),
            proposedWeight: 3,
            status: 'PENDING',
            proposedById: BigInt(pmRafiq.id),
            task: { id: BigInt(10), taskNumber: 'TSK-1', title: 'Test', status: 'TODO', assignedToId: BigInt(7) },
          }),
        },
      };
      const service = new TaskWeightReviewService(
        prismaMock as never,
        authService as never,
        {} as never,
      );

      await expect(
        service.reviewWeight(1, { decision: 'APPROVE' }, pmRafiq),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('3. Task Satisfaction Normalization & Executive Read/Approve', () => {
    const evalService = new TaskEvaluationService(
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );

    it('computes PM 100% by default, PM 40% + C-level 60% when 1 exec adjusts, and 30% each for 2 execs', () => {
      expect(
        evalService.computeWeightedOfficialScore([
          { component: 'PM', score: 80, weight: 1, approvalStatus: 'APPROVED' },
        ]),
      ).toBe(80);

      // 1 C-level adjusts (PM 40% = 32, CTO 60% = 54 => 86)
      expect(
        evalService.computeWeightedOfficialScore([
          { component: 'PM', score: 80, weight: 0.4, approvalStatus: 'APPROVED' },
          { component: 'CTO', score: 90, weight: 0.6, approvalStatus: 'APPROVED' },
        ]),
      ).toBe(86);

      // 2 C-levels adjust (PM 40% = 32, CTO 30% = 27, CFO 30% = 21 => 80)
      const score = evalService.computeWeightedOfficialScore([
        { component: 'PM', score: 80, weight: 0.4, approvalStatus: 'APPROVED' },
        { component: 'CTO', score: 90, weight: 0.3, approvalStatus: 'APPROVED' },
        { component: 'CPO', score: 80, weight: 0.15, approvalStatus: 'PROVISIONAL' },
        { component: 'CFO', score: 70, weight: 0.3, approvalStatus: 'APPROVED' },
      ]);
      expect(score).toBe(80);
    });

    it('scores C-level tasks equally (100% -> 50% each -> 25% each) and applies CEO deduction', () => {
      expect(
        evalService.computeWeightedOfficialScore(
          [{ component: 'CTO', score: 90, weight: 1, approvalStatus: 'APPROVED' }],
          { isCLevelTask: true },
        ),
      ).toBe(90);

      expect(
        evalService.computeWeightedOfficialScore(
          [
            { component: 'CTO', score: 90, weight: 0.5, approvalStatus: 'APPROVED' },
            { component: 'CHRO', score: 80, weight: 0.5, approvalStatus: 'APPROVED' },
          ],
          { isCLevelTask: true },
        ),
      ).toBe(85);

      expect(
        evalService.computeWeightedOfficialScore(
          [
            { component: 'CTO', score: 90, weight: 0.25, approvalStatus: 'APPROVED' },
            { component: 'CPO', score: 86, weight: 0.25, approvalStatus: 'APPROVED' },
            { component: 'CFO', score: 84, weight: 0.25, approvalStatus: 'APPROVED' },
            { component: 'CHRO', score: 80, weight: 0.25, approvalStatus: 'APPROVED' },
          ],
          { isCLevelTask: true, ceoDeduction: 5 },
        ),
      ).toBe(80);
    });

    it('blocks unrelated PMs from submitting satisfaction and blocks CEO from task-level Read/Approve', async () => {
      const authService = {
        getEffectivePermissions: jest.fn().mockResolvedValue([
          PERMISSIONS.PERFORMANCE_SUBMIT_TASK_EVALUATION,
          PERMISSIONS.PERFORMANCE_APPROVE_TASK_EVALUATION,
        ]),
        getScopedProjectIds: jest.fn().mockResolvedValue([]),
      };
      const prismaMock = {
        task: {
          findUnique: jest.fn().mockResolvedValue({
            id: BigInt(10),
            projectId: BigInt(20),
            status: 'COMPLETED',
            assignedToId: BigInt(devTanvir.id),
            assignedTo: { id: BigInt(devTanvir.id), fullName: devTanvir.fullName },
            project: {
              id: BigInt(20),
              teamId: BigInt(100),
              team: { id: BigInt(100), pmId: BigInt(pmRafiq.id) },
              teamSnapshot: null,
            },
            satisfactionSummary: null,
          }),
        },
      };

      const service = new TaskEvaluationService(
        prismaMock as never,
        authService as never,
        {} as never,
        {} as never,
      );

      await expect(
        service.submitPmSatisfaction(10, { score: 88 }, pmOther),
      ).rejects.toThrow(ForbiddenException);

      await expect(
        service.readApproveExecutiveComponent(10, ceoActor),
      ).rejects.toThrow(ForbiddenException);
    });

    it('rejects duplicate Read/Approve by the same executive role', async () => {
      const authService = {
        getEffectivePermissions: jest
          .fn()
          .mockResolvedValue([PERMISSIONS.PERFORMANCE_APPROVE_TASK_EVALUATION]),
      };
      const prismaMock = {
        task: {
          findUnique: jest.fn().mockResolvedValue({
            id: BigInt(10),
            taskNumber: 'TSK-10',
            status: 'COMPLETED',
            satisfactionSummary: {
              status: 'AVAILABLE',
              evaluatorScores: [
                {
                  id: BigInt(5),
                  component: 'CTO',
                  approvalStatus: 'APPROVED',
                  score: 85,
                },
              ],
            },
          }),
        },
      };
      const service = new TaskEvaluationService(
        prismaMock as never,
        authService as never,
        {} as never,
        {} as never,
      );

      await expect(
        service.readApproveExecutiveComponent(10, ctoActor),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('4. Weekly Multi-Squad KPI Aggregation & Inactivity Rules', () => {
    it('calculates multi-squad arithmetic mean excluding N/A squads ((80 + 90) / 2 = 85)', async () => {
      const squadUpserts: Array<{ teamId: bigint; rawKpi: number | null; status: string }> = [];
      let finalEmpKpi: { preDeductionKpi: number | null; finalKpi: number | null; status: string } | null = null;

      const txMock = {
        evaluationPeriod: {
          findUnique: jest.fn().mockResolvedValue({
            id: BigInt(1),
            startAt: new Date('2026-11-18T12:30:00Z'),
            endAt: new Date('2026-11-25T12:30:00Z'),
          }),
        },
        teamMember: {
          findMany: jest.fn().mockResolvedValue([
            { teamId: BigInt(1), team: { status: 'ACTIVE' } },
            { teamId: BigInt(2), team: { status: 'ACTIVE' } },
            { teamId: BigInt(3), team: { status: 'ACTIVE' } },
          ]),
        },
        team: { findMany: jest.fn().mockResolvedValue([]) },
        task: {
          findMany: jest.fn().mockResolvedValue([
            {
              project: { teamId: BigInt(1), teamSnapshot: null },
              satisfactionSummary: { status: 'AVAILABLE', officialScore: 80 },
            },
            {
              project: { teamId: BigInt(2), teamSnapshot: null },
              satisfactionSummary: { status: 'AVAILABLE', officialScore: 90 },
            },
          ]),
        },
        squadWeeklyKpi: {
          upsert: jest.fn().mockImplementation(async ({ create }) => {
            squadUpserts.push({
              teamId: create.teamId,
              rawKpi: create.rawKpi,
              status: create.status,
            });
            return create;
          }),
          deleteMany: jest.fn().mockResolvedValue({}),
        },
        disciplinaryAction: {
          aggregate: jest.fn().mockResolvedValue({ _sum: { deductionPoints: 0 } }),
        },
        employeeWeeklyKpi: {
          upsert: jest.fn().mockImplementation(async ({ create }) => {
            finalEmpKpi = create;
            return create;
          }),
        },
      };

      const service = new WeeklyKpiService({} as never);
      await service.recalculateEmployeeAndSquadKpiInTx(
        txMock as never,
        BigInt(devTanvir.id),
        BigInt(1),
      );

      expect(squadUpserts).toEqual([
        { teamId: BigInt(1), rawKpi: 80, status: 'AVAILABLE' },
        { teamId: BigInt(2), rawKpi: 90, status: 'AVAILABLE' },
        { teamId: BigInt(3), rawKpi: null, status: 'N_A' },
      ]);
      expect(finalEmpKpi).toMatchObject({
        status: 'AVAILABLE',
        preDeductionKpi: 85,
        finalKpi: 85,
      });
    });

    it('marks week PENDING (not N/A) when completed tasks exist awaiting evaluation', async () => {
      let finalEmpKpi: { status: string; finalKpi: number | null } | null = null;
      const txMock = {
        evaluationPeriod: {
          findUnique: jest.fn().mockResolvedValue({
            id: BigInt(1),
            startAt: new Date('2026-11-18T12:30:00Z'),
            endAt: new Date('2026-11-25T12:30:00Z'),
          }),
        },
        teamMember: {
          findMany: jest.fn().mockResolvedValue([
            { teamId: BigInt(1), team: { status: 'ACTIVE' } },
          ]),
        },
        team: { findMany: jest.fn().mockResolvedValue([]) },
        task: {
          findMany: jest.fn().mockResolvedValue([
            {
              project: { teamId: BigInt(1), teamSnapshot: null },
              satisfactionSummary: null,
            },
          ]),
        },
        squadWeeklyKpi: {
          upsert: jest.fn().mockResolvedValue({}),
          deleteMany: jest.fn().mockResolvedValue({}),
        },
        disciplinaryAction: {
          aggregate: jest.fn().mockResolvedValue({ _sum: { deductionPoints: 0 } }),
        },
        employeeWeeklyKpi: {
          upsert: jest.fn().mockImplementation(async ({ create }) => {
            finalEmpKpi = create;
            return create;
          }),
        },
      };

      const service = new WeeklyKpiService({} as never);
      await service.recalculateEmployeeAndSquadKpiInTx(
        txMock as never,
        BigInt(devTanvir.id),
        BigInt(1),
      );

      expect(finalEmpKpi).toMatchObject({ status: 'PENDING', finalKpi: null });
    });
  });

  describe('5. Disciplinary KPI Deductions & Executive Evaluation Guards', () => {
    it('blocks disciplinary deductions on N_A weeks and clamps final KPI >= 0', async () => {
      const authService = {
        getEffectivePermissions: jest
          .fn()
          .mockResolvedValue([PERMISSIONS.PERFORMANCE_MANAGE_DISCIPLINARY_ACTIONS]),
      };

      const weeklyKpiStub = {
        recalculateEmployeeAndSquadKpiInTx: jest
          .fn()
          .mockResolvedValueOnce({
            id: BigInt(1),
            status: 'N_A',
            preDeductionKpi: null,
            finalKpi: null,
            deductionTotal: 0,
          })
          .mockResolvedValueOnce({
            id: BigInt(2),
            status: 'AVAILABLE',
            preDeductionKpi: 15,
            finalKpi: 15,
            deductionTotal: 0,
          }),
      };

      const prismaMock = {
        user: {
          findUnique: jest.fn().mockResolvedValue({
            id: BigInt(devTanvir.id),
            fullName: devTanvir.fullName,
            role: { name: 'Developer' },
          }),
        },
        evaluationPeriod: {
          findUnique: jest.fn().mockResolvedValue({
            id: BigInt(1),
            label: 'Nov 18 – Nov 25, 2026',
          }),
        },
        $transaction: jest.fn().mockImplementation(async (cb) =>
          cb({
            disciplinaryAction: {
              create: jest.fn().mockImplementation(async ({ data }) => ({
                id: BigInt(9),
                ...data,
                createdAt: new Date(),
              })),
            },
            employeeWeeklyKpi: { update: jest.fn().mockResolvedValue({}) },
            kpiHistoryEntry: { create: jest.fn().mockResolvedValue({}) },
            auditLog: { create: jest.fn().mockResolvedValue({}) },
          }),
        ),
      };

      const service = new DisciplinaryService(
        prismaMock as never,
        authService as never,
        weeklyKpiStub as never,
      );

      await expect(
        service.issueDeduction(
          {
            userId: devTanvir.id,
            evaluationPeriodId: 1,
            deductionPoints: 10,
            reason: 'Missed standups',
          },
          chroActor,
        ),
      ).rejects.toThrow(BadRequestException);

      const clamped = await service.issueDeduction(
        {
          userId: devTanvir.id,
          evaluationPeriodId: 1,
          deductionPoints: 25,
          reason: 'Major policy breach',
        },
        chroActor,
      );
      expect(clamped.previousKpi).toBe(15);
      expect(clamped.updatedKpi).toBe(0);
    });

    it('restricts CEO task deduction to CEO role with permission', async () => {
      const authService = {
        getEffectivePermissions: jest
          .fn()
          .mockResolvedValue([PERMISSIONS.PERFORMANCE_CEO_TASK_DEDUCTION]),
      };
      const evalService = new TaskEvaluationService(
        {} as never,
        authService as never,
        {} as never,
        {} as never,
      );

      await expect(
        evalService.applyCeoTaskDeduction(
          10,
          { deductionPoints: 5, note: 'Late' },
          ctoActor,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('serializes proposeOrReviseWeight response without BigInt values', async () => {
      const authService = {
        getEffectivePermissions: jest
          .fn()
          .mockResolvedValue([PERMISSIONS.TASKS_CREATE]),
      };
      const txMock = {
        task: {
          findUnique: jest.fn().mockResolvedValue({
            id: BigInt(123),
            taskNumber: 'TSK-1123',
            project: {
              id: BigInt(5),
              name: 'LawLens',
              team: { pmId: BigInt(pmRafiq.id) },
              teamSnapshot: null,
            },
            taskWeight: null,
          }),
        },
        taskWeight: {
          create: jest.fn().mockResolvedValue({
            id: BigInt(456),
            taskId: BigInt(123),
            category: 'LARGE',
            proposedWeight: 5,
            approvedWeight: null,
            status: 'PENDING',
            proposedById: BigInt(pmRafiq.id),
            reviewedById: null,
            reviewNote: 'Complex sprint item',
            reviewedAt: null,
          }),
        },
        taskWeightHistory: { create: jest.fn().mockResolvedValue({}) },
        auditLog: { create: jest.fn().mockResolvedValue({}) },
      };
      const prismaMock = {
        $transaction: jest.fn().mockImplementation(async (cb) => cb(txMock)),
      };
      const service = new TaskWeightReviewService(
        prismaMock as never,
        authService as never,
        {} as never,
      );

      const res = await service.proposeOrReviseWeight(
        123,
        { category: 'LARGE', note: 'Complex sprint item' },
        pmRafiq,
      );

      expect(() => JSON.stringify(res)).not.toThrow();
      expect(res).toMatchObject({
        id: 456,
        taskId: 123,
        category: 'LARGE',
        proposedWeight: 5,
        proposedXp: 50,
        status: 'PENDING',
      });
    });
  });
});
