import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { UserStatus } from '../common/enums/user-status.enum';
import { FinanceSettingsService } from './services/finance-settings.service';
import { CompanyFundService } from './services/company-fund.service';
import { BudgetService } from './services/budget.service';
import { PayrollService } from './services/payroll.service';
import { WalletAuditService } from './services/wallet-audit.service';

describe('Finance Module (Business Rules, Integrity & RBAC)', () => {
  const ceoActor = {
    id: 1,
    fullName: 'CEO Noor',
    email: 'noor@seu.edu.bd',
    phone: null,
    profilePicture: null,
    roleId: 1,
    roleName: 'CEO',
    isProtected: true,
    status: UserStatus.ACTIVE,
    permissions: [],
  };

  const cfoActor = {
    id: 2,
    fullName: 'CFO Rahid',
    email: 'rahid@pointfex.com.bd',
    phone: null,
    profilePicture: null,
    roleId: 3,
    roleName: 'CFO',
    isProtected: false,
    status: UserStatus.ACTIVE,
    permissions: [],
  };

  const pmActor = {
    id: 5,
    fullName: 'PM Ismail',
    email: 'ismail@pointfex.com.bd',
    phone: null,
    profilePicture: null,
    roleId: 6,
    roleName: 'Project Manager',
    isProtected: false,
    status: UserStatus.ACTIVE,
    permissions: [],
  };

  const devActor = {
    id: 10,
    fullName: 'Dev Abonty',
    email: 'abonty@pointfex.com.bd',
    phone: null,
    profilePicture: null,
    roleId: 8,
    roleName: 'Developer',
    isProtected: false,
    status: UserStatus.ACTIVE,
    permissions: [],
  };

  describe('1. KPI Bonus & Penalty Calculation Rules', () => {
    const service = new FinanceSettingsService({} as never, {} as never);
    const policy = {
      roleName: 'Developer',
      baseSalary: 2500,
      isOverride: false,
      kpiBonusThreshold: 70,
      kpiBonusRatePerPoint: 5,
      maxBonusPercent: 100,
      maxBonusAmount: 2000,
      kpiPenaltyThreshold: 60,
      kpiPenaltyRatePerPoint: 2,
      maxPenaltyPercent: 50,
      maxPenaltyAmount: 1000,
    };

    it('returns 0 bonus and 0 penalty when KPI status is PENDING or N_A', () => {
      expect(
        service.computeKpiBonusAndPenalty(2500, 95, 'PENDING', policy),
      ).toEqual({ kpiBonusAmount: 0, kpiPenaltyAmount: 0 });
      expect(
        service.computeKpiBonusAndPenalty(2500, null, 'N_A', policy),
      ).toEqual({ kpiBonusAmount: 0, kpiPenaltyAmount: 0 });
    });

    it('computes capped bonus above threshold and penalty below penalty threshold', () => {
      // KPI 80 -> 10 pts * 5% = 50% of 2500 = 1250
      expect(
        service.computeKpiBonusAndPenalty(2500, 80, 'AVAILABLE', policy),
      ).toEqual({ kpiBonusAmount: 1250, kpiPenaltyAmount: 0 });

      // KPI 100 -> 30 pts * 5% = 150% -> capped at maxBonusAmount 2000 (lower than 100% = 2500)
      expect(
        service.computeKpiBonusAndPenalty(2500, 100, 'AVAILABLE', policy),
      ).toEqual({ kpiBonusAmount: 2000, kpiPenaltyAmount: 0 });

      // KPI 50 -> 10 pts below 60 * 2% = 20% of 2500 = 500
      expect(
        service.computeKpiBonusAndPenalty(2500, 50, 'AVAILABLE', policy),
      ).toEqual({ kpiBonusAmount: 0, kpiPenaltyAmount: 500 });
    });
  });

  describe('2. Project Budget Calculation (Zero Double-Subtraction)', () => {
    const budgetService = new BudgetService(
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );

    it('matches the exact spec example: Authorized 50k, Allocated 20k, Released 15k => Remaining 30k', () => {
      const metrics = budgetService.computeProjectBudgetMetrics(
        { allocatedAmount: 50000, spentAmount: 15000 },
        [
          { committedAmount: 12000, paidAmount: 10000 },
          { committedAmount: 8000, paidAmount: 5000 },
        ],
      );

      expect(metrics).toEqual({
        authorizedBudget: 50000,
        allocatedToDevelopers: 20000,
        releasedPaid: 15000,
        remainingReserve: 30000,
        unpaidCommitments: 5000,
        availableToRelease: 30000,
      });
    });
  });

  describe('3. Company Fund & Capital Request Approval Guard', () => {
    it('prevents duplicate approval of an already reviewed capital request', async () => {
      const prismaMock = {
        $transaction: jest.fn(async (cb) =>
          cb({
            capitalRequest: {
              findUnique: jest.fn().mockResolvedValue({
                id: BigInt(1),
                status: 'APPROVED',
                amount: 100000,
              }),
            },
          }),
        ),
      };
      const companyFundService = new CompanyFundService(
        prismaMock as never,
        { getEffectivePermissions: jest.fn().mockResolvedValue([]) } as never,
        { record: jest.fn() } as never,
        { createManyInTx: jest.fn() } as never,
      );

      await expect(
        companyFundService.approveCapitalRequest(1, {}, ceoActor),
      ).rejects.toThrow(ConflictException);
    });

    it('blocks budget allocation exceeding available company fund reserve', async () => {
      const prismaMock = {
        project: {
          findUnique: jest.fn().mockResolvedValue({
            id: BigInt(1),
            name: 'VibeWall',
            status: UserStatus.ACTIVE,
            teamId: BigInt(1),
          }),
        },
        $transaction: jest.fn(async (cb) =>
          cb({
            companyFund: {
              findFirst: jest.fn().mockResolvedValue({
                id: BigInt(1),
                currentBalance: 10000,
              }),
              updateMany: jest.fn().mockResolvedValue({ count: 0 }),
            },
          }),
        ),
      };
      const companyFundService = new CompanyFundService(
        prismaMock as never,
        {} as never,
        {} as never,
        {} as never,
      );
      const budgetService = new BudgetService(
        prismaMock as never,
        { getEffectivePermissions: jest.fn().mockResolvedValue([]) } as never,
        { record: jest.fn() } as never,
        companyFundService,
        {} as never,
        {} as never,
      );

      await expect(
        budgetService.allocateProjectBudget(
          { projectId: 1, amount: 25000, reason: 'Phase 1 funding' },
          cfoActor,
        ),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('4. PM Team Scope & Payroll Integrity Guards', () => {
    it('blocks PM from viewing another team budget', async () => {
      const prismaMock = {
        team: {
          findUnique: jest.fn().mockResolvedValue({
            id: BigInt(9),
            name: 'Other Team',
            pmId: BigInt(99),
            pm: { id: BigInt(99), role: { id: BigInt(6), name: 'Project Manager' } },
            members: [],
            projects: [],
          }),
        },
      };
      const budgetService = new BudgetService(
        prismaMock as never,
        { getEffectivePermissions: jest.fn().mockResolvedValue(['finance.view_team_budget']) } as never,
        {} as never,
        {} as never,
        {} as never,
        {} as never,
      );

      await expect(
        budgetService.assertCanAccessTeamBudget(BigInt(9), pmActor),
      ).rejects.toThrow(ForbiddenException);
    });

    it('rejects duplicate completion and insufficient budget during weekly payroll approval', async () => {
      const authMock = {
        getEffectivePermissions: jest
          .fn()
          .mockResolvedValue(['finance.view_team_budget', 'finance.manage_payroll']),
      };
      const baseTeam = {
        id: BigInt(1),
        name: 'Team Hydrogen',
        pmId: BigInt(pmActor.id),
        pm: {
          id: BigInt(pmActor.id),
          fullName: pmActor.fullName,
          email: pmActor.email,
          profilePicture: null,
          role: { id: BigInt(6), name: 'Project Manager' },
        },
        members: [],
        projects: [{ id: BigInt(1), name: 'VibeWall' }],
      };

      const prismaCompletedMock = {
        team: { findUnique: jest.fn().mockResolvedValue(baseTeam) },
        payrollRun: {
          findUnique: jest.fn().mockResolvedValue({
            id: BigInt(7),
            teamId: BigInt(1),
            projectId: BigInt(1),
            status: 'COMPLETED',
            team: { id: BigInt(1), name: 'Team Hydrogen', pmId: BigInt(pmActor.id) },
            project: { id: BigInt(1), name: 'VibeWall' },
            evaluationPeriod: { id: BigInt(1), label: 'Week 48' },
          }),
        },
        $transaction: jest.fn(async (cb) =>
          cb({
            payrollRun: {
              findUnique: jest.fn().mockResolvedValue({
                id: BigInt(7),
                status: 'COMPLETED',
                items: [],
              }),
            },
          }),
        ),
      };

      const budgetService1 = new BudgetService(
        prismaCompletedMock as never,
        authMock as never,
        {} as never,
        {} as never,
        {} as never,
        {} as never,
      );
      const payrollService1 = new PayrollService(
        prismaCompletedMock as never,
        { record: jest.fn() } as never,
        {} as never,
        budgetService1,
        {} as never,
        {} as never,
        {} as never,
      );

      await expect(
        payrollService1.approveAndProcessPayroll(7, pmActor),
      ).rejects.toThrow(ConflictException);

      // Insufficient project budget case
      const prismaLowBudgetMock = {
        team: { findUnique: jest.fn().mockResolvedValue(baseTeam) },
        payrollRun: {
          findUnique: jest.fn().mockResolvedValue({
            id: BigInt(8),
            teamId: BigInt(1),
            projectId: BigInt(1),
            status: 'READY',
            team: { id: BigInt(1), name: 'Team Hydrogen', pmId: BigInt(pmActor.id) },
            project: { id: BigInt(1), name: 'VibeWall' },
            evaluationPeriod: { id: BigInt(1), label: 'Week 48' },
          }),
        },
        $transaction: jest.fn(async (cb) =>
          cb({
            payrollRun: {
              findUnique: jest.fn().mockResolvedValue({
                id: BigInt(8),
                teamId: BigInt(1),
                projectId: BigInt(1),
                status: 'READY',
                items: [
                  {
                    id: BigInt(1),
                    userId: BigInt(10),
                    netEarnings: 12000,
                    user: { id: BigInt(10), fullName: 'Dev Abonty' },
                  },
                ],
              }),
            },
            budgetAllocation: {
              findFirst: jest.fn().mockResolvedValue({
                id: BigInt(4),
                allocatedAmount: 10000,
                spentAmount: 2000,
                developerCommitments: [],
              }),
            },
          }),
        ),
      };

      const payrollService2 = new PayrollService(
        prismaLowBudgetMock as never,
        { record: jest.fn() } as never,
        {} as never,
        new BudgetService(
          prismaLowBudgetMock as never,
          authMock as never,
          {} as never,
          {} as never,
          {} as never,
          {} as never,
        ),
        {} as never,
        {} as never,
        {} as never,
      );

      await expect(
        payrollService2.approveAndProcessPayroll(8, pmActor),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('5. Personal Wallet Ledger Computation', () => {
    it('calculates personal wallet totals strictly from completed ledger entries', async () => {
      const prismaMock = {
        employeeWallet: { upsert: jest.fn().mockResolvedValue({}) },
        financeTransaction: {
          findMany: jest
            .fn()
            .mockResolvedValueOnce([
              { txType: 'SALARY', direction: 'CREDIT', amount: 2500 },
              { txType: 'KPI_BONUS', direction: 'CREDIT', amount: 500 },
              { txType: 'KPI_PENALTY', direction: 'DEBIT', amount: 150 },
            ])
            .mockResolvedValueOnce([
              {
                id: BigInt(1),
                txReference: 'PAY-1',
                txType: 'SALARY',
                direction: 'CREDIT',
                amount: 2500,
                status: 'COMPLETED',
                description: 'Weekly salary',
                team: { id: BigInt(1), name: 'Team Hydrogen' },
                project: { id: BigInt(1), name: 'VibeWall' },
                evaluationPeriod: { id: BigInt(1), label: 'Week 48' },
                createdAt: new Date(),
              },
            ]),
        },
      };

      const walletService = new WalletAuditService(
        prismaMock as never,
        {} as never,
        {} as never,
      );
      const res = await walletService.getMyWallet(devActor, {});

      expect(res.summary).toEqual({
        currentBalance: 2850,
        totalEarned: 2500,
        totalPenalty: 150,
        totalBonus: 500,
        spending: 0,
      });
    });

    it('blocks budget allocation when target project is ARCHIVED', async () => {
      const prismaMock = {
        project: {
          findUnique: jest.fn().mockResolvedValue({
            id: BigInt(99),
            name: 'Archived Legacy App',
            status: 'ARCHIVED',
            teamId: BigInt(1),
          }),
        },
      };
      const budgetService = new BudgetService(
        prismaMock as never,
        {} as never,
        {} as never,
        {} as never,
        {} as never,
        {} as never,
      );

      await expect(
        budgetService.allocateProjectBudget(
          { projectId: 99, amount: 10000, reason: 'Attempt on archived' },
          cfoActor,
        ),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
