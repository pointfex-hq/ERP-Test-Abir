import { Module } from '@nestjs/common';
import { AuthorizationModule } from '../authorization/authorization.module';
import { PerformanceModule } from '../performance/performance.module';
import { FinanceController } from './finance.controller';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './services/notifications.service';
import { FinanceSettingsService } from './services/finance-settings.service';
import { CompanyFundService } from './services/company-fund.service';
import { BudgetService } from './services/budget.service';
import { PayrollService } from './services/payroll.service';
import { WalletAuditService } from './services/wallet-audit.service';

@Module({
  imports: [AuthorizationModule, PerformanceModule],
  controllers: [FinanceController, NotificationsController],
  providers: [
    NotificationsService,
    FinanceSettingsService,
    CompanyFundService,
    BudgetService,
    PayrollService,
    WalletAuditService,
  ],
  exports: [
    NotificationsService,
    CompanyFundService,
    BudgetService,
    WalletAuditService,
  ],
})
export class FinanceModule {}
