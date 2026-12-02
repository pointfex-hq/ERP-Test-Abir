import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Landmark, XCircle } from 'lucide-react';
import { extractApiErrorMessage, financeApi } from '../../api/client';
import { CapitalRequestItem } from '../../types';
import { Modal } from '../Modal';
import {
  formatBdt,
  formatFinanceDateTime,
  statusBadgeClass,
} from './formatBdt';

interface CapitalRequestsTabProps {
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}

export const CapitalRequestsTab: React.FC<CapitalRequestsTabProps> = ({
  onSuccess,
  onError,
}) => {
  const [fundBalance, setFundBalance] = useState(0);
  const [requests, setRequests] = useState<CapitalRequestItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [decisionTarget, setDecisionTarget] = useState<{
    req: CapitalRequestItem;
    mode: 'APPROVE' | 'REJECT';
  } | null>(null);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadRequests = useCallback(async () => {
    setLoading(true);
    try {
      const res = await financeApi.listCapitalRequests();
      setFundBalance(res.currentFundBalance);
      setRequests(res.requests);
    } catch (err) {
      onError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [onError]);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  const handleConfirmDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!decisionTarget) return;
    if (decisionTarget.mode === 'REJECT' && note.trim().length < 3) {
      onError('Please enter a brief rejection reason (at least 3 characters).');
      return;
    }

    setSubmitting(true);
    try {
      if (decisionTarget.mode === 'APPROVE') {
        const res = await financeApi.approveCapitalRequest(
          decisionTarget.req.id,
          note.trim() || undefined,
        );
        onSuccess(res.message);
      } else {
        const res = await financeApi.rejectCapitalRequest(
          decisionTarget.req.id,
          note.trim(),
        );
        onSuccess(res.message);
      }
      setDecisionTarget(null);
      setNote('');
      await loadRequests();
    } catch (err) {
      onError(extractApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-14">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-gray-200 border-t-amber-500" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gray-200/80 bg-white p-3.5 shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
        <div className="flex items-center gap-2.5">
          <Landmark className="h-4 w-4 text-amber-500" />
          <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
            Capital Requests
          </h2>
        </div>

        <div className="rounded-xl bg-gray-50 px-3.5 py-2 text-xs dark:bg-[#0D0F14]">
          <span className="text-gray-500">Current Fund Balance: </span>
          <strong className="text-sm text-amber-600 dark:text-amber-400">
            {formatBdt(fundBalance)}
          </strong>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
        {requests.length === 0 ? (
          <div className="px-4 py-12 text-center text-xs text-gray-500">
            No capital requests found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full divide-y divide-gray-100 text-left text-xs dark:divide-[#242934]">
              <thead className="bg-gray-50/80 text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:bg-[#0D0F14] dark:text-gray-400">
                <tr>
                  <th className="px-4 py-3">Request ID</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Requested Amount</th>
                  <th className="px-4 py-3">Reason</th>
                  <th className="px-4 py-3">Fund Balance</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-[#242934]">
                {requests.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3 font-mono font-semibold text-gray-700 dark:text-gray-300">
                      CAP-{r.id}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-gray-500">
                      {formatFinanceDateTime(r.createdAt)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-sm font-bold text-gray-900 dark:text-gray-100">
                      {formatBdt(r.amount)}
                    </td>
                    <td className="px-4 py-3 text-gray-700 dark:text-gray-200">
                      <p className="font-medium">{r.reason}</p>
                      {r.description && (
                        <p className="mt-0.5 text-[11px] text-gray-400">
                          {r.description}
                        </p>
                      )}
                      <p className="mt-0.5 text-[11px] text-gray-400">
                        Requested by {r.requestedBy.fullName}
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-medium text-gray-600 dark:text-gray-300">
                      {formatBdt(fundBalance)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span
                        className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ${statusBadgeClass(r.status)}`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      {r.status === 'PENDING' ? (
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setDecisionTarget({ req: r, mode: 'APPROVE' });
                              setNote('');
                            }}
                            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-emerald-700"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDecisionTarget({ req: r, mode: 'REJECT' });
                              setNote('');
                            }}
                            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-rose-200 px-3 py-1.5 text-[11px] font-semibold text-rose-600 transition hover:bg-rose-50 dark:border-rose-500/30 dark:text-rose-400 dark:hover:bg-rose-500/10"
                          >
                            <XCircle className="h-3.5 w-3.5 shrink-0" />
                            Reject
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] text-gray-400">
                          {r.reviewedBy
                            ? `By ${r.reviewedBy.fullName}`
                            : 'Processed'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Approve / Reject Confirmation Modal */}
      <Modal
        isOpen={Boolean(decisionTarget)}
        onClose={() => setDecisionTarget(null)}
        title={
          decisionTarget?.mode === 'APPROVE'
            ? `Approve Capital Deposit (CAP-${decisionTarget.req.id})`
            : `Reject Capital Request (CAP-${decisionTarget?.req.id ?? ''})`
        }
      >
        {decisionTarget && (
          <form onSubmit={handleConfirmDecision} className="space-y-4">
            <div className="rounded-xl bg-gray-50 p-3 text-xs text-gray-700 dark:bg-[#0D0F14] dark:text-gray-200">
              <p>
                Amount:{' '}
                <strong className="text-sm">
                  {formatBdt(decisionTarget.req.amount)}
                </strong>
              </p>
              <p className="mt-1">Reason: {decisionTarget.req.reason}</p>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-gray-700 dark:text-gray-200">
                {decisionTarget.mode === 'APPROVE'
                  ? 'Approval Note (Optional)'
                  : 'Rejection Reason (Required)'}
              </label>
              <textarea
                rows={3}
                required={decisionTarget.mode === 'REJECT'}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={
                  decisionTarget.mode === 'APPROVE'
                    ? 'Optional confirmation note...'
                    : 'Explain why this request is rejected...'
                }
                className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-100"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDecisionTarget(null)}
                className="rounded-xl border border-gray-200 px-3.5 py-2 text-xs font-semibold text-gray-700 dark:border-[#242934] dark:text-gray-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className={`rounded-xl px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 ${
                  decisionTarget.mode === 'APPROVE'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {submitting
                  ? 'Processing...'
                  : decisionTarget.mode === 'APPROVE'
                    ? 'Confirm Deposit Approval'
                    : 'Confirm Rejection'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
