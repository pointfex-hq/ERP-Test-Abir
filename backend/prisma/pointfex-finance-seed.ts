import { PrismaClient } from '@prisma/client';
import {
  DEFAULT_ROLE_WEEKLY_SALARIES,
  ResolvedCompensationPolicy,
} from '../src/finance/services/finance-settings.service';
import {
  generateTxReference,
  NOTIFICATION_TYPES,
  roundBdt,
} from '../src/finance/finance.constants';

function computeSeedKpiBonusPenalty(
  baseSalary: number,
  kpiScore: number | null,
  kpiStatus: string,
  policy: ResolvedCompensationPolicy,
) {
  if (kpiStatus !== 'AVAILABLE' || kpiScore === null || baseSalary <= 0) {
    return { kpiBonusAmount: 0, kpiPenaltyAmount: 0 };
  }
  let bonus = 0;
  let penalty = 0;
  if (kpiScore > policy.kpiBonusThreshold) {
    let pct = (kpiScore - policy.kpiBonusThreshold) * policy.kpiBonusRatePerPoint;
    if (policy.maxBonusPercent !== null) pct = Math.min(pct, policy.maxBonusPercent);
    bonus = baseSalary * (pct / 100);
    if (policy.maxBonusAmount !== null) bonus = Math.min(bonus, policy.maxBonusAmount);
  } else if (kpiScore < policy.kpiPenaltyThreshold) {
    let pct =
      (policy.kpiPenaltyThreshold - kpiScore) * policy.kpiPenaltyRatePerPoint;
    if (policy.maxPenaltyPercent !== null) {
      pct = Math.min(pct, policy.maxPenaltyPercent);
    }
    penalty = baseSalary * (pct / 100);
    if (policy.maxPenaltyAmount !== null) {
      penalty = Math.min(penalty, policy.maxPenaltyAmount);
    }
    penalty = Math.min(penalty, baseSalary);
  }
  return {
    kpiBonusAmount: roundBdt(Math.max(0, bonus)),
    kpiPenaltyAmount: roundBdt(Math.max(0, penalty)),
  };
}

/**
 * Seeds realistic, mathematically balanced Finance demo records once:
 * - Approved initial CEO capital deposit + 1 pending CFO request
 * - CFO project budget allocations across Pointfex teams
 * - Developer commitments + 1 pending PM additional budget request
 * - Salary override & approved manual adjustments
 * - Completed prior-week payroll + Ready current-week payroll for PM popup
 */
export async function seedPointfexFinanceData(
  prisma: PrismaClient,
  ceoEmail: string,
) {
  const existingCap = await prisma.capitalRequest.count();
  const existingTx = await prisma.financeTransaction.count();
  if (existingCap > 0 || existingTx > 0) {
    return;
  }

  const ceo = await prisma.user.findUnique({
    where: { email: ceoEmail },
    include: { role: true },
  });
  const cfo = await prisma.user.findFirst({
    where: { role: { name: 'CFO' }, status: 'ACTIVE' },
    include: { role: true },
  });
  if (!ceo || !cfo) {
    return;
  }

  const settings = await prisma.financeSettings.findFirst();
  if (!settings) return;

  const teams = await prisma.team.findMany({
    where: { status: 'ACTIVE' },
    orderBy: { name: 'asc' },
    include: {
      pm: { include: { role: true } },
      members: {
        include: { user: { include: { role: true } } },
        orderBy: { joinedAt: 'asc' },
      },
      projects: {
        where: { status: 'ACTIVE' },
        orderBy: { createdAt: 'desc' },
        take: 1,
      },
    },
  });
  if (teams.length === 0) return;

  const periods = await prisma.evaluationPeriod.findMany({
    orderBy: { startAt: 'desc' },
    take: 2,
  });
  const currentPeriod = periods[0] ?? null;
  const previousPeriod = periods[1] ?? periods[0] ?? null;
  if (!currentPeriod || !previousPeriod) return;

  const roleRules = await prisma.roleCompensationRule.findMany({
    include: { role: true },
  });
  const salaryByRole = new Map(
    roleRules.map((rr) => [rr.role.name, roundBdt(rr.weeklyBaseSalary)]),
  );

  // 1. Seed CEO-approved initial capital (৳600,000) + pending additional request (৳150,000)
  const initialCapital = 600000;
  await prisma.capitalRequest.create({
    data: {
      requestType: 'INITIAL',
      amount: initialCapital,
      reason: 'Initial Q1 Virtual Operating Capital Deposit',
      description:
        'Covers 7 active Pointfex product teams, weekly KPI bonuses, and sprint reserves.',
      status: 'APPROVED',
      requestedById: cfo.id,
      reviewedById: ceo.id,
      reviewNote: 'Approved for Q1 product delivery across all 7 squads.',
      reviewedAt: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000),
    },
  });

  await prisma.capitalRequest.create({
    data: {
      requestType: 'ADDITIONAL',
      amount: 150000,
      reason: 'Sprint 2 Bonus & Cloud QA Contingency Capital',
      description:
        'Top-up reserve so CFO can fulfill upcoming PM additional budget requests.',
      status: 'PENDING',
      requestedById: cfo.id,
    },
  });

  const fund = await prisma.companyFund.findFirst();
  if (!fund) return;

  await prisma.financeTransaction.create({
    data: {
      txReference: generateTxReference('CAP'),
      txType: 'CAPITAL_DEPOSIT',
      direction: 'CREDIT',
      amount: initialCapital,
      sourceAccount: `CEO Capital Reserve (${ceo.fullName})`,
      destinationAccount: 'Company Fund',
      status: 'COMPLETED',
      description: 'Approved capital deposit (CAP-1): Initial Q1 Virtual Operating Capital Deposit',
      initiatedById: cfo.id,
      approvedById: ceo.id,
      createdAt: new Date(Date.now() - 9 * 24 * 60 * 60 * 1000),
    },
  });

  // 2. Allocate project budgets across all active teams
  const budgetByTeamName: Record<string, number> = {
    'Team Hydrogen': 80000,
    'Team Helium': 65000,
    'Team Lithium': 60000,
    'Team Beryllium': 55000,
    'Team Boron': 70000,
    'Team Carbon': 50000,
    'Team Nitrogen': 50000,
  };

  let totalAllocated = 0;
  const allocationByTeamId = new Map<
    string,
    { id: bigint; allocatedAmount: number; spentAmount: number }
  >();

  for (const t of teams) {
    const project = t.projects[0] ?? null;
    if (!project) continue;
    const allocAmount = budgetByTeamName[t.name] ?? 50000;
    totalAllocated += allocAmount;

    const alloc = await prisma.budgetAllocation.create({
      data: {
        teamId: t.id,
        projectId: project.id,
        evaluationPeriodId: previousPeriod.id,
        roundLabel: 'Sprint 1 Initial Allocation',
        allocatedAmount: allocAmount,
        spentAmount: 0,
        status: 'ACTIVE',
        note: `Initial project budget authorized by CFO for ${project.name}`,
        createdById: cfo.id,
      },
    });
    allocationByTeamId.set(t.id.toString(), {
      id: alloc.id,
      allocatedAmount: allocAmount,
      spentAmount: 0,
    });

    await prisma.budgetAdjustmentHistory.create({
      data: {
        budgetAllocationId: alloc.id,
        actionType: 'INITIAL_ALLOCATION',
        amountDelta: allocAmount,
        previousAllocated: 0,
        newAllocated: allocAmount,
        previousSpent: 0,
        newSpent: 0,
        reason: `Initial project budget authorized for ${project.name}`,
        actorId: cfo.id,
        createdAt: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000),
      },
    });

    await prisma.financeTransaction.create({
      data: {
        txReference: generateTxReference('BDG'),
        txType: 'PROJECT_BUDGET_ALLOCATION',
        direction: 'CREDIT',
        amount: allocAmount,
        sourceAccount: 'Company Fund',
        destinationAccount: `Project Budget: ${project.name} (${t.name})`,
        teamId: t.id,
        projectId: project.id,
        evaluationPeriodId: previousPeriod.id,
        budgetAllocationId: alloc.id,
        status: 'COMPLETED',
        description: `Initial project budget allocation for ${project.name}`,
        initiatedById: cfo.id,
        approvedById: cfo.id,
        createdAt: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000),
      },
    });
  }

  await prisma.companyFund.update({
    where: { id: fund.id },
    data: {
      totalCapitalReceived: initialCapital,
      currentBalance: roundBdt(initialCapital - totalAllocated),
    },
  });

  // 3. Seed Developer Commitments on Team Hydrogen, Team Boron, and Team Helium
  const commitTeams = ['Team Hydrogen', 'Team Boron', 'Team Helium'];
  for (const t of teams.filter((x) => commitTeams.includes(x.name))) {
    const alloc = allocationByTeamId.get(t.id.toString());
    if (!alloc) continue;
    await prisma.developerBudgetCommitment.create({
      data: {
        budgetAllocationId: alloc.id,
        userId: t.pmId,
        committedAmount: 15000,
        paidAmount: 0,
        note: 'PM sprint oversight & core delivery commitment',
        updatedById: t.pmId,
      },
    });
    for (const m of t.members) {
      if (m.userId === t.pmId) continue;
      await prisma.developerBudgetCommitment.create({
        data: {
          budgetAllocationId: alloc.id,
          userId: m.userId,
          committedAmount: 12000,
          paidAmount: 0,
          note: 'Sprint delivery developer allocation',
          updatedById: t.pmId,
        },
      });
    }
  }

  // 4. Seed 1 Individual Salary Override (Fatima Jannat Abonty) + 2 Manual Adjustments for current period
  const teamHydrogen = teams.find((t) => t.name === 'Team Hydrogen');
  if (teamHydrogen) {
    const abonty = teamHydrogen.members.find((m) =>
      m.user.fullName.toLowerCase().includes('abonty'),
    )?.user;
    const alvi = teamHydrogen.members.find((m) =>
      m.user.fullName.toLowerCase().includes('alvi'),
    )?.user;

    if (abonty) {
      await prisma.employeeSalaryOverride.upsert({
        where: { userId: abonty.id },
        update: {},
        create: {
          userId: abonty.id,
          weeklyBaseSalary: 3000,
          reason: 'Frontend UI architecture lead allowance',
          status: 'APPROVED',
          updatedById: cfo.id,
          approvedById: cfo.id,
        },
      });
      await prisma.manualAdjustment.create({
        data: {
          userId: abonty.id,
          teamId: teamHydrogen.id,
          projectId: teamHydrogen.projects[0]?.id ?? null,
          evaluationPeriodId: currentPeriod.id,
          adjustmentType: 'BONUS',
          category: 'Sprint Excellence',
          amount: 500,
          reason: 'Delivered VibeWall Story Carousel & live UI polish ahead of sprint freeze',
          status: 'APPROVED',
          applyTiming: 'NEXT_PAYROLL',
          issuedById: cfo.id,
          approvedById: cfo.id,
          approvedAt: new Date(),
        },
      });
    }

    if (alvi) {
      await prisma.manualAdjustment.create({
        data: {
          userId: alvi.id,
          teamId: teamHydrogen.id,
          projectId: teamHydrogen.projects[0]?.id ?? null,
          evaluationPeriodId: currentPeriod.id,
          adjustmentType: 'PENALTY',
          category: 'Delivery Delay',
          amount: 200,
          reason: 'Delayed hotfix PR handoff on notification endpoint',
          status: 'APPROVED',
          applyTiming: 'NEXT_PAYROLL',
          issuedById: cfo.id,
          approvedById: cfo.id,
          approvedAt: new Date(),
        },
      });
    }
  }

  // 5. Seed a COMPLETED payroll run in previousPeriod for Team Hydrogen & Team Boron
  // so Personal Earnings, Audit History, and Project Budget show live paid history
  const teamsToCompletePrev = teams.filter(
    (t) =>
      (t.name === 'Team Hydrogen' || t.name === 'Team Boron') &&
      allocationByTeamId.has(t.id.toString()),
  );

  let totalSalaryPaidGlobal = 0;
  let totalBonusPaidGlobal = 0;
  let totalPenaltyDeductedGlobal = 0;

  for (const t of teamsToCompletePrev) {
    const alloc = allocationByTeamId.get(t.id.toString())!;
    const project = t.projects[0] ?? null;

    const rosterMap = new Map<
      string,
      { id: bigint; fullName: string; roleName: string }
    >();
    rosterMap.set(t.pm.id.toString(), {
      id: t.pm.id,
      fullName: t.pm.fullName,
      roleName: t.pm.role.name,
    });
    for (const m of t.members) {
      if (!rosterMap.has(m.user.id.toString())) {
        rosterMap.set(m.user.id.toString(), {
          id: m.user.id,
          fullName: m.user.fullName,
          roleName: m.user.role.name,
        });
      }
    }
    const roster = Array.from(rosterMap.values());
    const weeklyKpis = await prisma.employeeWeeklyKpi.findMany({
      where: {
        userId: { in: roster.map((r) => r.id) },
        evaluationPeriodId: previousPeriod.id,
      },
    });
    const kpiByUid = new Map(weeklyKpis.map((k) => [k.userId.toString(), k]));

    const itemRows: Array<{
      userId: bigint;
      fullName: string;
      roleName: string;
      baseSalary: number;
      kpiScore: number | null;
      kpiStatus: string;
      kpiBonusAmount: number;
      kpiPenaltyAmount: number;
      netEarnings: number;
    }> = [];

    for (const r of roster) {
      const ov = await prisma.employeeSalaryOverride.findUnique({
        where: { userId: r.id },
      });
      const baseSalary = ov
        ? roundBdt(ov.weeklyBaseSalary)
        : salaryByRole.get(r.roleName) ??
          DEFAULT_ROLE_WEEKLY_SALARIES[r.roleName] ??
          settings.defaultWeeklyBaseSalary;
      const kpi = kpiByUid.get(r.id.toString());
      const kpiScore = kpi?.finalKpi ?? 82;
      const kpiStatus = kpi?.status ?? 'AVAILABLE';
      const policy: ResolvedCompensationPolicy = {
        roleName: r.roleName,
        baseSalary,
        isOverride: Boolean(ov),
        kpiBonusThreshold: settings.kpiBonusThreshold,
        kpiBonusRatePerPoint: settings.kpiBonusRatePerPoint,
        maxBonusPercent: settings.maxBonusPercent,
        maxBonusAmount: settings.maxBonusAmount,
        kpiPenaltyThreshold: settings.kpiPenaltyThreshold,
        kpiPenaltyRatePerPoint: settings.kpiPenaltyRatePerPoint,
        maxPenaltyPercent: settings.maxPenaltyPercent,
        maxPenaltyAmount: settings.maxPenaltyAmount,
      };
      const { kpiBonusAmount, kpiPenaltyAmount } = computeSeedKpiBonusPenalty(
        baseSalary,
        kpiScore,
        kpiStatus,
        policy,
      );
      const netEarnings = roundBdt(
        Math.max(0, baseSalary + kpiBonusAmount - kpiPenaltyAmount),
      );
      itemRows.push({
        userId: r.id,
        fullName: r.fullName,
        roleName: r.roleName,
        baseSalary,
        kpiScore,
        kpiStatus,
        kpiBonusAmount,
        kpiPenaltyAmount,
        netEarnings,
      });
    }

    const totalBase = roundBdt(
      itemRows.reduce((s, x) => s + x.baseSalary, 0),
    );
    const totalBonus = roundBdt(
      itemRows.reduce((s, x) => s + x.kpiBonusAmount, 0),
    );
    const totalPenalty = roundBdt(
      itemRows.reduce((s, x) => s + x.kpiPenaltyAmount, 0),
    );
    const totalNet = roundBdt(
      itemRows.reduce((s, x) => s + x.netEarnings, 0),
    );

    const paidAt = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
    const run = await prisma.payrollRun.create({
      data: {
        teamId: t.id,
        projectId: project?.id ?? null,
        budgetAllocationId: alloc.id,
        evaluationPeriodId: previousPeriod.id,
        roundLabel: previousPeriod.label,
        status: 'COMPLETED',
        totalBaseSalary: totalBase,
        totalKpiBonus: totalBonus,
        totalManualBonus: 0,
        totalKpiPenalty: totalPenalty,
        totalManualPenalty: 0,
        totalNetPayout: totalNet,
        preparedById: t.pmId,
        approvedById: t.pmId,
        approvedAt: paidAt,
        processedById: t.pmId,
        processedAt: paidAt,
      },
    });

    for (const row of itemRows) {
      const pi = await prisma.payrollItem.create({
        data: {
          payrollRunId: run.id,
          userId: row.userId,
          teamId: t.id,
          evaluationPeriodId: previousPeriod.id,
          budgetAllocationId: alloc.id,
          roleNameSnapshot: row.roleName,
          baseSalarySnapshot: row.baseSalary,
          kpiScoreSnapshot: row.kpiScore,
          squadKpiScore: row.kpiScore,
          kpiStatusSnapshot: row.kpiStatus,
          kpiBonusAmount: row.kpiBonusAmount,
          kpiPenaltyAmount: row.kpiPenaltyAmount,
          manualBonusAmount: 0,
          manualPenaltyAmount: 0,
          netEarnings: row.netEarnings,
          status: 'PAID',
          paidAt,
          paidById: t.pmId,
        },
      });

      const prevComm = await prisma.developerBudgetCommitment.findUnique({
        where: {
          budgetAllocationId_userId: {
            budgetAllocationId: alloc.id,
            userId: row.userId,
          },
        },
      });
      await prisma.developerBudgetCommitment.upsert({
        where: {
          budgetAllocationId_userId: {
            budgetAllocationId: alloc.id,
            userId: row.userId,
          },
        },
        update: {
          paidAmount: roundBdt((prevComm?.paidAmount ?? 0) + row.netEarnings),
          committedAmount: roundBdt(
            Math.max(
              prevComm?.committedAmount ?? 0,
              (prevComm?.paidAmount ?? 0) + row.netEarnings,
            ),
          ),
        },
        create: {
          budgetAllocationId: alloc.id,
          userId: row.userId,
          committedAmount: row.netEarnings,
          paidAmount: row.netEarnings,
          updatedById: t.pmId,
        },
      });

      await prisma.employeeWallet.upsert({
        where: { userId: row.userId },
        update: {
          balance: { increment: row.netEarnings },
          totalSalaryReceived: { increment: row.baseSalary },
          totalBonusesReceived: { increment: row.kpiBonusAmount },
          totalPenaltiesDeducted: { increment: row.kpiPenaltyAmount },
          totalEarnings: {
            increment: roundBdt(row.baseSalary + row.kpiBonusAmount),
          },
        },
        create: {
          userId: row.userId,
          balance: row.netEarnings,
          totalSalaryReceived: row.baseSalary,
          totalBonusesReceived: row.kpiBonusAmount,
          totalPenaltiesDeducted: row.kpiPenaltyAmount,
          totalEarnings: roundBdt(row.baseSalary + row.kpiBonusAmount),
        },
      });

      const projName = project?.name ?? t.name;
      await prisma.financeTransaction.create({
        data: {
          txReference: generateTxReference('PAY'),
          txType: 'SALARY',
          direction: 'CREDIT',
          amount: row.baseSalary,
          sourceAccount: `Project Budget: ${projName}`,
          destinationAccount: `Employee Wallet: ${row.fullName}`,
          teamId: t.id,
          projectId: project?.id ?? null,
          employeeId: row.userId,
          evaluationPeriodId: previousPeriod.id,
          budgetAllocationId: alloc.id,
          payrollItemId: pi.id,
          status: 'COMPLETED',
          description: `Weekly salary (${previousPeriod.label}) from ${projName}`,
          initiatedById: t.pmId,
          approvedById: t.pmId,
          createdAt: paidAt,
        },
      });

      if (row.kpiBonusAmount > 0) {
        await prisma.financeTransaction.create({
          data: {
            txReference: generateTxReference('BON'),
            txType: 'KPI_BONUS',
            direction: 'CREDIT',
            amount: row.kpiBonusAmount,
            sourceAccount: `Project Budget: ${projName}`,
            destinationAccount: `Employee Wallet: ${row.fullName}`,
            teamId: t.id,
            projectId: project?.id ?? null,
            employeeId: row.userId,
            evaluationPeriodId: previousPeriod.id,
            budgetAllocationId: alloc.id,
            payrollItemId: pi.id,
            status: 'COMPLETED',
            description: `KPI bonus (KPI ${row.kpiScore ?? '—'}) for ${previousPeriod.label}`,
            initiatedById: t.pmId,
            approvedById: t.pmId,
            createdAt: paidAt,
          },
        });
      }

      if (row.kpiPenaltyAmount > 0) {
        await prisma.financeTransaction.create({
          data: {
            txReference: generateTxReference('PEN'),
            txType: 'KPI_PENALTY',
            direction: 'DEBIT',
            amount: row.kpiPenaltyAmount,
            sourceAccount: `Employee Wallet: ${row.fullName}`,
            destinationAccount: `Project Budget: ${projName}`,
            teamId: t.id,
            projectId: project?.id ?? null,
            employeeId: row.userId,
            evaluationPeriodId: previousPeriod.id,
            budgetAllocationId: alloc.id,
            payrollItemId: pi.id,
            status: 'COMPLETED',
            description: `KPI penalty (KPI ${row.kpiScore ?? '—'}) for ${previousPeriod.label}`,
            initiatedById: t.pmId,
            approvedById: t.pmId,
            createdAt: paidAt,
          },
        });
      }
    }

    await prisma.budgetAllocation.update({
      where: { id: alloc.id },
      data: { spentAmount: roundBdt(alloc.spentAmount + totalNet) },
    });

    await prisma.budgetAdjustmentHistory.create({
      data: {
        budgetAllocationId: alloc.id,
        actionType: 'PAYROLL_RELEASE',
        amountDelta: -totalNet,
        previousAllocated: alloc.allocatedAmount,
        newAllocated: alloc.allocatedAmount,
        previousSpent: 0,
        newSpent: totalNet,
        reason: `Weekly payroll completed for ${t.name} (${previousPeriod.label})`,
        actorId: t.pmId,
        createdAt: paidAt,
      },
    });

    totalSalaryPaidGlobal += totalBase;
    totalBonusPaidGlobal += totalBonus;
    totalPenaltyDeductedGlobal += totalPenalty;
  }

  // 5b. Seed 1 immediate PROVISIONAL PM-issued manual bonus for CFO Accept / Modify testing
  if (teamHydrogen) {
    const jitu = teamHydrogen.members.find((m) =>
      m.user.fullName.toLowerCase().includes('jitu'),
    )?.user;
    const hAlloc = allocationByTeamId.get(teamHydrogen.id.toString());
    const hProj = teamHydrogen.projects[0] ?? null;
    if (jitu && hAlloc && hProj) {
      const bonusAmt = 400;
      const allocRow = await prisma.budgetAllocation.findUnique({
        where: { id: hAlloc.id },
      });
      const prevSpent = allocRow?.spentAmount ?? 0;
      const nextSpent = roundBdt(prevSpent + bonusAmt);

      await prisma.budgetAllocation.update({
        where: { id: hAlloc.id },
        data: { spentAmount: nextSpent },
      });
      await prisma.employeeWallet.upsert({
        where: { userId: jitu.id },
        update: {
          balance: { increment: bonusAmt },
          totalBonusesReceived: { increment: bonusAmt },
          totalEarnings: { increment: bonusAmt },
        },
        create: {
          userId: jitu.id,
          balance: bonusAmt,
          totalBonusesReceived: bonusAmt,
          totalEarnings: bonusAmt,
        },
      });
      await prisma.financeTransaction.create({
        data: {
          txReference: generateTxReference('BON'),
          txType: 'MANUAL_BONUS',
          direction: 'CREDIT',
          amount: bonusAmt,
          sourceAccount: `Project Budget: ${hProj.name}`,
          destinationAccount: `Employee Wallet: ${jitu.fullName}`,
          teamId: teamHydrogen.id,
          projectId: hProj.id,
          employeeId: jitu.id,
          evaluationPeriodId: currentPeriod.id,
          budgetAllocationId: hAlloc.id,
          status: 'COMPLETED',
          description: `Manual bonus (${teamHydrogen.name}): Weekend CDN cache optimization`,
          initiatedById: teamHydrogen.pmId,
          approvedById: null,
        },
      });
      await prisma.manualAdjustment.create({
        data: {
          userId: jitu.id,
          teamId: teamHydrogen.id,
          projectId: hProj.id,
          evaluationPeriodId: currentPeriod.id,
          budgetAllocationId: hAlloc.id,
          adjustmentType: 'BONUS',
          category: 'PM Bonus',
          amount: bonusAmt,
          reason: 'Weekend CDN cache optimization',
          status: 'PROVISIONAL',
          applyTiming: 'IMMEDIATE',
          issuedById: teamHydrogen.pmId,
        },
      });
      totalBonusPaidGlobal += bonusAmt;
    }
  }

  await prisma.companyFund.update({
    where: { id: fund.id },
    data: {
      totalSalaryPaid: roundBdt(totalSalaryPaidGlobal),
      totalBonusPaid: roundBdt(totalBonusPaidGlobal),
      totalPenaltyDeducted: roundBdt(totalPenaltyDeductedGlobal),
    },
  });

  // 6. Seed 1 PENDING additional budget request from Team Helium (Iffat Jahan -> CFO)
  const teamHelium = teams.find((t) => t.name === 'Team Helium');
  if (teamHelium) {
    const project = teamHelium.projects[0] ?? null;
    await prisma.projectBudgetRequest.create({
      data: {
        teamId: teamHelium.id,
        projectId: project?.id ?? null,
        amount: 25000,
        reason: 'Additional QA sprint coverage and semester gradebook module bonuses',
        status: 'PENDING',
        requestedById: teamHelium.pmId,
      },
    });

    await prisma.notification.create({
      data: {
        userId: cfo.id,
        type: NOTIFICATION_TYPES.BUDGET_REQUEST,
        title: `Budget Request: ${teamHelium.name} (৳25,000)`,
        message: `${teamHelium.pm.fullName} requested ৳25,000 additional budget for ${project?.name ?? teamHelium.name}.`,
        link: '/finance?tab=allocations',
      },
    });
  }

  // 7. Notifications for CEO & PMs
  await prisma.notification.createMany({
    data: [
      {
        userId: ceo.id,
        type: NOTIFICATION_TYPES.CAPITAL_REQUEST,
        title: 'Capital Request: ৳150,000',
        message: `${cfo.fullName} requested ৳150,000 additional capital for Sprint 2 Bonus & Cloud QA reserves.`,
        link: '/finance?tab=capital-requests',
      },
      ...(teamHydrogen
        ? [
            {
              userId: teamHydrogen.pmId,
              type: NOTIFICATION_TYPES.PAYROLL_READY,
              title: `Weekly Payroll Ready: ${teamHydrogen.name}`,
              message: `Open Salary Management to review and approve ${currentPeriod.label} payroll for ${teamHydrogen.name}.`,
              link: `/finance?tab=salary&teamId=${teamHydrogen.id.toString()}`,
            },
          ]
        : []),
    ],
  });

  console.log(
    `Seeded Pointfex Finance data: CAP-1 (৳${initialCapital.toLocaleString()}) + ${teams.length} project budgets + completed & pending payrolls.`,
  );
}
