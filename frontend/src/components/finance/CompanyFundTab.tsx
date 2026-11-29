import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowRightLeft,
  Landmark,
  Layers,
  PlusCircle,
  Send,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { extractApiErrorMessage, financeApi } from '../../api/client';
import {
  CapitalRequestItem,
  CompanyFundOverview,
} from '../../types';
import { Modal } from '../Modal';
import {
  formatBdt,
  formatFinanceDateTime,
  statusBadgeClass,
} from './formatBdt';

interface CompanyFundTabProps {
  canRequestCapital: boolean;
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}

export const CompanyFundTab: React.FC<CompanyFundTabProps> = ({
  canRequestCapital,
  onSuccess,
  onError,
}) => {
  const [overview, setOverview] = useState<CompanyFundOverview | null>(null);
  const [requests, setRequests] = useState<CapitalRequestItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [ov, cap] = await Promise.all([
        financeApi.getCompanyFund(),
        financeApi.listCapitalRequests(),
      ]);
      setOverview(ov);
      setRequests(cap.requests);
    } catch (err) {
      onError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [onError]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(amount);
    if (!num || num <= 0) {
      onError('Requested capital amount must be greater than 0.');
      return;
    }
    setSubmitting(true);
    try {
      await financeApi.createCapitalRequest({
        amount: num,
        reason: reason.trim(),
        description: description.trim() || undefined,
      });
      onSuccess(
        `Submitted capital request (${formatBdt(num)}) to the CEO.`,
      );
      setModalOpen(false);
      setAmount('');
      setReason('');
      setDescription('');
      await loadData();
    } catch (err) {
      onError(extractApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading || !overview) {
    return (
      <div className="flex justify-center py-14">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-gray-200 border-t-amber-500" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gray-200/80 bg-white p-3.5 shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
        <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
          Central Company Fund
        </h2>

        {canRequestCapital && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#111317] px-4 py-2 text-xs font-semibold text-white transition hover:bg-black dark:bg-amber-500 dark:text-[#111317] dark:hover:bg-amber-400"
          >
            <PlusCircle className="h-3.5 w-3.5" />
            Request Capital from CEO
          </button>
        )}
      </div>

      {/* 5 Company Fund Overview Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <div className="rounded-2xl border border-gray-200/80 bg-white p-4 shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
              Total Capital Received
            </span>
            <Landmark className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="mt-2 text-xl font-bold text-gray-900 dark:text-gray-100">
            {formatBdt(overview.totalCapitalReceived)}
          </p>
          <p className="mt-1 text-[11px] text-gray-500">
            Approved deposits from CEO
          </p>
        </div>

        <div className="rounded-2xl border border-gray-200/80 bg-white p-4 shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
              Current Available Balance
            </span>
            <Wallet className="h-4 w-4 text-amber-500" />
          </div>
          <p className="mt-2 text-xl font-bold text-amber-600 dark:text-amber-400">
            {formatBdt(overview.currentAvailableBalance)}
          </p>
          <p className="mt-1 text-[11px] text-gray-500">
            Central fund ready for allocation
          </p>
        </div>

        <div className="rounded-2xl border border-gray-200/80 bg-white p-4 shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
              Allocated Balance
            </span>
            <Layers className="h-4 w-4 text-sky-500" />
          </div>
          <p className="mt-2 text-xl font-bold text-sky-600 dark:text-sky-400">
            {formatBdt(overview.allocatedBalance)}
          </p>
          <p className="mt-1 text-[11px] text-gray-500">
            In project budgets, not yet spent
          </p>
        </div>

        <div className="rounded-2xl border border-gray-200/80 bg-white p-4 shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
              Total Released / Paid
            </span>
            <ArrowRightLeft className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="mt-2 text-xl font-bold text-emerald-600 dark:text-emerald-400">
            {formatBdt(overview.totalReleasedPaid)}
          </p>
          <p className="mt-1 text-[11px] text-gray-500">
            Transferred to employee wallets
          </p>
        </div>

        <div className="rounded-2xl border border-gray-200/80 bg-white p-4 shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
              Remaining Company Reserve
            </span>
            <ShieldCheck className="h-4 w-4 text-gray-500" />
          </div>
          <p className="mt-2 text-xl font-bold text-gray-900 dark:text-gray-100">
            {formatBdt(overview.remainingCompanyReserve)}
          </p>
          <p className="mt-1 text-[11px] text-gray-500">
            Unallocated future reserve
          </p>
        </div>
      </div>

      {/* Capital Request History Table */}
      <div className="overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-xs dark:border-[#242934] dark:bg-[#13161C]">
        <div className="border-b border-gray-100 px-4 py-3 dark:border-[#242934]">
          <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
            Capital Request History
          </h3>
        </div>

        {requests.length === 0 ? (
          <div className="px-4 py-10 text-center text-xs text-gray-500">
            No capital requests submitted yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full divide-y divide-gray-100 text-left text-xs dark:divide-[#242934]">
              <thead className="bg-gray-50/80 text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:bg-[#0D0F14] dark:text-gray-400">
                <tr>
                  <th className="px-4 py-3">Request ID</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Reason</th>
                  <th className="px-4 py-3">Requested By</th>
                  <th className="px-4 py-3">CEO Note</th>
                  <th className="px-4 py-3 text-right">Status</th>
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
                    <td className="whitespace-nowrap px-4 py-3 font-bold text-gray-900 dark:text-gray-100">
                      {formatBdt(r.amount)}
                    </td>
                    <td className="px-4 py-3 text-gray-700 dark:text-gray-200">
                      <p className="font-medium">{r.reason}</p>
                      {r.description && (
                        <p className="mt-0.5 text-[11px] text-gray-400">
                          {r.description}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-gray-600 dark:text-gray-300">
                      {r.requestedBy.fullName}
                    </td>
                    <td className="px-4 py-3 text-gray-500 dark:text-gray-400">
                      {r.reviewNote ?? '—'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <span
                        className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ${statusBadgeClass(r.status)}`}
                      >
                        {r.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Request Capital from CEO Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Request Capital from CEO"
      >
        <form onSubmit={handleSubmitRequest} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-gray-700 dark:text-gray-200">
              Requested Amount (৳)
            </label>
            <input
              type="number"
              min={1}
              step="1"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="e.g. 500000"
              className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-gray-700 dark:text-gray-200">
              Reason
            </label>
            <input
              type="text"
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Round 1 company capital deposit for 7 squads"
              className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-gray-700 dark:text-gray-200">
              Description (Optional)
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Planned project budget breakdown and payroll coverage details..."
              className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-100"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-gray-200 px-3.5 py-2 text-xs font-semibold text-gray-700 dark:border-[#242934] dark:text-gray-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#111317] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 dark:bg-amber-500 dark:text-[#111317]"
            >
              <Send className="h-3.5 w-3.5" />
              {submitting ? 'Submitting...' : 'Submit to CEO'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
