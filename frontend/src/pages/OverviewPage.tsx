import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  Check,
  LayoutDashboard,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { dashboardApi, extractApiErrorMessage } from '../api/client';
import {
  DASHBOARD_WIDGET_REGISTRY,
  DashboardSectionId,
  DashboardWidgetDefinition,
  getDefaultDashboardWidgetIds,
} from '../components/dashboard/widgetRegistry';
import { useAuth } from '../context/AuthContext';
import { DashboardOverviewResponse } from '../types';

const SECTION_LABELS: Record<DashboardSectionId, string> = {
  management: 'Organization & Governance',
  team: 'Squad Leadership',
  personal: 'Personal Workspace',
};

function panelStorageKey(userId: number | null): string {
  return userId !== null
    ? `pointfex_dashboard_panels_u_${userId}`
    : 'pointfex_dashboard_panels_guest';
}

function readSavedPanelIds(userId: number | null): string[] | null {
  try {
    const raw = localStorage.getItem(panelStorageKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.every((x) => typeof x === 'string')) {
      return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeSavedPanelIds(userId: number | null, ids: string[] | null): void {
  try {
    const key = panelStorageKey(userId);
    if (ids === null) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, JSON.stringify(ids));
    }
  } catch {
    // ignore storage errors
  }
}

export const OverviewPage: React.FC = () => {
  const { user } = useAuth();
  const activeUserId = user?.id ?? null;

  const [data, setData] = useState<DashboardOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [customPanelIds, setCustomPanelIds] = useState<string[] | null>(() =>
    readSavedPanelIds(activeUserId),
  );
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  useEffect(() => {
    setCustomPanelIds(readSavedPanelIds(activeUserId));
  }, [activeUserId]);

  const loadOverview = useCallback(async (isRefresh = false) => {
    try {
      setError(null);
      if (isRefresh) setRefreshing(true);
      else setLoading(true);

      const response = await dashboardApi.getOverview();
      setData(response);
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview(false);
  }, [loadOverview]);

  const permittedWidgets = useMemo(() => {
    if (!data) return [];
    return DASHBOARD_WIDGET_REGISTRY.filter((w) => w.isAuthorized(user, data));
  }, [data, user]);

  const defaultWidgetIds = useMemo(() => {
    if (!data) return [];
    return getDefaultDashboardWidgetIds(user, data);
  }, [data, user]);

  const activeWidgetIds = useMemo(() => {
    const permittedSet = new Set(permittedWidgets.map((w) => w.id));
    if (customPanelIds !== null) {
      return customPanelIds.filter((id) => permittedSet.has(id));
    }
    return defaultWidgetIds;
  }, [customPanelIds, defaultWidgetIds, permittedWidgets]);

  const visibleWidgets = useMemo(() => {
    const activeSet = new Set(activeWidgetIds);
    return permittedWidgets.filter((w) => activeSet.has(w.id));
  }, [activeWidgetIds, permittedWidgets]);

  const groupedPermittedWidgets = useMemo(() => {
    const order: DashboardSectionId[] = ['management', 'team', 'personal'];
    return order
      .map((sec) => ({
        section: sec,
        label: SECTION_LABELS[sec],
        items: permittedWidgets.filter((w) => w.section === sec),
      }))
      .filter((group) => group.items.length > 0);
  }, [permittedWidgets]);

  const togglePanel = (widgetId: string) => {
    const current = new Set(activeWidgetIds);
    if (current.has(widgetId)) {
      current.delete(widgetId);
    } else {
      current.add(widgetId);
    }
    const next = permittedWidgets
      .map((w) => w.id)
      .filter((id) => current.has(id));
    setCustomPanelIds(next);
    writeSavedPanelIds(activeUserId, next);
  };

  const resetToRecommended = () => {
    setCustomPanelIds(null);
    writeSavedPanelIds(activeUserId, null);
  };

  const showAllPermitted = () => {
    const all = permittedWidgets.map((w) => w.id);
    setCustomPanelIds(all);
    writeSavedPanelIds(activeUserId, all);
  };

  const todayFormatted = useMemo(
    () =>
      new Intl.DateTimeFormat('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }).format(new Date()),
    [],
  );

  if (loading && !data) {
    return (
      <div className="space-y-5">
        <div className="h-24 animate-pulse rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)]" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="h-52 animate-pulse rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)]"
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Compact Header */}
      <section className="flex flex-col justify-between gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 shadow-sm sm:flex-row sm:items-center sm:p-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--brand-accent-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--brand-accent-text)]">
              <LayoutDashboard className="h-3.5 w-3.5" />
              Overview
            </span>
            {(user?.role?.name || data?.viewer.roleName) && (
              <span className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)]">
                <ShieldCheck className="h-3.5 w-3.5 text-[var(--brand-accent-text)]" />
                {user?.role?.name ?? data?.viewer.roleName}
              </span>
            )}
          </div>
          <h1 className="mt-2 truncate text-xl font-bold text-[var(--text-primary)]">
            Welcome back, {data?.viewer.fullName ?? user?.fullName ?? 'Team Member'}
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--text-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="h-3.5 w-3.5" />
              {todayFormatted}
            </span>
            {data?.currentPeriod && (
              <span>
                Period:{' '}
                <strong className="text-[var(--text-secondary)]">
                  {data.currentPeriod.label}
                </strong>
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {permittedWidgets.length > 0 && (
            <button
              type="button"
              onClick={() => setIsSettingsOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--border-strong)] hover:bg-[var(--surface-elevated)]"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--brand-accent-text)]" />
              <span>Customize Panels</span>
              <span className="rounded-md bg-[var(--surface-card)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--text-muted)]">
                {visibleWidgets.length}/{permittedWidgets.length}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadOverview(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--border-strong)] hover:bg-[var(--surface-elevated)] disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
          </button>
        </div>
      </section>

      {error && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-600 dark:text-rose-400">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadOverview(true)}
            className="shrink-0 rounded-lg bg-rose-500/15 px-3 py-1 text-xs font-semibold hover:bg-rose-500/25"
          >
            Retry
          </button>
        </div>
      )}

      {/* Uniform Responsive Widget Grid */}
      {data && visibleWidgets.length > 0 && (
        <div className="grid grid-cols-1 items-stretch gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visibleWidgets.map((widget: DashboardWidgetDefinition) => {
            const rendered = widget.render(data, user);
            if (!rendered) return null;
            return (
              <div key={widget.id} className="h-full">
                {rendered}
              </div>
            );
          })}
        </div>
      )}

      {/* Empty States */}
      {data && permittedWidgets.length === 0 && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-8 text-center">
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            No dashboard panels are available for your current permissions.
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Contact an administrator if you expect additional module access.
          </p>
        </div>
      )}

      {data && permittedWidgets.length > 0 && visibleWidgets.length === 0 && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-8 text-center">
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            All dashboard panels are currently hidden.
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Choose which panels to display or restore the minimalistic defaults.
          </p>
          <div className="mt-4 flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={resetToRecommended}
              className="rounded-xl bg-[var(--brand-accent)] px-4 py-2 text-xs font-semibold text-[var(--brand-accent-fg)] transition hover:opacity-90"
            >
              Restore Recommended
            </button>
            <button
              type="button"
              onClick={() => setIsSettingsOpen(true)}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)]"
            >
              Customize Panels
            </button>
          </div>
        </div>
      )}

      {/* Dashboard Customize Panels Modal */}
      {isSettingsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={() => setIsSettingsOpen(false)}
        >
          <div
            className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
              <div>
                <h2 className="text-base font-bold text-[var(--text-primary)]">
                  Customize Dashboard Panels
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Select which permitted panels appear on your overview. Only modules
                  allowed by your role permissions are shown.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsSettingsOpen(false)}
                aria-label="Close"
                className="rounded-lg p-1.5 text-[var(--text-muted)] transition hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
              {groupedPermittedWidgets.map((group) => (
                <div key={group.section}>
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    {group.label}
                  </p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {group.items.map((item) => {
                      const enabled = activeWidgetIds.includes(item.id);
                      const isRecommended = defaultWidgetIds.includes(item.id);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => togglePanel(item.id)}
                          aria-pressed={enabled}
                          className={`flex items-start justify-between gap-3 rounded-xl border p-3 text-left transition ${
                            enabled
                              ? 'border-[var(--brand-accent-border)] bg-[var(--brand-accent-soft)]/50'
                              : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] opacity-75 hover:opacity-100'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
                                {item.title}
                              </span>
                              {isRecommended && (
                                <span className="shrink-0 rounded bg-[var(--surface-card)] px-1.5 py-0.5 text-[9px] font-semibold uppercase text-[var(--text-muted)]">
                                  Core
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 line-clamp-2 text-[11px] text-[var(--text-muted)]">
                              {item.description}
                            </p>
                          </div>
                          <span
                            className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition ${
                              enabled
                                ? 'border-[var(--brand-accent)] bg-[var(--brand-accent)] text-[var(--brand-accent-fg)]'
                                : 'border-[var(--border-strong)] bg-[var(--surface-card)] text-transparent'
                            }`}
                          >
                            <Check className="h-3 w-3 stroke-[3]" />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-5 py-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={resetToRecommended}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--border-strong)]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Minimal Default</span>
                </button>
                <button
                  type="button"
                  onClick={showAllPermitted}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                >
                  Show All ({permittedWidgets.length})
                </button>
              </div>
              <button
                type="button"
                onClick={() => setIsSettingsOpen(false)}
                className="rounded-xl bg-[var(--brand-accent)] px-4 py-1.5 text-xs font-semibold text-[var(--brand-accent-fg)] transition hover:opacity-90"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
