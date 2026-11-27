import React, { useEffect } from 'react';
import {
  Clock,
  Globe,
  MonitorSmartphone,
  Shield,
  Tag,
  User,
  X,
} from 'lucide-react';
import { AuditLogDetail } from '../../types';

interface AuditLogDetailDrawerProps {
  log: AuditLogDetail | null;
  isLoading: boolean;
  error: string | null;
  onClose: () => void;
}

export function formatDhakaTimestamp(
  iso: string,
  includeSeconds = true,
): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    ...(includeSeconds ? { second: '2-digit' } : {}),
    hour12: true,
  }).format(new Date(iso));
}

function renderValue(val: unknown): string {
  if (val === null || val === undefined) return '—';
  if (typeof val === 'boolean') return val ? 'true' : 'false';
  if (typeof val === 'object') return JSON.stringify(val);
  return String(val);
}

export const AuditLogDetailDrawer: React.FC<AuditLogDetailDrawerProps> = ({
  log,
  isLoading,
  error,
  onClose,
}) => {
  const isOpen = Boolean(log) || isLoading || Boolean(error);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const oldObj = log?.oldValues ?? null;
  const newObj = log?.newValues ?? null;
  const diffKeys = Array.from(
    new Set([
      ...(oldObj ? Object.keys(oldObj) : []),
      ...(newObj ? Object.keys(newObj) : []),
    ]),
  );

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside
        className="flex h-full w-full max-w-xl flex-col border-l border-gray-200 bg-white shadow-2xl dark:border-[#242934] dark:bg-[#13161C]"
        role="dialog"
        aria-modal="true"
        aria-label="Audit log details"
      >
        <div className="flex items-start justify-between border-b border-gray-100 px-6 py-4 dark:border-[#242934]">
          <div>
            <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
              Audit Log Details
            </h2>
            <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
              {log ? `Entry #${log.id}` : 'Inspecting recorded activity'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-white/10 dark:hover:text-gray-200"
            aria-label="Close drawer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5 text-sm">
          {isLoading ? (
            <div className="space-y-4">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="h-16 animate-pulse rounded-2xl bg-gray-100 dark:bg-[#1A1E26]"
                />
              ))}
            </div>
          ) : error ? (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300">
              {error}
            </div>
          ) : (
            log && (
              <>
                {/* Activity Summary */}
                <div className="rounded-2xl border border-gray-200/80 bg-gray-50/70 p-4 dark:border-[#242934] dark:bg-[#1A1E26]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-lg bg-gray-900 px-2.5 py-0.5 text-xs font-semibold text-white dark:bg-amber-500 dark:text-[#111317]">
                      {log.module}
                    </span>
                    <span className="rounded-lg border border-gray-200 bg-white px-2.5 py-0.5 text-xs font-semibold text-gray-700 dark:border-[#242934] dark:bg-[#13161C] dark:text-gray-200">
                      {log.action}
                    </span>
                  </div>
                  <p className="mt-3 text-sm font-medium leading-relaxed text-gray-900 dark:text-gray-100">
                    {log.description}
                  </p>
                </div>

                {/* Actor Snapshot */}
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                    Actor Snapshot
                  </h3>
                  <div className="grid gap-3 rounded-2xl border border-gray-200/80 p-4 dark:border-[#242934] sm:grid-cols-2">
                    <div className="flex items-start gap-2.5">
                      <User className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" />
                      <div>
                        <p className="text-xs text-gray-400">Actor</p>
                        <p className="font-medium text-gray-900 dark:text-gray-100">
                          {log.userName || 'System / Anonymous'}
                        </p>
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          {log.userEmail || '—'}
                        </p>
                        {log.userId !== null && (
                          <p className="text-[11px] text-gray-400">
                            User ID: {log.userId}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5">
                      <Shield className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" />
                      <div>
                        <p className="text-xs text-gray-400">
                          Role at Time of Action
                        </p>
                        <p className="font-medium text-gray-900 dark:text-gray-100">
                          {log.userRole || '—'}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Timestamp & Entity */}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-2xl border border-gray-200/80 p-4 dark:border-[#242934]">
                    <div className="flex items-center gap-2 text-xs text-gray-400">
                      <Clock className="h-3.5 w-3.5" />
                      <span>Timestamp (Asia/Dhaka)</span>
                    </div>
                    <p className="mt-1 font-medium text-gray-900 dark:text-gray-100">
                      {formatDhakaTimestamp(log.createdAt, true)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-gray-400">
                      UTC: {new Date(log.createdAt).toISOString()}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-gray-200/80 p-4 dark:border-[#242934]">
                    <div className="flex items-center gap-2 text-xs text-gray-400">
                      <Tag className="h-3.5 w-3.5" />
                      <span>Affected Entity</span>
                    </div>
                    <p className="mt-1 font-medium text-gray-900 dark:text-gray-100">
                      {log.entityType || '—'}
                    </p>
                    <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                      Entity ID: {log.entityId ?? '—'}
                    </p>
                  </div>
                </div>

                {/* Old vs New Values Comparison */}
                {diffKeys.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                      {oldObj && newObj
                        ? 'Changes (Previous vs. New)'
                        : newObj
                          ? 'Recorded Values'
                          : 'Previous Values'}
                    </h3>
                    <div className="overflow-hidden rounded-2xl border border-gray-200/80 dark:border-[#242934]">
                      <table className="w-full border-collapse text-left text-xs">
                        <thead>
                          <tr className="border-b border-gray-100 bg-gray-50 text-[11px] font-semibold uppercase text-gray-500 dark:border-[#242934] dark:bg-[#1A1E26] dark:text-gray-400">
                            <th className="px-3.5 py-2.5">Field</th>
                            {oldObj && <th className="px-3.5 py-2.5">Previous</th>}
                            {newObj && <th className="px-3.5 py-2.5">New</th>}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 dark:divide-[#242934]">
                          {diffKeys.map((key) => (
                            <tr key={key}>
                              <td className="px-3.5 py-2.5 font-semibold text-gray-700 dark:text-gray-200">
                                {key}
                              </td>
                              {oldObj && (
                                <td className="break-all px-3.5 py-2.5 text-rose-700 dark:text-rose-300">
                                  {renderValue(oldObj[key])}
                                </td>
                              )}
                              {newObj && (
                                <td className="break-all px-3.5 py-2.5 text-emerald-700 dark:text-emerald-300">
                                  {renderValue(newObj[key])}
                                </td>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* Request Technical Metadata */}
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                    Request Metadata
                  </h3>
                  <div className="space-y-2.5 rounded-2xl border border-gray-200/80 p-4 dark:border-[#242934]">
                    <div className="flex items-start gap-2.5">
                      <Globe className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" />
                      <div>
                        <p className="text-xs text-gray-400">IP Address</p>
                        <p className="font-mono text-xs text-gray-800 dark:text-gray-200">
                          {log.ipAddress || 'Unavailable'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-start gap-2.5">
                      <MonitorSmartphone className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-gray-400">User Agent</p>
                        <p className="break-words font-mono text-xs text-gray-700 dark:text-gray-300">
                          {log.userAgent || 'Unavailable'}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </>
            )
          )}
        </div>
      </aside>
    </div>
  );
};
