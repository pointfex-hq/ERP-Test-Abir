import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { extractApiErrorMessage, invitationsApi } from '../api/client';
import { InvitationValidationResponse } from '../types';
import { ThemeToggle } from '../components/ThemeToggle';

const INPUT_CLASS =
  'w-full rounded-xl border border-gray-200 bg-gray-50/50 py-2.5 pl-10 pr-11 text-sm text-gray-900 outline-none transition focus:border-gray-900 focus:bg-white focus:ring-2 focus:ring-gray-900/10 dark:border-[#242934] dark:bg-[#1A1E26] dark:text-gray-100 dark:placeholder-gray-500 dark:focus:border-amber-400 dark:focus:bg-[#1A1E26] dark:focus:ring-amber-400/20';

export const AcceptInvitationPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const token = (searchParams.get('token') || '').trim();

  const [validating, setValidating] = useState(true);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [invitationData, setInvitationData] =
    useState<InvitationValidationResponse | null>(null);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [activatedMessage, setActivatedMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      setValidationError('Invitation token is missing from the URL.');
      setValidating(false);
      return;
    }

    let cancelled = false;
    setValidating(true);
    setValidationError(null);

    invitationsApi
      .validateToken(token)
      .then((res) => {
        if (!cancelled) {
          setInvitationData(res);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setValidationError(extractApiErrorMessage(err));
        }
      })
      .finally(() => {
        if (!cancelled) {
          setValidating(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (newPassword.length < 8) {
      setSubmitError('Password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setSubmitError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await invitationsApi.accept({ token, newPassword });
      setActivatedMessage(res.message);
    } catch (err) {
      setSubmitError(extractApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-[#F4F5F7] px-4 py-12 dark:bg-[#0B0D11]">
      <div className="absolute right-6 top-6">
        <ThemeToggle />
      </div>

      <div className="grid w-full max-w-4xl overflow-hidden rounded-3xl border border-gray-200/90 bg-white shadow-xl dark:border-[#242934] dark:bg-[#13161C] md:grid-cols-12">
        {/* Left brand panel */}
        <div className="flex flex-col justify-between bg-[#111317] p-8 text-white dark:border-r dark:border-[#242934] dark:bg-[#0E1015] md:col-span-5">
          <div>
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500 text-[#111317] shadow-md shadow-amber-500/20">
                <span className="text-lg font-bold">P</span>
              </div>
              <div>
                <p className="text-lg font-bold tracking-tight">Pointfex</p>
                <p className="text-xs text-gray-400">
                  Enterprise Resource Portal
                </p>
              </div>
            </div>

            <div className="mt-10">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/25 bg-amber-400/10 px-3 py-1 text-xs font-medium text-amber-300">
                <ShieldCheck className="h-3.5 w-3.5" />
                Account Activation
              </span>
              <h2 className="mt-4 text-2xl font-bold leading-snug tracking-tight text-white">
                Set Up Your ERP Password
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-gray-400">
                Complete your Pointfex ERP invitation by creating a dedicated
                ERP password. Your Student ID and Google login remain linked to
                your account.
              </p>
            </div>
          </div>

          <div className="mt-10 border-t border-white/10 pt-5 text-xs text-gray-400">
            Invitation links are single-use and valid for 24 hours.
          </div>
        </div>

        {/* Right content */}
        <div className="p-8 sm:p-10 md:col-span-7">
          {validating ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <div className="h-9 w-9 animate-spin rounded-full border-4 border-gray-200 border-t-amber-500 dark:border-[#242934]" />
              <p className="mt-4 text-sm font-medium text-gray-600 dark:text-gray-300">
                Verifying your invitation link...
              </p>
            </div>
          ) : validationError ? (
            <div className="space-y-5 py-6">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">
                  Invitation Unavailable
                </h1>
                <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">
                  {validationError}
                </p>
              </div>
              <Link
                to="/login"
                className="inline-flex items-center justify-center rounded-xl bg-[#111317] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-black dark:bg-amber-500 dark:text-[#111317] dark:hover:bg-amber-400"
              >
                Go to Sign In
              </Link>
            </div>
          ) : activatedMessage ? (
            <div className="space-y-5 py-6">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">
                  Account Activated
                </h1>
                <p className="mt-2 text-sm leading-relaxed text-gray-600 dark:text-gray-300">
                  {activatedMessage}
                </p>
              </div>
              <Link
                to="/login"
                className="inline-flex items-center justify-center rounded-xl bg-[#111317] px-5 py-3 text-sm font-semibold text-white transition hover:bg-black dark:bg-amber-500 dark:text-[#111317] dark:hover:bg-amber-400"
              >
                Continue to Sign In
              </Link>
            </div>
          ) : (
            invitationData && (
              <>
                <div className="mb-6">
                  <h1 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-gray-100">
                    Welcome, {invitationData.employee.fullName}
                  </h1>
                  <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                    Confirm your account details below and set your ERP password.
                  </p>
                </div>

                {/* Read-only employee info */}
                <div className="mb-6 space-y-2 rounded-2xl border border-gray-200/80 bg-gray-50/70 p-4 text-xs dark:border-[#242934] dark:bg-[#1A1E26]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-gray-500 dark:text-gray-400">
                      <UserCheck className="h-3.5 w-3.5" />
                      Role
                    </span>
                    <span className="font-semibold text-gray-900 dark:text-gray-100">
                      {invitationData.employee.roleName}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-gray-500 dark:text-gray-400">
                      <Mail className="h-3.5 w-3.5" />
                      Email
                    </span>
                    <span className="font-medium text-gray-800 dark:text-gray-200">
                      {invitationData.employee.email}
                    </span>
                  </div>
                  {invitationData.employee.studentId && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-gray-500 dark:text-gray-400">
                        Student ID
                      </span>
                      <span className="font-mono font-semibold text-gray-900 dark:text-gray-100">
                        {invitationData.employee.studentId}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2 border-t border-gray-200/80 pt-2 dark:border-[#242934]">
                    <span className="text-gray-500 dark:text-gray-400">
                      Expires
                    </span>
                    <span className="text-gray-600 dark:text-gray-300">
                      {new Date(invitationData.expiresAt).toLocaleString('en-US', {
                        timeZone: 'Asia/Dhaka',
                        month: 'short',
                        day: 'numeric',
                        hour: 'numeric',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                </div>

                {submitError && (
                  <div className="mb-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300">
                    {submitError}
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <label
                      htmlFor="invite-password"
                      className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300"
                    >
                      New ERP Password
                    </label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                      <input
                        id="invite-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="At least 8 characters"
                        className={INPUT_CLASS}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200"
                        aria-label={
                          showPassword ? 'Hide password' : 'Show password'
                        }
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="invite-confirm-password"
                      className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300"
                    >
                      Confirm Password
                    </label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                      <input
                        id="invite-confirm-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter your password"
                        className="w-full rounded-xl border border-gray-200 bg-gray-50/50 py-2.5 pl-10 pr-4 text-sm text-gray-900 outline-none transition focus:border-gray-900 focus:bg-white focus:ring-2 focus:ring-gray-900/10 dark:border-[#242934] dark:bg-[#1A1E26] dark:text-gray-100 dark:placeholder-gray-500 dark:focus:border-amber-400 dark:focus:bg-[#1A1E26] dark:focus:ring-amber-400/20"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="mt-2 flex w-full items-center justify-center rounded-xl bg-[#111317] px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-black disabled:cursor-not-allowed disabled:opacity-60 dark:bg-amber-500 dark:text-[#111317] dark:hover:bg-amber-400"
                  >
                    {submitting
                      ? 'Activating Account...'
                      : 'Activate Account & Set Password'}
                  </button>
                </form>
              </>
            )
          )}
        </div>
      </div>
    </div>
  );
};
