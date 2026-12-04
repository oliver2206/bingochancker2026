import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  Plus,
  RotateCcw,
  Trash2,
  Undo2,
  Volume2,
  VolumeX,
  XCircle,
  Play,
  Pause,
  LogOut,
  Settings,
  Laptop,
  FileUp,
  Lock,
  Palette,
  Unlock,
} from 'lucide-react';
import { exportCardsPdf, parseBingoCardsFromFile } from '../lib/pdfParser';
import { AdminSettingsModal, type AdminSettingsTab } from '../components/AdminSettingsModal';
import { BingoCardStudioModal } from '../components/BingoCardStudioModal';
import { PatternMiniGrid } from '../components/PatternMiniGrid';
import type {
  AdminAuthState,
  AdminSessionRecord,
  DelegatedAdminRecord,
} from '../hooks/useBingoGame';
import { getFriendlyFirestoreError } from '../firebase';
import {
  BINGO_LETTERS,
  COLUMN_RANGES,
  MAX_HALL_CARDS,
  PATTERN_OPTIONS,
  compileCardBuffer,
  compileEvalContext,
  evaluateAllCardsFast,
  formatBall,
  generateRandomCardGrid,
  getPatternPreviewMask,
  validateCardGrid,
  type BingoCardRecord,
  type BingoGameState,
  type BingoGrid,
  type ClaimStatus,
  type PatternType,
} from '../lib/bingo';
import { playBallChime, playBingoFanfare } from '../lib/sound';

interface AdminPageProps {
  gameState: BingoGameState;
  authState: AdminAuthState;
  activeSessions: AdminSessionRecord[];
  soundEnabled: boolean;
  onToggleSound: () => void;
  onDrawBall: () => Promise<number | null>;
  onToggleNumber: (num: number) => Promise<boolean>;
  onUndoLastCall: () => Promise<void>;
  onResetRound: () => Promise<void>;
  onUpdateSettings: (settings: {
    pattern?: PatternType;
    customPatternMask?: boolean[][];
    freeSpaceEnabled?: boolean;
    roundTitle?: string;
  }) => Promise<void>;
  onGenerateCards: (count: number) => Promise<BingoCardRecord[]>;
  onGenerateBulkCards: (count: number, onProgress?: (done: number, total: number) => void) => Promise<number>;
  onImportCardsBatch?: (
    cards: { id?: string; label: string; grid: BingoGrid }[],
    onProgress?: (done: number, total: number) => void
  ) => Promise<number>;
  onSaveCard: (payload: { id?: string; label: string; grid: BingoGrid }) => Promise<BingoCardRecord>;
  onDeleteCard: (id: string) => Promise<void>;
  onResolveClaim: (id: string, status: ClaimStatus) => Promise<void>;
  onClearClaims: () => Promise<void>;
  onClearCards: (onProgress?: (deleted: number, total: number) => void) => Promise<void>;
  onDeleteTargetCards: (
    targetCount: number,
    onProgress?: (deleted: number, total: number) => void
  ) => Promise<number>;
  onInspectCard: (cardId: string, grid: BingoGrid) => void;
  onLogout: () => Promise<void>;
  onRevokeSession: (sessionId: string) => Promise<void>;
  onAuthorizeSession: (sessionId: string) => Promise<void>;
  onRemoveSession: (sessionId: string) => Promise<void>;
  onRevokeAllOtherSessions: () => Promise<number>;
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

export const AdminPage: React.FC<AdminPageProps> = ({
  gameState,
  authState,
  activeSessions,
  soundEnabled,
  onToggleSound,
  onDrawBall,
  onToggleNumber,
  onUndoLastCall,
  onResetRound,
  onUpdateSettings,
  onGenerateCards,
  onGenerateBulkCards,
  onImportCardsBatch,
  onSaveCard,
  onDeleteCard,
  onResolveClaim,
  onClearClaims,
  onClearCards,
  onDeleteTargetCards,
  onInspectCard,
  onLogout,
  onRevokeSession,
  onAuthorizeSession,
  onRemoveSession,
  onRevokeAllOtherSessions,
  onListDelegatedAdmins,
  onAddDelegatedAdmin,
  onRemoveDelegatedAdmin,
  onChangePassword,
  onSendPasswordReset,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [settingsTab, setSettingsTab] = useState<AdminSettingsTab>('devices');
  const [autoIntervalSec, setAutoIntervalSec] = useState<number>(0);
  const [countdown, setCountdown] = useState<number>(0);
  const [titleDraft, setTitleDraft] = useState(gameState.roundTitle);
  const [savingTitle, setSavingTitle] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyDraw, setBusyDraw] = useState(false);
  const [lockCalledNumbers, setLockCalledNumbers] = useState(true);
  const [boardLockHint, setBoardLockHint] = useState<string | null>(null);

  // New Custom Card Drawer State
  const [showNewCardForm, setShowNewCardForm] = useState(false);
  const [newCardIdInput, setNewCardIdInput] = useState('');
  const [newCardLabel, setNewCardLabel] = useState('');
  const [newCardGrid, setNewCardGrid] = useState<BingoGrid>(() => generateRandomCardGrid());
  const [newCardError, setNewCardError] = useState<string | null>(null);
  const [savingNewCard, setSavingNewCard] = useState(false);
  const newCardCellRefs = React.useRef<(HTMLInputElement | null)[]>([]);

  const [generateQtyDraft, setGenerateQtyDraft] = useState('5');
  const [generatingQty, setGeneratingQty] = useState(false);

  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const [importingPdf, setImportingPdf] = useState(false);
  const [pdfImportFeedback, setPdfImportFeedback] = useState<string | null>(null);
  const [showCardStudio, setShowCardStudio] = useState(false);
  const [confirmClearCards, setConfirmClearCards] = useState(false);
  const [deleteQtyDraft, setDeleteQtyDraft] = useState('100');
  const [confirmDeleteTarget, setConfirmDeleteTarget] = useState(false);
  const [clearingCards, setClearingCards] = useState(false);
  const [clearProgress, setClearProgress] = useState<{ deleted: number; total: number } | null>(null);
  const [cardsError, setCardsError] = useState<string | null>(null);
  const [cardsSearchQuery, setCardsSearchQuery] = useState('');
  const deferredCardsSearch = React.useDeferredValue(cardsSearchQuery);
  const [cardsTablePage, setCardsTablePage] = useState(1);
  const [adminPageJumpDraft, setAdminPageJumpDraft] = useState('1');

  const activePatternMeta = useMemo(
    () => PATTERN_OPTIONS.find((p) => p.id === gameState.pattern) ?? PATTERN_OPTIONS[0],
    [gameState.pattern]
  );
  const [patternTab, setPatternTab] = useState<'classic' | 'letter' | 'number'>(
    activePatternMeta.category
  );

  useEffect(() => {
    setPatternTab(activePatternMeta.category);
  }, [activePatternMeta.category]);

  const classicPatterns = useMemo(
    () => PATTERN_OPTIONS.filter((opt) => opt.category === 'classic'),
    []
  );
  const letterPatterns = useMemo(
    () => PATTERN_OPTIONS.filter((opt) => opt.category === 'letter'),
    []
  );
  const numberPatterns = useMemo(
    () => PATTERN_OPTIONS.filter((opt) => opt.category === 'number'),
    []
  );

  useEffect(() => {
    setTitleDraft(gameState.roundTitle);
  }, [gameState.roundTitle]);

  // Auto-Caller Interval Timer
  useEffect(() => {
    if (autoIntervalSec <= 0 || gameState.calledNumbers.length >= 75) {
      setCountdown(0);
      return;
    }

    setCountdown(autoIntervalSec);
    const timer = window.setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          void onDrawBall().then((drawn) => {
            if (drawn !== null && soundEnabled) {
              playBallChime();
            }
          }).catch(() => {
            setAutoIntervalSec(0);
          });
          return autoIntervalSec;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [autoIntervalSec, gameState.calledNumbers.length, onDrawBall, soundEnabled]);

  const calledSet = useMemo(() => new Set(gameState.calledNumbers), [gameState.calledNumbers]);
  const lastBall =
    gameState.calledNumbers.length > 0
      ? gameState.calledNumbers[gameState.calledNumbers.length - 1]
      : null;

  const cardBuffer = useMemo(() => compileCardBuffer(gameState.cards), [gameState.cards]);

  const evalContext = useMemo(
    () =>
      compileEvalContext(
        gameState.calledNumbers,
        gameState.pattern,
        gameState.customPatternMask,
        gameState.freeSpaceEnabled
      ),
    [
      gameState.calledNumbers,
      gameState.pattern,
      gameState.customPatternMask,
      gameState.freeSpaceEnabled,
    ]
  );

  const deferredEvalContext = React.useDeferredValue(evalContext);

  const hallEval = useMemo(
    () => evaluateAllCardsFast(cardBuffer, deferredEvalContext),
    [cardBuffer, deferredEvalContext]
  );

  const filteredCardIndices = useMemo(() => {
    const n = hallEval.count;
    if (n === 0) return [];
    const q = deferredCardsSearch.trim().toLowerCase();
    const hasQuery = q.length > 0;
    const { rankedIndices } = hallEval;
    const { searchKeys } = cardBuffer;

    const result: number[] = [];
    for (let pos = 0; pos < n; pos++) {
      const idx = rankedIndices[pos];
      if (hasQuery && !searchKeys[idx].includes(q)) continue;
      result.push(idx);
    }
    return result;
  }, [hallEval, cardBuffer, deferredCardsSearch]);

  const adminCardsPageSize = 100;
  const adminCardsTotalPages = Math.max(
    1,
    Math.ceil(filteredCardIndices.length / adminCardsPageSize)
  );
  const safeAdminCardsPage = Math.min(cardsTablePage, adminCardsTotalPages);
  const visibleAdminStandings = useMemo(() => {
    const start = (safeAdminCardsPage - 1) * adminCardsPageSize;
    const end = Math.min(start + adminCardsPageSize, filteredCardIndices.length);
    const slice: {
      card: BingoCardRecord;
      totalMatchedCount: number;
      closestRemaining: number;
      isBingo: boolean;
    }[] = [];
    for (let i = start; i < end; i++) {
      const idx = filteredCardIndices[i];
      slice.push({
        card: gameState.cards[idx],
        totalMatchedCount: hallEval.totalMatchedCount[idx],
        closestRemaining: hallEval.closestRemaining[idx],
        isBingo: hallEval.isBingoFlags[idx] === 1,
      });
    }
    return slice;
  }, [filteredCardIndices, safeAdminCardsPage, gameState.cards, hallEval]);

  useEffect(() => {
    setCardsTablePage(1);
  }, [deferredCardsSearch]);

  useEffect(() => {
    setAdminPageJumpDraft(String(safeAdminCardsPage));
  }, [safeAdminCardsPage]);

  const winningCardCount = hallEval.winnersCount;
  const pendingClaimsCount = gameState.claims.filter((c) => c.status === 'PENDING').length;
  const authorizedDeviceCount = activeSessions.filter((s) => s.status === 'AUTHORIZED').length;

  const handleDrawClick = async () => {
    if (busyDraw || gameState.calledNumbers.length >= 75) return;
    setBusyDraw(true);
    setActionError(null);
    try {
      const drawn = await onDrawBall();
      if (drawn !== null && soundEnabled) {
        playBallChime();
      }
    } catch (err: unknown) {
      setActionError(getFriendlyFirestoreError(err));
    } finally {
      setBusyDraw(false);
    }
  };

  const handleToggleBall = async (num: number) => {
    setActionError(null);
    if (lockCalledNumbers && calledSet.has(num)) {
      setBoardLockHint(
        `${formatBall(num)} is locked and cannot be removed. Click "Locked" above to unlock.`
      );
      window.setTimeout(() => setBoardLockHint(null), 3200);
      return;
    }
    setBoardLockHint(null);
    try {
      const active = await onToggleNumber(num);
      if (active && soundEnabled) {
        playBallChime();
      }
    } catch (err: unknown) {
      setActionError(getFriendlyFirestoreError(err));
    }
  };

  const handleTitleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!titleDraft.trim()) return;
    setSavingTitle(true);
    try {
      await onUpdateSettings({ roundTitle: titleDraft.trim() });
    } finally {
      setSavingTitle(false);
    }
  };

  const handleCustomMaskToggle = async (r: number, c: number) => {
    const nextMask = gameState.customPatternMask.map((row, rIdx) =>
      row.map((val, cIdx) => (rIdx === r && cIdx === c ? !val : val))
    );
    await onUpdateSettings({ pattern: 'CUSTOM', customPatternMask: nextMask });
  };

  const handleClearAllCards = async () => {
    setActionError(null);
    setCardsError(null);
    setPdfImportFeedback(null);
    setClearingCards(true);
    setClearProgress({ deleted: 0, total: gameState.cards.length });
    try {
      await onClearCards((deleted, total) => {
        setClearProgress({ deleted, total });
      });
      setConfirmClearCards(false);
      setPdfImportFeedback('All registered cards were deleted from the hall database.');
    } catch (err) {
      const friendly = getFriendlyFirestoreError(err);
      setCardsError(friendly);
      setActionError(friendly);
    } finally {
      setClearingCards(false);
      setClearProgress(null);
    }
  };

  const parsedDeleteQty = useMemo(() => {
    const n = Number.parseInt(deleteQtyDraft, 10);
    if (Number.isNaN(n) || n < 1) return 0;
    return Math.min(n, MAX_HALL_CARDS);
  }, [deleteQtyDraft]);

  const handleDeleteTargetAmount = async () => {
    if (clearingCards || parsedDeleteQty < 1 || gameState.cards.length === 0) return;
    const target = Math.min(parsedDeleteQty, gameState.cards.length);
    setActionError(null);
    setCardsError(null);
    setPdfImportFeedback(null);
    setClearingCards(true);
    setClearProgress({ deleted: 0, total: target });
    try {
      const deletedCount = await onDeleteTargetCards(target, (deleted, total) => {
        setClearProgress({ deleted, total });
      });
      setConfirmDeleteTarget(false);
      setPdfImportFeedback(
        `Deleted ${deletedCount.toLocaleString()} card${deletedCount === 1 ? '' : 's'} from the hall database.`
      );
      window.setTimeout(() => setPdfImportFeedback(null), 5000);
    } catch (err) {
      const friendly = getFriendlyFirestoreError(err);
      setCardsError(friendly);
      setActionError(friendly);
    } finally {
      setClearingCards(false);
      setClearProgress(null);
    }
  };

  const parsedGenerateQty = useMemo(() => {
    const n = Number.parseInt(generateQtyDraft, 10);
    if (Number.isNaN(n) || n < 1) return 0;
    return Math.min(n, MAX_HALL_CARDS);
  }, [generateQtyDraft]);

  const handleGenerateByQuantity = async () => {
    if (generatingQty || parsedGenerateQty < 1) return;
    const remaining = Math.max(0, MAX_HALL_CARDS - gameState.cards.length);
    if (remaining === 0) {
      setCardsError(`Hall limit of ${MAX_HALL_CARDS.toLocaleString()} cards reached. Delete cards before adding more.`);
      return;
    }

    const qty = Math.min(parsedGenerateQty, remaining);
    setGeneratingQty(true);
    setCardsError(null);
    setPdfImportFeedback(null);
    try {
      if (qty <= 5) {
        await onGenerateCards(qty);
        setPdfImportFeedback(`Added ${qty.toLocaleString()} card${qty === 1 ? '' : 's'}.`);
      } else {
        await onGenerateBulkCards(qty, (done, total) => {
          setPdfImportFeedback(
            `Generating cards: ${done.toLocaleString()} / ${total.toLocaleString()}...`
          );
        });
        setPdfImportFeedback(`Successfully generated ${qty.toLocaleString()} cards!`);
      }
      window.setTimeout(() => setPdfImportFeedback(null), 5000);
    } catch (err) {
      setCardsError(getFriendlyFirestoreError(err));
    } finally {
      setGeneratingQty(false);
    }
  };

  const focusCustomCardCell = (targetIdx: number) => {
    if (targetIdx < 0 || targetIdx >= 25) return;
    const el = newCardCellRefs.current[targetIdx];
    if (el) {
      el.focus();
      el.select();
    }
  };

  const handleNewCardCellChange = (r: number, c: number, raw: string) => {
    const digitsOnly = raw.replace(/\D/g, '').slice(0, 2);
    const val = digitsOnly === '' ? null : Number.parseInt(digitsOnly, 10);
    setNewCardGrid((prev) =>
      prev.map((row, rIdx) =>
        row.map((cell, cIdx) =>
          rIdx === r && cIdx === c ? (val !== null && !Number.isNaN(val) ? val : null) : cell
        )
      )
    );
    setNewCardError(null);

    // Smooth digit-by-digit auto-advance when cell value is complete
    const shouldAdvance =
      digitsOnly.length >= 2 ||
      (c === 0 && digitsOnly.length === 1 && Number(digitsOnly) >= 2);
    if (shouldAdvance) {
      const currentIdx = r * 5 + c;
      let nextIdx = currentIdx + 1;
      if (nextIdx === 12) nextIdx = 13; // Skip center FREE space
      if (nextIdx < 25) {
        window.requestAnimationFrame(() => focusCustomCardCell(nextIdx));
      }
    }
  };

  const handleNewCardCellKeyDown = (
    r: number,
    c: number,
    e: React.KeyboardEvent<HTMLInputElement>
  ) => {
    const currentIdx = r * 5 + c;
    if (e.key === 'Backspace' && e.currentTarget.value === '') {
      e.preventDefault();
      let prevIdx = currentIdx - 1;
      if (prevIdx === 12) prevIdx = 11;
      if (prevIdx >= 0) {
        focusCustomCardCell(prevIdx);
      }
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      let nextIdx = currentIdx + 1;
      if (nextIdx === 12) nextIdx = 13;
      if (nextIdx < 25) focusCustomCardCell(nextIdx);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      let prevIdx = currentIdx - 1;
      if (prevIdx === 12) prevIdx = 11;
      if (prevIdx >= 0) focusCustomCardCell(prevIdx);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      let nextIdx = currentIdx + 5;
      if (nextIdx === 12) nextIdx = 17;
      if (nextIdx < 25) focusCustomCardCell(nextIdx);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      let prevIdx = currentIdx - 5;
      if (prevIdx === 12) prevIdx = 7;
      if (prevIdx >= 0) focusCustomCardCell(prevIdx);
    }
  };

  const handleClearNewCardGrid = () => {
    setNewCardGrid(Array.from({ length: 5 }, () => Array(5).fill(null)));
    setNewCardError(null);
    window.requestAnimationFrame(() => focusCustomCardCell(0));
  };

  const handleSaveNewCard = async (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateCardGrid(newCardGrid);
    if (!validation.valid) {
      setNewCardError(validation.errors[0] ?? 'Card numbers are invalid.');
      return;
    }

    let resolvedId = newCardIdInput.trim().toUpperCase();
    if (resolvedId) {
      if (/^\d+$/.test(resolvedId)) {
        resolvedId = `CARD-${resolvedId}`;
      }
    } else {
      let maxNum = 100;
      for (const c of gameState.cards) {
        const match = /^CARD-(\d+)$/.exec(c.id);
        if (match) {
          const parsed = Number.parseInt(match[1], 10);
          if (parsed > maxNum) maxNum = parsed;
        }
      }
      resolvedId = `CARD-${maxNum + 1}`;
    }

    setSavingNewCard(true);
    setNewCardError(null);
    try {
      const saved = await onSaveCard({
        id: resolvedId,
        label: newCardLabel.trim() || `Hall Card #${resolvedId.replace(/^CARD-/, '')}`,
        grid: newCardGrid,
      });
      setShowNewCardForm(false);
      setNewCardIdInput('');
      setNewCardLabel('');
      setNewCardGrid(generateRandomCardGrid());
      setPdfImportFeedback(`Registered ${saved.id} to the hall database.`);
      window.setTimeout(() => setPdfImportFeedback(null), 4000);
    } catch (err: unknown) {
      setNewCardError(err instanceof Error ? err.message : 'Could not save card.');
    } finally {
      setSavingNewCard(false);
    }
  };

  const handlePdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportingPdf(true);
    setCardsError(null);
    setPdfImportFeedback(null);
    try {
      const parsedCards = await parseBingoCardsFromFile(file);
      if (parsedCards.length === 0) {
        throw new Error('No valid bingo card numbers found in the file.');
      }
      if (onImportCardsBatch && parsedCards.length > 5) {
        const importedCount = await onImportCardsBatch(
          parsedCards.map((c) => ({ id: c.id, label: c.label, grid: c.grid })),
          (done, total) => {
            setPdfImportFeedback(
              `Importing cards: ${done.toLocaleString()} / ${total.toLocaleString()}...`
            );
          }
        );
        setPdfImportFeedback(`Successfully imported ${importedCount.toLocaleString()} card(s) from PDF!`);
      } else {
        for (const c of parsedCards) {
          await onSaveCard({ id: c.id, label: c.label, grid: c.grid });
        }
        setPdfImportFeedback(`Successfully imported ${parsedCards.length} card(s) from PDF!`);
      }
      window.setTimeout(() => setPdfImportFeedback(null), 5000);
    } catch (err: unknown) {
      setCardsError(getFriendlyFirestoreError(err));
    } finally {
      setImportingPdf(false);
      e.target.value = '';
    }
  };

  return (
    <main className="mx-auto max-w-[1280px] px-4 py-6 sm:px-6 sm:py-8">
      {/* Header & Session Title Editor */}
      <div className="mb-6 flex flex-col justify-between gap-4 border-b border-[#E4E4E0] pb-5 lg:flex-row lg:items-end">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#5C6470]">
            <span>Admin Control</span>
            {(authState.displayName || authState.email) && (
              <>
                <span aria-hidden="true">·</span>
                <span>Signed in as {authState.displayName || authState.email}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>Round {gameState.roundNumber}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {gameState.calledNumbers.length} / 75 called
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {winningCardCount} registered winner{winningCardCount === 1 ? '' : 's'}
            </span>
          </div>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#141923] sm:text-3xl">
            Caller & Pattern Control
          </h1>
        </div>

        <form onSubmit={handleTitleSave} className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={titleDraft}
            onChange={(e) => setTitleDraft(e.target.value)}
            aria-label="Session title"
            className="w-48 sm:w-56 rounded-lg border border-[#D8D8D2] bg-white px-3 py-2 text-xs font-medium text-[#141923] focus:border-[#141923] focus:outline-none"
          />
          <button
            type="submit"
            disabled={savingTitle || titleDraft.trim() === gameState.roundTitle}
            className="rounded-lg border border-[#D8D8D2] bg-white px-3 py-2 text-xs font-semibold text-[#141923] transition-colors hover:bg-[#F1F1ED] disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Rename
          </button>
          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8D8D2] bg-white px-3 py-2 text-xs font-semibold text-[#141923] transition-colors hover:bg-[#F1F1ED] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            {soundEnabled ? 'Sound On' : 'Muted'}
          </button>
          <button
            type="button"
            onClick={() => {
              setSettingsTab('devices');
              setShowSettings(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8D8D2] bg-white px-3 py-2 text-xs font-semibold text-[#141923] transition-colors hover:bg-[#F1F1ED] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Laptop className="h-3.5 w-3.5 text-[#15803D]" />
            Devices ({authorizedDeviceCount})
          </button>
          <button
            type="button"
            onClick={() => {
              setSettingsTab('preferences');
              setShowSettings(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8D8D2] bg-white px-3 py-2 text-xs font-semibold text-[#141923] transition-colors hover:bg-[#F1F1ED] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Settings className="h-3.5 w-3.5" />
            Settings
          </button>
          <button
            type="button"
            onClick={() => {
              setAutoIntervalSec(0);
              void onLogout();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8D8D2] bg-white px-3 py-2 text-xs font-semibold text-[#5C6470] transition-colors hover:bg-[#F1F1ED] hover:text-[#141923] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Lock Admin
          </button>
        </form>
      </div>

      {actionError && (
        <div className="mb-5 flex items-center gap-2 rounded-lg border border-[#DC2626]/30 bg-[#FEF2F2] px-4 py-2.5 text-xs font-medium text-[#DC2626]">
          <XCircle className="h-4 w-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Quick Caller Action Strip */}
      <section className="mb-6 flex flex-col justify-between gap-4 rounded-xl border border-[#E4E4E0] bg-white p-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3.5">
          <div
            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full font-mono text-sm font-bold tabular-nums ${
              lastBall !== null
                ? 'bg-[#115E35] text-white'
                : 'border border-dashed border-[#D8D8D2] bg-[#F7F7F5] text-[#8B929E]'
            }`}
          >
            {lastBall !== null ? formatBall(lastBall) : '—'}
          </div>
          <div>
            <p className="text-xs font-medium text-[#5C6470]">
              {lastBall !== null
                ? `Ball #${gameState.calledNumbers.length} called`
                : 'Ready to begin round'}
            </p>
            <p className="font-display text-base font-bold text-[#141923]">
              {lastBall !== null ? `Latest: ${formatBall(lastBall)}` : 'No balls called yet'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleDrawClick}
            disabled={busyDraw || gameState.calledNumbers.length >= 75}
            className="rounded-lg bg-[#115E35] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0D4A2A] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {gameState.calledNumbers.length >= 75 ? 'All 75 Called' : 'Draw Random Ball'}
          </button>

          <div className="flex items-center gap-1 rounded-lg border border-[#E4E4E0] bg-[#F7F7F5] p-1">
            <span className="flex items-center gap-1 px-2 text-xs font-medium text-[#5C6470]">
              {autoIntervalSec > 0 ? (
                <Pause className="h-3 w-3 text-[#115E35]" />
              ) : (
                <Play className="h-3 w-3" />
              )}
              Auto:
            </span>
            {[0, 5, 10, 15].map((sec) => (
              <button
                key={sec}
                type="button"
                onClick={() => setAutoIntervalSec(sec)}
                className={`rounded-md px-2.5 py-1 font-mono text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  autoIntervalSec === sec
                    ? 'bg-white text-[#141923] shadow-xs'
                    : 'text-[#5C6470] hover:text-[#141923]'
                }`}
              >
                {sec === 0 ? 'Off' : sec === autoIntervalSec ? `${countdown}s` : `${sec}s`}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void onUndoLastCall()}
            disabled={gameState.calledNumbers.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8D8D2] bg-white px-3.5 py-2 text-xs font-semibold text-[#141923] transition-colors hover:bg-[#F1F1ED] disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Undo2 className="h-3.5 w-3.5" />
            Undo Last
          </button>
        </div>
      </section>

      {/* Side-by-Side Master Caller Board (1-75) + Winning Pattern */}
      <div className="mb-8 grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
        {/* Left: Master Caller Board (1-75) */}
        <section className="rounded-xl border border-[#E4E4E0] bg-white p-5 xl:col-span-7">
          <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
            <div>
              <h2 className="font-display text-lg font-bold text-[#141923]">
                Master Caller Board (1–75)
              </h2>
              <p className="mt-0.5 text-xs text-[#5C6470] tabular-nums">
                {gameState.calledNumbers.length} of 75 numbers called ·{' '}
                {lockCalledNumbers
                  ? 'Click any uncalled number to mark & lock (locked numbers cannot be removed)'
                  : 'Unlocked · Click any number to mark or unmark across all cards'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setLockCalledNumbers((v) => !v);
                  setBoardLockHint(null);
                }}
                aria-pressed={lockCalledNumbers}
                title={
                  lockCalledNumbers
                    ? 'Called numbers are locked so clicking cannot remove them. Click to unlock.'
                    : 'Unlocked: clicking a called number removes it. Click to lock.'
                }
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  lockCalledNumbers
                    ? 'border-[#115E35]/35 bg-[#F2FBF6] text-[#115E35] hover:bg-[#E4F7EC]'
                    : 'border-[#D97706]/40 bg-[#FFFBEB] text-[#B45309] hover:bg-[#FEF3C7]'
                }`}
              >
                {lockCalledNumbers ? (
                  <Lock className="h-3.5 w-3.5" />
                ) : (
                  <Unlock className="h-3.5 w-3.5" />
                )}
                {lockCalledNumbers ? 'Locked' : 'Unlocked'}
              </button>

              {confirmReset ? (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setAutoIntervalSec(0);
                      setConfirmReset(false);
                      setBoardLockHint(null);
                      void onResetRound();
                    }}
                    className="rounded-lg bg-[#DC2626] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#B91C1C] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Confirm Reset
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="rounded-lg border border-[#D8D8D2] bg-white px-3 py-1.5 text-xs font-semibold text-[#5C6470] hover:text-[#141923] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8D8D2] bg-white px-3.5 py-2 text-xs font-semibold text-[#141923] transition-colors hover:bg-[#F4F4F0] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset Calls
                </button>
              )}
            </div>
          </div>

          {boardLockHint && (
            <div className="mb-3 flex items-center gap-2 rounded-lg border border-[#115E35]/25 bg-[#F2FBF6] px-3 py-2 text-xs font-medium text-[#115E35]">
              <Lock className="h-3.5 w-3.5 shrink-0" />
              <span>{boardLockHint}</span>
            </div>
          )}

          <div className="space-y-2 overflow-x-auto">
            {BINGO_LETTERS.map((letter, colIdx) => {
              const { min, max } = COLUMN_RANGES[colIdx];
              const nums: number[] = [];
              for (let n = min; n <= max; n++) nums.push(n);
              return (
                <div key={letter} className="flex min-w-[600px] items-center gap-2">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[#115E35] font-display text-sm font-bold text-white">
                    {letter}
                  </div>
                  <div className="grid flex-1 grid-cols-15 gap-1.5">
                    {nums.map((n) => {
                      const isCalled = calledSet.has(n);
                      const isLatest = lastBall === n;
                      const isLockedCalled = isCalled && lockCalledNumbers;
                      return (
                        <button
                          key={n}
                          type="button"
                          onClick={() => void handleToggleBall(n)}
                          aria-pressed={isCalled}
                          aria-label={`Ball ${letter}-${n}${isLockedCalled ? ', locked' : isCalled ? ', called' : ''}`}
                          title={
                            isLockedCalled
                              ? `${letter}-${n} is locked (click Locked above to unlock)`
                              : isCalled
                                ? `Click to unmark ${letter}-${n}`
                                : `Click to mark ${letter}-${n}`
                          }
                          className={`relative flex h-9 items-center justify-center rounded-md font-mono text-xs font-semibold tabular-nums active:scale-95 ${
                            isLockedCalled ? 'cursor-not-allowed' : 'cursor-pointer'
                          } ${
                            isLatest
                              ? 'bg-[#D97706] text-white ring-2 ring-[#F59E0B]/50'
                              : isCalled
                                ? 'bg-[#115E35] text-white hover:bg-[#0D4A2A]'
                                : 'bg-[#F4F4F0] text-[#141923] hover:bg-[#E6E6E0]'
                          }`}
                        >
                          {n}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Right: Winning Pattern Selector */}
        <section className="rounded-xl border border-[#E4E4E0] bg-white p-5 xl:col-span-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-[#141923]">
                Winning Pattern
              </h2>
              <p className="mt-0.5 text-xs text-[#5C6470]">
                Select the active rule used to evaluate Winners, 1 Away, and 3 to Go cards.
              </p>
            </div>
          </div>

          {/* Active Pattern Summary */}
          <div className="mt-3 flex items-center gap-3 rounded-lg border border-[#115E35]/25 bg-[#F2FBF6] px-3 py-2">
            <PatternMiniGrid
              mask={getPatternPreviewMask(gameState.pattern, gameState.customPatternMask)}
              size="sm"
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-[#115E35] truncate">
                Active: {activePatternMeta.label}
              </p>
              <p className="text-[11px] text-[#5C6470] truncate">
                {activePatternMeta.description}
              </p>
            </div>
          </div>

          {/* Category Tabs */}
          <div className="mt-3 grid grid-cols-3 gap-1.5 rounded-lg bg-[#F3F3EF] p-1">
            <button
              type="button"
              onClick={() => setPatternTab('classic')}
              className={`rounded-md px-2 py-1.5 text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer ${
                patternTab === 'classic'
                  ? 'bg-white text-[#141923] shadow-xs'
                  : 'text-[#5C6470] hover:text-[#141923]'
              }`}
            >
              Classic ({classicPatterns.length})
            </button>
            <button
              type="button"
              onClick={() => setPatternTab('letter')}
              className={`rounded-md px-2 py-1.5 text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer ${
                patternTab === 'letter'
                  ? 'bg-white text-[#141923] shadow-xs'
                  : 'text-[#5C6470] hover:text-[#141923]'
              }`}
            >
              Letters A–Z ({letterPatterns.length})
            </button>
            <button
              type="button"
              onClick={() => setPatternTab('number')}
              className={`rounded-md px-2 py-1.5 text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer ${
                patternTab === 'number'
                  ? 'bg-white text-[#141923] shadow-xs'
                  : 'text-[#5C6470] hover:text-[#141923]'
              }`}
            >
              Numbers 1–0 ({numberPatterns.length})
            </button>
          </div>

          {patternTab === 'classic' ? (
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {classicPatterns.map((opt) => {
                const active = gameState.pattern === opt.id;
                const miniMask = getPatternPreviewMask(opt.id, gameState.customPatternMask);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => void onUpdateSettings({ pattern: opt.id })}
                    className={`flex items-center gap-3 rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-[#115E35] bg-[#F2FBF6]'
                        : 'border-[#E4E4E0] bg-white hover:border-[#B8B8B0] hover:bg-[#FAFAF8]'
                    }`}
                  >
                    <div className="grid shrink-0 grid-cols-5 gap-[2px]" aria-hidden="true">
                      {miniMask.map((row, rIdx) =>
                        row.map((cellActive, cIdx) => (
                          <span
                            key={`${rIdx}-${cIdx}`}
                            className={`h-1.5 w-1.5 rounded-[1px] ${
                              cellActive ? 'bg-[#115E35]' : 'bg-[#E4E4E0]'
                            }`}
                          />
                        ))
                      )}
                    </div>
                    <span
                      className={`text-xs font-semibold truncate ${
                        active ? 'text-[#115E35]' : 'text-[#141923]'
                      }`}
                    >
                      {opt.label}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : patternTab === 'letter' ? (
            <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
              {letterPatterns.map((opt) => {
                const active = gameState.pattern === opt.id;
                const miniMask = getPatternPreviewMask(opt.id, gameState.customPatternMask);
                const shortLetter = opt.label.replace(/^Letter\s+/, '');
                return (
                  <button
                    key={opt.id}
                    type="button"
                    title={opt.description}
                    onClick={() => void onUpdateSettings({ pattern: opt.id })}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-[#115E35] bg-[#F2FBF6]'
                        : 'border-[#E4E4E0] bg-white hover:border-[#B8B8B0] hover:bg-[#FAFAF8]'
                    }`}
                  >
                    <div className="grid shrink-0 grid-cols-5 gap-[1.5px]" aria-hidden="true">
                      {miniMask.map((row, rIdx) =>
                        row.map((cellActive, cIdx) => (
                          <span
                            key={`${rIdx}-${cIdx}`}
                            className={`h-1.5 w-1.5 rounded-[1px] ${
                              cellActive ? 'bg-[#115E35]' : 'bg-[#E4E4E0]'
                            }`}
                          />
                        ))
                      )}
                    </div>
                    <span
                      className={`font-display text-sm font-bold ${
                        active ? 'text-[#115E35]' : 'text-[#141923]'
                      }`}
                    >
                      {shortLetter}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
              {numberPatterns.map((opt) => {
                const active = gameState.pattern === opt.id;
                const miniMask = getPatternPreviewMask(opt.id, gameState.customPatternMask);
                const shortDigit = opt.label.replace(/^Number\s+/, '');
                return (
                  <button
                    key={opt.id}
                    type="button"
                    title={opt.description}
                    onClick={() => void onUpdateSettings({ pattern: opt.id })}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2.5 text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-[#115E35] bg-[#F2FBF6]'
                        : 'border-[#E4E4E0] bg-white hover:border-[#B8B8B0] hover:bg-[#FAFAF8]'
                    }`}
                  >
                    <div className="grid shrink-0 grid-cols-5 gap-[1.5px]" aria-hidden="true">
                      {miniMask.map((row, rIdx) =>
                        row.map((cellActive, cIdx) => (
                          <span
                            key={`${rIdx}-${cIdx}`}
                            className={`h-1.5 w-1.5 rounded-[1px] ${
                              cellActive ? 'bg-[#115E35]' : 'bg-[#E4E4E0]'
                            }`}
                          />
                        ))
                      )}
                    </div>
                    <span
                      className={`font-mono text-sm font-bold ${
                        active ? 'text-[#115E35]' : 'text-[#141923]'
                      }`}
                    >
                      {shortDigit}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {gameState.pattern === 'CUSTOM' && (
            <div className="mt-4 rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] p-4">
              <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-start">
                <PatternMiniGrid
                  mask={gameState.customPatternMask}
                  interactive
                  onToggleCell={(r, c) => void handleCustomMaskToggle(r, c)}
                  size="md"
                />
                <div className="text-xs text-[#5C6470]">
                  <p className="font-semibold text-[#141923]">Custom Grid Editor</p>
                  <p className="mt-1 leading-relaxed">
                    Click squares on the 5x5 grid to define the exact cells required for a valid
                    Bingo.
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className="mt-4 flex items-center justify-between border-t border-[#EEEEEA] pt-4">
            <div>
              <p className="text-xs font-bold text-[#141923]">Center FREE Space</p>
              <p className="text-[11px] text-[#5C6470]">
                Automatically count the center square as marked on every card.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={gameState.freeSpaceEnabled}
              onClick={() =>
                void onUpdateSettings({ freeSpaceEnabled: !gameState.freeSpaceEnabled })
              }
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                gameState.freeSpaceEnabled
                  ? 'bg-[#115E35] text-white'
                  : 'border border-[#D8D8D2] bg-white text-[#5C6470]'
              }`}
            >
              {gameState.freeSpaceEnabled ? 'Enabled' : 'Disabled'}
            </button>
          </div>
        </section>
      </div>

      {/* Lower Two-Column Console: Claims & Registered Card Standings */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Left: Claims Verification Queue */}
        <section className="lg:col-span-5">
          <div className="rounded-xl border border-[#E4E4E0] bg-white p-5">
            <div className="mb-4 flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-bold text-[#141923]">
                  Verification Claims ({gameState.claims.length})
                </h2>
                <p className="mt-0.5 text-xs text-[#5C6470]">
                  {pendingClaimsCount > 0
                    ? `${pendingClaimsCount} claim${pendingClaimsCount === 1 ? '' : 's'} waiting for review`
                    : 'Submitted card checks from the Checker page appear here.'}
                </p>
              </div>
              {gameState.claims.length > 0 && (
                <button
                  type="button"
                  onClick={() => void onClearClaims()}
                  className="text-xs font-semibold text-[#5C6470] hover:text-[#141923] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Clear Log
                </button>
              )}
            </div>

            {gameState.claims.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#D8D8D2] bg-[#FAFAF8] px-4 py-7 text-center">
                <p className="text-xs font-medium text-[#5C6470]">
                  No Bingo claims submitted in Round {gameState.roundNumber} yet.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#EEEEEA]">
                {gameState.claims.map((claim) => (
                  <div
                    key={claim.id}
                    className="flex flex-col justify-between gap-3 py-3.5 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono font-bold text-[#141923]">
                          {claim.cardId}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-[#141923]">{claim.playerName}</span>
                        <span aria-hidden="true">·</span>
                        {claim.isValid ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-[#15803D]">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Valid ({claim.matchedPatternNames.join(', ')})
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-semibold text-[#DC2626]">
                            <XCircle className="h-3.5 w-3.5" />
                            Not Valid ({claim.missingCount} away)
                          </span>
                        )}
                      </div>
                      <p className="mt-1 font-mono text-[11px] text-[#5C6470]">
                        {claim.id} · Status: {claim.status}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onInspectCard(claim.cardId, claim.grid)}
                        className="inline-flex items-center gap-1 rounded-md border border-[#D8D8D2] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#141923] hover:bg-[#F1F1ED] cursor-pointer"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Inspect
                      </button>

                      {claim.status === 'PENDING' && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              if (soundEnabled && claim.isValid) playBingoFanfare();
                              void onResolveClaim(claim.id, 'APPROVED');
                            }}
                            className="rounded-md bg-[#15803D] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#166534] cursor-pointer"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => void onResolveClaim(claim.id, 'REJECTED')}
                            className="rounded-md border border-[#DC2626]/30 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
                          >
                            Reject
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Right: Registered Cards & Live Standings */}
        <section className="lg:col-span-7">
          <div className="rounded-xl border border-[#E4E4E0] bg-white p-5">
            <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <h2 className="font-display text-lg font-bold text-[#141923]">
                  Registered Cards ({gameState.cards.length})
                </h2>
                <p className="mt-0.5 text-xs text-[#5C6470]">
                  Ranked live by proximity to the active winning pattern.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowCardStudio(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#115E35] bg-[#115E35] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0D4A2A] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Palette className="h-3.5 w-3.5" />
                  Card Designer &amp; PDF (30k)
                </button>
                <button
                  type="button"
                  onClick={() => exportCardsPdf(gameState.cards, gameState.roundTitle, `ROUND ${gameState.roundNumber}`)}
                  disabled={gameState.cards.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8D8D2] bg-white px-3 py-1.5 text-xs font-semibold text-[#141923] hover:bg-[#F1F1ED] disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Export PDF ({gameState.cards.length.toLocaleString()})
                </button>
                <button
                  type="button"
                  disabled={importingPdf}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8D8D2] bg-white px-3 py-1.5 text-xs font-semibold text-[#141923] hover:bg-[#F1F1ED] disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FileUp className="h-3.5 w-3.5 text-[#115E35]" />
                  {importingPdf ? 'Importing PDF...' : 'Import PDF'}
                </button>
                <input
                  type="file"
                  accept=".pdf,.txt,.csv"
                  ref={fileInputRef}
                  onChange={(e) => void handlePdfUpload(e)}
                  className="hidden"
                />
                {confirmDeleteTarget ? (
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={clearingCards}
                      onClick={() => void handleDeleteTargetAmount()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#DC2626] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#B91C1C] disabled:opacity-55 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {clearingCards
                        ? clearProgress && clearProgress.total > 0
                          ? `Deleting (${clearProgress.deleted.toLocaleString()}/${clearProgress.total.toLocaleString()})...`
                          : 'Deleting...'
                        : `Confirm Delete ${Math.min(parsedDeleteQty, gameState.cards.length).toLocaleString()}`}
                    </button>
                    <button
                      type="button"
                      disabled={clearingCards}
                      onClick={() => setConfirmDeleteTarget(false)}
                      className="rounded-lg border border-[#D8D8D2] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#5C6470] hover:text-[#141923] disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (parsedDeleteQty > 0 && gameState.cards.length > 0) {
                        setCardsError(null);
                        setConfirmClearCards(false);
                        setConfirmDeleteTarget(true);
                      }
                    }}
                    className="inline-flex items-center overflow-hidden rounded-lg border border-[#DC2626]/35 bg-[#FEF2F2]"
                  >
                    <input
                      type="number"
                      min={1}
                      max={Math.max(1, gameState.cards.length)}
                      disabled={gameState.cards.length === 0 || clearingCards}
                      value={deleteQtyDraft}
                      onChange={(e) => setDeleteQtyDraft(e.target.value)}
                      aria-label="Target number of cards to delete"
                      placeholder="Qty"
                      className="w-16 border-r border-[#DC2626]/25 bg-white px-2 py-1.5 text-center font-mono text-xs font-semibold text-[#991B1B] tabular-nums focus:outline-none disabled:bg-[#F7F7F5] disabled:text-[#8B929E] [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                    />
                    <button
                      type="submit"
                      disabled={gameState.cards.length === 0 || clearingCards || parsedDeleteQty < 1}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#DC2626] hover:bg-[#FEE2E2] disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {`Delete ${
                        parsedDeleteQty > 0
                          ? (gameState.cards.length > 0
                              ? Math.min(parsedDeleteQty, gameState.cards.length)
                              : parsedDeleteQty
                            ).toLocaleString()
                          : ''
                      }`}
                    </button>
                  </form>
                )}
                {confirmClearCards ? (
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={clearingCards}
                      onClick={() => void handleClearAllCards()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#DC2626] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#B91C1C] disabled:opacity-55 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {clearingCards
                        ? clearProgress && clearProgress.total > 0
                          ? `Deleting (${clearProgress.deleted}/${clearProgress.total})...`
                          : 'Deleting All...'
                        : `Confirm Delete (${gameState.cards.length})`}
                    </button>
                    <button
                      type="button"
                      disabled={clearingCards}
                      onClick={() => {
                        setConfirmClearCards(false);
                        setCardsError(null);
                      }}
                      className="rounded-lg border border-[#D8D8D2] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#5C6470] hover:text-[#141923] disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setCardsError(null);
                      setConfirmDeleteTarget(false);
                      setConfirmClearCards(true);
                    }}
                    disabled={gameState.cards.length === 0 || clearingCards}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#DC2626]/35 bg-[#FEF2F2] px-3 py-1.5 text-xs font-semibold text-[#DC2626] hover:bg-[#FEE2E2] disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete All
                  </button>
                )}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleGenerateByQuantity();
                  }}
                  className="inline-flex items-center overflow-hidden rounded-lg border border-[#D8D8D2] bg-white"
                >
                  <input
                    type="number"
                    min={1}
                    max={MAX_HALL_CARDS}
                    value={generateQtyDraft}
                    onChange={(e) => setGenerateQtyDraft(e.target.value)}
                    aria-label="Number of cards to generate"
                    placeholder="Qty"
                    className="w-16 border-r border-[#E4E4E0] bg-[#FAFAF8] px-2 py-1.5 text-center font-mono text-xs font-semibold text-[#141923] tabular-nums focus:bg-white focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                  />
                  <button
                    type="submit"
                    disabled={generatingQty || parsedGenerateQty < 1}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#141923] hover:bg-[#F1F1ED] disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {generatingQty
                      ? 'Adding...'
                      : `Add ${parsedGenerateQty > 0 ? parsedGenerateQty.toLocaleString() : ''}`}
                  </button>
                </form>
                <button
                  type="button"
                  onClick={() => {
                    setNewCardIdInput('');
                    setNewCardLabel('');
                    setNewCardGrid(generateRandomCardGrid());
                    setNewCardError(null);
                    setShowNewCardForm((v) => !v);
                  }}
                  className="rounded-lg bg-[#141923] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#242B38] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {showNewCardForm ? 'Close Form' : 'Add Custom Card'}
                </button>
              </div>
            </div>

            {cardsError && (
              <div className="mb-4 flex items-center gap-2 rounded-lg border border-[#DC2626]/30 bg-[#FEF2F2] px-3.5 py-2 text-xs font-medium text-[#DC2626]">
                <XCircle className="h-4 w-4 shrink-0" />
                <span>{cardsError}</span>
              </div>
            )}

            {pdfImportFeedback && (
              <div className="mb-4 flex items-center gap-2 rounded-lg border border-[#15803D]/30 bg-[#ECFDF5] px-3.5 py-2 text-xs font-medium text-[#15803D]">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{pdfImportFeedback}</span>
              </div>
            )}

            {showNewCardForm && (
              <form
                onSubmit={handleSaveNewCard}
                className="mb-5 rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] p-4"
              >
                <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                  <input
                    type="text"
                    value={newCardIdInput}
                    onChange={(e) => setNewCardIdInput(e.target.value)}
                    placeholder="Card # (e.g. 500 or CARD-500)"
                    aria-label="Card number or ID"
                    className="w-full sm:w-44 rounded-md border border-[#D8D8D2] bg-white px-3 py-1.5 font-mono text-xs text-[#141923] focus:border-[#141923] focus:outline-none"
                  />
                  <input
                    type="text"
                    value={newCardLabel}
                    onChange={(e) => setNewCardLabel(e.target.value)}
                    placeholder="Card label (e.g. Table 5 · Seat C)"
                    aria-label="New card label"
                    className="flex-1 rounded-md border border-[#D8D8D2] bg-white px-3 py-1.5 text-xs text-[#141923] focus:border-[#141923] focus:outline-none"
                  />
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={handleClearNewCardGrid}
                      className="rounded-md border border-[#D8D8D2] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#5C6470] hover:bg-[#F1F1ED] hover:text-[#141923] whitespace-nowrap cursor-pointer"
                    >
                      Clear Digits
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setNewCardGrid(generateRandomCardGrid());
                        setNewCardError(null);
                      }}
                      className="rounded-md border border-[#D8D8D2] bg-white px-3 py-1.5 text-xs font-semibold text-[#141923] hover:bg-[#F1F1ED] whitespace-nowrap cursor-pointer"
                    >
                      Auto-Fill
                    </button>
                  </div>
                </div>

                <p className="mb-3 text-center text-[11px] text-[#5C6470]">
                  Type digits square by square (auto-advances) · B: 1–15 · I: 16–30 · N: 31–45 · G: 46–60 · O: 61–75
                </p>

                <div className="mx-auto max-w-[300px]">
                  <div className="mb-1 grid grid-cols-5 gap-1.5">
                    {BINGO_LETTERS.map((l) => (
                      <div
                        key={l}
                        className="text-center font-display text-xs font-bold text-[#141923]"
                      >
                        {l}
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    {newCardGrid.map((row, rIdx) =>
                      row.map((val, cIdx) => {
                        const cellIdx = rIdx * 5 + cIdx;
                        return rIdx === 2 && cIdx === 2 ? (
                          <div
                            key={`${rIdx}-${cIdx}`}
                            className="flex h-10 items-center justify-center rounded border border-[#E4E4E0] bg-[#EEEEEA] font-display text-[10px] font-bold text-[#5C6470]"
                          >
                            FREE
                          </div>
                        ) : (
                          <input
                            key={`${rIdx}-${cIdx}`}
                            ref={(el) => {
                              newCardCellRefs.current[cellIdx] = el;
                            }}
                            type="text"
                            inputMode="numeric"
                            maxLength={2}
                            placeholder={`${COLUMN_RANGES[cIdx].min}–${COLUMN_RANGES[cIdx].max}`}
                            aria-label={`${BINGO_LETTERS[cIdx]} row ${rIdx + 1}`}
                            value={val ?? ''}
                            onChange={(e) => handleNewCardCellChange(rIdx, cIdx, e.target.value)}
                            onKeyDown={(e) => handleNewCardCellKeyDown(rIdx, cIdx, e)}
                            className="h-10 w-full rounded border border-[#D8D8D2] bg-white text-center font-mono text-xs font-bold text-[#141923] tabular-nums placeholder:text-[9px] placeholder:font-normal placeholder:text-[#9CA3AF] focus:border-[#141923] focus:outline-none"
                          />
                        );
                      })
                    )}
                  </div>
                </div>

                {newCardError && (
                  <p className="mt-2.5 text-center text-xs font-medium text-[#DC2626]">
                    {newCardError}
                  </p>
                )}

                <div className="mt-3 flex justify-end">
                  <button
                    type="submit"
                    disabled={savingNewCard}
                    className="rounded-lg bg-[#C81E1E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#A81818] disabled:opacity-50 cursor-pointer"
                  >
                    {savingNewCard ? 'Registering...' : 'Register Card'}
                  </button>
                </div>
              </form>
            )}

            {gameState.cards.length > 0 && (
              <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <input
                  type="search"
                  value={cardsSearchQuery}
                  onChange={(e) => setCardsSearchQuery(e.target.value)}
                  placeholder="Search Card ID or label..."
                  aria-label="Search registered cards"
                  className="w-full sm:w-64 rounded-lg border border-[#D8D8D2] bg-[#FAFAF8] px-3 py-1.5 text-xs text-[#141923] placeholder:text-[#8B929E] focus:border-[#141923] focus:bg-white focus:outline-none"
                />
                <span className="text-[11px] font-medium text-[#5C6470] tabular-nums">
                  Showing{' '}
                  {filteredCardIndices.length === 0
                    ? 0
                    : ((safeAdminCardsPage - 1) * adminCardsPageSize + 1).toLocaleString()}
                  –
                  {Math.min(
                    safeAdminCardsPage * adminCardsPageSize,
                    filteredCardIndices.length
                  ).toLocaleString()}{' '}
                  of {filteredCardIndices.length.toLocaleString()}
                </span>
              </div>
            )}

            <div className="max-h-[380px] overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 border-b border-[#E4E4E0] bg-white text-[#5C6470]">
                  <tr>
                    <th className="py-2 pr-3 font-semibold">Card ID</th>
                    <th className="py-2 pr-3 font-semibold">Label</th>
                    <th className="py-2 pr-3 text-right font-semibold">Matched</th>
                    <th className="py-2 pr-3 text-right font-semibold">Status</th>
                    <th className="py-2 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEEEEA]">
                  {visibleAdminStandings.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-xs text-[#5C6470]">
                        {gameState.cards.length === 0 ? (
                          <>
                            0 registered cards. Use{' '}
                            <span className="font-semibold text-[#141923]">Add Custom Card</span>,{' '}
                            <span className="font-semibold text-[#141923]">Import PDF</span>, or{' '}
                            <span className="font-semibold text-[#141923]">Generate 5</span> to
                            register cards.
                          </>
                        ) : (
                          'No registered cards match your search.'
                        )}
                      </td>
                    </tr>
                  ) : (
                    visibleAdminStandings.map(({ card, totalMatchedCount, closestRemaining, isBingo }) => (
                      <tr key={card.id} className="hover:bg-[#FAFAF8]">
                        <td className="py-2.5 pr-3 font-mono font-bold text-[#141923] whitespace-nowrap">
                          {card.id}
                        </td>
                        <td className="py-2.5 pr-3 text-[#5C6470]">{card.label}</td>
                        <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-[#141923]">
                          {totalMatchedCount}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                          {isBingo ? (
                            <span className="text-[#15803D]">BINGO</span>
                          ) : closestRemaining === 1 ? (
                            <span className="text-[#D97706]">1 away</span>
                          ) : (
                            <span className="text-[#5C6470]">
                              {closestRemaining} away
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onInspectCard(card.id, card.grid)}
                              aria-label={`Inspect ${card.id}`}
                              className="rounded border border-[#D8D8D2] bg-white px-2 py-1 text-[11px] font-semibold text-[#141923] hover:bg-[#F1F1ED] cursor-pointer"
                            >
                              Check
                            </button>
                            <button
                              type="button"
                              onClick={() => void onDeleteCard(card.id)}
                              aria-label={`Delete ${card.id}`}
                              className="rounded border border-transparent p-1 text-[#8B929E] hover:text-[#DC2626] cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {adminCardsTotalPages > 1 && (
              <div className="mt-3 flex items-center justify-between border-t border-[#EEEEEA] pt-3">
                <button
                  type="button"
                  disabled={safeAdminCardsPage <= 1}
                  onClick={() => setCardsTablePage((p) => Math.max(1, p - 1))}
                  className="rounded border border-[#D8D8D2] bg-white px-2.5 py-1 text-xs font-semibold text-[#141923] hover:bg-[#F1F1ED] disabled:opacity-45 cursor-pointer"
                >
                  Previous
                </button>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const parsed = Number.parseInt(adminPageJumpDraft, 10);
                    if (!Number.isNaN(parsed)) {
                      setCardsTablePage(Math.min(adminCardsTotalPages, Math.max(1, parsed)));
                    }
                  }}
                  className="inline-flex items-center gap-1.5"
                >
                  <span className="font-mono text-xs font-semibold text-[#5C6470]">Page</span>
                  <input
                    type="number"
                    min={1}
                    max={adminCardsTotalPages}
                    value={adminPageJumpDraft}
                    onChange={(e) => setAdminPageJumpDraft(e.target.value)}
                    aria-label="Jump to admin cards page"
                    className="w-14 rounded border border-[#D8D8D2] bg-[#FAFAF8] px-1.5 py-0.5 text-center font-mono text-xs font-semibold text-[#141923] tabular-nums focus:border-[#141923] focus:bg-white focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                  />
                  <span className="font-mono text-xs font-semibold text-[#5C6470] tabular-nums">
                    of {adminCardsTotalPages.toLocaleString()}
                  </span>
                </form>
                <button
                  type="button"
                  disabled={safeAdminCardsPage >= adminCardsTotalPages}
                  onClick={() =>
                    setCardsTablePage((p) => Math.min(adminCardsTotalPages, p + 1))
                  }
                  className="rounded border border-[#D8D8D2] bg-white px-2.5 py-1 text-xs font-semibold text-[#141923] hover:bg-[#F1F1ED] disabled:opacity-45 cursor-pointer"
                >
                  Next
                </button>
              </div>
            )}
          </div>
        </section>
      </div>

      <AdminSettingsModal
        open={showSettings}
        initialTab={settingsTab}
        onClose={() => setShowSettings(false)}
        authState={authState}
        gameState={gameState}
        activeSessions={activeSessions}
        onRevokeSession={onRevokeSession}
        onAuthorizeSession={onAuthorizeSession}
        onRemoveSession={onRemoveSession}
        onRevokeAllOtherSessions={onRevokeAllOtherSessions}
        onUpdateSettings={onUpdateSettings}
        onListDelegatedAdmins={onListDelegatedAdmins}
        onAddDelegatedAdmin={onAddDelegatedAdmin}
        onRemoveDelegatedAdmin={onRemoveDelegatedAdmin}
        onChangePassword={onChangePassword}
        onSendPasswordReset={onSendPasswordReset}
      />

      <BingoCardStudioModal
        open={showCardStudio}
        onClose={() => setShowCardStudio(false)}
        onRegisterBatchToChecker={onGenerateBulkCards}
      />
    </main>
  );
};
