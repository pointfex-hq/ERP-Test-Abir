export function formatBdt(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const hasDecimals = Math.abs(safe % 1) > 0.001;
  return `৳${safe.toLocaleString('en-US', {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

export function formatFinanceDate(dateInput: string | null | undefined): string {
  if (!dateInput) return '—';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatFinanceDateTime(
  dateInput: string | null | undefined,
): string {
  if (!dateInput) return '—';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

const TX_TYPE_LABELS: Record<string, string> = {
  CAPITAL_DEPOSIT: 'Capital Deposit',
  PROJECT_BUDGET_ALLOCATION: 'Project Budget Allocation',
  ADDITIONAL_BUDGET_ALLOCATION: 'Additional Budget Allocation',
  SALARY: 'Salary',
  KPI_BONUS: 'KPI Bonus',
  MANUAL_BONUS: 'Manual Bonus',
  KPI_PENALTY: 'KPI Penalty',
  MANUAL_PENALTY: 'Manual Penalty',
  ADJUSTMENT: 'Authorized Adjustment',
  REVERSAL: 'Reversal',
};

export function formatTxTypeLabel(txType: string): string {
  return TX_TYPE_LABELS[txType] ?? txType.replace(/_/g, ' ');
}

export function statusBadgeClass(status: string): string {
  const s = status.toUpperCase();
  if (s === 'APPROVED' || s === 'COMPLETED' || s === 'PAID') {
    return 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30';
  }
  if (s === 'PENDING' || s === 'READY' || s === 'DRAFT') {
    return 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30';
  }
  if (s === 'REJECTED' || s === 'REVERSED') {
    return 'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-500/30';
  }
  return 'bg-gray-100 text-gray-700 ring-gray-200 dark:bg-white/10 dark:text-gray-300 dark:ring-white/10';
}
