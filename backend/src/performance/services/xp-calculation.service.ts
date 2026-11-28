import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { RequestContext } from '../../common/utils/request-context.util';
import {
  computeXpForWeight,
  XpTransactionType,
} from '../performance.constants';

export interface XpActorContext {
  id: bigint;
  fullName: string;
  email: string;
  roleName: string;
}

@Injectable()
export class XpCalculationService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Reconciles a task's net XP ledger balance atomically under a PostgreSQL
   * row lock (`FOR UPDATE`) so concurrent PM/CHRO approvals can never
   * double-credit XP and weight adjustments / reversals post exact deltas.
   */
  async reconcileTaskXpInTx(
    tx: Prisma.TransactionClient,
    taskId: bigint,
    actor: XpActorContext,
    referenceNote?: string | null,
    reqCtx?: RequestContext,
  ) {
    // Row lock guarantees concurrent completion & weight approvals serialize cleanly
    await tx.$queryRaw`SELECT id FROM tasks WHERE id = ${taskId} FOR UPDATE`;

    const task = await tx.task.findUnique({
      where: { id: taskId },
      include: {
        taskWeight: true,
        assignedTo: { select: { id: true, fullName: true, xpBalance: true } },
      },
    });

    if (!task) return null;

    const currentWeight = task.taskWeight;
    const isTaskCompleted = task.status === 'COMPLETED';
    const effectiveWeight =
      currentWeight && currentWeight.status !== 'REJECTED'
        ? (currentWeight.approvedWeight ?? currentWeight.proposedWeight)
        : null;
    const isWeightEligible = effectiveWeight !== null && effectiveWeight > 0;

    const expectedXp =
      isTaskCompleted && isWeightEligible
        ? computeXpForWeight(effectiveWeight!)
        : 0;

    const [agg, latestTx] = await Promise.all([
      tx.xpTransaction.aggregate({
        where: { taskId },
        _sum: { xpDelta: true },
      }),
      tx.xpTransaction.findFirst({
        where: { taskId },
        orderBy: { id: 'desc' },
        select: { newWeight: true },
      }),
    ]);

    const netAwarded = agg._sum.xpDelta ?? 0;
    const delta = expectedXp - netAwarded;
    if (delta === 0) {
      return null;
    }

    let transactionType: XpTransactionType;
    let auditAction: 'XP_CREDITED' | 'XP_ADJUSTED' | 'XP_REVERSED';
    if (expectedXp === 0 && netAwarded > 0) {
      transactionType = 'TASK_COMPLETION_REVERSAL';
      auditAction = 'XP_REVERSED';
    } else if (netAwarded === 0 && expectedXp > 0) {
      transactionType = 'TASK_COMPLETION';
      auditAction = 'XP_CREDITED';
    } else {
      transactionType = 'TASK_WEIGHT_ADJUSTMENT';
      auditAction = 'XP_ADJUSTED';
    }

    const previousBalance = task.assignedTo.xpBalance;
    const newBalance = previousBalance + delta;

    await tx.user.update({
      where: { id: task.assignedToId },
      data: { xpBalance: newBalance },
    });

    const createdTx = await tx.xpTransaction.create({
      data: {
        userId: task.assignedToId,
        taskId: task.id,
        transactionType,
        xpDelta: delta,
        previousBalance,
        newBalance,
        previousWeight: latestTx?.newWeight ?? null,
        newWeight: isWeightEligible ? effectiveWeight : null,
        authorizedById: actor.id,
        referenceNote: referenceNote ?? null,
      },
    });

    await tx.auditLog.create({
      data: {
        userId: actor.id,
        userName: actor.fullName,
        userEmail: actor.email,
        userRole: actor.roleName,
        module: 'PERFORMANCE',
        action: auditAction,
        entityType: 'XpTransaction',
        entityId: String(createdTx.id),
        description: `${transactionType} (${delta >= 0 ? `+${delta}` : delta} XP) for ${task.taskNumber} -> ${task.assignedTo.fullName} (balance ${previousBalance} -> ${newBalance})`,
        oldValues: {
          xpBalance: previousBalance,
          previousWeight: latestTx?.newWeight ?? null,
        },
        newValues: {
          xpBalance: newBalance,
          xpDelta: delta,
          newWeight: isWeightEligible ? effectiveWeight : null,
          transactionType,
        },
        ipAddress: reqCtx?.ipAddress ?? null,
        userAgent: reqCtx?.userAgent ?? null,
      },
    });

    return createdTx;
  }

  async getUserXpHistory(userId: bigint) {
    const [user, transactions] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, fullName: true, xpBalance: true },
      }),
      this.prisma.xpTransaction.findMany({
        where: { userId },
        include: {
          task: {
            select: {
              id: true,
              taskNumber: true,
              title: true,
              project: { select: { id: true, name: true } },
              taskWeight: {
                select: {
                  category: true,
                  proposedWeight: true,
                  approvedWeight: true,
                },
              },
            },
          },
          authorizedBy: {
            select: { id: true, fullName: true, role: { select: { name: true } } },
          },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      }),
    ]);

    const categoryTotals = new Map<string, number>();
    let totalEarnedFromTasks = 0;
    let totalWeightAdjustments = 0;
    let totalReversals = 0;

    for (const tx of transactions) {
      if (tx.transactionType === 'TASK_COMPLETION') {
        totalEarnedFromTasks += tx.xpDelta;
      } else if (tx.transactionType === 'TASK_WEIGHT_ADJUSTMENT') {
        totalWeightAdjustments += tx.xpDelta;
      } else if (tx.transactionType === 'TASK_COMPLETION_REVERSAL') {
        totalReversals += tx.xpDelta;
      }
      const cat = tx.task.taskWeight?.category ?? 'OTHER';
      categoryTotals.set(cat, (categoryTotals.get(cat) ?? 0) + tx.xpDelta);
    }

    const ledgerTotal = transactions.reduce((sum, t) => sum + t.xpDelta, 0);

    return {
      userId: Number(userId),
      currentXpBalance: user?.xpBalance ?? ledgerTotal,
      ledgerVerifiedBalance: ledgerTotal,
      totalEarnedFromTasks,
      totalWeightAdjustments,
      totalReversals,
      categoryBreakdown: Array.from(categoryTotals.entries()).map(
        ([category, xp]) => ({ category, xp }),
      ),
      transactions: transactions.map((t) => ({
        id: Number(t.id),
        userId: Number(t.userId),
        taskId: Number(t.taskId),
        taskNumber: t.task.taskNumber,
        taskTitle: t.task.title,
        projectName: t.task.project?.name ?? null,
        category: t.task.taskWeight?.category ?? null,
        transactionType: t.transactionType,
        xpDelta: t.xpDelta,
        previousBalance: t.previousBalance,
        newBalance: t.newBalance,
        previousWeight: t.previousWeight,
        newWeight: t.newWeight,
        referenceNote: t.referenceNote,
        authorizedBy: t.authorizedBy
          ? {
              id: Number(t.authorizedBy.id),
              fullName: t.authorizedBy.fullName,
              roleName: t.authorizedBy.role.name,
            }
          : null,
        createdAt: t.createdAt,
      })),
    };
  }
}
