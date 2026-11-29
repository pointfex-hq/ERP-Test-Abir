import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import {
  RequireAnyPermission,
  RequirePermissions,
} from '../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../common/enums/permission.enum';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator';
import { extractRequestContext } from '../common/utils/request-context.util';
import { EvaluationPeriodService } from '../performance/services/evaluation-period.service';
import { CompanyFundService } from './services/company-fund.service';
import { BudgetService } from './services/budget.service';
import { PayrollService } from './services/payroll.service';
import { FinanceSettingsService } from './services/finance-settings.service';
import { WalletAuditService } from './services/wallet-audit.service';
import {
  AllocateProjectBudgetDto,
  CreateCapitalRequestDto,
  CreateManualAdjustmentDto,
  CreatePmManualAdjustmentDto,
  CreateProjectBudgetRequestDto,
  ModifyManualAdjustmentDto,
  PrepareTeamPayrollDto,
  QueryAuditTransactionsDto,
  QueryPersonalWalletDto,
  RejectDecisionDto,
  ReviewDecisionDto,
  SetDeveloperCommitmentDto,
  UpdateFinanceSettingsDto,
  UpsertSalaryOverrideDto,
} from './dto/finance-requests.dto';

@Controller('finance')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class FinanceController {
  constructor(
    private readonly companyFundService: CompanyFundService,
    private readonly budgetService: BudgetService,
    private readonly payrollService: PayrollService,
    private readonly financeSettingsService: FinanceSettingsService,
    private readonly walletAuditService: WalletAuditService,
    private readonly evaluationPeriodService: EvaluationPeriodService,
  ) {}

  // ==================== PERSONAL EARNINGS (ALL USERS) ====================

  @Get('my-wallet')
  @RequirePermissions(PERMISSIONS.FINANCE_VIEW_WALLET)
  getMyWallet(
    @CurrentUser() actor: AuthenticatedUser,
    @Query() query: QueryPersonalWalletDto,
  ) {
    return this.walletAuditService.getMyWallet(actor, query);
  }

  @Get('periods')
  @RequireAnyPermission(
    PERMISSIONS.FINANCE_VIEW_WALLET,
    PERMISSIONS.FINANCE_VIEW_TEAM_BUDGET,
    PERMISSIONS.FINANCE_MANAGE_PAYROLL,
    PERMISSIONS.FINANCE_VIEW_REPORTS,
  )
  listPeriods() {
    return this.evaluationPeriodService.listPeriods();
  }

  // ==================== COMPANY FUND & CAPITAL REQUESTS (CFO / CEO) ====================

  @Get('company-fund')
  @RequirePermissions(PERMISSIONS.FINANCE_VIEW_COMPANY_FUND)
  getCompanyFundOverview() {
    return this.companyFundService.getOverview();
  }

  @Get('capital-requests')
  @RequireAnyPermission(
    PERMISSIONS.FINANCE_VIEW_COMPANY_FUND,
    PERMISSIONS.FINANCE_REQUEST_CAPITAL,
    PERMISSIONS.FINANCE_APPROVE_CAPITAL,
  )
  listCapitalRequests() {
    return this.companyFundService.listCapitalRequests();
  }

  @Post('capital-requests')
  @RequirePermissions(PERMISSIONS.FINANCE_REQUEST_CAPITAL)
  createCapitalRequest(
    @Body() dto: CreateCapitalRequestDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.companyFundService.createCapitalRequest(
      dto,
      actor,
      extractRequestContext(req),
    );
  }

  @Post('capital-requests/:id/approve')
  @RequirePermissions(PERMISSIONS.FINANCE_APPROVE_CAPITAL)
  approveCapitalRequest(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReviewDecisionDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.companyFundService.approveCapitalRequest(
      id,
      dto,
      actor,
      extractRequestContext(req),
    );
  }

  @Post('capital-requests/:id/reject')
  @RequirePermissions(PERMISSIONS.FINANCE_APPROVE_CAPITAL)
  rejectCapitalRequest(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RejectDecisionDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.companyFundService.rejectCapitalRequest(
      id,
      dto,
      actor,
      extractRequestContext(req),
    );
  }

  // ==================== PROJECT BUDGET ALLOCATION (CFO) ====================

  @Get('project-budgets')
  @RequireAnyPermission(
    PERMISSIONS.FINANCE_MANAGE_BUDGETS,
    PERMISSIONS.FINANCE_VIEW_COMPANY_FUND,
  )
  listAllProjectBudgets() {
    return this.budgetService.listAllProjectBudgets();
  }

  @Post('project-budgets/allocate')
  @RequirePermissions(PERMISSIONS.FINANCE_MANAGE_BUDGETS)
  allocateProjectBudget(
    @Body() dto: AllocateProjectBudgetDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.budgetService.allocateProjectBudget(
      dto,
      actor,
      extractRequestContext(req),
    );
  }

  @Post('budget-requests/:id/approve')
  @RequirePermissions(PERMISSIONS.FINANCE_MANAGE_BUDGETS)
  approveBudgetRequest(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReviewDecisionDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.budgetService.approveBudgetRequest(
      id,
      dto,
      actor,
      extractRequestContext(req),
    );
  }

  @Post('budget-requests/:id/reject')
  @RequirePermissions(PERMISSIONS.FINANCE_MANAGE_BUDGETS)
  rejectBudgetRequest(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RejectDecisionDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.budgetService.rejectBudgetRequest(
      id,
      dto,
      actor,
      extractRequestContext(req),
    );
  }

  // ==================== PM PROJECT BUDGET & SALARY MANAGEMENT ====================

  @Get('pm/teams')
  @RequireAnyPermission(
    PERMISSIONS.FINANCE_VIEW_TEAM_BUDGET,
    PERMISSIONS.FINANCE_MANAGE_PAYROLL,
    PERMISSIONS.FINANCE_MANAGE_BUDGETS,
  )
  listPmManagedTeams(@CurrentUser() actor: AuthenticatedUser) {
    return this.budgetService.listMyManagedTeams(actor);
  }

  @Get('pm/teams/:teamId/budget')
  @RequirePermissions(PERMISSIONS.FINANCE_VIEW_TEAM_BUDGET)
  getTeamBudgetWorkspace(
    @Param('teamId', ParseIntPipe) teamId: number,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.budgetService.getTeamBudgetWorkspace(teamId, actor);
  }

  @Get('pm/teams/:teamId/members/:userId/history')
  @RequirePermissions(PERMISSIONS.FINANCE_VIEW_TEAM_BUDGET)
  getTeamMemberPaymentHistory(
    @Param('teamId', ParseIntPipe) teamId: number,
    @Param('userId', ParseIntPipe) userId: number,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.budgetService.getTeamMemberPaymentHistory(
      teamId,
      userId,
      actor,
    );
  }

  @Post('pm/teams/:teamId/commitments')
  @RequirePermissions(PERMISSIONS.FINANCE_DISTRIBUTE_TEAM_PAYMENTS)
  setDeveloperCommitment(
    @Param('teamId', ParseIntPipe) teamId: number,
    @Body() dto: SetDeveloperCommitmentDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.budgetService.setDeveloperCommitment(
      teamId,
      dto,
      actor,
      extractRequestContext(req),
    );
  }

  @Post('pm/budget-requests')
  @RequireAnyPermission(
    PERMISSIONS.FINANCE_REQUEST_BUDGET,
    PERMISSIONS.FINANCE_VIEW_TEAM_BUDGET,
  )
  requestAdditionalBudget(
    @Body() dto: CreateProjectBudgetRequestDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.budgetService.requestAdditionalBudget(
      dto,
      actor,
      extractRequestContext(req),
    );
  }

  @Get('pm/payroll/pending-popups')
  @RequireAnyPermission(
    PERMISSIONS.FINANCE_MANAGE_PAYROLL,
    PERMISSIONS.FINANCE_VIEW_TEAM_BUDGET,
  )
  getPendingPayrollPopups(@CurrentUser() actor: AuthenticatedUser) {
    return this.payrollService.getPendingPayrollPopupsForPm(actor);
  }

  @Get('pm/teams/:teamId/salary')
  @RequireAnyPermission(
    PERMISSIONS.FINANCE_MANAGE_PAYROLL,
    PERMISSIONS.FINANCE_VIEW_TEAM_BUDGET,
  )
  getTeamSalaryWorkspace(
    @Param('teamId', ParseIntPipe) teamId: number,
    @Query('evaluationPeriodId') evaluationPeriodId: string | undefined,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.payrollService.getTeamSalaryWorkspace(
      teamId,
      evaluationPeriodId ? Number(evaluationPeriodId) : undefined,
      actor,
    );
  }

  @Post('pm/payroll/prepare')
  @RequirePermissions(PERMISSIONS.FINANCE_MANAGE_PAYROLL)
  prepareTeamPayroll(
    @Body() dto: PrepareTeamPayrollDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.payrollService.prepareTeamPayroll(
      dto,
      actor,
      extractRequestContext(req),
    );
  }

  @Post('pm/payroll/:id/approve')
  @RequirePermissions(PERMISSIONS.FINANCE_MANAGE_PAYROLL)
  approveTeamPayroll(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.payrollService.approveAndProcessPayroll(
      id,
      actor,
      extractRequestContext(req),
    );
  }

  @Post('pm/teams/:teamId/adjustments')
  @RequireAnyPermission(
    PERMISSIONS.FINANCE_MANAGE_PAYROLL,
    PERMISSIONS.FINANCE_DISTRIBUTE_TEAM_PAYMENTS,
  )
  issuePmManualAdjustment(
    @Param('teamId', ParseIntPipe) teamId: number,
    @Body() dto: CreatePmManualAdjustmentDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.walletAuditService.issuePmManualAdjustment(
      teamId,
      dto,
      actor,
      extractRequestContext(req),
    );
  }

  // ==================== AUDIT HISTORY & MANUAL ADJUSTMENTS ====================

  @Get('audit-history')
  @RequirePermissions(PERMISSIONS.FINANCE_VIEW_REPORTS)
  getAuditHistory(@Query() query: QueryAuditTransactionsDto) {
    return this.walletAuditService.getAuditHistory(query);
  }

  @Get('audit-history/filters')
  @RequirePermissions(PERMISSIONS.FINANCE_VIEW_REPORTS)
  getAuditFilterOptions() {
    return this.walletAuditService.getAuditFilterOptions();
  }

  @Get('adjustments')
  @RequireAnyPermission(
    PERMISSIONS.FINANCE_ISSUE_ADJUSTMENTS,
    PERMISSIONS.FINANCE_APPROVE_ADJUSTMENTS,
    PERMISSIONS.FINANCE_MANAGE_BUDGETS,
    PERMISSIONS.FINANCE_VIEW_REPORTS,
  )
  listManualAdjustments(
    @Query('evaluationPeriodId') evaluationPeriodId?: string,
    @Query('status') status?: string,
    @Query('teamId') teamId?: string,
  ) {
    return this.walletAuditService.listManualAdjustments({
      evaluationPeriodId: evaluationPeriodId
        ? Number(evaluationPeriodId)
        : undefined,
      status: status || undefined,
      teamId: teamId ? Number(teamId) : undefined,
    });
  }

  @Post('adjustments')
  @RequireAnyPermission(
    PERMISSIONS.FINANCE_ISSUE_ADJUSTMENTS,
    PERMISSIONS.FINANCE_MANAGE_BUDGETS,
  )
  createManualAdjustment(
    @Body() dto: CreateManualAdjustmentDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.walletAuditService.createManualAdjustment(
      dto,
      actor,
      extractRequestContext(req),
    );
  }

  @Post('adjustments/:id/approve')
  @RequireAnyPermission(
    PERMISSIONS.FINANCE_APPROVE_ADJUSTMENTS,
    PERMISSIONS.FINANCE_MANAGE_BUDGETS,
  )
  approveManualAdjustment(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReviewDecisionDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.walletAuditService.approveManualAdjustment(
      id,
      dto,
      actor,
      extractRequestContext(req),
    );
  }

  @Patch('adjustments/:id/modify')
  @RequireAnyPermission(
    PERMISSIONS.FINANCE_APPROVE_ADJUSTMENTS,
    PERMISSIONS.FINANCE_MANAGE_BUDGETS,
  )
  modifyManualAdjustment(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ModifyManualAdjustmentDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.walletAuditService.modifyManualAdjustment(
      id,
      dto,
      actor,
      extractRequestContext(req),
    );
  }

  @Post('adjustments/:id/reject')
  @RequireAnyPermission(
    PERMISSIONS.FINANCE_APPROVE_ADJUSTMENTS,
    PERMISSIONS.FINANCE_MANAGE_BUDGETS,
  )
  rejectManualAdjustment(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RejectDecisionDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.walletAuditService.rejectManualAdjustment(
      id,
      dto,
      actor,
      extractRequestContext(req),
    );
  }

  // ==================== FINANCE SETTINGS ====================

  @Get('settings')
  @RequireAnyPermission(
    PERMISSIONS.FINANCE_MANAGE_SETTINGS,
    PERMISSIONS.FINANCE_MANAGE_SALARIES,
    PERMISSIONS.FINANCE_VIEW_REPORTS,
  )
  getSettings() {
    return this.financeSettingsService.getSettings();
  }

  @Put('settings')
  @RequirePermissions(PERMISSIONS.FINANCE_MANAGE_SETTINGS)
  updateSettings(
    @Body() dto: UpdateFinanceSettingsDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.financeSettingsService.updateSettings(
      dto,
      actor,
      extractRequestContext(req),
    );
  }

  @Put('salary-overrides')
  @RequireAnyPermission(
    PERMISSIONS.FINANCE_MANAGE_SALARIES,
    PERMISSIONS.FINANCE_MANAGE_SETTINGS,
  )
  upsertSalaryOverride(
    @Body() dto: UpsertSalaryOverrideDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.financeSettingsService.upsertSalaryOverride(
      dto,
      actor,
      extractRequestContext(req),
    );
  }

  @Delete('salary-overrides/:userId')
  @RequireAnyPermission(
    PERMISSIONS.FINANCE_MANAGE_SALARIES,
    PERMISSIONS.FINANCE_MANAGE_SETTINGS,
  )
  removeSalaryOverride(
    @Param('userId', ParseIntPipe) userId: number,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.financeSettingsService.removeSalaryOverride(
      userId,
      actor,
      extractRequestContext(req),
    );
  }
}
