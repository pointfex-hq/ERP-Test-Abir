import React, { useCallback, useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Eye,
  RefreshCw,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { auditLogsApi, extractApiErrorMessage } from '../api/client';
import {
  AuditLogDetail,
  AuditLogFilterOptions,
  AuditLogSummary,
  PERMISSIONS,
  PaginationMeta,
} from '../types';
import { hasPermission } from '../utils/permissions';
import {
  AuditLogDetailDrawer,
  formatDhakaTimestamp,
} from '../components/audit/AuditLogDetailDrawer';

function getModuleBadgeClass(module: string): string {
  switch (module) {
    case 'AUTH':
      return 'bg-sky-50 text-sky-700 border-sky-200/80 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30';
    case 'PEOPLE':
      return 'bg-violet-50 text-violet-700 border-violet-200/80 dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-500/30';
    case 'ROLES':
    case 'ROLES_PERMISSIONS':
      return 'bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30';
    case 'SECURITY':
      return 'bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30';
    case 'TEAMS':
      return 'bg-indigo-50 text-indigo-700 border-indigo-200/80 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30';
    case 'PROJECTS':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30';
    default:
      return 'bg-gray-100 text-gray-700 border-gray-200 dark:bg-[#1A1E26] dark:text-gray-300 dark:border-[#242934]';
  }
}

function getActionBadgeClass(action: string): string {
  if (
    action.includes('FAILED') ||
    action.includes('BLOCKED') ||
    action.includes('UNAUTHORIZED') ||
    action.includes('REVOKED') ||
    action === 'DELETE' ||
    action === 'DISSOLVED' ||
    action === 'MEMBER_REMOVED' ||
    action === 'RESOURCE_REMOVED' ||
    action === 'MILESTONE_DELETED'
  ) {
    return 'bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30';
  }
  if (
    action === 'CREATE' ||
    action === 'LOGIN' ||
    action.includes('GRANTED') ||
    action.includes('ASSIGNED') ||
    action === 'MEMBER_ADDED' ||
    action === 'UNDISSOLVED' ||
    action === 'RESOURCE_ADDED' ||
    action === 'MILESTONE_CREATED'
  ) {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30';
  }
  if (
    action === 'UPDATE' ||
    action === 'ROLE_CHANGE' ||
    action === 'STATUS_CHANGE' ||
    action === 'PASSWORD_CHANGE' ||
    action.includes('UPDATED')
  ) {
    return 'bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30';
  }
  return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-500/15 dark:text-slate-300 dark:border-slate-500/30';
}

export const AuditLogsPage: React.FC = () => {
  const { user: currentUser } = useAuth();
  const canReadAuditLogs = hasPermission(
    currentUser,
    PERMISSIONS.AUDIT_LOGS_VIEW,
  );
  const canReadAuditDetails = hasPermission(
    currentUser,
    PERMISSIONS.AUDIT_LOGS_VIEW_DETAILS,
  );

  const [logs, setLogs] = useState<AuditLogSummary[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({
    total: 0,
    page: 1,
    limit: 15,
    totalPages: 1,
  });
  const [filterOptions, setFilterOptions] = useState<AuditLogFilterOptions>({
    modules: ['AUTH', 'PEOPLE', 'ROLES', 'ROLES_PERMISSIONS', 'SECURITY'],
    actions: [],
    roles: [],
  });

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedLog, setSelectedLog] = useState<AuditLogDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (!canReadAuditLogs) return;
    void auditLogsApi
      .getFilters()
      .then(setFilterOptions)
      .catch(() => undefined);
  }, [canReadAuditLogs]);

  const fetchLogs = useCallback(async () => {
    if (!canReadAuditLogs) return;
    setLoading(true);
    setError(null);
    try {
      const res = await auditLogsApi.list({
        search: debouncedSearch || undefined,
        module: moduleFilter || undefined,
        action: actionFilter || undefined,
        role: roleFilter || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        page,
        limit: 15,
      });
      setLogs(res.data);
      setMeta(res.meta);
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [
    canReadAuditLogs,
    debouncedSearch,
    moduleFilter,
    actionFilter,
    roleFilter,
    startDate,
    endDate,
    page,
  ]);

  useEffect(() => {
    void fetchLogs();
  }, [fetchLogs]);

  const openDetails = async (id: number) => {
    setDetailError(null);
    setSelectedLog(null);
    setDetailLoading(true);
    try {
      const detail = await auditLogsApi.getById(id);
      setSelectedLog(detail);
    } catch (err) {
      setDetailError(extractApiErrorMessage(err));
    } finally {
      setDetailLoading(false);
    }
  };

  const closeDetails = () => {
    setSelectedLog(null);
    setDetailError(null);
    setDetailLoading(false);
  };

  const resetFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setModuleFilter('');
    setActionFilter('');
    setRoleFilter('');
    setStartDate('');
    setEndDate('');
    setPage(1);
  };

  if (!canReadAuditLogs) {
    return (
      <div className="rounded-3xl border border-gray-200/80 bg-white p-8 shadow-sm dark:border-[#242934] dark:bg-[#13161C]">
        <div className="flex items-start gap-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-gray-900 dark:text-gray-100">
              Access Restricted
            </h2>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              You do not have permission to view Audit Logs.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const hasActiveFilters = Boolean(
    debouncedSearch ||
      moduleFilter ||
      actionFilter ||
      roleFilter ||
      startDate ||
      endDate,
  );

  return (
    <div className="space-y-5">
      {/* Main Table Card */}
      <div className="overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-sm dark:border-[#242934] dark:bg-[#13161C]">
        {/* Filters Toolbar */}
        <div className="grid gap-3 border-b border-gray-100 p-4 dark:border-[#242934] md:grid-cols-12">
          <div className="relative md:col-span-4">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search actor name or email..."
              className="w-full rounded-xl border border-gray-200 bg-gray-50/60 py-2 pl-10 pr-3 text-sm text-gray-900 outline-none focus:border-gray-900 focus:bg-white dark:border-[#242934] dark:bg-[#1A1E26] dark:text-gray-100 dark:placeholder-gray-500 dark:focus:border-amber-400"
            />
          </div>

          <div className="md:col-span-2">
            <select
              value={moduleFilter}
              onChange={(e) => {
                setModuleFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by module"
              className="w-full rounded-xl border border-gray-200 bg-white px-2.5 py-2 text-xs text-gray-700 outline-none focus:border-gray-900 dark:border-[#242934] dark:bg-[#1A1E26] dark:text-gray-200 dark:focus:border-amber-400"
            >
              <option value="">All Modules</option>
              {filterOptions.modules.map((mod) => (
                <option key={mod} value={mod}>
                  {mod}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={actionFilter}
              onChange={(e) => {
                setActionFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by action"
              className="w-full rounded-xl border border-gray-200 bg-white px-2.5 py-2 text-xs text-gray-700 outline-none focus:border-gray-900 dark:border-[#242934] dark:bg-[#1A1E26] dark:text-gray-200 dark:focus:border-amber-400"
            >
              <option value="">All Actions</option>
              {filterOptions.actions.map((act) => (
                <option key={act} value={act}>
                  {act}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by role"
              className="w-full rounded-xl border border-gray-200 bg-white px-2.5 py-2 text-xs text-gray-700 outline-none focus:border-gray-900 dark:border-[#242934] dark:bg-[#1A1E26] dark:text-gray-200 dark:focus:border-amber-400"
            >
              <option value="">All Roles</option>
              {filterOptions.roles.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-end gap-2 md:col-span-2">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="rounded-xl border border-gray-200 px-2.5 py-2 text-xs font-medium text-gray-600 hover:bg-gray-50 dark:border-[#242934] dark:text-gray-300 dark:hover:bg-[#1A1E26]"
              >
                Clear
              </button>
            )}
            <button
              type="button"
              onClick={() => void fetchLogs()}
              title="Refresh logs"
              className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 px-3 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50 dark:border-[#242934] dark:text-gray-200 dark:hover:bg-[#1A1E26]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3 md:col-span-12">
            <div className="flex items-center gap-2">
              <label className="text-xs text-gray-500 dark:text-gray-400">
                From
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setPage(1);
                }}
                className="rounded-xl border border-gray-200 bg-white px-2.5 py-1.5 text-xs text-gray-700 outline-none focus:border-gray-900 dark:border-[#242934] dark:bg-[#1A1E26] dark:text-gray-200 dark:focus:border-amber-400"
              />
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs text-gray-500 dark:text-gray-400">
                To
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setPage(1);
                }}
                className="rounded-xl border border-gray-200 bg-white px-2.5 py-1.5 text-xs text-gray-700 outline-none focus:border-gray-900 dark:border-[#242934] dark:bg-[#1A1E26] dark:text-gray-200 dark:focus:border-amber-400"
              />
            </div>
          </div>
        </div>

        {/* Table Body */}
        {loading ? (
          <div className="divide-y divide-gray-100 p-4 dark:divide-[#242934]">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div key={n} className="flex items-center justify-between py-3.5">
                <div className="h-4 w-36 animate-pulse rounded bg-gray-200 dark:bg-[#242934]" />
                <div className="h-4 w-48 animate-pulse rounded bg-gray-100 dark:bg-[#1A1E26]" />
                <div className="h-6 w-16 animate-pulse rounded-lg bg-gray-100 dark:bg-[#1A1E26]" />
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="p-10 text-center">
            <p className="text-sm font-semibold text-rose-600 dark:text-rose-400">
              Failed to load audit logs
            </p>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              {error}
            </p>
            <button
              type="button"
              onClick={() => void fetchLogs()}
              className="mt-4 inline-flex items-center gap-2 rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-[#242934] dark:text-gray-200 dark:hover:bg-[#1A1E26]"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Retry</span>
            </button>
          </div>
        ) : logs.length === 0 ? (
          <div className="p-12 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gray-100 text-gray-400 dark:bg-[#1A1E26]">
              <ClipboardList className="h-6 w-6" />
            </div>
            <h3 className="mt-3 text-base font-semibold text-gray-900 dark:text-gray-100">
              No audit events found
            </h3>
          </div>
        ) : (
          <>
            {/* Desktop Clean Fixed-Fit Table (Zero Horizontal Scroll) */}
            <div className="hidden md:block">
              <table className="w-full table-fixed border-collapse text-left">
                <thead>
                  <tr className="border-b border-gray-100 bg-gray-50/70 text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:border-[#242934] dark:bg-[#1A1E26] dark:text-gray-400">
                    <th className="w-[15%] px-4 py-3">Timestamp</th>
                    <th className="w-[18%] px-3 py-3">User / Actor</th>
                    <th className="w-[10%] px-3 py-3">Role</th>
                    <th className="w-[13%] px-3 py-3">Module</th>
                    <th className="w-[15%] px-3 py-3">Action</th>
                    <th className="w-[21%] px-3 py-3">Activity</th>
                    <th className="w-[8%] px-4 py-3 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-xs dark:divide-[#242934]">
                  {logs.map((entry) => (
                    <tr
                      key={entry.id}
                      className="transition-colors hover:bg-gray-50/70 dark:hover:bg-[#1A1E26]/60"
                    >
                      <td className="px-4 py-3 align-top font-medium text-gray-600 dark:text-gray-300">
                        {formatDhakaTimestamp(entry.createdAt, false)}
                      </td>

                      <td className="px-3 py-3 align-top">
                        <p className="truncate font-semibold text-gray-900 dark:text-gray-100">
                          {entry.userName || 'System'}
                        </p>
                        <p className="truncate text-[11px] text-gray-500 dark:text-gray-400">
                          {entry.userEmail || '—'}
                        </p>
                      </td>

                      <td className="px-3 py-3 align-top">
                        {entry.userRole ? (
                          <span className="inline-block max-w-full truncate rounded-md bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-700 dark:bg-[#1A1E26] dark:text-gray-300">
                            {entry.userRole}
                          </span>
                        ) : (
                          <span className="text-gray-400">—</span>
                        )}
                      </td>

                      <td className="px-3 py-3 align-top">
                        <span
                          className={`inline-block max-w-full truncate rounded-md border px-2 py-0.5 text-[10px] font-semibold ${getModuleBadgeClass(entry.module)}`}
                        >
                          {entry.module}
                        </span>
                      </td>

                      <td className="px-3 py-3 align-top">
                        <span
                          className={`inline-block max-w-full truncate rounded-md border px-2 py-0.5 text-[10px] font-semibold ${getActionBadgeClass(entry.action)}`}
                        >
                          {entry.action}
                        </span>
                      </td>

                      <td className="px-3 py-3 align-top text-gray-700 dark:text-gray-300">
                        <p className="line-clamp-2 break-words leading-relaxed">
                          {entry.description}
                        </p>
                      </td>

                      <td className="px-4 py-3 text-right align-top">
                        {canReadAuditDetails ? (
                          <button
                            type="button"
                            onClick={() => void openDetails(entry.id)}
                            title="View full details"
                            className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2 py-1 text-[11px] font-medium text-gray-700 transition hover:bg-gray-100 dark:border-[#242934] dark:text-gray-200 dark:hover:bg-[#1A1E26]"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                        ) : (
                          <span className="text-gray-400">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Stacked Cards (Zero Horizontal Scroll) */}
            <div className="divide-y divide-gray-100 dark:divide-[#242934] md:hidden">
              {logs.map((entry) => (
                <div key={entry.id} className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                        {entry.userName || 'System'}
                      </p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        {entry.userEmail || '—'}
                      </p>
                    </div>
                    {canReadAuditDetails && (
                      <button
                        type="button"
                        onClick={() => void openDetails(entry.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-1 text-xs font-medium text-gray-700 dark:border-[#242934] dark:text-gray-200"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>Details</span>
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${getModuleBadgeClass(entry.module)}`}
                    >
                      {entry.module}
                    </span>
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${getActionBadgeClass(entry.action)}`}
                    >
                      {entry.action}
                    </span>
                    {entry.userRole && (
                      <span className="rounded-md bg-gray-100 px-2 py-0.5 text-[10px] font-medium text-gray-700 dark:bg-[#1A1E26] dark:text-gray-300">
                        {entry.userRole}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-700 dark:text-gray-300">
                    {entry.description}
                  </p>
                  <p className="text-[11px] text-gray-400">
                    {formatDhakaTimestamp(entry.createdAt, false)}
                  </p>
                </div>
              ))}
            </div>
          </>
        )}

        {/* Pagination */}
        {!loading && !error && meta.total > 0 && (
          <div className="flex flex-col items-center justify-between gap-3 border-t border-gray-100 px-5 py-3 text-xs text-gray-500 dark:border-[#242934] dark:text-gray-400 sm:flex-row">
            <span>
              Page{' '}
              <strong className="text-gray-900 dark:text-gray-100">
                {meta.page}
              </strong>{' '}
              of{' '}
              <strong className="text-gray-900 dark:text-gray-100">
                {meta.totalPages}
              </strong>{' '}
              ({meta.total} total)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={meta.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-1.5 font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#242934] dark:text-gray-200 dark:hover:bg-[#1A1E26]"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Previous</span>
              </button>
              <button
                type="button"
                disabled={meta.page >= meta.totalPages}
                onClick={() => setPage((p) => Math.min(meta.totalPages, p + 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-1.5 font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#242934] dark:text-gray-200 dark:hover:bg-[#1A1E26]"
              >
                <span>Next</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      <AuditLogDetailDrawer
        log={selectedLog}
        isLoading={detailLoading}
        error={detailError}
        onClose={closeDetails}
      />
    </div>
  );
};
