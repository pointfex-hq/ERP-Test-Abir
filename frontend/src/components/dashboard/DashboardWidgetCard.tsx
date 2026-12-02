import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';

interface DashboardWidgetCardProps {
  title: string;
  subtitle?: string;
  moduleLabel?: string;
  icon: React.ComponentType<{ className?: string }>;
  to: string;
  actionLabel?: string;
  badge?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}

export const DashboardWidgetCard: React.FC<DashboardWidgetCardProps> = ({
  title,
  subtitle,
  moduleLabel,
  icon: Icon,
  to,
  actionLabel = 'Open Module',
  badge,
  className = '',
  children,
}) => {
  const navigate = useNavigate();

  const handleActivate = () => {
    navigate(to);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      navigate(to);
    }
  };

  return (
    <section
      role="link"
      tabIndex={0}
      onClick={handleActivate}
      onKeyDown={handleKeyDown}
      aria-label={`${title} — ${actionLabel}`}
      className={`group flex h-full cursor-pointer flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 shadow-sm outline-none transition-all duration-150 hover:-translate-y-0.5 hover:border-[var(--brand-accent-border)] hover:shadow-md focus-visible:ring-2 focus-visible:ring-[var(--brand-accent)] sm:p-5 ${className}`}
    >
      <div className="flex flex-1 flex-col">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-accent-soft)] text-[var(--brand-accent-text)]">
              <Icon className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              {moduleLabel && (
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  {moduleLabel}
                </p>
              )}
              <h3 className="truncate text-sm font-semibold text-[var(--text-primary)]">
                {title}
              </h3>
              {subtitle && (
                <p className="truncate text-xs text-[var(--text-muted)]">
                  {subtitle}
                </p>
              )}
            </div>
          </div>
          {badge && <div className="shrink-0">{badge}</div>}
        </div>

        <div className="mt-4 flex flex-1 flex-col justify-between gap-2.5">
          {children}
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between border-t border-[var(--border-subtle)] pt-3">
        <span className="text-[11px] font-medium text-[var(--text-muted)]">
          Go to module
        </span>
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-accent-text)] transition-transform group-hover:translate-x-0.5">
          <span>{actionLabel}</span>
          <ArrowUpRight className="h-3.5 w-3.5" />
        </span>
      </div>
    </section>
  );
};

export const WidgetMetric: React.FC<{
  label: string;
  value: React.ReactNode;
  tone?: 'default' | 'positive' | 'warning' | 'danger';
}> = ({ label, value, tone = 'default' }) => {
  const valueClass =
    tone === 'positive'
      ? 'text-emerald-600 dark:text-emerald-400'
      : tone === 'warning'
        ? 'text-amber-600 dark:text-amber-400'
        : tone === 'danger'
          ? 'text-rose-600 dark:text-rose-400'
          : 'text-[var(--text-primary)]';

  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2">
      <p className="truncate text-[11px] text-[var(--text-muted)]">{label}</p>
      <p className={`mt-0.5 truncate text-sm font-bold ${valueClass}`}>{value}</p>
    </div>
  );
};
