import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Banknote,
  Building2,
  CheckCircle2,
  ClipboardList,
  FolderKanban,
  Landmark,
  Layers,
  RefreshCw,
  Settings,
  ShieldAlert,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { financeApi } from '../api/client';
import {
  EvaluationPeriodRef,
  PERMISSIONS,
  PmManagedTeamOption,
} from '../types';
import { hasAnyPermission, hasPermission } from '../utils/permissions';
import { PersonalEarningsTab } from '../components/finance/PersonalEarningsTab';
import { PmProjectBudgetTab } from '../components/finance/PmProjectBudgetTab';
import { PmSalaryManagementTab } from '../components/finance/PmSalaryManagementTab';
import { CompanyFundTab } from '../components/finance/CompanyFundTab';
import { CapitalRequestsTab } from '../components/finance/CapitalRequestsTab';
import { ProjectBudgetAllocationTab } from '../components/finance/ProjectBudgetAllocationTab';
import { AuditHistoryTab } from '../components/finance/AuditHistoryTab';
import { FinanceSettingsTab } from '../components/finance/FinanceSettingsTab';

type FinanceTabKey =
  | 'my-wallet'
  | 'project-budget'
  | 'salary'
  | 'company-fund'
  | 'allocations'
  | 'audit-history'
  | 'settings'
  | 'capital-requests';

export const FinancePage: React.FC = () => {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const canViewWallet = hasPermission(user, PERMISSIONS.FINANCE_VIEW_WALLET);
  const canViewTeamBudget = hasPermission(
    user,
    PERMISSIONS.FINANCE_VIEW_TEAM_BUDGET,
  );
  const canManagePayroll = hasPermission(
    user,
    PERMISSIONS.FINANCE_MANAGE_PAYROLL,
  );
  const canIssueTeamAdjustments = hasAnyPermission(user, [
    PERMISSIONS.FINANCE_MANAGE_PAYROLL,
    PERMISSIONS.FINANCE_DISTRIBUTE_TEAM_PAYMENTS,
  ]);
  const canRequestBudget = hasAnyPermission(user, [
    PERMISSIONS.FINANCE_REQUEST_BUDGET,
    PERMISSIONS.FINANCE_VIEW_TEAM_BUDGET,
  ]);
  const canViewCompanyFund = hasPermission(
    user,
    PERMISSIONS.FINANCE_VIEW_COMPANY_FUND,
  );
  const canRequestCapital = hasPermission(
    user,
    PERMISSIONS.FINANCE_REQUEST_CAPITAL,
  );
  const canManageBudgets = hasPermission(
    user,
    PERMISSIONS.FINANCE_MANAGE_BUDGETS,
  );
  const canApproveCapital =
    Boolean(user?.isProtected) ||
    hasPermission(user, PERMISSIONS.FINANCE_APPROVE_CAPITAL);
  const canViewAudit = hasPermission(user, PERMISSIONS.FINANCE_VIEW_REPORTS);
  const canIssueAdjustments = hasAnyPermission(user, [
    PERMISSIONS.FINANCE_ISSUE_ADJUSTMENTS,
    PERMISSIONS.FINANCE_MANAGE_BUDGETS,
  ]);
  const canApproveAdjustments = hasAnyPermission(user, [
    PERMISSIONS.FINANCE_APPROVE_ADJUSTMENTS,
    PERMISSIONS.FINANCE_MANAGE_BUDGETS,
  ]);
  const canViewSettings = hasAnyPermission(user, [
    PERMISSIONS.FINANCE_MANAGE_SETTINGS,
    PERMISSIONS.FINANCE_MANAGE_SALARIES,
  ]);
  const canEditSettings = hasPermission(
    user,
    PERMISSIONS.FINANCE_MANAGE_SETTINGS,
  );

  const [periods, setPeriods] = useState<EvaluationPeriodRef[]>([]);
  const [pmTeams, setPmTeams] = useState<PmManagedTeamOption[]>([]);
  const [selectedTeamId, setSelectedTeamId] = useState<number | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const handleSuccess = useCallback((msg: string) => {
    setError(null);
    setSuccessMessage(msg);
  }, []);

  const handleError = useCallback((msg: string) => {
    setSuccessMessage(null);
    setError(msg);
  }, []);

  useEffect(() => {
    if (!successMessage) return;
    const t = setTimeout(() => setSuccessMessage(null), 5000);
    return () => clearTimeout(t);
  }, [successMessage]);

  useEffect(() => {
    financeApi.listPeriods().then(setPeriods).catch(() => {});
    if (canViewTeamBudget || canManagePayroll || canManageBudgets) {
      financeApi
        .listPmManagedTeams()
        .then((list) => {
          setPmTeams(list);
          const paramTeamId = searchParams.get('teamId');
          const parsed = paramTeamId ? Number(paramTeamId) : null;
          if (parsed && list.some((t) => t.id === parsed)) {
            setSelectedTeamId(parsed);
          } else if (list[0]) {
            setSelectedTeamId(list[0].id);
          }
        })
        .catch(() => {});
    }
  }, [
    canViewTeamBudget,
    canManagePayroll,
    canManageBudgets,
    searchParams,
    refreshTick,
  ]);

  const availableTabs = useMemo(() => {
    const tabs: Array<{
      key: FinanceTabKey;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
    }> = [];

    if (canViewWallet) {
      tabs.push({ key: 'my-wallet', label: 'Personal Earnings', icon: Wallet });
    }
    if (canViewTeamBudget && (pmTeams.length > 0 || canManageBudgets)) {
      tabs.push({
        key: 'project-budget',
        label: 'Project Budget',
        icon: FolderKanban,
      });
    }
    if (canManagePayroll && (pmTeams.length > 0 || canManageBudgets)) {
      tabs.push({
        key: 'salary',
        label: 'Salary Management',
        icon: Banknote,
      });
    }
    if (canViewCompanyFund) {
      tabs.push({
        key: 'company-fund',
        label: 'Company Fund',
        icon: Building2,
      });
    }
    if (canManageBudgets) {
      tabs.push({
        key: 'allocations',
        label: 'Budget Allocation',
        icon: Layers,
      });
    }
    if (canViewAudit) {
      tabs.push({
        key: 'audit-history',
        label: 'Audit History',
        icon: ClipboardList,
      });
    }
    if (canViewSettings) {
      tabs.push({
        key: 'settings',
        label: 'Finance Settings',
        icon: Settings,
      });
    }
    if (canApproveCapital) {
      tabs.push({
        key: 'capital-requests',
        label: 'Capital Requests',
        icon: Landmark,
      });
    }
    return tabs;
  }, [
    canViewWallet,
    canViewTeamBudget,
    canManagePayroll,
    canManageBudgets,
    canViewCompanyFund,
    canViewAudit,
    canViewSettings,
    canApproveCapital,
    pmTeams.length,
  ]);

  const requestedTab = searchParams.get('tab') as FinanceTabKey | null;
  const activeTab: FinanceTabKey =
    requestedTab && availableTabs.some((t) => t.key === requestedTab)
      ? requestedTab
      : (availableTabs[0]?.key ?? 'my-wallet');

  const handleTabChange = (key: FinanceTabKey) => {
    const next = new URLSearchParams(searchParams);
    next.set('tab', key);
    setSearchParams(next, { replace: true });
    setError(null);
  };

  if (availableTabs.length === 0) {
    return (
      <div className="rounded-2xl border border-gray-200 bg-white p-10 text-center shadow-sm dark:border-[#242934] dark:bg-[#13161C]">
        <ShieldAlert className="mx-auto h-10 w-10 text-rose-500" />
        <h2 className="mt-3 text-base font-semibold text-gray-900 dark:text-gray-100">
          Finance Access Restricted
        </h2>
        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
          You do not hold Finance permissions. Contact your administrator.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Top Bar (Matches PerformancePage layout) */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-gray-900 dark:text-gray-100">
            Virtual Finance Management (BDT ৳)
          </h1>
          <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
            Wallets, project budgets, weekly KPI payroll, and company capital ledger.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => setRefreshTick((t) => t + 1)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-medium text-gray-700 transition hover:bg-gray-50 dark:border-[#242934] dark:bg-[#13161C] dark:text-gray-200"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </button>

          <div className="inline-flex flex-wrap rounded-xl border border-gray-200/80 bg-white p-1 shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
            {availableTabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => handleTabChange(tab.key)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'bg-[#111317] text-white dark:bg-amber-500 dark:text-[#111317]'
                      : 'text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Feedback Alerts */}
      {successMessage && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {successMessage}
          </span>
          <button
            type="button"
            onClick={() => setSuccessMessage(null)}
            className="rounded p-1 hover:bg-emerald-100 dark:hover:bg-emerald-500/20"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {error && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300">
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {error}
          </span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="rounded p-1 hover:bg-rose-100 dark:hover:bg-rose-500/20"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Active Role-Specific Workspace */}
      {activeTab === 'my-wallet' && (
        <PersonalEarningsTab key={`wallet-${refreshTick}`} periods={periods} />
      )}

      {activeTab === 'project-budget' && (
        <PmProjectBudgetTab
          key={`budget-${refreshTick}`}
          teams={pmTeams}
          selectedTeamId={selectedTeamId}
          onSelectTeam={setSelectedTeamId}
          canRequestBudget={canRequestBudget}
          onSuccess={handleSuccess}
          onError={handleError}
        />
      )}

      {activeTab === 'salary' && (
        <PmSalaryManagementTab
          key={`salary-${refreshTick}`}
          teams={pmTeams}
          selectedTeamId={selectedTeamId}
          onSelectTeam={setSelectedTeamId}
          canManagePayroll={canManagePayroll}
          canIssueAdjustments={canIssueTeamAdjustments}
          onRequestBudgetRedirect={(tId) => {
            setSelectedTeamId(tId);
            handleTabChange('project-budget');
          }}
          onSuccess={handleSuccess}
          onError={handleError}
        />
      )}

      {activeTab === 'company-fund' && (
        <CompanyFundTab
          key={`fund-${refreshTick}`}
          canRequestCapital={canRequestCapital}
          onSuccess={handleSuccess}
          onError={handleError}
        />
      )}

      {activeTab === 'allocations' && (
        <ProjectBudgetAllocationTab
          key={`alloc-${refreshTick}`}
          canManageBudgets={canManageBudgets}
          canIssueAdjustments={canIssueAdjustments}
          canApproveAdjustments={canApproveAdjustments}
          onSuccess={handleSuccess}
          onError={handleError}
        />
      )}

      {activeTab === 'audit-history' && (
        <AuditHistoryTab
          key={`audit-${refreshTick}`}
          onError={handleError}
        />
      )}

      {activeTab === 'settings' && (
        <FinanceSettingsTab
          key={`settings-${refreshTick}`}
          canEditSettings={canEditSettings}
          onSuccess={handleSuccess}
          onError={handleError}
        />
      )}

      {activeTab === 'capital-requests' && (
        <CapitalRequestsTab
          key={`cap-${refreshTick}`}
          onSuccess={handleSuccess}
          onError={handleError}
        />
      )}
    </div>
  );
};
