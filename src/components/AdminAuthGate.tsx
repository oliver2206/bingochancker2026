import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  MailCheck,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  User,
  UserPlus,
  XCircle,
} from 'lucide-react';
import type { AdminAuthState } from '../hooks/useBingoGame';
import {
  ADMIN_USERNAME,
  BOOTSTRAPPED_ADMIN_EMAIL,
  FIREBASE_PROJECT_ID,
  getFriendlyFirestoreError,
} from '../firebase';

type AuthGateMode = 'signin' | 'register' | 'reset';

interface AdminAuthGateProps {
  authState: AdminAuthState;
  onLoginWithCredentials: (usernameOrEmail: string, password: string) => Promise<void>;
  onLoginWithGoogle: () => Promise<void>;
  onRegisterCredentials: (usernameOrEmail: string, password: string) => Promise<void>;
  onSendPasswordReset: (usernameOrEmail: string) => Promise<string>;
  onResendVerification: () => Promise<void>;
  onReloadVerification: () => Promise<boolean>;
  onRetrySession: () => void;
  onLogout: () => Promise<void>;
  onReturnToChecker: () => void;
}

export const AdminAuthGate: React.FC<AdminAuthGateProps> = ({
  authState,
  onLoginWithCredentials,
  onLoginWithGoogle,
  onRegisterCredentials,
  onSendPasswordReset,
  onResendVerification,
  onReloadVerification,
  onRetrySession,
  onLogout,
  onReturnToChecker,
}) => {
  const [mode, setMode] = useState<AuthGateMode>('signin');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isProviderDisabled, setIsProviderDisabled] = useState(false);
  const [isUnauthorizedDomain, setIsUnauthorizedDomain] = useState(false);
  const [copiedUid, setCopiedUid] = useState(false);
  const [copiedDomain, setCopiedDomain] = useState(false);

  const currentHost = typeof window !== 'undefined' ? window.location.hostname : '';
  const needsEmailVerification = authState.signedIn && !authState.emailVerified;

  useEffect(() => {
    if (!needsEmailVerification) return;
    const timer = window.setInterval(() => {
      void onReloadVerification().catch(() => {
        // Ignore transient polling failures
      });
    }, 4000);
    return () => window.clearInterval(timer);
  }, [needsEmailVerification, onReloadVerification]);

  const switchMode = (nextMode: AuthGateMode) => {
    setMode(nextMode);
    setError(null);
    setFeedback(null);
    setIsProviderDisabled(false);
    setIsUnauthorizedDomain(false);
    setPassword('');
    setConfirmPassword('');
    if (nextMode === 'register' && !username.trim()) {
      setUsername(ADMIN_USERNAME);
    }
  };

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    setIsProviderDisabled(false);
    setIsUnauthorizedDomain(false);

    if (!username.trim()) {
      setError('Enter your admin username.');
      return;
    }
    if (!password) {
      setError('Enter your admin password.');
      return;
    }

    setSubmitting(true);
    try {
      await onLoginWithCredentials(username, password);
    } catch (err: unknown) {
      const raw = err instanceof Error ? err.message : String(err);
      if (raw.includes('auth/operation-not-allowed')) {
        setIsProviderDisabled(true);
      }
      setError(getFriendlyFirestoreError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setFeedback(null);
    setIsUnauthorizedDomain(false);
    setSubmitting(true);
    try {
      await onLoginWithGoogle();
    } catch (err: unknown) {
      const raw = err instanceof Error ? err.message : String(err);
      if (raw.includes('auth/unauthorized-domain')) {
        setIsUnauthorizedDomain(true);
      }
      setError(getFriendlyFirestoreError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    setIsProviderDisabled(false);

    if (!username.trim()) {
      setError(`Enter admin username "${ADMIN_USERNAME}".`);
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await onRegisterCredentials(username, password);
      setFeedback(`Admin account created. A verification link was sent to ${BOOTSTRAPPED_ADMIN_EMAIL}.`);
    } catch (err: unknown) {
      const raw = err instanceof Error ? err.message : String(err);
      if (raw.includes('auth/operation-not-allowed')) {
        setIsProviderDisabled(true);
      }
      setError(getFriendlyFirestoreError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    setIsProviderDisabled(false);

    const target = username.trim() || ADMIN_USERNAME;
    setSubmitting(true);
    try {
      const msg = await onSendPasswordReset(target);
      setFeedback(msg);
    } catch (err: unknown) {
      const raw = err instanceof Error ? err.message : String(err);
      if (raw.includes('auth/operation-not-allowed')) {
        setIsProviderDisabled(true);
      }
      setError(getFriendlyFirestoreError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    setError(null);
    setFeedback(null);
    setSubmitting(true);
    try {
      await onResendVerification();
      setFeedback(`Verification link sent to ${authState.email ?? BOOTSTRAPPED_ADMIN_EMAIL}.`);
    } catch (err: unknown) {
      setError(getFriendlyFirestoreError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRefreshVerification = async () => {
    setError(null);
    setFeedback(null);
    setSubmitting(true);
    try {
      const verified = await onReloadVerification();
      if (!verified) {
        setError('Email is not verified yet. Open the verification link in your inbox, then click Refresh again.');
      }
    } catch (err: unknown) {
      setError(getFriendlyFirestoreError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyDomain = async () => {
    if (!currentHost) return;
    try {
      await navigator.clipboard.writeText(currentHost);
      setCopiedDomain(true);
      window.setTimeout(() => setCopiedDomain(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleCopyUid = async () => {
    if (!authState.uid) return;
    try {
      await navigator.clipboard.writeText(authState.uid);
      setCopiedUid(true);
      window.setTimeout(() => setCopiedUid(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  if (authState.loading) {
    return (
      <main className="mx-auto flex max-w-[460px] px-4 py-16 sm:px-6">
        <div className="w-full rounded-xl border border-[#E4E4E0] bg-white p-8 text-center">
          <p className="text-sm font-medium text-[#5C6470]">Checking admin session...</p>
        </div>
      </main>
    );
  }

  const isAdminSessionBlocked =
    authState.signedIn &&
    authState.emailVerified &&
    authState.isAdmin &&
    !authState.authenticated;

  const isUnauthorizedSignedIn =
    authState.signedIn &&
    authState.emailVerified &&
    !authState.isAdmin &&
    !authState.authenticated;

  const heading = needsEmailVerification
    ? 'Verify Admin Email'
    : isAdminSessionBlocked
      ? 'Admin Session Sync'
      : isUnauthorizedSignedIn
        ? 'Admin Access Required'
        : mode === 'register'
          ? 'First-Time Admin Setup'
          : mode === 'reset'
            ? 'Reset Admin Password'
            : 'Admin Sign In';

  return (
    <main className="mx-auto flex max-w-[460px] px-4 py-12 sm:px-6 sm:py-16">
      <div className="w-full rounded-xl border border-[#E4E4E0] bg-white p-6 sm:p-8">
        <div className="mb-6 flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#141923] text-white">
            {needsEmailVerification ? (
              <MailCheck className="h-5 w-5" />
            ) : isAdminSessionBlocked || isUnauthorizedSignedIn ? (
              <ShieldAlert className="h-5 w-5" />
            ) : mode === 'register' ? (
              <UserPlus className="h-5 w-5" />
            ) : mode === 'reset' ? (
              <KeyRound className="h-5 w-5" />
            ) : (
              <Lock className="h-5 w-5" />
            )}
          </div>
          <div>
            <p className="text-xs font-medium text-[#5C6470]">Restricted Console</p>
            <h1 className="mt-0.5 font-display text-2xl font-bold tracking-tight text-[#141923]">
              {heading}
            </h1>
          </div>
        </div>

        {authState.sessionNotice && !error && (
          <div className="mb-4 flex items-start gap-2 rounded-lg border border-[#D97706]/35 bg-[#FFFBEB] px-3.5 py-2.5 text-xs font-medium text-[#92400E]">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{authState.sessionNotice}</span>
          </div>
        )}

        {feedback && (
          <div className="mb-4 flex items-start gap-2 rounded-lg border border-[#15803D]/30 bg-[#ECFDF5] px-3.5 py-2.5 text-xs font-medium text-[#15803D]">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{feedback}</span>
          </div>
        )}

        {error && (
          <div className="mb-4 rounded-lg border border-[#DC2626]/30 bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#DC2626]">
            <div className="flex items-start gap-2">
              <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
            {isProviderDisabled && (
              <div className="mt-2.5 space-y-1.5 border-t border-[#DC2626]/20 pt-2.5 text-[#141923]">
                <p className="text-[11px] leading-relaxed text-[#5C6470]">
                  In Firebase Console, open <span className="font-semibold">Authentication → Sign-in method</span>, enable <span className="font-semibold">Email/Password</span>, and click <span className="font-semibold">Save</span>.
                </p>
                <a
                  href={`https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/authentication/providers`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#C81E1E] hover:underline underline-offset-4"
                >
                  Open Firebase Sign-In Providers
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            )}
            {isUnauthorizedDomain && currentHost && (
              <div className="mt-2.5 space-y-2 border-t border-[#DC2626]/20 pt-2.5 text-[#141923]">
                <div className="flex items-center justify-between gap-2 rounded-md border border-[#E4E4E0] bg-white px-2.5 py-1.5">
                  <span className="truncate font-mono text-[11px]">{currentHost}</span>
                  <button
                    type="button"
                    onClick={() => void handleCopyDomain()}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#141923] hover:text-[#C81E1E] shrink-0 cursor-pointer"
                  >
                    {copiedDomain ? (
                      <>
                        <Check className="h-3 w-3 text-[#15803D]" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        Copy Domain
                      </>
                    )}
                  </button>
                </div>
                <a
                  href={`https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/authentication/settings`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#C81E1E] hover:underline underline-offset-4"
                >
                  Open Firebase Authorized Domains
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            )}
          </div>
        )}

        {needsEmailVerification ? (
          <div className="space-y-4">
            <div className="rounded-lg border border-[#D97706]/35 bg-[#FFFBEB] px-3.5 py-3 text-xs text-[#92400E]">
              <p className="font-semibold">
                One-time email verification required to unlock Admin Control.
              </p>
              <p className="mt-1 leading-relaxed">
                Signed in as <span className="font-semibold">{authState.email}</span>. Open the
                verification link sent to your Gmail (check <span className="font-semibold">Spam</span> or{' '}
                <span className="font-semibold">Promotions</span> if you don&apos;t see it) — this
                page updates automatically once verified.
              </p>
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleRefreshVerification()}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#C81E1E] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#A81818] disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {submitting ? 'Checking...' : "I've Verified — Refresh"}
              </button>

              <div className="flex gap-2.5">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleResendVerification()}
                  className="flex-1 rounded-lg border border-[#D8D8D2] bg-white px-3.5 py-2 text-xs font-semibold text-[#141923] hover:bg-[#F4F4F0] disabled:opacity-50 cursor-pointer"
                >
                  Send Verification Email
                </button>
                <button
                  type="button"
                  onClick={() => void onLogout()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#D8D8D2] bg-white px-3.5 py-2 text-xs font-semibold text-[#5C6470] hover:bg-[#F4F4F0] hover:text-[#141923] cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign Out
                </button>
              </div>
            </div>
          </div>
        ) : isAdminSessionBlocked ? (
          <div className="space-y-4">
            <div className="rounded-lg border border-[#D97706]/35 bg-[#FFFBEB] px-3.5 py-3 text-xs text-[#92400E]">
              <p className="font-semibold">
                Signed in as verified admin ({authState.email ?? 'Admin'}), but device session verification did not complete.
              </p>
              <p className="mt-1 leading-relaxed">
                {authState.sessionError ??
                  'Could not confirm this device session with Firestore. Click Retry Session Unlock below.'}
              </p>
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={onRetrySession}
                className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#C81E1E] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#A81818] cursor-pointer"
              >
                <RefreshCw className="h-4 w-4" />
                Retry Session Unlock
              </button>
              <button
                type="button"
                onClick={() => void onLogout()}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#D8D8D2] bg-white px-4 py-2.5 text-xs font-semibold text-[#5C6470] hover:bg-[#F4F4F0] hover:text-[#141923] cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </div>
          </div>
        ) : isUnauthorizedSignedIn ? (
          <div className="space-y-4">
            <div className="rounded-lg border border-[#D97706]/35 bg-[#FFFBEB] px-3.5 py-3 text-xs text-[#92400E]">
              <p className="font-semibold">This account is not authorized as an admin.</p>
              <p className="mt-1 leading-relaxed">
                Signed in as{' '}
                <span className="font-semibold">{authState.email ?? 'Unknown email'}</span>. Sign
                out and log in with admin username <span className="font-semibold">{ADMIN_USERNAME}</span> ({BOOTSTRAPPED_ADMIN_EMAIL}), or ask the owner to add your UID in Admin Settings.
              </p>
              {authState.uid && (
                <div className="mt-2.5 flex items-center justify-between gap-2 rounded-md border border-[#D97706]/25 bg-white px-2.5 py-1.5">
                  <span className="truncate font-mono text-[11px] text-[#141923]">
                    UID: {authState.uid}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopyUid()}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#141923] hover:text-[#C81E1E] shrink-0 cursor-pointer"
                  >
                    {copiedUid ? (
                      <>
                        <Check className="h-3 w-3 text-[#15803D]" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        Copy UID
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleGoogleSignIn()}
                className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#C81E1E] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#A81818] disabled:opacity-50 cursor-pointer"
              >
                <ShieldCheck className="h-4 w-4" />
                {submitting ? 'Switching...' : 'Switch Google Account'}
              </button>
              <button
                type="button"
                onClick={() => void onLogout()}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#D8D8D2] bg-white px-4 py-2.5 text-xs font-semibold text-[#5C6470] hover:bg-[#F4F4F0] hover:text-[#141923] cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </div>
          </div>
        ) : mode === 'register' ? (
          <form onSubmit={handleRegisterSubmit} className="space-y-4">
            <p className="text-sm leading-relaxed text-[#5C6470]">
              Create the Firebase Email/Password login for owner username{' '}
              <span className="font-semibold text-[#141923]">{ADMIN_USERNAME}</span>.
            </p>

            <div>
              <label
                htmlFor="admin-register-username"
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
                  id="admin-register-username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    setError(null);
                  }}
                  placeholder={ADMIN_USERNAME}
                  className="w-full rounded-lg border border-[#D8D8D2] bg-[#FAFAF8] py-2.5 pr-3 pl-9 text-sm text-[#141923] placeholder:text-[#8B929E] focus:border-[#141923] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="admin-register-password"
                className="mb-1.5 block text-xs font-semibold text-[#141923]"
              >
                New Password
              </label>
              <div className="relative">
                <input
                  id="admin-register-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setError(null);
                  }}
                  placeholder="At least 6 characters"
                  className="w-full rounded-lg border border-[#D8D8D2] bg-[#FAFAF8] py-2.5 pr-10 pl-3 text-sm text-[#141923] placeholder:text-[#8B929E] focus:border-[#141923] focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-[#5C6470] hover:text-[#141923] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="admin-register-confirm"
                className="mb-1.5 block text-xs font-semibold text-[#141923]"
              >
                Confirm Password
              </label>
              <input
                id="admin-register-confirm"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  setError(null);
                }}
                placeholder="Re-enter password"
                className="w-full rounded-lg border border-[#D8D8D2] bg-[#FAFAF8] px-3 py-2.5 text-sm text-[#141923] placeholder:text-[#8B929E] focus:border-[#141923] focus:bg-white focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#C81E1E] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#A81818] disabled:opacity-50 cursor-pointer"
            >
              <UserPlus className="h-4 w-4" />
              {submitting ? 'Creating Account...' : 'Create Admin Login'}
            </button>

            <div className="text-center">
              <button
                type="button"
                onClick={() => switchMode('signin')}
                className="text-xs font-semibold text-[#5C6470] hover:text-[#141923] hover:underline underline-offset-4 cursor-pointer"
              >
                Back to Admin Sign In
              </button>
            </div>
          </form>
        ) : mode === 'reset' ? (
          <form onSubmit={handleResetSubmit} className="space-y-4">
            <p className="text-sm leading-relaxed text-[#5C6470]">
              Send a Firebase password reset email to the owner recovery address for{' '}
              <span className="font-semibold text-[#141923]">{ADMIN_USERNAME}</span>.
            </p>

            <div>
              <label
                htmlFor="admin-reset-username"
                className="mb-1.5 block text-xs font-semibold text-[#141923]"
              >
                Admin Username or Email
              </label>
              <div className="relative">
                <User
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8B929E]"
                  aria-hidden="true"
                />
                <input
                  id="admin-reset-username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    setError(null);
                  }}
                  placeholder={ADMIN_USERNAME}
                  className="w-full rounded-lg border border-[#D8D8D2] bg-[#FAFAF8] py-2.5 pr-3 pl-9 text-sm text-[#141923] placeholder:text-[#8B929E] focus:border-[#141923] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#C81E1E] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#A81818] disabled:opacity-50 cursor-pointer"
            >
              <KeyRound className="h-4 w-4" />
              {submitting ? 'Sending Reset Link...' : 'Send Reset Email'}
            </button>

            <div className="text-center">
              <button
                type="button"
                onClick={() => switchMode('signin')}
                className="text-xs font-semibold text-[#5C6470] hover:text-[#141923] hover:underline underline-offset-4 cursor-pointer"
              >
                Back to Admin Sign In
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            <p className="text-sm leading-relaxed text-[#5C6470]">
              Sign in with your authorized Google account or admin username & password.
            </p>

            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleGoogleSignIn()}
              className="flex w-full items-center justify-center gap-2.5 rounded-lg bg-[#C81E1E] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#A81818] disabled:opacity-50 cursor-pointer"
            >
              <ShieldCheck className="h-4 w-4" />
              {submitting ? 'Signing in...' : 'Sign in with Google'}
            </button>

            <div className="relative flex py-1 items-center">
              <div className="flex-grow border-t border-[#EEEEEA]"></div>
              <span className="flex-shrink mx-3 text-xs text-[#8B929E]">or username & password</span>
              <div className="flex-grow border-t border-[#EEEEEA]"></div>
            </div>

            <form onSubmit={handleSignInSubmit} className="space-y-3.5">
              <div>
                <label
                  htmlFor="admin-login-username"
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
                    id="admin-login-username"
                    type="text"
                    autoComplete="username"
                    value={username}
                    onChange={(e) => {
                      setUsername(e.target.value);
                      setError(null);
                    }}
                    placeholder={ADMIN_USERNAME}
                    className="w-full rounded-lg border border-[#D8D8D2] bg-[#FAFAF8] py-2 pr-3 pl-9 text-sm text-[#141923] placeholder:text-[#8B929E] focus:border-[#141923] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="admin-login-password"
                  className="mb-1.5 block text-xs font-semibold text-[#141923]"
                >
                  Admin Password
                </label>
                <div className="relative">
                  <input
                    id="admin-login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setError(null);
                    }}
                    placeholder="Enter password"
                    className="w-full rounded-lg border border-[#D8D8D2] bg-[#FAFAF8] py-2 pr-10 pl-3 text-sm text-[#141923] placeholder:text-[#8B929E] focus:border-[#141923] focus:bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-[#5C6470] hover:text-[#141923] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#141923] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#242B38] disabled:opacity-50 cursor-pointer"
              >
                {submitting ? 'Signing in...' : 'Unlock with Password'}
              </button>

              <div className="flex items-center justify-between pt-1 text-xs">
                <button
                  type="button"
                  onClick={() => switchMode('reset')}
                  className="font-semibold text-[#C81E1E] hover:underline underline-offset-4 cursor-pointer"
                >
                  Forgot password?
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('register')}
                  className="font-semibold text-[#5C6470] hover:text-[#141923] hover:underline underline-offset-4 cursor-pointer"
                >
                  First-time setup
                </button>
              </div>
            </form>
          </div>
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
