import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Plus,
  ShieldCheck,
  Trash2,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import type { AdminAuthState, DelegatedAdminRecord } from '../hooks/useBingoGame';
import { getFriendlyFirestoreError } from '../firebase';
import { BLUEPRINT_CONSTRAINTS, type BingoGameState } from '../lib/bingo';

interface AdminSettingsModalProps {
  open: boolean;
  onClose: () => void;
  authState: AdminAuthState;
  gameState: BingoGameState;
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
}

export const AdminSettingsModal: React.FC<AdminSettingsModalProps> = ({
  open,
  onClose,
  authState,
  gameState,
  onUpdateSettings,
  onListDelegatedAdmins,
  onAddDelegatedAdmin,
  onRemoveDelegatedAdmin,
}) => {
  const [roundTitleDraft, setRoundTitleDraft] = useState(gameState.roundTitle);
  const [freeSpaceDraft, setFreeSpaceDraft] = useState(gameState.freeSpaceEnabled);
  const [savingGamePrefs, setSavingGamePrefs] = useState(false);
  const [prefsFeedback, setPrefsFeedback] = useState<string | null>(null);
  const [prefsError, setPrefsError] = useState<string | null>(null);

  const [delegatedAdmins, setDelegatedAdmins] = useState<DelegatedAdminRecord[]>([]);
  const [loadingAdmins, setLoadingAdmins] = useState(false);
  const [newUid, setNewUid] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [savingAdmin, setSavingAdmin] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);
  const [adminFeedback, setAdminFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setRoundTitleDraft(gameState.roundTitle);
    setFreeSpaceDraft(gameState.freeSpaceEnabled);
    setPrefsError(null);
    setPrefsFeedback(null);
    setAdminError(null);
    setAdminFeedback(null);

    if (authState.isOwner) {
      setLoadingAdmins(true);
      void onListDelegatedAdmins()
        .then((list) => setDelegatedAdmins(list))
        .catch((err: unknown) => setAdminError(getFriendlyFirestoreError(err)))
        .finally(() => setLoadingAdmins(false));
    }
  }, [open, gameState.roundTitle, gameState.freeSpaceEnabled, authState.isOwner, onListDelegatedAdmins]);

  if (!open) return null;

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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-settings-title"
    >
      <div className="max-h-[90vh] w-full max-w-[580px] overflow-y-auto rounded-xl border border-[#E4E4E0] bg-white p-6">
        <div className="flex items-start justify-between gap-4 border-b border-[#EEEEEA] pb-4">
          <div>
            <p className="text-xs font-medium text-[#5C6470]">Admin Account & Session Settings</p>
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

        <div className="mt-5 space-y-6">
          {/* Active Google Account Info */}
          <div className="rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <UserCheck className="h-4 w-4 text-[#15803D]" />
                <div>
                  <p className="text-xs font-semibold text-[#141923]">
                    {authState.displayName || authState.email}
                  </p>
                  <p className="text-[11px] text-[#5C6470]">{authState.email}</p>
                </div>
              </div>
              <span className="rounded-md border border-[#15803D]/25 bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-semibold text-[#15803D]">
                {authState.isOwner ? 'Hall Owner' : 'Co-Admin'}
              </span>
            </div>
            {authState.uid && (
              <p className="mt-2 font-mono text-[11px] text-[#5C6470]">UID: {authState.uid}</p>
            )}
          </div>

          {/* Hall & Round Settings */}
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

          {/* Co-Admin Access Control (Owner Only) */}
          {authState.isOwner && (
            <div className="space-y-4 border-t border-[#EEEEEA] pt-5">
              <div>
                <h3 className="flex items-center gap-1.5 font-display text-sm font-bold text-[#141923]">
                  <ShieldCheck className="h-4 w-4 text-[#C81E1E]" />
                  Co-Admin Access Control
                </h3>
                <p className="mt-0.5 text-xs text-[#5C6470]">
                  Authorize additional staff Google accounts by their Firebase UID to call numbers and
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
                  placeholder="Google email"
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
