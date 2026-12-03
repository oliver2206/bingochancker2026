import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Laptop,
  LogOut,
  Plus,
  ShieldCheck,
  Smartphone,
  Trash2,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import type {
  AdminAuthState,
  AdminSessionRecord,
  DelegatedAdminRecord,
} from '../hooks/useBingoGame';
import { getFriendlyFirestoreError } from '../firebase';
import { BLUEPRINT_CONSTRAINTS, type BingoGameState } from '../lib/bingo';

export type AdminSettingsTab = 'devices' | 'preferences' | 'coadmins';

interface AdminSettingsModalProps {
  open: boolean;
  initialTab?: AdminSettingsTab;
  onClose: () => void;
  authState: AdminAuthState;
  gameState: BingoGameState;
  activeSessions: AdminSessionRecord[];
  onRevokeSession: (sessionId: string) => Promise<void>;
  onAuthorizeSession: (sessionId: string) => Promise<void>;
  onRemoveSession: (sessionId: string) => Promise<void>;
  onRevokeAllOtherSessions: () => Promise<number>;
  onUpdateSettings: (settings: {
    roundTitle?: string;
    freeSpaceEnabled?: boolean;
  }) => Promise<void>;
  onListDelegatedAdmins: () => Promise<DelegatedAdminRecord[]>;
  onAddDelegatedAdmin: (payload: {
    uid: string;
    email: string;
    displayName: string;
  }) => Promise<void>;
  onRemoveDelegatedAdmin: (uid: string) => Promise<void>;
  onChangePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  onSendPasswordReset: (usernameOrEmail: string) => Promise<string>;
}

function formatSessionTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Recently';
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return date.toLocaleDateString();
}

function isMobileDeviceLabel(label: string): boolean {
  return /iPhone|iPad|Android/i.test(label);
}

export const AdminSettingsModal: React.FC<AdminSettingsModalProps> = ({
  open,
  initialTab = 'devices',
  onClose,
  authState,
  gameState,
  activeSessions,
  onRevokeSession,
  onAuthorizeSession,
  onRemoveSession,
  onRevokeAllOtherSessions,
  onUpdateSettings,
  onListDelegatedAdmins,
  onAddDelegatedAdmin,
  onRemoveDelegatedAdmin,
  onChangePassword,
  onSendPasswordReset,
}) => {
  const [activeTab, setActiveTab] = useState<AdminSettingsTab>(initialTab);

  const [roundTitleDraft, setRoundTitleDraft] = useState(gameState.roundTitle);
  const [freeSpaceDraft, setFreeSpaceDraft] = useState(gameState.freeSpaceEnabled);
  const [savingGamePrefs, setSavingGamePrefs] = useState(false);
  const [prefsFeedback, setPrefsFeedback] = useState<string | null>(null);
  const [prefsError, setPrefsError] = useState<string | null>(null);

  const [sessionFeedback, setSessionFeedback] = useState<string | null>(null);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [busySessionId, setBusySessionId] = useState<string | null>(null);
  const [revokingAll, setRevokingAll] = useState(false);

  const [delegatedAdmins, setDelegatedAdmins] = useState<DelegatedAdminRecord[]>([]);
  const [loadingAdmins, setLoadingAdmins] = useState(false);
  const [newUid, setNewUid] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [savingAdmin, setSavingAdmin] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);
  const [adminFeedback, setAdminFeedback] = useState<string | null>(null);

  const [currentPasswordDraft, setCurrentPasswordDraft] = useState('');
  const [newPasswordDraft, setNewPasswordDraft] = useState('');
  const [confirmPasswordDraft, setConfirmPasswordDraft] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordFeedback, setPasswordFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setActiveTab(initialTab);
    setRoundTitleDraft(gameState.roundTitle);
    setFreeSpaceDraft(gameState.freeSpaceEnabled);
    setPrefsError(null);
    setPrefsFeedback(null);
    setSessionError(null);
    setSessionFeedback(null);
    setAdminError(null);
    setAdminFeedback(null);
    setCurrentPasswordDraft('');
    setNewPasswordDraft('');
    setConfirmPasswordDraft('');
    setPasswordError(null);
    setPasswordFeedback(null);

    if (authState.isOwner) {
      setLoadingAdmins(true);
      void onListDelegatedAdmins()
        .then((list) => setDelegatedAdmins(list))
        .catch((err: unknown) => setAdminError(getFriendlyFirestoreError(err)))
        .finally(() => setLoadingAdmins(false));
    }
  }, [
    open,
    initialTab,
    gameState.roundTitle,
    gameState.freeSpaceEnabled,
    authState.isOwner,
    onListDelegatedAdmins,
  ]);

  if (!open) return null;

  const authorizedCount = activeSessions.filter((s) => s.status === 'AUTHORIZED').length;
  const otherAuthorizedCount = activeSessions.filter(
    (s) => !s.isCurrent && s.status === 'AUTHORIZED'
  ).length;

  const handleSavePrefs = async (e: React.FormEvent) => {
    e.preventDefault();
    setPrefsError(null);
    setPrefsFeedback(null);
    const trimmed = roundTitleDraft.trim().slice(0, BLUEPRINT_CONSTRAINTS.ROUND_TITLE_MAX);
    if (!trimmed) {
      setPrefsError('Session title cannot be empty.');
      return;
    }

    setSavingGamePrefs(true);
    try {
      await onUpdateSettings({
        roundTitle: trimmed,
        freeSpaceEnabled: freeSpaceDraft,
      });
      setPrefsFeedback('Session settings saved to Firestore.');
    } catch (err: unknown) {
      setPrefsError(getFriendlyFirestoreError(err));
    } finally {
      setSavingGamePrefs(false);
    }
  };

  const handleRevokeOne = async (sessionId: string) => {
    setSessionError(null);
    setSessionFeedback(null);
    setBusySessionId(sessionId);
    try {
      await onRevokeSession(sessionId);
      setSessionFeedback('Device session logged out.');
    } catch (err: unknown) {
      setSessionError(getFriendlyFirestoreError(err));
    } finally {
      setBusySessionId(null);
    }
  };

  const handleAuthorizeOne = async (sessionId: string) => {
    setSessionError(null);
    setSessionFeedback(null);
    setBusySessionId(sessionId);
    try {
      await onAuthorizeSession(sessionId);
      setSessionFeedback('Device re-authorized.');
    } catch (err: unknown) {
      setSessionError(getFriendlyFirestoreError(err));
    } finally {
      setBusySessionId(null);
    }
  };

  const handleRemoveOne = async (sessionId: string) => {
    setSessionError(null);
    setSessionFeedback(null);
    setBusySessionId(sessionId);
    try {
      await onRemoveSession(sessionId);
      setSessionFeedback('Device entry removed.');
    } catch (err: unknown) {
      setSessionError(getFriendlyFirestoreError(err));
    } finally {
      setBusySessionId(null);
    }
  };

  const handleRevokeAllOthers = async () => {
    setSessionError(null);
    setSessionFeedback(null);
    setRevokingAll(true);
    try {
      const count = await onRevokeAllOtherSessions();
      setSessionFeedback(
        count > 0
          ? `Logged out ${count} other device session${count === 1 ? '' : 's'}.`
          : 'No other active device sessions to log out.'
      );
    } catch (err: unknown) {
      setSessionError(getFriendlyFirestoreError(err));
    } finally {
      setRevokingAll(false);
    }
  };

  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminError(null);
    setAdminFeedback(null);
    setSavingAdmin(true);
    try {
      await onAddDelegatedAdmin({
        uid: newUid,
        email: newEmail,
        displayName: newDisplayName,
      });
      const updated = await onListDelegatedAdmins();
      setDelegatedAdmins(updated);
      setNewUid('');
      setNewEmail('');
      setNewDisplayName('');
      setAdminFeedback('Co-admin added.');
    } catch (err: unknown) {
      setAdminError(getFriendlyFirestoreError(err));
    } finally {
      setSavingAdmin(false);
    }
  };

  const handleRemoveAdmin = async (uid: string) => {
    setAdminError(null);
    setAdminFeedback(null);
    try {
      await onRemoveDelegatedAdmin(uid);
      setDelegatedAdmins((prev) => prev.filter((a) => a.uid !== uid));
      setAdminFeedback('Co-admin access revoked.');
    } catch (err: unknown) {
      setAdminError(getFriendlyFirestoreError(err));
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordFeedback(null);
    if (!currentPasswordDraft) {
      setPasswordError('Enter your current password.');
      return;
    }
    if (newPasswordDraft.length < 6) {
      setPasswordError('New password must be at least 6 characters.');
      return;
    }
    if (newPasswordDraft !== confirmPasswordDraft) {
      setPasswordError('New passwords do not match.');
      return;
    }

    setChangingPassword(true);
    try {
      await onChangePassword(currentPasswordDraft, newPasswordDraft);
      setCurrentPasswordDraft('');
      setNewPasswordDraft('');
      setConfirmPasswordDraft('');
      setPasswordFeedback('Admin password updated.');
    } catch (err: unknown) {
      setPasswordError(getFriendlyFirestoreError(err));
    } finally {
      setChangingPassword(false);
    }
  };

  const handleSendResetEmail = async () => {
    setPasswordError(null);
    setPasswordFeedback(null);
    const identifier = authState.email || authState.displayName || '';
    if (!identifier) {
      setPasswordError('No admin email found for this account.');
      return;
    }
    setSendingReset(true);
    try {
      const msg = await onSendPasswordReset(identifier);
      setPasswordFeedback(msg);
    } catch (err: unknown) {
      setPasswordError(getFriendlyFirestoreError(err));
    } finally {
      setSendingReset(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-settings-title"
    >
      <div className="max-h-[90vh] w-full max-w-[620px] overflow-y-auto rounded-xl border border-[#E4E4E0] bg-white p-6">
        <div className="flex items-start justify-between gap-4 border-b border-[#EEEEEA] pb-4">
          <div>
            <p className="text-xs font-medium text-[#5C6470]">Admin Security & Console Settings</p>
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

        {/* Signed-in admin account summary */}
        <div className="mt-4 rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] px-4 py-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <UserCheck className="h-4 w-4 shrink-0 text-[#15803D]" />
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-[#141923]">
                  {authState.displayName || authState.email}
                </p>
                <p className="truncate text-[11px] text-[#5C6470]">{authState.email}</p>
              </div>
            </div>
            <span className="rounded-md border border-[#15803D]/25 bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-semibold text-[#15803D] shrink-0">
              {authState.isOwner ? 'Hall Owner' : 'Co-Admin'}
            </span>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mt-4 flex flex-wrap gap-1.5 border-b border-[#EEEEEA] pb-3">
          <button
            type="button"
            onClick={() => setActiveTab('devices')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'devices'
                ? 'bg-[#141923] text-white'
                : 'bg-[#F7F7F5] text-[#5C6470] hover:text-[#141923]'
            }`}
          >
            Devices & Sessions ({authorizedCount})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('preferences')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'preferences'
                ? 'bg-[#141923] text-white'
                : 'bg-[#F7F7F5] text-[#5C6470] hover:text-[#141923]'
            }`}
          >
            Session Preferences
          </button>
          {authState.isOwner && (
            <button
              type="button"
              onClick={() => setActiveTab('coadmins')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'coadmins'
                  ? 'bg-[#141923] text-white'
                  : 'bg-[#F7F7F5] text-[#5C6470] hover:text-[#141923]'
              }`}
            >
              Co-Admins ({delegatedAdmins.length})
            </button>
          )}
        </div>

        <div className="mt-5">
          {activeTab === 'devices' && (
            <div className="space-y-4">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                  <h3 className="font-display text-sm font-bold text-[#141923]">
                    Authorized Devices & Sessions
                  </h3>
                  <p className="mt-0.5 text-xs text-[#5C6470]">
                    Monitor active browsers signed into Admin Control and log out any device
                    remotely.
                  </p>
                </div>

                {otherAuthorizedCount > 0 && (
                  <button
                    type="button"
                    disabled={revokingAll}
                    onClick={() => void handleRevokeAllOthers()}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#DC2626]/35 bg-[#FEF2F2] px-3 py-1.5 text-xs font-semibold text-[#DC2626] hover:bg-[#FEE2E2] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    {revokingAll
                      ? 'Logging Out...'
                      : `Log Out ${otherAuthorizedCount} Other Device${otherAuthorizedCount === 1 ? '' : 's'}`}
                  </button>
                )}
              </div>

              {sessionError && (
                <div className="flex items-center gap-2 rounded-lg border border-[#DC2626]/30 bg-[#FEF2F2] px-3 py-2 text-xs font-medium text-[#DC2626]">
                  <XCircle className="h-4 w-4 shrink-0" />
                  <span>{sessionError}</span>
                </div>
              )}

              {sessionFeedback && (
                <div className="flex items-center gap-2 rounded-lg border border-[#15803D]/30 bg-[#ECFDF5] px-3 py-2 text-xs font-medium text-[#15803D]">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{sessionFeedback}</span>
                </div>
              )}

              {activeSessions.length === 0 ? (
                <p className="rounded-lg border border-dashed border-[#E4E4E0] py-6 text-center text-xs text-[#8B929E]">
                  No device sessions recorded yet.
                </p>
              ) : (
                <div className="divide-y divide-[#EEEEEA] rounded-lg border border-[#E4E4E0]">
                  {activeSessions.map((session) => {
                    const isRevoked = session.status === 'REVOKED';
                    const isMobile = isMobileDeviceLabel(session.deviceName);
                    const busy = busySessionId === session.sessionId;

                    return (
                      <div
                        key={session.sessionId}
                        className="flex flex-col justify-between gap-3 px-4 py-3 sm:flex-row sm:items-center"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <div
                            className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                              isRevoked
                                ? 'border-[#E4E4E0] bg-[#F7F7F5] text-[#8B929E]'
                                : 'border-[#15803D]/25 bg-[#ECFDF5] text-[#15803D]'
                            }`}
                          >
                            {isMobile ? (
                              <Smartphone className="h-4 w-4" />
                            ) : (
                              <Laptop className="h-4 w-4" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-xs font-semibold text-[#141923]">
                                {session.deviceName}
                              </p>
                              {session.isCurrent && (
                                <span className="rounded bg-[#141923] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                                  This Device
                                </span>
                              )}
                              <span
                                className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                  isRevoked
                                    ? 'bg-[#F4F4F0] text-[#5C6470]'
                                    : 'bg-[#ECFDF5] text-[#15803D]'
                                }`}
                              >
                                {isRevoked ? 'Logged Out' : 'Authorized'}
                              </span>
                            </div>
                            <p className="mt-0.5 truncate text-[11px] text-[#5C6470]">
                              {session.origin} · {session.email}
                            </p>
                            <p className="mt-0.5 text-[11px] text-[#8B929E]">
                              Last active {formatSessionTime(session.lastActiveAt)}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                          {session.status === 'AUTHORIZED' ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleRevokeOne(session.sessionId)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#D8D8D2] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#141923] hover:border-[#DC2626]/40 hover:bg-[#FEF2F2] hover:text-[#DC2626] disabled:opacity-50 cursor-pointer"
                            >
                              <LogOut className="h-3 w-3" />
                              {session.isCurrent ? 'Log Out Here' : 'Log Out Device'}
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleAuthorizeOne(session.sessionId)}
                                className="rounded-lg border border-[#D8D8D2] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#141923] hover:bg-[#F1F1ED] disabled:opacity-50 cursor-pointer"
                              >
                                Authorize
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleRemoveOne(session.sessionId)}
                                aria-label={`Remove ${session.deviceName}`}
                                className="rounded-lg p-1.5 text-[#8B929E] hover:bg-[#FEF2F2] hover:text-[#DC2626] disabled:opacity-50 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'preferences' && (
            <div className="space-y-6">
              <form onSubmit={handleSavePrefs} className="space-y-4">
                <h3 className="font-display text-sm font-bold text-[#141923]">
                  Hall Session Preferences
                </h3>

                {prefsError && (
                  <div className="flex items-center gap-2 rounded-lg border border-[#DC2626]/30 bg-[#FEF2F2] px-3 py-2 text-xs font-medium text-[#DC2626]">
                    <XCircle className="h-4 w-4 shrink-0" />
                    <span>{prefsError}</span>
                  </div>
                )}

                {prefsFeedback && (
                  <div className="flex items-center gap-2 rounded-lg border border-[#15803D]/30 bg-[#ECFDF5] px-3 py-2 text-xs font-medium text-[#15803D]">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>{prefsFeedback}</span>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="settings-round-title"
                    className="mb-1.5 block text-xs font-semibold text-[#141923]"
                  >
                    Session Title
                  </label>
                  <input
                    id="settings-round-title"
                    type="text"
                    maxLength={BLUEPRINT_CONSTRAINTS.ROUND_TITLE_MAX}
                    value={roundTitleDraft}
                    onChange={(e) => {
                      setRoundTitleDraft(e.target.value);
                      setPrefsError(null);
                      setPrefsFeedback(null);
                    }}
                    className="w-full rounded-lg border border-[#D8D8D2] bg-[#FAFAF8] px-3 py-2 text-xs font-medium text-[#141923] focus:border-[#141923] focus:bg-white focus:outline-none"
                  />
                </div>

                <label className="flex items-center justify-between gap-3 rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] px-3.5 py-2.5 cursor-pointer">
                  <div>
                    <p className="text-xs font-semibold text-[#141923]">Center FREE Space</p>
                    <p className="text-[11px] text-[#5C6470]">
                      Automatically mark the center star square on all 5×5 cards.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={freeSpaceDraft}
                    onChange={(e) => {
                      setFreeSpaceDraft(e.target.checked);
                      setPrefsError(null);
                      setPrefsFeedback(null);
                    }}
                    className="h-4 w-4 accent-[#115E35]"
                  />
                </label>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingGamePrefs}
                    className="rounded-lg bg-[#141923] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#242B38] disabled:opacity-50 cursor-pointer"
                  >
                    {savingGamePrefs ? 'Saving...' : 'Save Preferences'}
                  </button>
                </div>
              </form>

              <div className="border-t border-[#EEEEEA] pt-5">
                <form onSubmit={handleChangePassword} className="space-y-3.5">
                  <div>
                    <h3 className="font-display text-sm font-bold text-[#141923]">
                      Admin Password & Recovery
                    </h3>
                    <p className="mt-0.5 text-xs text-[#5C6470]">
                      Update the password for {authState.displayName || authState.email} or send a
                      recovery link to {authState.email}.
                    </p>
                  </div>

                  {passwordError && (
                    <div className="flex items-center gap-2 rounded-lg border border-[#DC2626]/30 bg-[#FEF2F2] px-3 py-2 text-xs font-medium text-[#DC2626]">
                      <XCircle className="h-4 w-4 shrink-0" />
                      <span>{passwordError}</span>
                    </div>
                  )}

                  {passwordFeedback && (
                    <div className="flex items-center gap-2 rounded-lg border border-[#15803D]/30 bg-[#ECFDF5] px-3 py-2 text-xs font-medium text-[#15803D]">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>{passwordFeedback}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <input
                      type="password"
                      autoComplete="current-password"
                      value={currentPasswordDraft}
                      onChange={(e) => {
                        setCurrentPasswordDraft(e.target.value);
                        setPasswordError(null);
                        setPasswordFeedback(null);
                      }}
                      placeholder="Current password"
                      aria-label="Current password"
                      className="rounded-lg border border-[#D8D8D2] bg-[#FAFAF8] px-3 py-2 text-xs text-[#141923] focus:border-[#141923] focus:bg-white focus:outline-none"
                    />
                    <input
                      type="password"
                      autoComplete="new-password"
                      value={newPasswordDraft}
                      onChange={(e) => {
                        setNewPasswordDraft(e.target.value);
                        setPasswordError(null);
                        setPasswordFeedback(null);
                      }}
                      placeholder="New password"
                      aria-label="New password"
                      className="rounded-lg border border-[#D8D8D2] bg-[#FAFAF8] px-3 py-2 text-xs text-[#141923] focus:border-[#141923] focus:bg-white focus:outline-none"
                    />
                    <input
                      type="password"
                      autoComplete="new-password"
                      value={confirmPasswordDraft}
                      onChange={(e) => {
                        setConfirmPasswordDraft(e.target.value);
                        setPasswordError(null);
                        setPasswordFeedback(null);
                      }}
                      placeholder="Confirm new"
                      aria-label="Confirm new password"
                      className="rounded-lg border border-[#D8D8D2] bg-[#FAFAF8] px-3 py-2 text-xs text-[#141923] focus:border-[#141923] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <button
                      type="button"
                      disabled={sendingReset}
                      onClick={() => void handleSendResetEmail()}
                      className="text-xs font-semibold text-[#C81E1E] hover:underline underline-offset-4 disabled:opacity-50 cursor-pointer"
                    >
                      {sendingReset ? 'Sending reset link...' : 'Send Password Reset Email'}
                    </button>
                    <button
                      type="submit"
                      disabled={changingPassword}
                      className="rounded-lg bg-[#C81E1E] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#A81818] disabled:opacity-50 cursor-pointer"
                    >
                      {changingPassword ? 'Updating...' : 'Change Password'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {activeTab === 'coadmins' && authState.isOwner && (
            <div className="space-y-4">
              <div>
                <h3 className="flex items-center gap-1.5 font-display text-sm font-bold text-[#141923]">
                  <ShieldCheck className="h-4 w-4 text-[#C81E1E]" />
                  Co-Admin Access Control
                </h3>
                <p className="mt-0.5 text-xs text-[#5C6470]">
                  Authorize additional staff accounts by their Firebase UID to call numbers and
                  manage cards.
                </p>
              </div>

              {adminError && (
                <div className="flex items-center gap-2 rounded-lg border border-[#DC2626]/30 bg-[#FEF2F2] px-3 py-2 text-xs font-medium text-[#DC2626]">
                  <XCircle className="h-4 w-4 shrink-0" />
                  <span>{adminError}</span>
                </div>
              )}

              {adminFeedback && (
                <div className="flex items-center gap-2 rounded-lg border border-[#15803D]/30 bg-[#ECFDF5] px-3 py-2 text-xs font-medium text-[#15803D]">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{adminFeedback}</span>
                </div>
              )}

              <form onSubmit={handleAddAdmin} className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <input
                  type="text"
                  value={newUid}
                  onChange={(e) => setNewUid(e.target.value)}
                  placeholder="Firebase UID"
                  aria-label="Co-admin Firebase UID"
                  className="rounded-lg border border-[#D8D8D2] bg-[#FAFAF8] px-3 py-2 font-mono text-xs text-[#141923] placeholder:font-sans focus:border-[#141923] focus:bg-white focus:outline-none"
                />
                <input
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="Staff email"
                  aria-label="Co-admin email"
                  className="rounded-lg border border-[#D8D8D2] bg-[#FAFAF8] px-3 py-2 text-xs text-[#141923] focus:border-[#141923] focus:bg-white focus:outline-none"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newDisplayName}
                    onChange={(e) => setNewDisplayName(e.target.value)}
                    placeholder="Name"
                    aria-label="Co-admin display name"
                    className="min-w-0 flex-1 rounded-lg border border-[#D8D8D2] bg-[#FAFAF8] px-3 py-2 text-xs text-[#141923] focus:border-[#141923] focus:bg-white focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={savingAdmin}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#C81E1E] px-3 py-2 text-xs font-semibold text-white hover:bg-[#A81818] disabled:opacity-50 shrink-0 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add
                  </button>
                </div>
              </form>

              {loadingAdmins ? (
                <p className="text-xs text-[#5C6470]">Loading co-admins...</p>
              ) : delegatedAdmins.length === 0 ? (
                <p className="text-xs text-[#8B929E]">No co-admins added yet.</p>
              ) : (
                <div className="divide-y divide-[#EEEEEA] rounded-lg border border-[#E4E4E0]">
                  {delegatedAdmins.map((admin) => (
                    <div
                      key={admin.uid}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[#141923]">
                          {admin.displayName}{' '}
                          <span className="font-normal text-[#5C6470]">({admin.email})</span>
                        </p>
                        <p className="truncate font-mono text-[11px] text-[#8B929E]">{admin.uid}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleRemoveAdmin(admin.uid)}
                        aria-label={`Remove ${admin.displayName}`}
                        className="rounded-md p-1.5 text-[#5C6470] hover:bg-[#FEF2F2] hover:text-[#DC2626] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
