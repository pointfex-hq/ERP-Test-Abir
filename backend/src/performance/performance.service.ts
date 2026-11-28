import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuthorizationService } from '../authorization/authorization.service';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import { PERMISSIONS } from '../common/enums/permission.enum';
import { UserStatus } from '../common/enums/user-status.enum';
import { EvaluationPeriodService } from './services/evaluation-period.service';
import { XpCalculationService } from './services/xp-calculation.service';
import { QueryPerformanceDto } from './dto/performance-requests.dto';
import { computeXpForWeight } from './performance.constants';

@Injectable()
export class PerformanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authorizationService: AuthorizationService,
    private readonly evaluationPeriodService: EvaluationPeriodService,
    private readonly xpCalculationService: XpCalculationService,
  ) {}

  private async resolveAccessibleEmployeeScope(actor: AuthenticatedUser) {
    const actorId = BigInt(actor.id);
    const effectiveSlugs = new Set(
      await this.authorizationService.getEffectivePermissions(actor.id),
    );
    const hasViewAll =
      Boolean(actor.isProtected) ||
      effectiveSlugs.has(PERMISSIONS.PERFORMANCE_VIEW_ALL);
    const hasViewTeam = effectiveSlugs.has(PERMISSIONS.PERFORMANCE_VIEW_TEAM);
    const hasViewOwn = effectiveSlugs.has(PERMISSIONS.PERFORMANCE_VIEW_OWN);

    let teamMemberIds: bigint[] | null = null;
    if (!hasViewAll && hasViewTeam) {
      const managedTeams = await this.prisma.team.findMany({
        where: { pmId: actorId },
        select: {
          pmId: true,
          members: { select: { userId: true } },
        },
      });
      const idSet = new Set<string>([actorId.toString()]);
      for (const team of managedTeams) {
        idSet.add(team.pmId.toString());
        for (const m of team.members) idSet.add(m.userId.toString());
      }
      teamMemberIds = Array.from(idSet).map((id) => BigInt(id));
    }

    return {
      actorId,
      effectiveSlugs,
      hasViewAll,
      hasViewTeam,
      hasViewOwn,
      teamMemberIds,
    };
  }

  async getEmployeePerformanceProfile(
    targetUserId: number,
    actor: AuthenticatedUser,
  ) {
    const scope = await this.resolveAccessibleEmployeeScope(actor);
    const targetId = BigInt(targetUserId);
    const isSelf = targetId === scope.actorId;

    if (isSelf) {
      if (!scope.hasViewOwn && !scope.hasViewAll && !scope.hasViewTeam) {
        throw new ForbiddenException(
          'You do not have permission to view performance records',
        );
      }
    } else if (!scope.hasViewAll) {
      if (
        !scope.hasViewTeam ||
        !scope.teamMemberIds?.some((id) => id === targetId)
      ) {
        throw new ForbiddenException(
          'You can only view performance records within your authorized scope',
        );
      }
    }

    await this.evaluationPeriodService.ensurePeriodForDate(new Date());

    const [
      employee,
      periods,
      employeeKpis,
      squadKpis,
      disciplinaryActions,
      xpSummary,
      completedTasks,
    ] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: targetId },
        select: {
          id: true,
          fullName: true,
          email: true,
          profilePicture: true,
          status: true,
          xpBalance: true,
          role: { select: { id: true, name: true } },
          managedTeams: {
            where: { status: 'ACTIVE' },
            select: { id: true, name: true },
          },
          teamMemberships: {
            where: { team: { status: 'ACTIVE' } },
            select: { team: { select: { id: true, name: true } } },
          },
        },
      }),
      this.prisma.evaluationPeriod.findMany({
        orderBy: { startAt: 'asc' },
      }),
      this.prisma.employeeWeeklyKpi.findMany({
        where: { userId: targetId },
      }),
      this.prisma.squadWeeklyKpi.findMany({
        where: { userId: targetId },
        include: { team: { select: { id: true, name: true } } },
      }),
      this.prisma.disciplinaryAction.findMany({
        where: { userId: targetId },
        include: {
          evaluationPeriod: true,
          authorizedBy: {
            select: { id: true, fullName: true, role: { select: { name: true } } },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.xpCalculationService.getUserXpHistory(targetId),
      this.prisma.task.findMany({
        where: { assignedToId: targetId, status: 'COMPLETED' },
        include: {
          assignedPeriod: true,
          project: {
            select: {
              id: true,
              name: true,
              team: { select: { id: true, name: true } },
              teamSnapshot: { select: { teamId: true, teamName: true } },
            },
          },
          taskWeight: {
            include: {
              reviewedBy: { select: { id: true, fullName: true } },
            },
          },
          satisfactionSummary: {
            include: {
              evaluationPeriod: true,
              evaluatorScores: {
                include: { approvedBy: { select: { id: true, fullName: true } } },
                orderBy: { id: 'asc' },
              },
            },
          },
          xpTransactions: {
            orderBy: { createdAt: 'asc' },
          },
        },
        orderBy: { completedAt: 'desc' },
      }),
    ]);

    if (!employee) {
      throw new NotFoundException(`Employee #${targetUserId} not found`);
    }

    const empKpiByPeriod = new Map(
      employeeKpis.map((k) => [k.evaluationPeriodId.toString(), k]),
    );
    const squadsByPeriod = new Map<string, typeof squadKpis>();
    for (const sk of squadKpis) {
      const k = sk.evaluationPeriodId.toString();
      const arr = squadsByPeriod.get(k) ?? [];
      arr.push(sk);
      squadsByPeriod.set(k, arr);
    }

    const weeklyTimeline = periods.map((p) => {
      const ek = empKpiByPeriod.get(p.id.toString());
      const sks = squadsByPeriod.get(p.id.toString()) ?? [];
      const weekDeductions = disciplinaryActions.filter(
        (d) => d.evaluationPeriodId === p.id,
      );

      return {
        evaluationPeriod: this.evaluationPeriodService.toDto(p),
        status: ek?.status ?? 'N_A',
        preDeductionKpi: ek?.preDeductionKpi ?? null,
        deductionTotal: ek?.deductionTotal ?? 0,
        finalKpi: ek?.finalKpi ?? null,
        squads: sks.map((s) => ({
          teamId: Number(s.teamId),
          teamName: s.team.name,
          rawKpi: s.rawKpi,
          status: s.status,
          completedTaskCount: s.completedTaskCount,
          evaluatedTaskCount: s.evaluatedTaskCount,
        })),
        disciplinaryActions: weekDeductions.map((d) => ({
          id: Number(d.id),
          deductionPoints: d.deductionPoints,
          reason: d.reason,
          previousKpi: d.previousKpi,
          updatedKpi: d.updatedKpi,
          authorizedByName: d.authorizedBy?.fullName ?? null,
          authorizedByRole: d.authorizedBy?.role.name ?? null,
          createdAt: d.createdAt,
        })),
      };
    });

    // Latest open/current week (last element since ordered asc)
    const currentWeek =
      weeklyTimeline.length > 0
        ? weeklyTimeline[weeklyTimeline.length - 1]
        : null;

    // Group XP by category across periods for stacked bar chart
    const xpByPeriodCategoryMap = new Map<
      string,
      { periodKey: string; label: string; SMALL: number; MEDIUM: number; LARGE: number; CRITICAL: number; CUSTOM: number; total: number }
    >();
    for (const p of periods) {
      xpByPeriodCategoryMap.set(p.periodKey, {
        periodKey: p.periodKey,
        label: p.label,
        SMALL: 0,
        MEDIUM: 0,
        LARGE: 0,
        CRITICAL: 0,
        CUSTOM: 0,
        total: 0,
      });
    }
    for (const tx of xpSummary.transactions) {
      const pBounds = periods.find(
        (p) =>
          new Date(tx.createdAt) >= p.startAt &&
          new Date(tx.createdAt) < p.endAt,
      );
      const key = pBounds?.periodKey ?? periods[periods.length - 1]?.periodKey;
      if (!key) continue;
      const bucket = xpByPeriodCategoryMap.get(key);
      if (!bucket) continue;
      const cat = (tx.category ?? 'CUSTOM') as
        | 'SMALL'
        | 'MEDIUM'
        | 'LARGE'
        | 'CRITICAL'
        | 'CUSTOM';
      if (cat in bucket) {
        bucket[cat] += tx.xpDelta;
      } else {
        bucket.CUSTOM += tx.xpDelta;
      }
      bucket.total += tx.xpDelta;
    }

    // Active squads list
    const squadsMap = new Map<number, string>();
    for (const t of employee.managedTeams) squadsMap.set(Number(t.id), t.name);
    for (const m of employee.teamMemberships)
      squadsMap.set(Number(m.team.id), m.team.name);

    return {
      employee: {
        id: Number(employee.id),
        fullName: employee.fullName,
        email: employee.email,
        profilePicture: employee.profilePicture,
        roleName: employee.role.name,
        xpBalance: employee.xpBalance,
        squads: Array.from(squadsMap.entries()).map(([id, name]) => ({
          id,
          name,
        })),
      },
      currentWeek,
      weeklyTimeline,
      xpSummary,
      xpStackedByPeriod: Array.from(xpByPeriodCategoryMap.values()),
      taskPerformances: completedTasks.map((t) => ({
        taskId: Number(t.id),
        taskNumber: t.taskNumber,
        title: t.title,
        completedAt: t.completedAt,
        assignedPeriod: t.assignedPeriod
          ? this.evaluationPeriodService.toDto(t.assignedPeriod)
          : null,
        project: t.project
          ? {
              id: Number(t.project.id),
              name: t.project.name,
              teamName:
                t.project.team?.name ?? t.project.teamSnapshot?.teamName ?? null,
            }
          : null,
        weight: t.taskWeight
          ? {
              category: t.taskWeight.category,
              proposedWeight: t.taskWeight.proposedWeight,
              approvedWeight: t.taskWeight.approvedWeight,
              approvedXp:
                t.taskWeight.approvedWeight !== null
                  ? computeXpForWeight(t.taskWeight.approvedWeight)
                  : null,
              status: t.taskWeight.status,
            }
          : null,
        xpEarned: t.xpTransactions.reduce((s, x) => s + x.xpDelta, 0),
        xpTransactions: t.xpTransactions.map((x) => ({
          id: Number(x.id),
          transactionType: x.transactionType,
          xpDelta: x.xpDelta,
          createdAt: x.createdAt,
        })),
        satisfaction: t.satisfactionSummary
          ? (() => {
              const approvedComps = t.satisfactionSummary.evaluatorScores.filter(
                (c) => c.approvalStatus === 'APPROVED',
              );
              return {
                pmScore: t.satisfactionSummary.pmScore,
                officialScore: t.satisfactionSummary.officialScore,
                status: t.satisfactionSummary.status,
                hasExecutiveAdjustment: approvedComps.some(
                  (c) => c.component !== 'PM',
                ),
                evaluationPeriod: this.evaluationPeriodService.toDto(
                  t.satisfactionSummary.evaluationPeriod,
                ),
                components: approvedComps.map((c) => ({
                  component: c.component,
                  weight: c.weight,
                  score: c.score,
                  approvalStatus: c.approvalStatus,
                  approvedAt: c.approvedAt,
                })),
              };
            })()
          : null,
      })),
    };
  }

  async getKpiHistory(targetUserId: number, actor: AuthenticatedUser) {
    const scope = await this.resolveAccessibleEmployeeScope(actor);
    const targetId = BigInt(targetUserId);
    const isSelf = targetId === scope.actorId;

    if (!isSelf && !scope.hasViewAll) {
      if (
        !scope.hasViewTeam ||
        !scope.teamMemberIds?.some((id) => id === targetId)
      ) {
        throw new ForbiddenException(
          'You do not have permission to view KPI history for this employee',
        );
      }
    }

    if (
      !scope.hasViewAll &&
      !scope.effectiveSlugs.has(PERMISSIONS.PERFORMANCE_VIEW_HISTORY)
    ) {
      throw new ForbiddenException(
        'You do not have permission to view KPI history',
      );
    }

    const entries = await this.prisma.kpiHistoryEntry.findMany({
      where: { userId: targetId },
      include: {
        evaluationPeriod: true,
        team: { select: { id: true, name: true } },
        task: { select: { id: true, taskNumber: true, title: true } },
        authorizedBy: {
          select: { id: true, fullName: true, role: { select: { name: true } } },
        },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });

    return entries.map((e) => ({
      id: Number(e.id),
      eventType: e.eventType,
      evaluationPeriod: this.evaluationPeriodService.toDto(e.evaluationPeriod),
      teamName: e.team?.name ?? null,
      task: e.task
        ? {
            id: Number(e.task.id),
            taskNumber: e.task.taskNumber,
            title: e.task.title,
          }
        : null,
      previousScore: e.previousScore,
      updatedScore: e.updatedScore,
      scoreDelta: e.scoreDelta,
      pmScore: e.pmScore,
      componentsSnapshot: e.componentsSnapshot,
      reason: e.reason,
      authorizedBy: e.authorizedBy
        ? {
            id: Number(e.authorizedBy.id),
            fullName: e.authorizedBy.fullName,
            roleName: e.authorizedBy.role.name,
          }
        : null,
      createdAt: e.createdAt,
    }));
  }

  private async buildEmployeePerformanceTable(
    query: QueryPerformanceDto,
    initialFilterUserIds?: bigint[],
  ) {
    const currentPeriod = await this.evaluationPeriodService.ensurePeriodForDate(
      new Date(),
    );
    const periodId = query.evaluationPeriodId
      ? BigInt(query.evaluationPeriodId)
      : currentPeriod.id;

    const selectedPeriod = await this.prisma.evaluationPeriod.findUnique({
      where: { id: periodId },
    });
    if (!selectedPeriod) {
      throw new NotFoundException(`Evaluation period #${periodId} not found`);
    }

    let filterUserIds: bigint[] | undefined = initialFilterUserIds;

    if (query.teamId) {
      const team = await this.prisma.team.findUnique({
        where: { id: BigInt(query.teamId) },
        select: { pmId: true, members: { select: { userId: true } } },
      });
      if (team) {
        const teamSet = new Set<string>([team.pmId.toString()]);
        for (const m of team.members) teamSet.add(m.userId.toString());
        const teamIds = Array.from(teamSet).map((id) => BigInt(id));
        filterUserIds = filterUserIds
          ? filterUserIds.filter((id) => teamSet.has(id.toString()))
          : teamIds;
      }
    }

    if (query.projectId) {
      const proj = await this.prisma.project.findUnique({
        where: { id: BigInt(query.projectId) },
        select: {
          team: {
            select: { pmId: true, members: { select: { userId: true } } },
          },
          snapshotMembers: { select: { userId: true } },
        },
      });
      if (proj) {
        const projSet = new Set<string>();
        if (proj.team) {
          projSet.add(proj.team.pmId.toString());
          for (const m of proj.team.members) projSet.add(m.userId.toString());
        } else {
          for (const m of proj.snapshotMembers) {
            if (m.userId) projSet.add(m.userId.toString());
          }
        }
        const projIds = Array.from(projSet).map((id) => BigInt(id));
        filterUserIds = filterUserIds
          ? filterUserIds.filter((id) => projSet.has(id.toString()))
          : projIds;
      }
    }

    const users = await this.prisma.user.findMany({
      where: {
        status: UserStatus.ACTIVE,
        ...(filterUserIds ? { id: { in: filterUserIds } } : {}),
      },
      include: {
        role: { select: { id: true, name: true } },
        employeeWeeklyKpis: { where: { evaluationPeriodId: selectedPeriod.id } },
        squadWeeklyKpis: {
          where: { evaluationPeriodId: selectedPeriod.id },
          include: { team: { select: { id: true, name: true } } },
        },
        _count: {
          select: {
            assignedTasks: { where: { status: 'COMPLETED' } },
          },
        },
      },
      orderBy: [{ xpBalance: 'desc' }, { fullName: 'asc' }],
    });

    const employees = users.map((u) => {
      const wk = u.employeeWeeklyKpis[0];
      return {
        user: {
          id: Number(u.id),
          fullName: u.fullName,
          email: u.email,
          profilePicture: u.profilePicture,
          roleName: u.role.name,
        },
        xpBalance: u.xpBalance,
        completedTasksCount: u._count.assignedTasks,
        weeklyKpi: {
          status: wk?.status ?? 'N_A',
          preDeductionKpi: wk?.preDeductionKpi ?? null,
          deductionTotal: wk?.deductionTotal ?? 0,
          finalKpi: wk?.finalKpi ?? null,
        },
        squads: u.squadWeeklyKpis.map((s) => ({
          teamId: Number(s.teamId),
          teamName: s.team.name,
          rawKpi: s.rawKpi,
          status: s.status,
          completedTaskCount: s.completedTaskCount,
        })),
      };
    });

    const availableKpis = employees
      .filter((e) => e.weeklyKpi.status === 'AVAILABLE' && e.weeklyKpi.finalKpi !== null)
      .map((e) => e.weeklyKpi.finalKpi!);
    const avgKpi =
      availableKpis.length > 0
        ? Math.round(
            (availableKpis.reduce((a, b) => a + b, 0) / availableKpis.length) *
              100,
          ) / 100
        : null;

    return {
      evaluationPeriod: this.evaluationPeriodService.toDto(selectedPeriod),
      summary: {
        totalEmployees: employees.length,
        availableCount: availableKpis.length,
        pendingCount: employees.filter((e) => e.weeklyKpi.status === 'PENDING')
          .length,
        inactiveCount: employees.filter((e) => e.weeklyKpi.status === 'N_A')
          .length,
        averageWeeklyKpi: avgKpi,
        totalXp: employees.reduce((sum, e) => sum + e.xpBalance, 0),
      },
      employees,
    };
  }

  async getLeaderboard(query: QueryPerformanceDto) {
    return this.buildEmployeePerformanceTable(query);
  }

  async listEmployeesPerformance(
    query: QueryPerformanceDto,
    actor: AuthenticatedUser,
  ) {
    const scope = await this.resolveAccessibleEmployeeScope(actor);
    if (!scope.hasViewAll && !scope.hasViewTeam) {
      throw new ForbiddenException(
        'You do not have permission to view team or company performance overviews',
      );
    }

    const filterUserIds: bigint[] | undefined = scope.hasViewAll
      ? undefined
      : (scope.teamMemberIds ?? [scope.actorId]);

    return this.buildEmployeePerformanceTable(query, filterUserIds);
  }
}
