export const WALLET_CREDIT_TYPES = new Set<string>([
  'SALARY',
  'KPI_BONUS',
  'MANUAL_BONUS',
]);

export const WALLET_DEBIT_TYPES = new Set<string>([
  'KPI_PENALTY',
  'MANUAL_PENALTY',
]);

export const NOTIFICATION_TYPES = {
  CAPITAL_REQUEST: 'CAPITAL_REQUEST',
  CAPITAL_DECISION: 'CAPITAL_DECISION',
  BUDGET_REQUEST: 'BUDGET_REQUEST',
  BUDGET_DECISION: 'BUDGET_DECISION',
  BUDGET_ALLOCATED: 'BUDGET_ALLOCATED',
  PAYROLL_READY: 'PAYROLL_READY',
  PAYROLL_COMPLETED: 'PAYROLL_COMPLETED',
  MANUAL_ADJUSTMENT: 'MANUAL_ADJUSTMENT',
} as const;

/**
 * Round virtual BDT amounts cleanly to 2 decimal places.
 */
export function roundBdt(value: number): number {
  return Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100;
}

/**
 * Generate a unique readable reference code for immutable finance ledger entries.
 */
export function generateTxReference(prefix = 'FIN'): string {
  const ts = Date.now().toString(36).toUpperCase();
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `${prefix}-${ts}-${rand}`;
}
