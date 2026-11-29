import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthorizationService } from '../../authorization/authorization.service';
import { AuditLogsService } from '../../audit-logs/audit-logs.service';
import { PERMISSIONS } from '../../common/enums/permission.enum';
import { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { RequestContext } from '../../common/utils/request-context.util';
import {
  generateTxReference,
  NOTIFICATION_TYPES,
  roundBdt,
} from '../finance.constants';
import {
  CreateCapitalRequestDto,
  RejectDecisionDto,
  ReviewDecisionDto,
} from '../dto/finance-requests.dto';
import { NotificationsService } from './notifications.service';

@Injectable()
export class CompanyFundService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authorizationService: AuthorizationService,
    private readonly auditLogsService: AuditLogsService,
    private readonly notificationsService: NotificationsService,
  ) {}

  async ensureFundInTx(tx: Prisma.TransactionClient) {
    const existing = await tx.companyFund.findFirst({
      orderBy: { id: 'asc' },
    });
    if (existing) return existing;
    return tx.companyFund.create({ data: {} });
  }

  async getOverview() {
    const [
      fund,
      depositAgg,
      allocationAgg,
      activeBudgets,
      pendingCapitalCount,
      pendingBudgetCount,
    ] = await Promise.all([
      this.prisma.companyFund.findFirst({ orderBy: { id: 'asc' } }),
      this.prisma.financeTransaction.aggregate({
        where: { txType: 'CAPITAL_DEPOSIT', status: 'COMPLETED' },
        _sum: { amount: true },
      }),
      this.prisma.financeTransaction.aggregate({
        where: {
          txType: {
            in: ['PROJECT_BUDGET_ALLOCATION', 'ADDITIONAL_BUDGET_ALLOCATION'],
          },
          status: 'COMPLETED',
        },
        _sum: { amount: true },
      }),
      this.prisma.budgetAllocation.findMany({
        where: { status: 'ACTIVE' },
        select: { allocatedAmount: true, spentAmount: true },
      }),
      this.prisma.capitalRequest.count({ where: { status: 'PENDING' } }),
      this.prisma.projectBudgetRequest.count({ where: { status: 'PENDING' } }),
    ]);

    const totalCapitalReceived = roundBdt(
      depositAgg._sum.amount ?? fund?.totalCapitalReceived ?? 0,
    );
    const totalAllocatedFromLedger = roundBdt(allocationAgg._sum.amount ?? 0);
    const currentAvailableBalance = roundBdt(
      Math.max(
        0,
        fund
          ? fund.currentBalance
          : totalCapitalReceived - totalAllocatedFromLedger,
      ),
    );

    const totalAllocatedToProjects = roundBdt(
      activeBudgets.reduce((acc, b) => acc + b.allocatedAmount, 0),
    );
    const totalReleasedPaid = roundBdt(
      activeBudgets.reduce((acc, b) => acc + b.spentAmount, 0),
    );
    const allocatedBalance = roundBdt(
      activeBudgets.reduce(
        (acc, b) => acc + Math.max(0, b.allocatedAmount - b.spentAmount),
        0,
      ),
    );

    return {
      totalCapitalReceived,
      currentAvailableBalance,
      allocatedBalance,
      totalReleasedPaid,
      remainingCompanyReserve: currentAvailableBalance,
      totalAllocatedToProjects,
      pendingCapitalRequestsCount: pendingCapitalCount,
      pendingBudgetRequestsCount: pendingBudgetCount,
      updatedAt: fund?.updatedAt ?? new Date(),
    };
  }

  async listCapitalRequests() {
    const [overview, requests] = await Promise.all([
      this.getOverview(),
      this.prisma.capitalRequest.findMany({
        orderBy: { createdAt: 'desc' },
        include: {
          requestedBy: {
            select: {
              id: true,
              fullName: true,
              email: true,
              profilePicture: true,
              role: { select: { name: true } },
            },
          },
          reviewedBy: {
            select: {
              id: true,
              fullName: true,
              role: { select: { name: true } },
            },
          },
        },
      }),
    ]);

    return {
      currentFundBalance: overview.currentAvailableBalance,
      requests: requests.map((r) => ({
        id: Number(r.id),
        requestType: r.requestType,
        amount: roundBdt(r.amount),
        reason: r.reason,
        description: r.description,
        status: r.status,
        reviewNote: r.reviewNote,
        reviewedAt: r.reviewedAt,
        createdAt: r.createdAt,
        requestedBy: {
          id: Number(r.requestedBy.id),
          fullName: r.requestedBy.fullName,
          email: r.requestedBy.email,
          profilePicture: r.requestedBy.profilePicture,
          roleName: r.requestedBy.role.name,
        },
        reviewedBy: r.reviewedBy
          ? {
              id: Number(r.reviewedBy.id),
              fullName: r.reviewedBy.fullName,
              roleName: r.reviewedBy.role.name,
            }
          : null,
      })),
    };
  }

  async createCapitalRequest(
    dto: CreateCapitalRequestDto,
    actor: AuthenticatedUser,
    reqCtx?: RequestContext,
  ) {
    const amount = roundBdt(dto.amount);
    if (amount <= 0) {
      throw new BadRequestException('Capital request amount must exceed 0');
    }

    const requestType =
      dto.requestType ??
      ((await this.prisma.capitalRequest.count({
        where: { status: 'APPROVED' },
      })) === 0
        ? 'INITIAL'
        : 'ADDITIONAL');

    const created = await this.prisma.$transaction(async (tx) => {
      const req = await tx.capitalRequest.create({
        data: {
          requestType,
          amount,
          reason: dto.reason.trim(),
          description: dto.description?.trim() || null,
          status: 'PENDING',
          requestedById: BigInt(actor.id),
        },
      });

      const approverIds =
        await this.notificationsService.findRecipientIdsByPermissionInTx(
          tx,
          PERMISSIONS.FINANCE_APPROVE_CAPITAL,
          true,
        );

      await this.notificationsService.createManyInTx(
        tx,
        approverIds
          .filter((uid) => uid !== BigInt(actor.id))
          .map((uid) => ({
            userId: uid,
            type: NOTIFICATION_TYPES.CAPITAL_REQUEST,
            title: `Capital Request: ৳${amount.toLocaleString()}`,
            message: `${actor.fullName} requested ৳${amount.toLocaleString()} for the Company Fund: ${dto.reason.trim()}`,
            link: '/finance?tab=capital-requests',
            metadata: { capitalRequestId: Number(req.id), amount },
          })),
      );

      return req;
    });

    await this.auditLogsService.record({
      userId: actor.id,
      userName: actor.fullName,
      userEmail: actor.email,
      userRole: actor.roleName,
      module: 'FINANCE',
      action: 'CAPITAL_REQUESTED',
      entityType: 'CAPITAL_REQUEST',
      entityId: created.id.toString(),
      description: `Submitted ${requestType.toLowerCase()} capital request for ৳${amount.toLocaleString()}: ${dto.reason.trim()}`,
      ipAddress: reqCtx?.ipAddress,
      userAgent: reqCtx?.userAgent,
    });

    return {
      id: Number(created.id),
      status: created.status,
      amount,
      message: `Capital request (CAP-${created.id}) submitted to CEO for approval.`,
    };
  }

  async approveCapitalRequest(
    requestIdNum: number,
    dto: ReviewDecisionDto,
    actor: AuthenticatedUser,
    reqCtx?: RequestContext,
  ) {
    const id = BigInt(requestIdNum);
    const result = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.capitalRequest.findUnique({ where: { id } });
      if (!existing) {
        throw new NotFoundException(
          `Capital request #${requestIdNum} not found`,
        );
      }
      if (existing.status !== 'PENDING') {
        throw new ConflictException(
          `Capital request CAP-${requestIdNum} has already been ${existing.status.toLowerCase()}`,
        );
      }

      const claimed = await tx.capitalRequest.updateMany({
        where: { id, status: 'PENDING' },
        data: {
          status: 'APPROVED',
          reviewedById: BigInt(actor.id),
          reviewNote: dto?.note?.trim() || null,
          reviewedAt: new Date(),
        },
      });
      if (claimed.count === 0) {
        throw new ConflictException(
          `Capital request CAP-${requestIdNum} was already reviewed`,
        );
      }

      const fund = await this.ensureFundInTx(tx);
      const depositAmount = roundBdt(existing.amount);

      await tx.companyFund.update({
        where: { id: fund.id },
        data: {
          totalCapitalReceived: roundBdt(
            fund.totalCapitalReceived + depositAmount,
          ),
          currentBalance: roundBdt(fund.currentBalance + depositAmount),
        },
      });

      await tx.financeTransaction.create({
        data: {
          txReference: generateTxReference('CAP'),
          txType: 'CAPITAL_DEPOSIT',
          direction: 'CREDIT',
          amount: depositAmount,
          sourceAccount: `CEO Capital Reserve (${actor.fullName})`,
          destinationAccount: 'Company Fund',
          status: 'COMPLETED',
          description: `Approved capital deposit (CAP-${requestIdNum}): ${existing.reason}`,
          initiatedById: existing.requestedById,
          approvedById: BigInt(actor.id),
        },
      });

      await this.notificationsService.createManyInTx(tx, [
        {
          userId: existing.requestedById,
          type: NOTIFICATION_TYPES.CAPITAL_DECISION,
          title: `Capital Approved: +৳${depositAmount.toLocaleString()}`,
          message: `Your capital request CAP-${requestIdNum} (৳${depositAmount.toLocaleString()}) was approved by ${actor.fullName} and added to Company Fund.`,
          link: '/finance?tab=company-fund',
          metadata: { capitalRequestId: requestIdNum, status: 'APPROVED' },
        },
      ]);

      return { existing, depositAmount };
    });

    await this.auditLogsService.record({
      userId: actor.id,
      userName: actor.fullName,
      userEmail: actor.email,
      userRole: actor.roleName,
      module: 'FINANCE',
      action: 'CAPITAL_APPROVED',
      entityType: 'CAPITAL_REQUEST',
      entityId: String(requestIdNum),
      description: `Approved capital deposit CAP-${requestIdNum} for ৳${result.depositAmount.toLocaleString()}`,
      ipAddress: reqCtx?.ipAddress,
      userAgent: reqCtx?.userAgent,
    });

    return {
      message: `Approved CAP-${requestIdNum} and credited ৳${result.depositAmount.toLocaleString()} to Company Fund.`,
    };
  }

  async rejectCapitalRequest(
    requestIdNum: number,
    dto: RejectDecisionDto,
    actor: AuthenticatedUser,
    reqCtx?: RequestContext,
  ) {
    const id = BigInt(requestIdNum);
    const result = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.capitalRequest.findUnique({ where: { id } });
      if (!existing) {
        throw new NotFoundException(
          `Capital request #${requestIdNum} not found`,
        );
      }
      if (existing.status !== 'PENDING') {
        throw new ConflictException(
          `Capital request CAP-${requestIdNum} has already been ${existing.status.toLowerCase()}`,
        );
      }

      const claimed = await tx.capitalRequest.updateMany({
        where: { id, status: 'PENDING' },
        data: {
          status: 'REJECTED',
          reviewedById: BigInt(actor.id),
          reviewNote: dto.note.trim(),
          reviewedAt: new Date(),
        },
      });
      if (claimed.count === 0) {
        throw new ConflictException(
          `Capital request CAP-${requestIdNum} was already reviewed`,
        );
      }

      await this.notificationsService.createManyInTx(tx, [
        {
          userId: existing.requestedById,
          type: NOTIFICATION_TYPES.CAPITAL_DECISION,
          title: `Capital Request Rejected (CAP-${requestIdNum})`,
          message: `Your capital request for ৳${roundBdt(existing.amount).toLocaleString()} was rejected: ${dto.note.trim()}`,
          link: '/finance?tab=company-fund',
          metadata: { capitalRequestId: requestIdNum, status: 'REJECTED' },
        },
      ]);

      return existing;
    });

    await this.auditLogsService.record({
      userId: actor.id,
      userName: actor.fullName,
      userEmail: actor.email,
      userRole: actor.roleName,
      module: 'FINANCE',
      action: 'CAPITAL_REJECTED',
      entityType: 'CAPITAL_REQUEST',
      entityId: String(requestIdNum),
      description: `Rejected capital request CAP-${requestIdNum} (৳${roundBdt(result.amount).toLocaleString()}): ${dto.note.trim()}`,
      ipAddress: reqCtx?.ipAddress,
      userAgent: reqCtx?.userAgent,
    });

    return { message: `Rejected capital request CAP-${requestIdNum}.` };
  }
}
