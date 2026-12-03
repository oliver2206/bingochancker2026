import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Award,
  Bookmark,
  CheckCircle2,
  Edit3,
  Eye,
  Grid2x2,
  LayoutGrid,
  RotateCcw,
  Search,
  Send,
  Shuffle,
  Star,
  X,
  XCircle,
} from 'lucide-react';
import { BingoCardGrid } from '../components/BingoCardGrid';
import { PatternMiniGrid } from '../components/PatternMiniGrid';
import {
  BINGO_LETTERS,
  COLUMN_RANGES,
  PATTERN_OPTIONS,
  compileEvalContext,
  evaluateCard,
  evaluateCardFast,
  formatBall,
  generateRandomCardGrid,
  getPatternPreviewMask,
  type BingoClaim,
  type BingoGameState,
  type BingoGrid,
} from '../lib/bingo';
import { getFriendlyFirestoreError } from '../firebase';
import { playBingoFanfare } from '../lib/sound';

type CardFilterTab = 'all' | 'winners' | 'one_away' | 'three_to_go' | 'pinned';
type CardDensityMode = 'standard' | 'compact';

interface CheckerPageProps {
  gameState: BingoGameState;
  activeCardId: string;
  activeGrid: BingoGrid;
  isSignedIn: boolean;
  onSelectCard: (cardId: string, grid: BingoGrid) => void;
  onUpdateGrid: (grid: BingoGrid) => void;
  onSubmitClaim: (payload: {
    cardId: string;
    playerName: string;
    grid: BingoGrid;
  }) => Promise<BingoClaim>;
  inspectTrigger?: number;
}

export const CheckerPage: React.FC<CheckerPageProps> = ({
  gameState,
  activeCardId,
  activeGrid,
  isSignedIn,
  onSelectCard,
  onUpdateGrid,
  onSubmitClaim,
  inspectTrigger = 0,
}) => {
  const [filterTab, setFilterTab] = useState<CardFilterTab>('all');
  const [densityMode, setDensityMode] = useState<CardDensityMode>('compact');
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearch = React.useDeferredValue(searchQuery);
  const [currentPage, setCurrentPage] = useState(1);
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(() => new Set());

  // Inspector / Manual Checker Modal State
  const [showInspector, setShowInspector] = useState(false);
  const [editable, setEditable] = useState(false);
  const [showCalledBoard, setShowCalledBoard] = useState(false);
  const [playerName, setPlayerName] = useState('');
  const [claimFeedback, setClaimFeedback] = useState<string | null>(null);
  const [submittingClaim, setSubmittingClaim] = useState(false);

  React.useEffect(() => {
    if (inspectTrigger > 0) {
      setEditable(false);
      setClaimFeedback(null);
      setShowInspector(true);
    }
  }, [inspectTrigger]);

  const calledSet = useMemo(() => new Set(gameState.calledNumbers), [gameState.calledNumbers]);
  const lastBall =
    gameState.calledNumbers.length > 0
      ? gameState.calledNumbers[gameState.calledNumbers.length - 1]
      : null;

  const recentBalls = useMemo(
    () => [...gameState.calledNumbers].slice(-7).reverse(),
    [gameState.calledNumbers]
  );

  const patternMeta = useMemo(
    () => PATTERN_OPTIONS.find((p) => p.id === gameState.pattern) ?? PATTERN_OPTIONS[0],
    [gameState.pattern]
  );

  const patternPreviewMask = useMemo(
    () => getPatternPreviewMask(gameState.pattern, gameState.customPatternMask),
    [gameState.pattern, gameState.customPatternMask]
  );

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

  const evaluatedCards = useMemo(() => {
    const items = gameState.cards.map((card, index) => ({
      card,
      displayIndex: index + 1,
      fastEval: evaluateCardFast(card.grid, evalContext),
    }));
    items.sort((a, b) => {
      if (a.fastEval.isBingo !== b.fastEval.isBingo) {
        return a.fastEval.isBingo ? -1 : 1;
      }
      if (a.fastEval.closestRemaining !== b.fastEval.closestRemaining) {
        return a.fastEval.closestRemaining - b.fastEval.closestRemaining;
      }
      return b.fastEval.totalMatchedCount - a.fastEval.totalMatchedCount;
    });
    return items;
  }, [gameState.cards, evalContext]);

  const counts = useMemo(() => {
    let winners = 0;
    let oneAway = 0;
    let threeToGo = 0;
    let pinned = 0;
    for (let i = 0; i < evaluatedCards.length; i++) {
      const item = evaluatedCards[i];
      if (item.fastEval.isBingo) winners++;
      if (!item.fastEval.isBingo && item.fastEval.closestRemaining === 1) oneAway++;
      if (!item.fastEval.isBingo && item.fastEval.closestRemaining <= 3) threeToGo++;
      if (pinnedIds.has(item.card.id)) pinned++;
    }
    return {
      all: evaluatedCards.length,
      winners,
      oneAway,
      threeToGo,
      pinned,
    };
  }, [evaluatedCards, pinnedIds]);

  const filteredCards = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return evaluatedCards.filter((item) => {
      if (filterTab === 'winners' && !item.fastEval.isBingo) return false;
      if (
        filterTab === 'one_away' &&
        (item.fastEval.isBingo || item.fastEval.closestRemaining !== 1)
      ) {
        return false;
      }
      if (
        filterTab === 'three_to_go' &&
        (item.fastEval.isBingo || item.fastEval.closestRemaining > 3)
      ) {
        return false;
      }
      if (filterTab === 'pinned' && !pinnedIds.has(item.card.id)) return false;

      if (!q) return true;
      const cardNumStr = `card #${String(item.displayIndex).padStart(4, '0')}`;
      return (
        item.card.id.toLowerCase().includes(q) ||
        item.card.label.toLowerCase().includes(q) ||
        cardNumStr.includes(q)
      );
    });
  }, [evaluatedCards, filterTab, deferredSearch, pinnedIds]);

  const pageSize = densityMode === 'compact' ? 60 : 36;
  const totalPages = Math.max(1, Math.ceil(filteredCards.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);

  React.useEffect(() => {
    setCurrentPage(1);
  }, [filterTab, deferredSearch, densityMode]);

  const visiblePageCards = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredCards.slice(start, start + pageSize).map((item) => ({
      card: item.card,
      displayIndex: item.displayIndex,
      isPinned: pinnedIds.has(item.card.id),
      evaluation: evaluateCard(
        item.card.grid,
        gameState.calledNumbers,
        gameState.pattern,
        gameState.customPatternMask,
        gameState.freeSpaceEnabled
      ),
    }));
  }, [
    filteredCards,
    safePage,
    pageSize,
    pinnedIds,
    gameState.calledNumbers,
    gameState.pattern,
    gameState.customPatternMask,
    gameState.freeSpaceEnabled,
  ]);

  const activeEvaluation = useMemo(
    () =>
      evaluateCard(
        activeGrid,
        gameState.calledNumbers,
        gameState.pattern,
        gameState.customPatternMask,
        gameState.freeSpaceEnabled
      ),
    [
      activeGrid,
      gameState.calledNumbers,
      gameState.pattern,
      gameState.customPatternMask,
      gameState.freeSpaceEnabled,
    ]
  );

  const togglePin = (e: React.MouseEvent, cardId: string) => {
    e.stopPropagation();
    setPinnedIds((prev) => {
      const next = new Set(prev);
      if (next.has(cardId)) {
        next.delete(cardId);
      } else {
        next.add(cardId);
      }
      return next;
    });
  };

  const openCardInspector = (cardId: string, grid: BingoGrid, startEditable = false) => {
    onSelectCard(cardId, grid);
    setEditable(startEditable);
    setClaimFeedback(null);
    setShowInspector(true);
  };

  const handleOpenManualChecker = () => {
    const emptyGrid: BingoGrid = Array.from({ length: 5 }, () => Array(5).fill(null));
    openCardInspector('MANUAL', emptyGrid, true);
  };

  const handleGenerateRandomInModal = () => {
    onSelectCard('CUSTOM', generateRandomCardGrid());
    setEditable(false);
    setClaimFeedback(null);
  };

  const handleClearModalGrid = () => {
    const emptyGrid: BingoGrid = Array.from({ length: 5 }, () => Array(5).fill(null));
    onSelectCard('MANUAL', emptyGrid);
    setEditable(true);
    setClaimFeedback(null);
  };

  const handleCellChange = (row: number, col: number, value: number | null) => {
    const nextGrid = activeGrid.map((r, rIdx) =>
      r.map((cell, cIdx) => (rIdx === row && cIdx === col ? value : cell))
    );
    setClaimFeedback(null);
    onUpdateGrid(nextGrid);
  };

  const handleClaimSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEvaluation.isValidGrid) return;
    setSubmittingClaim(true);
    setClaimFeedback(null);
    try {
      const claim = await onSubmitClaim({
        cardId: activeCardId || 'MANUAL',
        playerName: playerName.trim() || 'Floor Player',
        grid: activeGrid,
      });
      if (claim.isValid) {
        playBingoFanfare();
        setClaimFeedback(`Claim ${claim.id} sent to Admin Control — verified valid Bingo.`);
      } else {
        setClaimFeedback(
          `Claim ${claim.id} sent to Admin Control (${claim.missingCount} number${
            claim.missingCount === 1 ? '' : 's'
          } remaining).`
        );
      }
    } catch (err: unknown) {
      setClaimFeedback(getFriendlyFirestoreError(err));
    } finally {
      setSubmittingClaim(false);
    }
  };

  const formatCardHeading = (cardId: string, displayIndex: number) => {
    const match = /^CARD-(\d+)$/i.exec(cardId);
    if (match) {
      return `Card #${match[1].padStart(4, '0')}`;
    }
    return `Card #${String(displayIndex).padStart(4, '0')}`;
  };

  return (
    <main className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6">
      {/* Live Session Strip */}
      <section className="mb-5 flex flex-col justify-between gap-4 rounded-xl border border-[#E4E4E0] bg-white p-4 lg:flex-row lg:items-center">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-3">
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
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#5C6470]">
                <span>Round {gameState.roundNumber}</span>
                <span aria-hidden="true">·</span>
                <span>{gameState.roundTitle}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono font-semibold text-[#141923] tabular-nums">
                  {gameState.calledNumbers.length} / 75 called
                </span>
              </div>
              <p className="mt-0.5 font-display text-base font-bold text-[#141923]">
                {lastBall !== null ? `Latest Ball: ${formatBall(lastBall)}` : 'Waiting for Admin Call'}
              </p>
            </div>
          </div>

          {recentBalls.length > 1 && (
            <div className="hidden items-center gap-1.5 border-l border-[#EEEEEA] pl-4 sm:flex">
              {recentBalls.slice(1, 6).map((num) => (
                <span
                  key={num}
                  className="rounded-md bg-[#F4F4F0] px-2 py-1 font-mono text-xs font-semibold text-[#141923] tabular-nums"
                >
                  {formatBall(num)}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2.5 rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] px-3 py-1.5">
            <PatternMiniGrid mask={patternPreviewMask} size="sm" />
            <div className="text-xs">
              <p className="font-semibold text-[#141923]">{patternMeta.label}</p>
              <p className="text-[11px] text-[#5C6470]">
                {gameState.freeSpaceEnabled ? 'FREE active' : 'No FREE'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowCalledBoard((v) => !v)}
            className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showCalledBoard
                ? 'border-[#141923] bg-[#141923] text-white'
                : 'border-[#D8D8D2] bg-white text-[#141923] hover:bg-[#F1F1ED]'
            }`}
          >
            {showCalledBoard ? 'Hide Called Board' : 'Called Board (1–75)'}
          </button>

          <button
            type="button"
            onClick={handleOpenManualChecker}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#141923] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#242B38] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Edit3 className="h-3.5 w-3.5" />
            Check Manual Card
          </button>
        </div>
      </section>

      {/* Expandable 1-75 Called Numbers Reference */}
      {showCalledBoard && (
        <section className="mb-5 rounded-xl border border-[#E4E4E0] bg-white p-4 overflow-x-auto">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-sm font-bold text-[#141923]">
              Called Numbers Reference
            </h2>
            <span className="font-mono text-xs text-[#5C6470] tabular-nums">
              {gameState.calledNumbers.length} / 75 called
            </span>
          </div>
          <div className="min-w-[640px] space-y-1.5">
            {BINGO_LETTERS.map((letter, colIdx) => {
              const { min, max } = COLUMN_RANGES[colIdx];
              const nums: number[] = [];
              for (let n = min; n <= max; n++) nums.push(n);
              return (
                <div key={letter} className="flex items-center gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded bg-[#115E35] font-display text-xs font-bold text-white">
                    {letter}
                  </span>
                  <div className="grid flex-1 grid-cols-15 gap-1">
                    {nums.map((n) => {
                      const isCalled = calledSet.has(n);
                      const isLatest = lastBall === n;
                      return (
                        <div
                          key={n}
                          className={`flex h-7 items-center justify-center rounded font-mono text-xs font-semibold tabular-nums ${
                            isLatest
                              ? 'bg-[#115E35] text-white'
                              : isCalled
                                ? 'bg-[#DC2626] text-white'
                                : 'bg-[#F4F4F0] text-[#8B929E]'
                          }`}
                        >
                          {n}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Filter Tabs, Density Switcher & Search Bar (Matches Reference Layout) */}
      <section className="mb-5 flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
        <div className="flex flex-wrap items-center gap-3">
          {/* Status Filter Segmented Bar */}
          <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-[#E4E4E0] bg-white p-1">
            {(
              [
                { id: 'all', label: `All (${counts.all})` },
                { id: 'winners', label: `Winners (${counts.winners})` },
                { id: 'one_away', label: `1 Away (${counts.oneAway})` },
                { id: 'three_to_go', label: `3 to Go (${counts.threeToGo})` },
                { id: 'pinned', label: `Pinned (${counts.pinned})` },
              ] as { id: CardFilterTab; label: string }[]
            ).map((tab) => {
              const active = filterTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterTab(tab.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'border border-[#D8D8D2] bg-[#FAFAF8] text-[#141923]'
                      : 'border border-transparent text-[#5C6470] hover:text-[#141923]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Standard / Compact Toggle */}
          <div className="inline-flex items-center gap-1 rounded-xl border border-[#E4E4E0] bg-white p-1">
            <button
              type="button"
              onClick={() => setDensityMode('standard')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                densityMode === 'standard'
                  ? 'border border-[#D8D8D2] bg-[#FAFAF8] text-[#141923]'
                  : 'border border-transparent text-[#5C6470] hover:text-[#141923]'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Standard
            </button>
            <button
              type="button"
              onClick={() => setDensityMode('compact')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                densityMode === 'compact'
                  ? 'border border-[#D8D8D2] bg-[#FAFAF8] text-[#141923]'
                  : 'border border-transparent text-[#5C6470] hover:text-[#141923]'
              }`}
            >
              <Grid2x2 className="h-3.5 w-3.5" />
              Compact
            </button>
          </div>
        </div>

        {/* Search Box */}
        <div className="relative w-full lg:w-72">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8B929E]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Find card #, serial (CARD-101)..."
            aria-label="Find card number or serial"
            className="w-full rounded-xl border border-[#E4E4E0] bg-white py-2 pr-3 pl-9 text-xs text-[#141923] placeholder:text-[#8B929E] focus:border-[#141923] focus:outline-none"
          />
        </div>
      </section>

      {/* Multi-Card Grid */}
      {filteredCards.length === 0 ? (
        <div className="rounded-xl border border-[#E4E4E0] bg-white px-6 py-14 text-center">
          <p className="font-display text-base font-bold text-[#141923]">
            {gameState.cards.length === 0
              ? 'No bingo cards registered yet'
              : 'No cards match this filter'}
          </p>
          <p className="mt-1 text-xs text-[#5C6470]">
            {gameState.cards.length === 0
              ? 'Registered cards will appear here once an admin adds or imports cards, or use Manual Card Check above.'
              : filterTab === 'pinned'
                ? 'Click the bookmark icon on any card to pin it here.'
                : gameState.calledNumbers.length === 0
                  ? 'No numbers have been called yet in this round.'
                  : 'Try switching back to All or clearing your search.'}
          </p>
          <div className="mt-4 flex items-center justify-center gap-2.5">
            {filterTab !== 'all' && gameState.cards.length > 0 && (
              <button
                type="button"
                onClick={() => setFilterTab('all')}
                className="rounded-lg border border-[#D8D8D2] bg-white px-3.5 py-2 text-xs font-semibold text-[#141923] hover:bg-[#F1F1ED] cursor-pointer"
              >
                Show All Cards
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          <section
            className={
              densityMode === 'compact'
                ? 'grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5'
                : 'grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3'
            }
          >
            {visiblePageCards.map(({ card, displayIndex, evaluation, isPinned }) => {
              const isCompact = densityMode === 'compact';
              return (
                <div
                  key={card.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => openCardInspector(card.id, card.grid, false)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      openCardInspector(card.id, card.grid, false);
                    }
                  }}
                  className={`group rounded-xl border bg-white text-left transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#115E35] ${
                    evaluation.isBingo
                      ? 'border-[#115E35] ring-1 ring-[#115E35]/20'
                      : 'border-[#E4E4E0] hover:border-[#B8B8B0]'
                  } ${isCompact ? 'p-3.5' : 'p-5'}`}
                >
                  {/* Card Header */}
                  <div className="mb-3 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-baseline gap-2">
                        <h2
                          className={`font-display font-bold text-[#141923] truncate ${
                            isCompact ? 'text-sm' : 'text-base'
                          }`}
                        >
                          {formatCardHeading(card.id, displayIndex)}
                        </h2>
                        <span className="font-mono text-[11px] font-medium text-[#8B929E] shrink-0">
                          {card.id}
                        </span>
                      </div>
                      <p
                        className={`mt-0.5 font-medium tabular-nums ${
                          evaluation.isBingo
                            ? 'text-[#115E35] font-semibold'
                            : evaluation.closestRemaining === 1
                              ? 'text-[#D97706] font-semibold'
                              : 'text-[#5C6470]'
                        } ${isCompact ? 'text-[11px]' : 'text-xs'}`}
                      >
                        {evaluation.isBingo
                          ? `${evaluation.totalMatchedCount}/24 marked · BINGO`
                          : `${evaluation.totalMatchedCount}/24 marked · ${evaluation.closestRemaining} to win`}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => togglePin(e, card.id)}
                      aria-label={isPinned ? `Unpin ${card.id}` : `Pin ${card.id}`}
                      aria-pressed={isPinned}
                      className={`rounded-md p-1 transition-colors cursor-pointer ${
                        isPinned
                          ? 'text-[#115E35]'
                          : 'text-[#9CA3AF] hover:bg-[#F4F4F0] hover:text-[#141923]'
                      }`}
                    >
                      <Bookmark className="h-4 w-4" fill={isPinned ? 'currentColor' : 'none'} />
                    </button>
                  </div>

                  {/* B-I-N-G-O Header Row */}
                  <div className={`grid grid-cols-5 ${isCompact ? 'mb-1.5 gap-1.5' : 'mb-2 gap-2'}`}>
                    {BINGO_LETTERS.map((letter) => (
                      <div
                        key={letter}
                        className={`flex items-center justify-center rounded-md bg-[#115E35] font-display font-bold text-white ${
                          isCompact ? 'h-7 text-xs' : 'h-9 text-sm'
                        }`}
                      >
                        {letter}
                      </div>
                    ))}
                  </div>

                  {/* 5x5 Number Grid */}
                  <div className={`grid grid-cols-5 ${isCompact ? 'gap-1.5' : 'gap-2'}`}>
                    {card.grid.map((row, rIdx) =>
                      row.map((val, cIdx) => {
                        const isCenterFree = rIdx === 2 && cIdx === 2 && val === null;
                        const isMatched = evaluation.matchedMasks[rIdx]?.[cIdx] ?? false;
                        const isWinningCell = evaluation.winningCellMasks[rIdx]?.[cIdx] ?? false;
                        const isLatestCalled = val !== null && lastBall === val;

                        if (isCenterFree) {
                          return (
                            <div
                              key={`${rIdx}-${cIdx}`}
                              className={`flex aspect-square items-center justify-center rounded-md ${
                                isWinningCell
                                  ? 'bg-[#115E35] text-white'
                                  : 'bg-[#F4F4F0] text-[#115E35]'
                              }`}
                            >
                              <Star
                                className={isCompact ? 'h-3.5 w-3.5' : 'h-4 w-4'}
                                fill={gameState.freeSpaceEnabled ? 'currentColor' : 'none'}
                              />
                            </div>
                          );
                        }

                        return (
                          <div
                            key={`${rIdx}-${cIdx}`}
                            className={`flex aspect-square items-center justify-center rounded-md font-mono font-semibold tabular-nums transition-colors ${
                              isCompact ? 'text-xs' : 'text-sm'
                            } ${
                              isWinningCell || isLatestCalled
                                ? 'bg-[#115E35] text-white'
                                : isMatched
                                  ? 'bg-[#DC2626] text-white'
                                  : 'bg-[#F4F4F0] text-[#141923]'
                            }`}
                          >
                            {val ?? '—'}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </section>

          {totalPages > 1 && (
            <div className="mt-5 flex flex-col items-center justify-between gap-3 rounded-xl border border-[#E4E4E0] bg-white px-4 py-3 sm:flex-row">
              <p className="text-xs font-medium text-[#5C6470] tabular-nums">
                Showing{' '}
                <span className="font-semibold text-[#141923]">
                  {((safePage - 1) * pageSize + 1).toLocaleString()}–
                  {Math.min(safePage * pageSize, filteredCards.length).toLocaleString()}
                </span>{' '}
                of{' '}
                <span className="font-semibold text-[#141923]">
                  {filteredCards.length.toLocaleString()}
                </span>{' '}
                cards
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => {
                    setCurrentPage(1);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="rounded-lg border border-[#D8D8D2] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#141923] hover:bg-[#F1F1ED] disabled:opacity-45 cursor-pointer"
                >
                  First
                </button>
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => {
                    setCurrentPage((p) => Math.max(1, p - 1));
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="rounded-lg border border-[#D8D8D2] bg-white px-3 py-1.5 text-xs font-semibold text-[#141923] hover:bg-[#F1F1ED] disabled:opacity-45 cursor-pointer"
                >
                  Prev
                </button>
                <span className="px-2 font-mono text-xs font-semibold text-[#141923] tabular-nums">
                  {safePage.toLocaleString()} / {totalPages.toLocaleString()}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => {
                    setCurrentPage((p) => Math.min(totalPages, p + 1));
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="rounded-lg border border-[#D8D8D2] bg-white px-3 py-1.5 text-xs font-semibold text-[#141923] hover:bg-[#F1F1ED] disabled:opacity-45 cursor-pointer"
                >
                  Next
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => {
                    setCurrentPage(totalPages);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="rounded-lg border border-[#D8D8D2] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#141923] hover:bg-[#F1F1ED] disabled:opacity-45 cursor-pointer"
                >
                  Last
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Single Card Checker & Claim Modal */}
      {showInspector && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="card-inspector-title"
        >
          <div className="max-h-[92vh] w-full max-w-[560px] overflow-y-auto rounded-xl border border-[#E4E4E0] bg-[#F7F7F5] p-5 sm:p-6">
            <div className="mb-4 flex items-start justify-between gap-4">
              <div>
                <p className="font-mono text-xs font-semibold text-[#5C6470]">
                  {activeCardId || 'MANUAL'} · {activeEvaluation.totalMatchedCount} matched
                </p>
                <h2
                  id="card-inspector-title"
                  className="mt-0.5 font-display text-xl font-bold text-[#141923]"
                >
                  {editable ? 'Manual Card Checker' : 'Card Verification'}
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setShowInspector(false)}
                aria-label="Close card checker"
                className="rounded-lg bg-white p-1.5 text-[#5C6470] hover:text-[#141923] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mb-4 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setEditable((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  editable
                    ? 'border-[#141923] bg-[#141923] text-white'
                    : 'border-[#D8D8D2] bg-white text-[#141923] hover:bg-[#F1F1ED]'
                }`}
              >
                {editable ? (
                  <>
                    <Eye className="h-3.5 w-3.5" />
                    View Daubed Card
                  </>
                ) : (
                  <>
                    <Edit3 className="h-3.5 w-3.5" />
                    Edit Numbers
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleGenerateRandomInModal}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8D8D2] bg-white px-3 py-1.5 text-xs font-semibold text-[#141923] hover:bg-[#F1F1ED] cursor-pointer"
              >
                <Shuffle className="h-3.5 w-3.5" />
                Random Card
              </button>

              <button
                type="button"
                onClick={handleClearModalGrid}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8D8D2] bg-white px-3 py-1.5 text-xs font-semibold text-[#5C6470] hover:text-[#141923] cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Clear Grid
              </button>
            </div>

            <BingoCardGrid
              grid={activeGrid}
              evaluation={activeEvaluation}
              editable={editable}
              freeSpaceEnabled={gameState.freeSpaceEnabled}
              onCellChange={handleCellChange}
            />

            {/* Verification Verdict & Claim Form */}
            <div
              className={`mt-4 rounded-xl border p-4 ${
                !activeEvaluation.isValidGrid
                  ? 'border-[#DC2626]/30 bg-[#FEF2F2]'
                  : activeEvaluation.isBingo
                    ? 'border-[#15803D]/35 bg-[#ECFDF5]'
                    : activeEvaluation.closestRemaining === 1
                      ? 'border-[#D97706]/35 bg-[#FFFBEB]'
                      : 'border-[#E4E4E0] bg-white'
              }`}
            >
              {!activeEvaluation.isValidGrid ? (
                <div className="flex items-start gap-3">
                  <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#DC2626]" />
                  <div>
                    <p className="font-display text-base font-bold text-[#991B1B]">
                      Invalid Card Numbers
                    </p>
                    <p className="mt-0.5 text-xs text-[#B91C1C]">
                      {activeEvaluation.gridErrors[0]}
                    </p>
                  </div>
                </div>
              ) : activeEvaluation.isBingo ? (
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#15803D]" />
                    <div>
                      <p className="font-display text-base font-bold text-[#14532D]">
                        Valid Bingo Confirmed
                      </p>
                      <p className="mt-0.5 text-xs font-medium text-[#166534]">
                        Completed: {activeEvaluation.matchedPatternNames.join(' · ')}
                      </p>
                    </div>
                  </div>
                  <Award className="h-5 w-5 shrink-0 text-[#15803D]" />
                </div>
              ) : activeEvaluation.closestRemaining === 1 ? (
                <div className="flex items-start gap-3">
                  <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#D97706]" />
                  <div>
                    <p className="font-display text-base font-bold text-[#92400E]">
                      1 Number Away
                    </p>
                    <p className="mt-0.5 text-xs text-[#B45309]">
                      Needs{' '}
                      <span className="font-mono font-bold">
                        {activeEvaluation.closestMissingNumbers
                          .map((n) => formatBall(n))
                          .join(', ')}
                      </span>{' '}
                      for {activeEvaluation.closestTargetName}.
                    </p>
                  </div>
                </div>
              ) : (
                <div>
                  <p className="font-display text-base font-bold text-[#141923]">No Bingo Yet</p>
                  <p className="mt-0.5 text-xs text-[#5C6470]">
                    Closest target is{' '}
                    <span className="font-semibold text-[#141923]">
                      {activeEvaluation.closestTargetName}
                    </span>{' '}
                    — needs{' '}
                    <span className="font-mono font-semibold text-[#141923] tabular-nums">
                      {activeEvaluation.closestRemaining}
                    </span>{' '}
                    more number{activeEvaluation.closestRemaining === 1 ? '' : 's'}.
                  </p>
                </div>
              )}

              {activeEvaluation.isValidGrid && (
                <form
                  onSubmit={handleClaimSubmit}
                  className="mt-3.5 flex flex-col gap-2 border-t border-black/10 pt-3.5 sm:flex-row sm:items-center"
                >
                  <input
                    type="text"
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value)}
                    placeholder="Player name or seat (optional)"
                    aria-label="Player name or seat"
                    className="flex-1 rounded-lg border border-[#D8D8D2] bg-white px-3 py-2 text-xs text-[#141923] placeholder:text-[#8B929E] focus:border-[#141923] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={submittingClaim}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#141923] px-4 py-2 text-xs font-semibold text-white hover:bg-[#242B38] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Send className="h-3.5 w-3.5" />
                    {submittingClaim
                      ? 'Sending...'
                      : isSignedIn
                        ? 'Send Claim to Admin'
                        : 'Admin Sign-In Required'}
                  </button>
                </form>
              )}

              {claimFeedback && (
                <p className="mt-2 text-xs font-medium text-[#141923]">{claimFeedback}</p>
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  );
};
