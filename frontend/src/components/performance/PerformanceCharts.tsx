import React from 'react';
import { WeeklyTimelineEntry } from '../../types';

export const KpiTrendChart: React.FC<{
  timeline: WeeklyTimelineEntry[];
}> = ({ timeline }) => {
  if (timeline.length === 0) {
    return (
      <div className="flex h-48 items-center justify-center text-xs text-gray-400">
        No evaluation periods recorded yet.
      </div>
    );
  }

  const width = 560;
  const height = 210;
  const padL = 36;
  const padR = 24;
  const padT = 22;
  const padB = 38;
  const chartW = width - padL - padR;
  const chartH = height - padT - padB;

  const stepX = timeline.length > 1 ? chartW / (timeline.length - 1) : 0;
  const getX = (idx: number) =>
    timeline.length === 1 ? padL + chartW / 2 : padL + idx * stepX;
  const getY = (val: number) => padT + chartH - (val / 100) * chartH;

  // Build segments connecting consecutive AVAILABLE weeks (breaking across N/A or PENDING)
  const segments: string[] = [];
  let currentPath: string[] = [];
  timeline.forEach((item, idx) => {
    if (item.status === 'AVAILABLE' && item.finalKpi !== null) {
      const cmd = currentPath.length === 0 ? 'M' : 'L';
      currentPath.push(`${cmd} ${getX(idx)} ${getY(item.finalKpi)}`);
    } else if (currentPath.length > 0) {
      if (currentPath.length > 1) segments.push(currentPath.join(' '));
      currentPath = [];
    }
  });
  if (currentPath.length > 1) segments.push(currentPath.join(' '));

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-52 w-full min-w-[400px]"
        role="img"
        aria-label="Weekly KPI Trend Chart"
      >
        {[0, 25, 50, 75, 100].map((tick) => {
          const y = getY(tick);
          return (
            <g key={tick}>
              <line
                x1={padL}
                y1={y}
                x2={width - padR}
                y2={y}
                className="stroke-gray-200 dark:stroke-[#242934]"
                strokeDasharray="3 3"
              />
              <text
                x={padL - 8}
                y={y + 3}
                textAnchor="end"
                className="fill-gray-400 text-[10px]"
              >
                {tick}
              </text>
            </g>
          );
        })}

        {segments.map((d, i) => (
          <path
            key={i}
            d={d}
            fill="none"
            stroke="var(--brand-accent)"
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}

        {timeline.map((item, idx) => {
          const x = getX(idx);
          const shortLabel = item.evaluationPeriod.label.split(',')[0];

          if (item.status === 'N_A') {
            const markerY = padT + chartH - 12;
            return (
              <g key={item.evaluationPeriod.id}>
                <line
                  x1={x}
                  y1={padT}
                  x2={x}
                  y2={padT + chartH}
                  className="stroke-rose-400/40"
                  strokeDasharray="2 3"
                />
                <circle
                  cx={x}
                  cy={markerY}
                  r={6}
                  className="fill-rose-500/20 stroke-rose-500"
                  strokeWidth={2}
                />
                <text
                  x={x}
                  y={markerY - 10}
                  textAnchor="middle"
                  className="fill-rose-600 text-[10px] font-bold dark:fill-rose-400"
                >
                  N/A
                </text>
                <text
                  x={x}
                  y={height - 10}
                  textAnchor="middle"
                  className="fill-gray-500 text-[10px] dark:fill-gray-400"
                >
                  {shortLabel}
                </text>
              </g>
            );
          }

          if (item.status === 'PENDING' || item.finalKpi === null) {
            const markerY = padT + chartH / 2;
            return (
              <g key={item.evaluationPeriod.id}>
                <circle
                  cx={x}
                  cy={markerY}
                  r={5}
                  className="fill-sky-500/20 stroke-sky-500"
                  strokeWidth={2}
                />
                <text
                  x={x}
                  y={markerY - 10}
                  textAnchor="middle"
                  className="fill-sky-600 text-[10px] font-semibold dark:fill-sky-400"
                >
                  Pending
                </text>
                <text
                  x={x}
                  y={height - 10}
                  textAnchor="middle"
                  className="fill-gray-500 text-[10px] dark:fill-gray-400"
                >
                  {shortLabel}
                </text>
              </g>
            );
          }

          const y = getY(item.finalKpi);
          return (
            <g key={item.evaluationPeriod.id}>
              {item.preDeductionKpi !== null &&
                item.deductionTotal > 0 &&
                item.preDeductionKpi !== item.finalKpi && (
                  <circle
                    cx={x}
                    cy={getY(item.preDeductionKpi)}
                    r={4}
                    className="fill-none stroke-amber-400/60"
                    strokeWidth={1.5}
                    strokeDasharray="2 2"
                  />
                )}
              <circle
                cx={x}
                cy={y}
                r={5}
                fill="var(--brand-accent)"
                className="stroke-white dark:stroke-[#13161C]"
                strokeWidth={2}
              />
              <text
                x={x}
                y={y - 10}
                textAnchor="middle"
                className="fill-gray-800 text-[11px] font-bold dark:fill-gray-100"
              >
                {item.finalKpi}
              </text>
              <text
                x={x}
                y={height - 10}
                textAnchor="middle"
                className="fill-gray-500 text-[10px] dark:fill-gray-400"
              >
                {shortLabel}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="mt-2 flex flex-wrap items-center gap-4 text-[11px] text-gray-500 dark:text-gray-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
          Weekly Final KPI
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full border-2 border-rose-500 bg-rose-500/20" />
          N/A (Inactive — Zero Tasks Completed)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full border-2 border-sky-500 bg-sky-500/20" />
          Pending Evaluation
        </span>
      </div>
    </div>
  );
};

const CATEGORY_COLORS: Array<{
  key: 'SMALL' | 'MEDIUM' | 'LARGE' | 'CRITICAL' | 'CUSTOM';
  label: string;
  color: string;
}> = [
  { key: 'SMALL', label: 'Small (10 XP)', color: '#64748b' },
  { key: 'MEDIUM', label: 'Medium (30 XP)', color: '#0ea5e9' },
  { key: 'LARGE', label: 'Large (50 XP)', color: '#10b981' },
  { key: 'CRITICAL', label: 'Critical (70 XP)', color: '#f59e0b' },
  { key: 'CUSTOM', label: 'Custom', color: '#8b5cf6' },
];

export const XpStackedBarChart: React.FC<{
  data: Array<{
    periodKey: string;
    label: string;
    SMALL: number;
    MEDIUM: number;
    LARGE: number;
    CRITICAL: number;
    CUSTOM: number;
    total: number;
  }>;
}> = ({ data }) => {
  if (data.length === 0) {
    return (
      <div className="flex h-48 items-center justify-center text-xs text-gray-400">
        No XP transactions recorded yet.
      </div>
    );
  }

  const maxTotal = Math.max(
    50,
    ...data.map((d) =>
      Math.max(
        0,
        d.SMALL + d.MEDIUM + d.LARGE + d.CRITICAL + d.CUSTOM,
      ),
    ),
  );
  const width = 560;
  const height = 210;
  const padL = 40;
  const padR = 20;
  const padT = 22;
  const padB = 38;
  const chartW = width - padL - padR;
  const chartH = height - padT - padB;
  const slotW = chartW / Math.max(1, data.length);
  const barW = Math.min(44, Math.max(20, slotW * 0.45));

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-52 w-full min-w-[400px]"
        role="img"
        aria-label="XP Contribution Stacked Bar Chart"
      >
        {[0, 0.5, 1].map((ratio) => {
          const val = Math.round(maxTotal * ratio);
          const y = padT + chartH - ratio * chartH;
          return (
            <g key={ratio}>
              <line
                x1={padL}
                y1={y}
                x2={width - padR}
                y2={y}
                className="stroke-gray-200 dark:stroke-[#242934]"
                strokeDasharray="3 3"
              />
              <text
                x={padL - 6}
                y={y + 3}
                textAnchor="end"
                className="fill-gray-400 text-[10px]"
              >
                {val}
              </text>
            </g>
          );
        })}

        {data.map((bucket, idx) => {
          const centerX = padL + slotW * idx + slotW / 2;
          const x = centerX - barW / 2;
          let currentBottom = padT + chartH;
          const shortLabel = bucket.label.split(',')[0];

          return (
            <g key={bucket.periodKey}>
              {CATEGORY_COLORS.map((cat) => {
                const val = Math.max(0, bucket[cat.key]);
                if (val <= 0) return null;
                const segH = (val / maxTotal) * chartH;
                const y = currentBottom - segH;
                currentBottom = y;
                return (
                  <rect
                    key={cat.key}
                    x={x}
                    y={y}
                    width={barW}
                    height={Math.max(2, segH)}
                    fill={cat.color}
                    rx={2}
                  >
                    <title>{`${cat.label}: +${val} XP`}</title>
                  </rect>
                );
              })}

              <text
                x={centerX}
                y={currentBottom - 6}
                textAnchor="middle"
                className="fill-gray-800 text-[10px] font-bold dark:fill-gray-100"
              >
                {bucket.total !== 0
                  ? `${bucket.total > 0 ? '+' : ''}${bucket.total}`
                  : '0'}
              </text>

              <text
                x={centerX}
                y={height - 10}
                textAnchor="middle"
                className="fill-gray-500 text-[10px] dark:fill-gray-400"
              >
                {shortLabel}
              </text>
            </g>
          );
        })}
      </svg>

      <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-gray-500 dark:text-gray-400">
        {CATEGORY_COLORS.map((c) => (
          <span key={c.key} className="inline-flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 rounded-xs"
              style={{ backgroundColor: c.color }}
            />
            {c.label}
          </span>
        ))}
      </div>
    </div>
  );
};
