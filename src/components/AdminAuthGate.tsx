import React, { useState } from 'react';
import { Check, Copy, Lock, LogOut, ShieldAlert, ShieldCheck, XCircle } from 'lucide-react';
import type { AdminAuthState } from '../hooks/useBingoGame';
import { BOOTSTRAPPED_ADMIN_EMAIL, getFriendlyFirestoreError } from '../firebase';

interface AdminAuthGateProps {
  authState: AdminAuthState;
  onLoginWithGoogle: () => Promise<void>;
  onLogout: () => Promise<void>;
  onReturnToChecker: () => void;
}

export const AdminAuthGate: React.FC<AdminAuthGateProps> = ({
  authState,
  onLoginWithGoogle,
  onLogout,
  onReturnToChecker,
}) => {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedUid, setCopiedUid] = useState(false);

  const handleGoogleSignIn = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await onLoginWithGoogle();
    } catch (err: unknown) {
      setError(getFriendlyFirestoreError(err));
    } finally {
      setSubmitting(false);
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
          <p className="text-sm font-medium text-[#5C6470]">Checking Firebase session...</p>
        </div>
      </main>
    );
  }

  const isUnauthorizedSignedIn = authState.signedIn && !authState.authenticated;

  return (
    <main className="mx-auto flex max-w-[460px] px-4 py-12 sm:px-6 sm:py-16">
      <div className="w-full rounded-xl border border-[#E4E4E0] bg-white p-6 sm:p-8">
        <div className="mb-6 flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#141923] text-white">
            {isUnauthorizedSignedIn ? (
              <ShieldAlert className="h-5 w-5" />
            ) : (
              <Lock className="h-5 w-5" />
            )}
          </div>
          <div>
            <p className="text-xs font-medium text-[#5C6470]">Restricted Console</p>
            <h1 className="mt-0.5 font-display text-2xl font-bold tracking-tight text-[#141923]">
              {isUnauthorizedSignedIn ? 'Admin Access Required' : 'Admin Sign In'}
            </h1>
          </div>
        </div>

        {error && (
          <div className="mb-4 flex items-start gap-2 rounded-lg border border-[#DC2626]/30 bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#DC2626]">
            <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {isUnauthorizedSignedIn ? (
          <div className="space-y-4">
            <div className="rounded-lg border border-[#D97706]/35 bg-[#FFFBEB] px-3.5 py-3 text-xs text-[#92400E]">
              <p className="font-semibold">This Google account is not authorized as an admin.</p>
              <p className="mt-1 leading-relaxed">
                Signed in as{' '}
                <span className="font-semibold">{authState.email ?? 'Unknown email'}</span>. Sign
                in with the owner account ({BOOTSTRAPPED_ADMIN_EMAIL}) or ask the owner to add your
                Firebase UID in Admin Settings.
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
        ) : (
          <>
            <p className="mb-6 text-sm leading-relaxed text-[#5C6470]">
              Sign in with your authorized Google account to unlock ball calling, winning pattern
              rules, card management, and live claim verification.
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

            <p className="mt-3 text-center text-xs text-[#8B929E]">
              Owner account: <span className="font-medium text-[#5C6470]">{BOOTSTRAPPED_ADMIN_EMAIL}</span>
            </p>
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
