import React, { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  IdCard,
  KeyRound,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { authApi, extractApiErrorMessage } from '../api/client';
import { BrandLogo } from '../components/BrandLogo';
import { ThemeToggle } from '../components/ThemeToggle';

type LoginPageProps = {
  initialMode?: 'signin' | 'forgot';
};

type OtpStep = 'request' | 'verify' | 'reset';

const INPUT_BASE_CLASS =
  'w-full rounded-xl border border-gray-200 bg-gray-50/50 py-2.5 text-sm text-gray-900 outline-none transition focus:border-gray-900 focus:bg-white focus:ring-2 focus:ring-gray-900/10 dark:border-[#242934] dark:bg-[#1A1E26] dark:text-gray-100 dark:placeholder-gray-500 dark:focus:border-amber-400 dark:focus:bg-[#1A1E26] dark:focus:ring-amber-400/20';

const GoogleMark: React.FC = () => (
  <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
    />
    <path
      fill="#FBBC05"
      d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
    />
  </svg>
);

export const LoginPage: React.FC<LoginPageProps> = ({
  initialMode = 'signin',
}) => {
  const { isAuthenticated, isInitializing, login, loginWithGoogleCode } =
    useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [mode, setMode] = useState<'signin' | 'forgot'>(initialMode);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleProcessing, setIsGoogleProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  // Forgot Password OTP state
  const [otpStep, setOtpStep] = useState<OtpStep>('request');
  const [recoveryStudentId, setRecoveryStudentId] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [otpInfo, setOtpInfo] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  const processedOauthCodeRef = useRef<string | null>(null);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  useEffect(() => {
    const oauthError = searchParams.get('oauth_error');
    const oauthCode = searchParams.get('oauth_code');

    if (oauthError) {
      setError(oauthError);
      setSearchParams({}, { replace: true });
      return;
    }

    if (oauthCode && processedOauthCodeRef.current !== oauthCode) {
      processedOauthCodeRef.current = oauthCode;
      setIsGoogleProcessing(true);
      setError(null);
      loginWithGoogleCode(oauthCode)
        .then(() => {
          navigate('/overview', { replace: true });
        })
        .catch((err) => {
          setError(extractApiErrorMessage(err));
          setSearchParams({}, { replace: true });
        })
        .finally(() => {
          setIsGoogleProcessing(false);
        });
    }
  }, [searchParams, setSearchParams, loginWithGoogleCode, navigate]);

  if (!isInitializing && isAuthenticated) {
    return <Navigate to="/overview" replace />;
  }

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessBanner(null);

    const trimmed = identifier.trim();
    if (!trimmed || !password) {
      setError('Please enter your Student ID (or email) and password.');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = trimmed.includes('@')
        ? { email: trimmed.toLowerCase(), password }
        : { studentId: trimmed, password };
      await login(payload);
      navigate('/overview', { replace: true });
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleSignIn = () => {
    setError(null);
    setSuccessBanner(null);
    window.location.href = authApi.getGoogleLoginUrl();
  };

  const openForgotPassword = () => {
    setError(null);
    setSuccessBanner(null);
    setOtpInfo(null);
    setOtpStep('request');
    setOtpCode('');
    setResetToken('');
    setNewPassword('');
    setConfirmPassword('');
    const prefill = identifier.trim();
    if (prefill && !prefill.includes('@')) {
      setRecoveryStudentId(prefill);
    }
    setMode('forgot');
  };

  const backToSignIn = () => {
    setError(null);
    setOtpInfo(null);
    setMode('signin');
    if (initialMode === 'forgot') {
      navigate('/login', { replace: true });
    }
  };

  const handleRequestOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError(null);
    setOtpInfo(null);

    const trimmedId = recoveryStudentId.trim();
    if (!trimmedId) {
      setError('Please enter your Student ID.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await authApi.requestForgotPasswordOtp(trimmedId);
      setOtpInfo(res.message);
      setResendCooldown(60);
      setOtpStep('verify');
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanedOtp = otpCode.trim();
    if (!/^\d{6}$/.test(cleanedOtp)) {
      setError('Please enter the 6-digit verification code.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await authApi.verifyForgotPasswordOtp(
        recoveryStudentId.trim(),
        cleanedOtp,
      );
      setResetToken(res.resetToken);
      setOtpInfo(res.message);
      setOtpStep('reset');
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await authApi.resetPasswordWithOtp({
        studentId: recoveryStudentId.trim(),
        resetToken,
        newPassword,
      });
      setIdentifier(recoveryStudentId.trim());
      setPassword('');
      setMode('signin');
      setSuccessBanner(res.message);
      setOtpStep('request');
      setOtpCode('');
      setResetToken('');
      setNewPassword('');
      setConfirmPassword('');
      if (initialMode === 'forgot') {
        navigate('/login', { replace: true });
      }
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-[#F4F5F7] px-3 py-8 dark:bg-[#0B0D11] sm:px-4 sm:py-12">
      <div className="absolute right-4 top-4 sm:right-6 sm:top-6">
        <ThemeToggle />
      </div>

      <div className="grid w-full max-w-4xl overflow-hidden rounded-3xl border border-gray-200/90 bg-white shadow-xl dark:border-[#242934] dark:bg-[#13161C] md:grid-cols-12">
        {/* Left Pointfex brand panel */}
        <div
          className="relative flex flex-col justify-between overflow-hidden p-7 text-white dark:border-r md:col-span-5 md:p-8"
          style={{
            backgroundColor: 'var(--surface-sidebar)',
            borderColor: 'var(--surface-sidebar-border)',
          }}
        >
          {/* Ambient Pointfex official blue/indigo luminescence */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full opacity-25 blur-3xl"
            style={{
              background:
                'radial-gradient(circle, #38bdf8 0%, #6366f1 55%, transparent 75%)',
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-20 -left-16 h-56 w-56 rounded-full opacity-20 blur-3xl"
            style={{
              background:
                'radial-gradient(circle, #6366f1 0%, #0ea5e9 60%, transparent 80%)',
            }}
          />

          <div className="relative z-10">
            <div className="flex items-center gap-3">
              <BrandLogo size="lg" showGlow />
              <div>
                <p className="text-lg font-bold tracking-wide text-white">
                  POINTFEX
                </p>
                <p className="text-xs text-slate-400">
                  Enterprise Resource Portal
                </p>
              </div>
            </div>

            <div className="mt-8 md:mt-10">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/25 bg-sky-400/10 px-3 py-1 text-xs font-medium text-sky-300">
                <ShieldCheck className="h-3.5 w-3.5" />
                Internal Access Only
              </span>
              <h2 className="mt-4 text-2xl font-bold leading-snug tracking-tight text-white">
                Pointfex Operations Workspace
              </h2>
            </div>
          </div>

          <div className="relative z-10 mt-8 border-t border-white/10 pt-4 text-xs text-slate-400 md:mt-10">
            Authorized <span className="text-slate-200">@seu.edu.bd</span>{' '}
            accounts only.
          </div>
        </div>

        {/* Right panel */}
        <div className="p-6 sm:p-10 md:col-span-7">
          {mode === 'signin' ? (
            <>
              <div className="mb-6">
                <h1 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-gray-100">
                  Sign in to Pointfex ERP
                </h1>
              </div>

              {successBanner && (
                <div className="mb-5 flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{successBanner}</span>
                </div>
              )}

              {error && (
                <div className="mb-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300">
                  {error}
                </div>
              )}

              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={isGoogleProcessing || isSubmitting}
                className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-800 shadow-xs transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-[#242934] dark:bg-[#1A1E26] dark:text-gray-100 dark:hover:bg-[#222732]"
              >
                <GoogleMark />
                <span>
                  {isGoogleProcessing
                    ? 'Completing Google sign-in...'
                    : 'Continue with Google'}
                </span>
              </button>

              <div className="my-5 flex items-center gap-3">
                <div className="h-px flex-1 bg-gray-200 dark:bg-[#242934]" />
                <span className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                  OR
                </span>
                <div className="h-px flex-1 bg-gray-200 dark:bg-[#242934]" />
              </div>

              <form onSubmit={handleSignInSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="identifier"
                    className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300"
                  >
                    Student ID or Email
                  </label>
                  <div className="relative">
                    <IdCard className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                    <input
                      id="identifier"
                      type="text"
                      autoComplete="username"
                      required
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="e.g. 2023100000176 or email@seu.edu.bd"
                      className={`${INPUT_BASE_CLASS} pl-10 pr-4`}
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label
                      htmlFor="password"
                      className="block text-sm font-medium text-gray-700 dark:text-gray-300"
                    >
                      Password
                    </label>
                    <Link
                      to="/forgot-password"
                      onClick={(e) => {
                        e.preventDefault();
                        openForgotPassword();
                      }}
                      className="text-xs font-semibold text-amber-600 transition hover:text-amber-700 dark:text-amber-400 dark:hover:text-amber-300"
                    >
                      Forgot Password?
                    </Link>
                  </div>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                    <input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className={`${INPUT_BASE_CLASS} pl-10 pr-11`}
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

                <button
                  type="submit"
                  disabled={isSubmitting || isGoogleProcessing}
                  className="mt-2 flex w-full items-center justify-center rounded-xl bg-[#111317] px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-black disabled:cursor-not-allowed disabled:opacity-60 dark:bg-amber-500 dark:text-[#111317] dark:hover:bg-amber-400"
                >
                  {isSubmitting ? 'Signing in...' : 'Sign In'}
                </button>
              </form>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={backToSignIn}
                className="mb-5 inline-flex items-center gap-1.5 text-xs font-semibold text-gray-500 transition hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Sign In
              </button>

              <div className="mb-6">
                <div className="mb-2 flex items-center gap-2">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
                    <KeyRound className="h-4 w-4" />
                  </span>
                  <h1 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-gray-100">
                    Reset ERP Password
                  </h1>
                </div>
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  {otpStep === 'request' &&
                    'Enter your Student ID to receive a 6-digit verification code on your registered SEU email.'}
                  {otpStep === 'verify' &&
                    'Enter the 6-digit OTP sent to your registered email address (valid for 5 minutes).'}
                  {otpStep === 'reset' &&
                    'Choose a strong new ERP password for your account.'}
                </p>
              </div>

              {/* Step progress bar */}
              <div className="mb-5 grid grid-cols-3 gap-2">
                {(['request', 'verify', 'reset'] as OtpStep[]).map(
                  (step, idx) => {
                    const activeIdx = ['request', 'verify', 'reset'].indexOf(
                      otpStep,
                    );
                    const doneOrActive = idx <= activeIdx;
                    return (
                      <div
                        key={step}
                        className={`h-1.5 rounded-full transition ${
                          doneOrActive
                            ? 'bg-amber-500'
                            : 'bg-gray-200 dark:bg-[#242934]'
                        }`}
                      />
                    );
                  },
                )}
              </div>

              {otpInfo && (
                <div className="mb-5 rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-800 dark:border-sky-500/30 dark:bg-sky-500/15 dark:text-sky-300">
                  {otpInfo}
                </div>
              )}

              {error && (
                <div className="mb-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300">
                  {error}
                </div>
              )}

              {otpStep === 'request' && (
                <form onSubmit={handleRequestOtp} className="space-y-4">
                  <div>
                    <label
                      htmlFor="recovery-student-id"
                      className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300"
                    >
                      Student ID
                    </label>
                    <div className="relative">
                      <IdCard className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                      <input
                        id="recovery-student-id"
                        type="text"
                        required
                        value={recoveryStudentId}
                        onChange={(e) => setRecoveryStudentId(e.target.value)}
                        placeholder="e.g. 2023100000176"
                        className={`${INPUT_BASE_CLASS} pl-10 pr-4`}
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="flex w-full items-center justify-center rounded-xl bg-[#111317] px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-black disabled:cursor-not-allowed disabled:opacity-60 dark:bg-amber-500 dark:text-[#111317] dark:hover:bg-amber-400"
                  >
                    {isSubmitting
                      ? 'Sending code...'
                      : 'Send Verification Code'}
                  </button>
                </form>
              )}

              {otpStep === 'verify' && (
                <form onSubmit={handleVerifyOtp} className="space-y-4">
                  <div>
                    <label
                      htmlFor="otp-code"
                      className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300"
                    >
                      6-Digit Verification Code
                    </label>
                    <input
                      id="otp-code"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      value={otpCode}
                      onChange={(e) =>
                        setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                      }
                      placeholder="000000"
                      className={`${INPUT_BASE_CLASS} px-4 text-center font-mono text-lg font-bold tracking-[0.4em]`}
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting || otpCode.length !== 6}
                    className="flex w-full items-center justify-center rounded-xl bg-[#111317] px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-black disabled:cursor-not-allowed disabled:opacity-60 dark:bg-amber-500 dark:text-[#111317] dark:hover:bg-amber-400"
                  >
                    {isSubmitting ? 'Verifying...' : 'Verify Code'}
                  </button>

                  <div className="flex items-center justify-between pt-1 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setOtpInfo(null);
                        setOtpStep('request');
                      }}
                      className="font-medium text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100"
                    >
                      Change Student ID
                    </button>
                    <button
                      type="button"
                      disabled={resendCooldown > 0 || isSubmitting}
                      onClick={() => void handleRequestOtp()}
                      className="font-semibold text-amber-600 hover:text-amber-700 disabled:cursor-not-allowed disabled:text-gray-400 dark:text-amber-400 dark:disabled:text-gray-500"
                    >
                      {resendCooldown > 0
                        ? `Resend code in ${resendCooldown}s`
                        : 'Resend code'}
                    </button>
                  </div>
                </form>
              )}

              {otpStep === 'reset' && (
                <form onSubmit={handleResetPassword} className="space-y-4">
                  <div>
                    <label
                      htmlFor="new-password"
                      className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300"
                    >
                      New Password
                    </label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                      <input
                        id="new-password"
                        type={showNewPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="At least 8 characters"
                        className={`${INPUT_BASE_CLASS} pl-10 pr-11`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword((prev) => !prev)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200"
                        aria-label={
                          showNewPassword ? 'Hide password' : 'Show password'
                        }
                      >
                        {showNewPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="confirm-password"
                      className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300"
                    >
                      Confirm New Password
                    </label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                      <input
                        id="confirm-password"
                        type={showNewPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter your new password"
                        className={`${INPUT_BASE_CLASS} pl-10 pr-4`}
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="flex w-full items-center justify-center rounded-xl bg-[#111317] px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-black disabled:cursor-not-allowed disabled:opacity-60 dark:bg-amber-500 dark:text-[#111317] dark:hover:bg-amber-400"
                  >
                    {isSubmitting ? 'Resetting password...' : 'Reset Password'}
                  </button>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
