import React, { useEffect, useState } from 'react';
import { CheckCircle2, KeyRound, Mail, ShieldCheck, User, X, XCircle } from 'lucide-react';
import type { AdminAccountDetails } from '../hooks/useBingoGame';

interface AdminSettingsModalProps {
  open: boolean;
  onClose: () => void;
  onLoadAccount: () => Promise<AdminAccountDetails>;
  onUpdateAccount: (username: string, recoveryEmail: string) => Promise<AdminAccountDetails>;
  onRequestEmailCode: () => Promise<{ sentTo: string | null; expiresInMinutes: number }>;
  onChangePassword: (payload: {
    method: 'current_password' | 'email_code';
    currentPassword?: string;
    code?: string;
    newPassword: string;
    confirmPassword: string;
  }) => Promise<string>;
}

export const AdminSettingsModal: React.FC<AdminSettingsModalProps> = ({
  open,
  onClose,
  onLoadAccount,
  onUpdateAccount,
  onRequestEmailCode,
  onChangePassword,
}) => {
  const [account, setAccount] = useState<AdminAccountDetails | null>(null);
  const [loadingAccount, setLoadingAccount] = useState(false);

  const [usernameDraft, setUsernameDraft] = useState('');
  const [emailDraft, setEmailDraft] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [pwMethod, setPwMethod] = useState<'email_code' | 'current_password'>('email_code');
  const [currentPassword, setCurrentPassword] = useState('');
  const [emailCode, setEmailCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [sendingCode, setSendingCode] = useState(false);
  const [codeFeedback, setCodeFeedback] = useState<string | null>(null);
  const [savingPassword, setSavingPassword] = useState(false);
  const [pwFeedback, setPwFeedback] = useState<string | null>(null);
  const [pwError, setPwError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setLoadingAccount(true);
    setProfileError(null);
    setProfileFeedback(null);
    setPwError(null);
    setPwFeedback(null);
    setCodeFeedback(null);

    void onLoadAccount()
      .then((details) => {
        setAccount(details);
        setUsernameDraft(details.username);
        setEmailDraft(details.recoveryEmail);
      })
      .catch((err: unknown) => {
        setProfileError(err instanceof Error ? err.message : 'Unable to load admin settings.');
      })
      .finally(() => {
        setLoadingAccount(false);
      });
  }, [open, onLoadAccount]);

  if (!open) return null;

  const isEnvManaged = account?.mode === 'env';

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    setProfileFeedback(null);
    setSavingProfile(true);
    try {
      const updated = await onUpdateAccount(usernameDraft.trim(), emailDraft.trim());
      setAccount(updated);
      setUsernameDraft(updated.username);
      setEmailDraft(updated.recoveryEmail);
      setProfileFeedback('Admin account settings saved.');
    } catch (err: unknown) {
      setProfileError(err instanceof Error ? err.message : 'Could not update settings.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSendCode = async () => {
    setPwError(null);
    setPwFeedback(null);
    setCodeFeedback(null);
    setSendingCode(true);
    try {
      const res = await onRequestEmailCode();
      setCodeFeedback(
        `6-digit verification code sent to ${res.sentTo ?? 'your recovery email'}. Expires in ${res.expiresInMinutes} minutes.`
      );
    } catch (err: unknown) {
      setPwError(err instanceof Error ? err.message : 'Failed to send verification code.');
    } finally {
      setSendingCode(false);
    }
  };

  const handleSubmitPasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError(null);
    setPwFeedback(null);

    if (pwMethod === 'email_code' && !/^\d{6}$/.test(emailCode.trim())) {
      setPwError('Enter the 6-digit verification code from your email.');
      return;
    }
    if (pwMethod === 'current_password' && !currentPassword) {
      setPwError('Enter your current admin password.');
      return;
    }
    if (newPassword.length < 6) {
      setPwError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError('New passwords do not match.');
      return;
    }

    setSavingPassword(true);
    try {
      const message = await onChangePassword({
        method: pwMethod,
        currentPassword: pwMethod === 'current_password' ? currentPassword : undefined,
        code: pwMethod === 'email_code' ? emailCode.trim() : undefined,
        newPassword,
        confirmPassword,
      });
      setPwFeedback(message);
      setCurrentPassword('');
      setEmailCode('');
      setNewPassword('');
      setConfirmPassword('');
      setCodeFeedback(null);
    } catch (err: unknown) {
      setPwError(err instanceof Error ? err.message : 'Could not change password.');
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-settings-title"
    >
      <div className="max-h-[90vh] w-full max-w-[560px] overflow-y-auto rounded-xl border border-[#E4E4E0] bg-white p-6">
        <div className="flex items-start justify-between gap-4 border-b border-[#EEEEEA] pb-4">
          <div>
            <p className="text-xs font-medium text-[#5C6470]">Admin Account & Security</p>
            <h2
              id="admin-settings-title"
              className="mt-0.5 font-display text-xl font-bold text-[#141923]"
            >
              Admin Settings
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close admin settings"
            className="rounded-lg p-1.5 text-[#5C6470] hover:bg-[#F1F1ED] hover:text-[#141923] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {loadingAccount ? (
          <p className="py-10 text-center text-sm text-[#5C6470]">Loading admin settings...</p>
        ) : (
          <div className="mt-5 space-y-6">
            {isEnvManaged && (
              <div className="rounded-lg border border-[#D97706]/30 bg-[#FFFBEB] px-4 py-3 text-xs leading-relaxed text-[#92400E]">
                Admin credentials are currently managed by the <span className="font-mono">ADMIN_PASSWORD</span> environment secret. Remove <span className="font-mono">ADMIN_PASSWORD</span> from Secrets to manage credentials and email password changes from this panel.
              </div>
            )}

            {/* Profile & Recovery Email Section */}
            <form onSubmit={handleSaveProfile} className="space-y-4">
              <h3 className="font-display text-sm font-bold text-[#141923]">
                Admin Profile & Recovery Email
              </h3>

              {profileError && (
                <div className="flex items-center gap-2 rounded-lg border border-[#DC2626]/30 bg-[#FEF2F2] px-3 py-2 text-xs font-medium text-[#DC2626]">
                  <XCircle className="h-4 w-4 shrink-0" />
                  <span>{profileError}</span>
                </div>
              )}

              {profileFeedback && (
                <div className="flex items-center gap-2 rounded-lg border border-[#15803D]/30 bg-[#ECFDF5] px-3 py-2 text-xs font-medium text-[#15803D]">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{profileFeedback}</span>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="settings-username"
                    className="mb-1.5 block text-xs font-semibold text-[#141923]"
                  >
                    Admin Username
                  </label>
                  <div className="relative">
                    <User
                      className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#8B929E]"
                      aria-hidden="true"
                    />
                    <input
                      id="settings-username"
                      type="text"
                      value={usernameDraft}
                      disabled={isEnvManaged}
                      onChange={(e) => {
                        setUsernameDraft(e.target.value);
                        setProfileError(null);
                        setProfileFeedback(null);
                      }}
                      className="w-full rounded-lg border border-[#D8D8D2] bg-[#FAFAF8] py-2 pr-3 pl-8.5 text-xs font-medium text-[#141923] focus:border-[#141923] focus:bg-white focus:outline-none disabled:opacity-60"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="settings-email"
                    className="mb-1.5 block text-xs font-semibold text-[#141923]"
                  >
                    Recovery Email
                  </label>
                  <div className="relative">
                    <Mail
                      className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#8B929E]"
                      aria-hidden="true"
                    />
                    <input
                      id="settings-email"
                      type="email"
                      value={emailDraft}
                      disabled={isEnvManaged || account?.recoveryEmailFromEnv}
                      onChange={(e) => {
                        setEmailDraft(e.target.value);
                        setProfileError(null);
                        setProfileFeedback(null);
                      }}
                      placeholder="admin@example.com"
                      className="w-full rounded-lg border border-[#D8D8D2] bg-[#FAFAF8] py-2 pr-3 pl-8.5 text-xs font-medium text-[#141923] placeholder:text-[#8B929E] focus:border-[#141923] focus:bg-white focus:outline-none disabled:opacity-60"
                    />
                  </div>
                </div>
              </div>

              {!isEnvManaged && (
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="rounded-lg bg-[#141923] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#242B38] disabled:opacity-50 cursor-pointer"
                  >
                    {savingProfile ? 'Saving...' : 'Save Account Details'}
                  </button>
                </div>
              )}
            </form>

            {/* Change Password Section */}
            <form
              onSubmit={handleSubmitPasswordChange}
              className="space-y-4 border-t border-[#EEEEEA] pt-5"
            >
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <h3 className="flex items-center gap-1.5 font-display text-sm font-bold text-[#141923]">
                  <KeyRound className="h-4 w-4 text-[#C81E1E]" />
                  Change Admin Password
                </h3>

                <div className="inline-flex rounded-lg border border-[#E4E4E0] bg-[#F7F7F5] p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setPwMethod('email_code');
                      setPwError(null);
                    }}
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      pwMethod === 'email_code'
                        ? 'bg-white text-[#141923] shadow-xs'
                        : 'text-[#5C6470] hover:text-[#141923]'
                    }`}
                  >
                    Email Code
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPwMethod('current_password');
                      setPwError(null);
                    }}
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      pwMethod === 'current_password'
                        ? 'bg-white text-[#141923] shadow-xs'
                        : 'text-[#5C6470] hover:text-[#141923]'
                    }`}
                  >
                    Current Password
                  </button>
                </div>
              </div>

              {pwError && (
                <div className="flex items-center gap-2 rounded-lg border border-[#DC2626]/30 bg-[#FEF2F2] px-3 py-2 text-xs font-medium text-[#DC2626]">
                  <XCircle className="h-4 w-4 shrink-0" />
                  <span>{pwError}</span>
                </div>
              )}

              {pwFeedback && (
                <div className="flex items-center gap-2 rounded-lg border border-[#15803D]/30 bg-[#ECFDF5] px-3 py-2 text-xs font-medium text-[#15803D]">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{pwFeedback}</span>
                </div>
              )}

              {codeFeedback && (
                <div className="flex items-start gap-2 rounded-lg border border-[#15803D]/30 bg-[#ECFDF5] px-3 py-2 text-xs font-medium text-[#15803D]">
                  <Mail className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{codeFeedback}</span>
                </div>
              )}

              {pwMethod === 'email_code' ? (
                <div className="space-y-3">
                  <div className="flex flex-col justify-between gap-2.5 rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] p-3 sm:flex-row sm:items-center">
                    <div className="text-xs text-[#5C6470]">
                      <p className="font-semibold text-[#141923]">
                        Target: {account?.recoveryEmail || 'No recovery email saved'}
                      </p>
                      {!account?.emailDeliveryConfigured && (
                        <p className="mt-0.5 text-[11px] text-[#92400E]">
                          Add <span className="font-mono">RESEND_API_KEY</span> or SMTP settings in Secrets to send email codes.
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={isEnvManaged || sendingCode || !account?.recoveryEmail}
                      onClick={() => void handleSendCode()}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#D8D8D2] bg-white px-3 py-1.5 text-xs font-semibold text-[#141923] hover:bg-[#F1F1ED] disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Mail className="h-3.5 w-3.5" />
                      {sendingCode ? 'Sending...' : 'Send 6-Digit Code'}
                    </button>
                  </div>

                  <div>
                    <label
                      htmlFor="settings-email-code"
                      className="mb-1.5 block text-xs font-semibold text-[#141923]"
                    >
                      6-Digit Email Verification Code
                    </label>
                    <input
                      id="settings-email-code"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      disabled={isEnvManaged}
                      value={emailCode}
                      onChange={(e) => {
                        setEmailCode(e.target.value.replace(/\D/g, ''));
                        setPwError(null);
                      }}
                      placeholder="Enter 6-digit code"
                      className="w-full rounded-lg border border-[#D8D8D2] bg-[#FAFAF8] px-3 py-2 font-mono text-sm font-bold tracking-[0.25em] text-[#141923] placeholder:font-sans placeholder:text-xs placeholder:font-normal placeholder:tracking-normal placeholder:text-[#8B929E] focus:border-[#141923] focus:bg-white focus:outline-none disabled:opacity-60"
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <label
                    htmlFor="settings-current-password"
                    className="mb-1.5 block text-xs font-semibold text-[#141923]"
                  >
                    Current Password
                  </label>
                  <input
                    id="settings-current-password"
                    type="password"
                    disabled={isEnvManaged}
                    value={currentPassword}
                    onChange={(e) => {
                      setCurrentPassword(e.target.value);
                      setPwError(null);
                    }}
                    placeholder="Enter current password"
                    className="w-full rounded-lg border border-[#D8D8D2] bg-[#FAFAF8] px-3 py-2 text-xs text-[#141923] focus:border-[#141923] focus:bg-white focus:outline-none disabled:opacity-60"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="settings-new-password"
                    className="mb-1.5 block text-xs font-semibold text-[#141923]"
                  >
                    New Password
                  </label>
                  <input
                    id="settings-new-password"
                    type="password"
                    disabled={isEnvManaged}
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      setPwError(null);
                    }}
                    placeholder="Minimum 6 characters"
                    className="w-full rounded-lg border border-[#D8D8D2] bg-[#FAFAF8] px-3 py-2 text-xs text-[#141923] focus:border-[#141923] focus:bg-white focus:outline-none disabled:opacity-60"
                  />
                </div>

                <div>
                  <label
                    htmlFor="settings-confirm-password"
                    className="mb-1.5 block text-xs font-semibold text-[#141923]"
                  >
                    Confirm New Password
                  </label>
                  <input
                    id="settings-confirm-password"
                    type="password"
                    disabled={isEnvManaged}
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      setPwError(null);
                    }}
                    placeholder="Re-enter new password"
                    className="w-full rounded-lg border border-[#D8D8D2] bg-[#FAFAF8] px-3 py-2 text-xs text-[#141923] focus:border-[#141923] focus:bg-white focus:outline-none disabled:opacity-60"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={isEnvManaged || savingPassword}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#C81E1E] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#A81818] disabled:opacity-45 cursor-pointer"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {savingPassword ? 'Updating...' : 'Update Password'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
