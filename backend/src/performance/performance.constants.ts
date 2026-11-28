export const PERFORMANCE_TIMEZONE = 'Asia/Dhaka';

export const TASK_WEIGHT_CATEGORIES = [
  'SMALL',
  'MEDIUM',
  'LARGE',
  'CRITICAL',
  'CUSTOM',
] as const;
export type TaskWeightCategory = (typeof TASK_WEIGHT_CATEGORIES)[number];

export const TASK_WEIGHT_PRESETS: Record<
  Exclude<TaskWeightCategory, 'CUSTOM'>,
  number
> = {
  SMALL: 1,
  MEDIUM: 3,
  LARGE: 5,
  CRITICAL: 7,
};

export const XP_MULTIPLIER = 10;

export const TASK_WEIGHT_STATUSES = ['PENDING', 'APPROVED'] as const;
export type TaskWeightStatus = (typeof TASK_WEIGHT_STATUSES)[number];

export const TASK_WEIGHT_DECISIONS = ['APPROVE', 'MODIFY'] as const;
export type TaskWeightDecision = (typeof TASK_WEIGHT_DECISIONS)[number];

export const TASK_EVALUATOR_COMPONENTS = [
  'PM',
  'CTO',
  'CPO',
  'CFO',
  'CHRO',
] as const;
export type TaskEvaluatorComponent = (typeof TASK_EVALUATOR_COMPONENTS)[number];

export const EXECUTIVE_TASK_COMPONENTS: readonly TaskEvaluatorComponent[] = [
  'CTO',
  'CPO',
  'CFO',
  'CHRO',
];

export const TASK_PM_SHARE_WITH_EXEC = 0.4;
export const TASK_EXEC_POOL_SHARE = 0.6;

export const TASK_EVALUATOR_WEIGHTS: Record<TaskEvaluatorComponent, number> = {
  PM: 1,
  CTO: 0.6,
  CPO: 0.6,
  CFO: 0.6,
  CHRO: 0.6,
};

export const EXECUTIVE_EVAL_COMPONENTS = [
  'CEO',
  'CTO',
  'CFO',
  'CHRO',
  'CPO',
] as const;
export type ExecutiveEvalComponent = (typeof EXECUTIVE_EVAL_COMPONENTS)[number];

export const EXECUTIVE_PEER_COMPONENTS: readonly ExecutiveEvalComponent[] = [
  'CTO',
  'CFO',
  'CHRO',
  'CPO',
];

export const EXECUTIVE_PEER_WEIGHT = 0.25;
export const EXECUTIVE_CEO_OVERRIDE_WEIGHT = 0.6;
export const EXECUTIVE_PEER_POOL_WITH_CEO = 0.4;

export const EXECUTIVE_EVAL_WEIGHTS: Record<ExecutiveEvalComponent, number> = {
  CEO: 0.6,
  CTO: 0.25,
  CFO: 0.25,
  CHRO: 0.25,
  CPO: 0.25,
};

export const C_LEVEL_ROLE_NAMES = new Set<string>([
  'CEO',
  'CTO',
  'CFO',
  'CHRO',
  'CPO',
]);

export const KPI_STATUSES = ['AVAILABLE', 'N_A', 'PENDING'] as const;
export type KpiStatus = (typeof KPI_STATUSES)[number];

export const XP_TRANSACTION_TYPES = [
  'TASK_COMPLETION',
  'TASK_WEIGHT_ADJUSTMENT',
  'TASK_COMPLETION_REVERSAL',
] as const;
export type XpTransactionType = (typeof XP_TRANSACTION_TYPES)[number];

export function round2(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

export function clamp0To100(val: number): number {
  return Math.max(0, Math.min(100, val));
}

export function computeXpForWeight(weight: number): number {
  return Math.round(weight * XP_MULTIPLIER);
}

export interface EvaluationPeriodBounds {
  periodKey: string;
  label: string;
  startAt: Date;
  endAt: Date;
  timezone: string;
}

const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function extractDhakaParts(date: Date): {
  year: number;
  month: number;
  day: number;
  weekday: number;
  hour: number;
  minute: number;
} {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: PERFORMANCE_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const parts = formatter.formatToParts(date);
  const lookup: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== 'literal') lookup[part.type] = part.value;
  }
  return {
    year: Number(lookup.year),
    month: Number(lookup.month),
    day: Number(lookup.day),
    weekday: WEEKDAY_MAP[lookup.weekday] ?? 0,
    hour: Number(lookup.hour),
    minute: Number(lookup.minute),
  };
}

/**
 * Computes the Wednesday 6:30 PM -> Wednesday 6:30 PM evaluation week
 * in Asia/Dhaka timezone (UTC+06:00).
 */
export function getEvaluationPeriodBounds(date: Date): EvaluationPeriodBounds {
  const dhaka = extractDhakaParts(date);
  const minutesOfDay = dhaka.hour * 60 + dhaka.minute;
  const boundaryMinutes = 18 * 60 + 30; // 18:30

  let daysBack = (dhaka.weekday - 3 + 7) % 7;
  if (dhaka.weekday === 3 && minutesOfDay < boundaryMinutes) {
    daysBack = 7;
  }

  // Asia/Dhaka is permanently UTC+06:00, so 18:30 Dhaka = 12:30 UTC
  const startAt = new Date(
    Date.UTC(dhaka.year, dhaka.month - 1, dhaka.day - daysBack, 12, 30, 0, 0),
  );
  const endAt = new Date(startAt.getTime() + 7 * 24 * 60 * 60 * 1000);

  const startDhaka = extractDhakaParts(startAt);
  const endDhaka = extractDhakaParts(endAt);

  const pad = (n: number) => String(n).padStart(2, '0');
  const periodKey = `${startDhaka.year}-${pad(startDhaka.month)}-${pad(startDhaka.day)}`;

  const startLabel = `${SHORT_MONTHS[startDhaka.month - 1]} ${startDhaka.day}`;
  const endLabel = `${SHORT_MONTHS[endDhaka.month - 1]} ${endDhaka.day}, ${endDhaka.year}`;

  return {
    periodKey,
    label: `${startLabel} – ${endLabel}`,
    startAt,
    endAt,
    timezone: PERFORMANCE_TIMEZONE,
  };
}

export function mapRoleNameToTaskComponent(
  roleName: string,
): TaskEvaluatorComponent | null {
  const normalized = roleName.trim().toUpperCase();
  if (normalized === 'CTO') return 'CTO';
  if (normalized === 'CPO') return 'CPO';
  if (normalized === 'CFO') return 'CFO';
  if (normalized === 'CHRO') return 'CHRO';
  return null;
}

export function mapRoleNameToExecutiveComponent(
  roleName: string,
): ExecutiveEvalComponent | null {
  const normalized = roleName.trim().toUpperCase();
  if (normalized === 'CEO') return 'CEO';
  if (normalized === 'CTO') return 'CTO';
  if (normalized === 'CFO') return 'CFO';
  if (normalized === 'CHRO') return 'CHRO';
  if (normalized === 'CPO') return 'CPO';
  return null;
}
