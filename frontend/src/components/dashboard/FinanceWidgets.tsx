import React from 'react';
import { Banknote, Building2, Landmark, Wallet } from 'lucide-react';
import {
  DashboardCompanyFinance,
  DashboardPersonalFinance,
  DashboardPmFinance,
} from '../../types';
import { formatBdt, formatFinanceDate } from '../finance/formatBdt';
import { DashboardWidgetCard, WidgetMetric } from './DashboardWidgetCard';

export const PersonalEarningsWidget: React.FC<{
  data: DashboardPersonalFinance;
}> = ({ data }) => {
  return (
    <DashboardWidgetCard
      title="Personal Earnings"
      subtitle="Virtual wallet & recent payouts"
      moduleLabel="Finance"
      icon={Wallet}
      to="/finance?tab=my-wallet"
      actionLabel="Open Wallet"
      badge={
        data.weeklyBaseSalary !== null ? (
          <span className="rounded-lg bg-[var(--surface-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
            {formatBdt(data.weeklyBaseSalary)}/wk
          </span>
        ) : undefined
      }
    >
      <div className="grid grid-cols-2 gap-2">
        <WidgetMetric
          label="Wallet Balance"
          value={formatBdt(data.currentBalance)}
          tone="positive"
        />
        <WidgetMetric label="Lifetime Earned" value={formatBdt(data.totalEarned)} />
        <WidgetMetric label="Bonuses" value={formatBdt(data.totalBonus)} />
        <WidgetMetric
          label="Penalties"
          value={formatBdt(data.totalPenalty)}
          tone={data.totalPenalty > 0 ? 'danger' : 'default'}
        />
      </div>

      <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs">
        {data.latestTransaction ? (
          <>
            <span className="truncate text-[var(--text-secondary)]">
              {data.latestTransaction.description} ·{' '}
              {formatFinanceDate(data.latestTransaction.createdAt)}
            </span>
            <span
              className={`shrink-0 font-bold ${
                data.latestTransaction.direction === 'DEBIT'
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {data.latestTransaction.direction === 'DEBIT' ? '-' : '+'}
              {formatBdt(data.latestTransaction.amount)}
            </span>
          </>
        ) : (
          <span className="text-[var(--text-muted)]">No completed transactions yet.</span>
        )}
      </div>
    </DashboardWidgetCard>
  );
};

export const PmFinanceWidget: React.FC<{
  data: DashboardPmFinance;
}> = ({ data }) => {
  const primary = data.teams[0];
  return (
    <DashboardWidgetCard
      title="Squad Budget & Payroll"
      subtitle={
        primary
          ? `${primary.teamName}${primary.projectName ? ` · ${primary.projectName}` : ''}`
          : 'Managed squad budgets'
      }
      moduleLabel="Finance · PM"
      icon={Banknote}
      to={
        primary
          ? `/finance?tab=project-budget&teamId=${primary.teamId}`
          : '/finance?tab=project-budget'
      }
      actionLabel="Manage Budget"
      badge={
        data.totalPendingPayrolls > 0 ? (
          <span className="rounded-lg bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
            {data.totalPendingPayrolls} payroll
          </span>
        ) : undefined
      }
    >
      <div className="grid grid-cols-2 gap-2">
        <WidgetMetric
          label="Authorized Budget"
          value={formatBdt(data.totalAuthorizedBudget)}
        />
        <WidgetMetric
          label="Remaining Budget"
          value={formatBdt(data.totalRemainingBudget)}
          tone="positive"
        />
        <WidgetMetric
          label="Released / Paid"
          value={formatBdt(data.totalReleasedPaid ?? data.totalPaidAndCommitted)}
        />
        <WidgetMetric
          label="Budget Requests"
          value={data.totalPendingBudgetRequests}
          tone={data.totalPendingBudgetRequests > 0 ? 'warning' : 'default'}
        />
      </div>

      {primary && (
        <div className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs">
          <span className="truncate font-medium text-[var(--text-secondary)]">
            {primary.teamName} ({primary.commitmentsCount} members)
          </span>
          <span className="shrink-0 font-semibold text-[var(--text-primary)]">
            Paid {formatBdt(primary.releasedPaid)}
          </span>
        </div>
      )}
    </DashboardWidgetCard>
  );
};

export const CompanyFinanceWidget: React.FC<{
  data: DashboardCompanyFinance;
  isCeoView?: boolean;
}> = ({ data, isCeoView = false }) => {
  const targetTab =
    data.pendingCapitalRequestsCount && data.pendingCapitalRequestsCount > 0 && isCeoView
      ? '/finance?tab=capital-requests'
      : '/finance?tab=company-fund';

  const pendingTotal =
    (data.pendingCapitalRequestsCount ?? 0) +
    (data.budgetSummary?.pendingBudgetRequestsCount ?? 0) +
    (data.pendingAdjustmentsCount ?? 0);

  return (
    <DashboardWidgetCard
      title={isCeoView ? 'Company Treasury' : 'CFO Financial Control'}
      subtitle="Company reserve, allocations & approvals"
      moduleLabel="Finance · Executive"
      icon={isCeoView ? Landmark : Building2}
      to={targetTab}
      actionLabel="Open Finance"
      badge={
        pendingTotal > 0 ? (
          <span className="rounded-lg bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
            {pendingTotal} pending
          </span>
        ) : undefined
      }
    >
      {data.fundOverview && (
        <div className="grid grid-cols-2 gap-2">
          <WidgetMetric
            label="Available Reserve"
            value={formatBdt(data.fundOverview.currentAvailableBalance)}
            tone="positive"
          />
          <WidgetMetric
            label="Capital Received"
            value={formatBdt(data.fundOverview.totalCapitalReceived)}
          />
          <WidgetMetric
            label="Allocated"
            value={formatBdt(data.fundOverview.totalAllocatedToProjects)}
          />
          <WidgetMetric
            label="Released & Paid"
            value={formatBdt(data.fundOverview.totalReleasedPaid)}
          />
        </div>
      )}

      <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--text-secondary)]">
        <span>
          Cap Req: <strong className="text-[var(--text-primary)]">{data.pendingCapitalRequestsCount ?? 0}</strong>
        </span>
        <span>
          Budget Req: <strong className="text-[var(--text-primary)]">{data.budgetSummary?.pendingBudgetRequestsCount ?? 0}</strong>
        </span>
        <span>
          Adj: <strong className="text-[var(--text-primary)]">{data.pendingAdjustmentsCount ?? 0}</strong>
        </span>
      </div>
    </DashboardWidgetCard>
  );
};
