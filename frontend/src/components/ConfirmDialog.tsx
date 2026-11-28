import React, { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Modal } from './Modal';

interface ConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmLabel?: string;
  isLoading?: boolean;
  error?: string | null;
  /** When set alongside forceMode=true, requires typing this exact string to force delete. */
  forceConfirmText?: string;
  forceMode?: boolean;
  onForceConfirm?: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'Delete',
  isLoading = false,
  error = null,
  forceConfirmText,
  forceMode = false,
  onForceConfirm,
}) => {
  const [typedText, setTypedText] = useState('');

  useEffect(() => {
    if (!isOpen || !forceMode) {
      setTypedText('');
    }
  }, [isOpen, forceMode]);

  const showForceInput = Boolean(
    forceMode && forceConfirmText && onForceConfirm,
  );
  const isForceMatched =
    !showForceInput || typedText.trim() === (forceConfirmText ?? '').trim();

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title} maxWidthClass="max-w-md">
      <div className="flex items-start gap-3.5">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400">
          <AlertTriangle className="h-5 w-5" />
        </div>
        <div className="text-sm leading-relaxed text-gray-600 dark:text-gray-300">
          {message}
        </div>
      </div>

      {error && (
        <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300">
          {error}
        </div>
      )}

      {showForceInput && (
        <div className="mt-4 space-y-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 dark:border-amber-500/30 dark:bg-amber-500/10">
          <p className="text-xs font-medium text-amber-900 dark:text-amber-200">
            To permanently force delete anyway, type{' '}
            <code className="rounded bg-white px-1.5 py-0.5 font-mono text-xs font-bold text-rose-700 dark:bg-[#0D0F14] dark:text-rose-300">
              {forceConfirmText}
            </code>{' '}
            to confirm:
          </p>
          <input
            type="text"
            value={typedText}
            onChange={(e) => setTypedText(e.target.value)}
            placeholder={forceConfirmText}
            autoFocus
            className="w-full rounded-xl border border-amber-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:border-rose-500 focus:outline-none dark:border-[#242934] dark:bg-[#0D0F14] dark:text-gray-100"
          />
        </div>
      )}

      <div className="mt-6 flex items-center justify-end gap-2.5">
        <button
          type="button"
          onClick={onClose}
          disabled={isLoading}
          className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50 disabled:opacity-50 dark:border-[#242934] dark:bg-[#1A1E26] dark:text-gray-200 dark:hover:bg-[#222733]"
        >
          Cancel
        </button>
        {showForceInput ? (
          <button
            type="button"
            onClick={onForceConfirm}
            disabled={isLoading || !isForceMatched}
            className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {isLoading ? 'Deleting...' : 'Force Delete Permanently'}
          </button>
        ) : (
          <button
            type="button"
            onClick={onConfirm}
            disabled={isLoading}
            className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:opacity-50"
          >
            {isLoading ? 'Processing...' : confirmLabel}
          </button>
        )}
      </div>
    </Modal>
  );
};
