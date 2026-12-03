import React, { useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  User,
  XCircle,
} from 'lucide-react';
import type { AuthMode } from '../hooks/useBingoGame';

interface AdminAuthGateProps {
  configured: boolean;
  mode: AuthMode;
  loading: boolean;
  emailDeliveryConfigured: boolean;
  hasRecoveryEmail: boolean;
  maskedRecoveryEmail: string | null;
  backendReachable: boolean;
  onRetryConnection: () => Promise<void>;
  onLogin: (username: string, password: string) => Promise<void>;
  onSetup: (
    username: string,
    recoveryEmail: string,
    password: string,
    confirmPassword: string
  ) => Promise<void>;
  onRequestResetCode: (identifier: string) => Promise<string>;
  onVerifyResetCode: (
    code: string,
    newPassword: string,
    confirmPassword: string
  ) => Promise<void>;
  onReturnToChecker: () => void;
}

export const AdminAuthGate: React.FC<AdminAuthGateProps> = ({
  configured,
  mode,
  loading,
  emailDeliveryConfigured,
  hasRecoveryEmail,
  maskedRecoveryEmail,
  backendReachable,
  onRetryConnection,
  onLogin,
  onSetup,
  onRequestResetCode,
  onVerifyResetCode,
  onReturnToChecker,
}) => {
  const [username, setUsername] = useState('');
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Forgot password via email code state
  const [forgotMode, setForgotMode] = useState(false);
  const [resetIdentifier, setResetIdentifier] = useState('');
  const [resetStep, setResetStep] = useState<'request' | 'verify'>('request');
  const [resetCode, setResetCode] = useState('');
  const [resetNotice, setResetNotice] = useState<string | null>(null);

  const isSetupMode = !configured || mode === 'setup';

  const handleLoginOrSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedUser = username.trim();
    if (!trimmedUser) {
      setError('Enter an admin username.');
      return;
    }

    if (isSetupMode) {
      if (!/^[a-zA-Z0-9._-]{3,32}$/.test(trimmedUser)) {
        setError(
          'Username must be 3–32 characters using letters, numbers, dots, underscores, or hyphens.'
        );
        return;
      }
      const trimmedEmail = recoveryEmail.trim();
      if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
        setError('Enter a valid recovery email address.');
        return;
      }
      if (password.length < 6) {
        setError('Please choose a password with at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    } else if (!password) {
      setError('Enter the admin password.');
      return;
    }

    setSubmitting(true);
    try {
      if (isSetupMode) {
        await onSetup(trimmedUser, recoveryEmail.trim(), password, confirmPassword);
      } else {
        await onLogin(trimmedUser, password);
      }
      setPassword('');
      setConfirmPassword('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendResetCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResetNotice(null);
    if (!resetIdentifier.trim()) {
      setError('Enter your admin username or recovery email.');
      return;
    }
    setSubmitting(true);
    try {
      const msg = await onRequestResetCode(resetIdentifier.trim());
      setResetNotice(msg);
      setResetStep('verify');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to send verification code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!/^\d{6}$/.test(resetCode.trim())) {
      setError('Enter the 6-digit verification code from your email.');
      return;
    }
    if (password.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('New passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await onVerifyResetCode(resetCode.trim(), password, confirmPassword);
      setPassword('');
      setConfirmPassword('');
      setResetCode('');
      setForgotMode(false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not verify code.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <main className="mx-auto flex max-w-[460px] px-4 py-16 sm:px-6">
        <div className="w-full rounded-xl border border-[#E4E4E0] bg-white p-8 text-center">
          <p className="text-sm font-medium text-[#5C6470]">Checking admin session...</p>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto flex max-w-[460px] px-4 py-12 sm:px-6 sm:py-16">
      <div className="w-full rounded-xl border border-[#E4E4E0] bg-white p-6 sm:p-8">
        <div className="mb-6 flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#141923] text-white">
            {forgotMode ? (
              <Mail className="h-5 w-5" />
            ) : isSetupMode ? (
              <KeyRound className="h-5 w-5" />
            ) : (
              <Lock className="h-5 w-5" />
            )}
          </div>
          <div>
            <p className="text-xs font-medium text-[#5C6470]">
              {forgotMode
                ? 'Email Verification'
                : isSetupMode
                  ? 'First-Run Admin Setup'
                  : 'Restricted Console'}
            </p>
            <h1 className="mt-0.5 font-display text-2xl font-bold tracking-tight text-[#141923]">
              {forgotMode
                ? 'Reset Admin Password'
                : isSetupMode
                  ? 'Create Admin Account'
                  : 'Admin Sign In'}
            </h1>
          </div>
        </div>

        {!backendReachable && (
          <div className="mb-4 rounded-lg border border-[#D97706]/35 bg-[#FFFBEB] px-3.5 py-3 text-xs text-[#92400E]">
            <p className="font-semibold">Backend server not responding on this URL</p>
            <p className="mt-1 leading-relaxed">
              The admin authentication API (<span className="font-mono">/api/*</span>) is unavailable here. If you are on a Shared App link, republish the app or open the Development Preview URL.
            </p>
            <button
              type="button"
              onClick={() => void onRetryConnection()}
              className="mt-2 rounded-md border border-[#D97706]/40 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#92400E] hover:bg-[#FEF3C7] cursor-pointer"
            >
              Retry Connection
            </button>
          </div>
        )}

        {error && (
          <div className="mb-4 flex items-center gap-2 rounded-lg border border-[#DC2626]/30 bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#DC2626]">
            <XCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {resetNotice && (
          <div className="mb-4 flex items-start gap-2 rounded-lg border border-[#15803D]/30 bg-[#ECFDF5] px-3.5 py-2.5 text-xs font-medium text-[#15803D]">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{resetNotice}</span>
          </div>
        )}

        {forgotMode ? (
          resetStep === 'request' ? (
            <form onSubmit={handleSendResetCode} className="space-y-4">
              <p className="text-sm leading-relaxed text-[#5C6470]">
                Request a 6-digit verification code to your configured recovery email
                {maskedRecoveryEmail ? ` (${maskedRecoveryEmail})` : ''}.
              </p>

              {!emailDeliveryConfigured && (
                <p className="rounded-lg border border-[#D97706]/30 bg-[#FFFBEB] px-3.5 py-2.5 text-xs text-[#92400E]">
                  Email delivery is not configured yet. Add <span className="font-mono">RESEND_API_KEY</span> or SMTP secrets in Settings → Secrets to send codes.
                </p>
              )}

              <div>
                <label
                  htmlFor="reset-identifier"
                  className="mb-1.5 block text-xs font-semibold text-[#141923]"
                >
                  Admin Username or Recovery Email
                </label>
                <input
                  id="reset-identifier"
                  type="text"
                  value={resetIdentifier}
                  onChange={(e) => {
                    setResetIdentifier(e.target.value);
                    setError(null);
                  }}
                  placeholder="Enter username or email"
                  className="w-full rounded-lg border border-[#D8D8D2] bg-[#FAFAF8] px-3.5 py-2.5 text-sm text-[#141923] placeholder:text-[#8B929E] focus:border-[#141923] focus:bg-white focus:outline-none"
                  autoFocus
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#C81E1E] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#A81818] disabled:opacity-50 cursor-pointer"
              >
                <Mail className="h-4 w-4" />
                {submitting ? 'Sending Code...' : 'Send Verification Code'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setForgotMode(false);
                  setError(null);
                  setResetNotice(null);
                }}
                className="block w-full text-center text-xs font-semibold text-[#5C6470] hover:text-[#141923] cursor-pointer"
              >
                Back to Sign In
              </button>
            </form>
          ) : (
            <form onSubmit={handleConfirmReset} className="space-y-4">
              <div>
                <label
                  htmlFor="reset-code"
                  className="mb-1.5 block text-xs font-semibold text-[#141923]"
                >
                  6-Digit Verification Code
                </label>
                <input
                  id="reset-code"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={resetCode}
                  onChange={(e) => {
                    setResetCode(e.target.value.replace(/\D/g, ''));
                    setError(null);
                  }}
                  placeholder="123456"
                  className="w-full rounded-lg border border-[#D8D8D2] bg-[#FAFAF8] px-3.5 py-2.5 text-center font-mono text-lg font-bold tracking-[0.35em] text-[#141923] placeholder:tracking-normal placeholder:font-sans placeholder:text-sm placeholder:font-normal placeholder:text-[#8B929E] focus:border-[#141923] focus:bg-white focus:outline-none"
                  autoFocus
                />
              </div>

              <div>
                <label
                  htmlFor="reset-new-password"
                  className="mb-1.5 block text-xs font-semibold text-[#141923]"
                >
                  New Admin Password
                </label>
                <input
                  id="reset-new-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setError(null);
                  }}
                  placeholder="Minimum 6 characters"
                  className="w-full rounded-lg border border-[#D8D8D2] bg-[#FAFAF8] px-3.5 py-2.5 text-sm text-[#141923] placeholder:text-[#8B929E] focus:border-[#141923] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="reset-confirm-password"
                  className="mb-1.5 block text-xs font-semibold text-[#141923]"
                >
                  Confirm New Password
                </label>
                <input
                  id="reset-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    setError(null);
                  }}
                  placeholder="Re-enter new password"
                  className="w-full rounded-lg border border-[#D8D8D2] bg-[#FAFAF8] px-3.5 py-2.5 text-sm text-[#141923] placeholder:text-[#8B929E] focus:border-[#141923] focus:bg-white focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#C81E1E] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#A81818] disabled:opacity-50 cursor-pointer"
              >
                <ShieldCheck className="h-4 w-4" />
                {submitting ? 'Updating Password...' : 'Verify Code & Reset Password'}
              </button>

              <div className="flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setResetStep('request');
                    setError(null);
                  }}
                  className="font-semibold text-[#5C6470] hover:text-[#141923] cursor-pointer"
                >
                  Request New Code
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setForgotMode(false);
                    setError(null);
                  }}
                  className="font-semibold text-[#5C6470] hover:text-[#141923] cursor-pointer"
                >
                  Back to Sign In
                </button>
              </div>
            </form>
          )
        ) : (
          <>
            <p className="mb-6 text-sm leading-relaxed text-[#5C6470]">
              {isSetupMode
                ? 'Create an admin username, recovery email, and password to protect ball calling, winning pattern changes, and card management.'
                : 'Enter your admin username and password to unlock ball calling, pattern rules, and claim verification.'}
            </p>

            <form onSubmit={handleLoginOrSetup} className="space-y-4">
              <div>
                <label
                  htmlFor="admin-username"
                  className="mb-1.5 block text-xs font-semibold text-[#141923]"
                >
                  Admin Username
                </label>
                <div className="relative">
                  <User
                    className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8B929E]"
                    aria-hidden="true"
                  />
                  <input
                    id="admin-username"
                    type="text"
                    value={username}
                    onChange={(e) => {
                      setUsername(e.target.value);
                      setError(null);
                    }}
                    autoComplete="username"
                    placeholder={isSetupMode ? 'e.g. halladmin' : 'Enter admin username'}
                    className="w-full rounded-lg border border-[#D8D8D2] bg-[#FAFAF8] py-2.5 pr-3.5 pl-9 text-sm text-[#141923] placeholder:text-[#8B929E] focus:border-[#141923] focus:bg-white focus:outline-none"
                    autoFocus
                  />
                </div>
              </div>

              {isSetupMode && (
                <div>
                  <label
                    htmlFor="admin-recovery-email"
                    className="mb-1.5 block text-xs font-semibold text-[#141923]"
                  >
                    Recovery Email (for password reset codes)
                  </label>
                  <div className="relative">
                    <Mail
                      className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8B929E]"
                      aria-hidden="true"
                    />
                    <input
                      id="admin-recovery-email"
                      type="email"
                      value={recoveryEmail}
                      onChange={(e) => {
                        setRecoveryEmail(e.target.value);
                        setError(null);
                      }}
                      autoComplete="email"
                      placeholder="admin@example.com"
                      className="w-full rounded-lg border border-[#D8D8D2] bg-[#FAFAF8] py-2.5 pr-3.5 pl-9 text-sm text-[#141923] placeholder:text-[#8B929E] focus:border-[#141923] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="admin-password"
                  className="mb-1.5 block text-xs font-semibold text-[#141923]"
                >
                  {isSetupMode ? 'New Admin Password' : 'Admin Password'}
                </label>
                <div className="relative">
                  <input
                    id="admin-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setError(null);
                    }}
                    autoComplete={isSetupMode ? 'new-password' : 'current-password'}
                    placeholder={isSetupMode ? 'Minimum 6 characters' : 'Enter password'}
                    className="w-full rounded-lg border border-[#D8D8D2] bg-[#FAFAF8] py-2.5 pr-10 pl-3.5 text-sm text-[#141923] placeholder:text-[#8B929E] focus:border-[#141923] focus:bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 p-1 text-[#5C6470] hover:text-[#141923] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {isSetupMode && (
                <div>
                  <label
                    htmlFor="admin-confirm-password"
                    className="mb-1.5 block text-xs font-semibold text-[#141923]"
                  >
                    Confirm Admin Password
                  </label>
                  <input
                    id="admin-confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      setError(null);
                    }}
                    autoComplete="new-password"
                    placeholder="Re-enter password"
                    className="w-full rounded-lg border border-[#D8D8D2] bg-[#FAFAF8] px-3.5 py-2.5 text-sm text-[#141923] placeholder:text-[#8B929E] focus:border-[#141923] focus:bg-white focus:outline-none"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#C81E1E] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#A81818] disabled:opacity-50 cursor-pointer"
              >
                <ShieldCheck className="h-4 w-4" />
                {submitting
                  ? isSetupMode
                    ? 'Creating Account...'
                    : 'Verifying...'
                  : isSetupMode
                    ? 'Save Credentials & Unlock'
                    : 'Unlock Admin Control'}
              </button>
            </form>

            {!isSetupMode && mode === 'claimed' && (
              <div className="mt-4 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setForgotMode(true);
                    setResetStep('request');
                    setResetIdentifier(username);
                    setError(null);
                    setResetNotice(null);
                  }}
                  className="text-xs font-semibold text-[#C81E1E] hover:underline underline-offset-4 cursor-pointer"
                >
                  {hasRecoveryEmail
                    ? 'Forgot password? Reset with email code'
                    : 'Reset password via recovery email'}
                </button>
              </div>
            )}
          </>
        )}

        <div className="mt-5 border-t border-[#EEEEEA] pt-4 text-center">
          <button
            type="button"
            onClick={onReturnToChecker}
            className="text-xs font-semibold text-[#5C6470] hover:text-[#141923] hover:underline underline-offset-4 cursor-pointer"
          >
            Return to Card Checker
          </button>
        </div>
      </div>
    </main>
  );
};
