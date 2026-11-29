import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { clamp0To100, KpiStatus, round2 } from '../performance.constants';

@Injectable()
export class WeeklyKpiService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Deterministic weekly squad + overall KPI recalculation for (userId, periodId).
   * - Respects evaluation period assigned to each task (Decision #1).
   * - Keeps N/A, PENDING, and AVAILABLE strictly distinct.
   * - Excludes N/A squad results from overall arithmetic mean.
   * - Applies disciplinary deductions only to overall AVAILABLE numerical KPI, clamped [0, 100].
   */
  async recalculateEmployeeAndSquadKpiInTx(
    tx: Prisma.TransactionClient,
    userId: bigint,
    evaluationPeriodId: bigint,
  ) {
    const period = await tx.evaluationPeriod.findUnique({
      where: { id: evaluationPeriodId },
    });
    if (!period) return null;

    // 1. Identify squads/teams for this user (active memberships, managed teams, or teams with tasks in period)
    const [memberships, managedTeams, completedTasks] = await Promise.all([
      tx.teamMember.findMany({
        where: { userId },
        select: { teamId: true, team: { select: { status: true } } },
      }),
      tx.team.findMany({
        where: { pmId: userId },
        select: { id: true, status: true },
      }),
      tx.task.findMany({
        where: {
          assignedToId: userId,
          status: 'COMPLETED',
          AND: [
            {
              OR: [
                { projectId: null },
                { project: { status: 'ACTIVE' } },
              ],
            },
            {
              OR: [
                { assignedPeriodId: evaluationPeriodId },
                {
                  assignedPeriodId: null,
                  createdAt: { gte: period.startAt, lt: period.endAt },
                },
              ],
            },
          ],
        },
        include: {
          project: {
            select: {
              id: true,
              teamId: true,
              teamSnapshot: { select: { teamId: true } },
            },
          },
          satisfactionSummary: true,
        },
      }),
    ]);

    const squadIds = new Set<string>();
    for (const m of memberships) {
      if (m.team.status === 'ACTIVE') squadIds.add(m.teamId.toString());
    }
    for (const t of managedTeams) {
      if (t.status === 'ACTIVE') squadIds.add(t.id.toString());
    }

    const tasksBySquad = new Map<string, typeof completedTasks>();
    const generalTasks: typeof completedTasks = [];

    for (const task of completedTasks) {
      const resolvedTeamId =
        task.project?.teamId ?? task.project?.teamSnapshot?.teamId ?? null;
      if (resolvedTeamId !== null) {
        const key = resolvedTeamId.toString();
        squadIds.add(key);
        const list = tasksBySquad.get(key) ?? [];
        list.push(task);
        tasksBySquad.set(key, list);
      } else {
        generalTasks.push(task);
      }
    }

    const squadResults: Array<{
      teamId: bigint;
      rawKpi: number | null;
      status: KpiStatus;
    }> = [];

    for (const teamIdStr of squadIds) {
      const teamId = BigInt(teamIdStr);
      const tasksInSquad = tasksBySquad.get(teamIdStr) ?? [];
      const evaluated = tasksInSquad.filter(
        (t) =>
          t.satisfactionSummary?.status === 'AVAILABLE' &&
          t.satisfactionSummary.officialScore !== null,
      );

      let status: KpiStatus;
      let rawKpi: number | null = null;
      if (tasksInSquad.length === 0) {
        status = 'N_A';
      } else if (evaluated.length === 0) {
        status = 'PENDING';
      } else {
        status = 'AVAILABLE';
        const sum = evaluated.reduce(
          (acc, t) => acc + (t.satisfactionSummary!.officialScore ?? 0),
          0,
        );
        rawKpi = round2(sum / evaluated.length);
      }

      await tx.squadWeeklyKpi.upsert({
        where: {
          userId_teamId_evaluationPeriodId: {
            userId,
            teamId,
            evaluationPeriodId,
          },
        },
        update: {
          rawKpi,
          status,
          completedTaskCount: tasksInSquad.length,
          evaluatedTaskCount: evaluated.length,
          calculatedAt: new Date(),
        },
        create: {
          userId,
          teamId,
          evaluationPeriodId,
          rawKpi,
          status,
          completedTaskCount: tasksInSquad.length,
          evaluatedTaskCount: evaluated.length,
        },
      });

      squadResults.push({ teamId, rawKpi, status });
    }

    // Remove stale N_A squad records for dissolved teams that no longer have tasks
    const activeSquadBigInts = Array.from(squadIds).map((s) => BigInt(s));
    await tx.squadWeeklyKpi.deleteMany({
      where: {
        userId,
        evaluationPeriodId,
        teamId: { notIn: activeSquadBigInts },
      },
    });

    // General tasks bucket (for company-wide tasks without a squad)
    const generalEvaluated = generalTasks.filter(
      (t) =>
        t.satisfactionSummary?.status === 'AVAILABLE' &&
        t.satisfactionSummary.officialScore !== null,
    );
    let generalStatus: KpiStatus = 'N_A';
    let generalKpi: number | null = null;
    if (generalTasks.length > 0) {
      if (generalEvaluated.length === 0) {
        generalStatus = 'PENDING';
      } else {
        generalStatus = 'AVAILABLE';
        generalKpi = round2(
          generalEvaluated.reduce(
            (acc, t) => acc + (t.satisfactionSummary!.officialScore ?? 0),
            0,
          ) / generalEvaluated.length,
        );
      }
    }

    const numericalSquadScores = squadResults
      .filter((s) => s.status === 'AVAILABLE' && s.rawKpi !== null)
      .map((s) => s.rawKpi!);

    if (generalStatus === 'AVAILABLE' && generalKpi !== null) {
      numericalSquadScores.push(generalKpi);
    }

    let overallStatus: KpiStatus;
    let preDeductionKpi: number | null = null;

    if (numericalSquadScores.length > 0) {
      overallStatus = 'AVAILABLE';
      preDeductionKpi = round2(
        numericalSquadScores.reduce((acc, v) => acc + v, 0) /
          numericalSquadScores.length,
      );
    } else if (
      squadResults.some((s) => s.status === 'PENDING') ||
      generalStatus === 'PENDING'
    ) {
      overallStatus = 'PENDING';
    } else {
      overallStatus = 'N_A';
    }

    const deductionAgg = await tx.disciplinaryAction.aggregate({
      where: { userId, evaluationPeriodId },
      _sum: { deductionPoints: true },
    });
    const rawDeductionTotal = round2(deductionAgg._sum.deductionPoints ?? 0);

    const appliedDeduction =
      overallStatus === 'AVAILABLE' ? rawDeductionTotal : 0;
    const finalKpi =
      overallStatus === 'AVAILABLE' && preDeductionKpi !== null
        ? clamp0To100(round2(preDeductionKpi - appliedDeduction))
        : null;

    return tx.employeeWeeklyKpi.upsert({
      where: {
        userId_evaluationPeriodId: {
          userId,
          evaluationPeriodId,
        },
      },
      update: {
        preDeductionKpi,
        deductionTotal: appliedDeduction,
        finalKpi,
        status: overallStatus,
        calculatedAt: new Date(),
      },
      create: {
        userId,
        evaluationPeriodId,
        preDeductionKpi,
        deductionTotal: appliedDeduction,
        finalKpi,
        status: overallStatus,
      },
    });
  }
}
