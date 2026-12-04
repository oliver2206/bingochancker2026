import React from 'react';
import { Bookmark, Star } from 'lucide-react';
import { BINGO_LETTERS, type BingoCardRecord, type BingoGrid } from '../lib/bingo';

interface CheckerCardTileProps {
  card: BingoCardRecord;
  heading: string;
  matchedMask: number;
  winningMask: number;
  latestCellIdx: number;
  focusCellIdx: number;
  isBingo: boolean;
  closestRemaining: number;
  totalMatchedCount: number;
  freeSpaceEnabled: boolean;
  isCompact: boolean;
  isPinned: boolean;
  onInspect: (cardId: string, grid: BingoGrid) => void;
  onTogglePin: (e: React.MouseEvent, cardId: string) => void;
}

export const CheckerCardTile: React.FC<CheckerCardTileProps> = React.memo(
  ({
    card,
    heading,
    matchedMask,
    winningMask,
    latestCellIdx,
    focusCellIdx,
    isBingo,
    closestRemaining,
    totalMatchedCount,
    freeSpaceEnabled,
    isCompact,
    isPinned,
    onInspect,
    onTogglePin,
  }) => {
    return (
      <div
        role="button"
        tabIndex={0}
        onClick={() => onInspect(card.id, card.grid)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onInspect(card.id, card.grid);
          }
        }}
        className={`group rounded-xl border bg-white text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#115E35] ${
          isBingo
            ? 'border-[#115E35] ring-1 ring-[#115E35]/20'
            : focusCellIdx >= 0
              ? 'border-[#D97706] ring-1 ring-[#D97706]/25'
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
                {heading}
              </h2>
              <span className="font-mono text-[11px] font-medium text-[#8B929E] shrink-0">
                {card.id}
              </span>
            </div>
            <p
              className={`mt-0.5 font-medium tabular-nums ${
                isBingo
                  ? 'text-[#115E35] font-semibold'
                  : closestRemaining === 1
                    ? 'text-[#D97706] font-semibold'
                    : 'text-[#5C6470]'
              } ${isCompact ? 'text-[11px]' : 'text-xs'}`}
            >
              {isBingo
                ? `${totalMatchedCount}/24 marked · BINGO`
                : `${totalMatchedCount}/24 marked · ${closestRemaining} to win`}
            </p>
          </div>

          <button
            type="button"
            onClick={(e) => onTogglePin(e, card.id)}
            aria-label={isPinned ? `Unpin ${card.id}` : `Pin ${card.id}`}
            aria-pressed={isPinned}
            className={`rounded-md p-1 cursor-pointer ${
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
              const cellIdx = rIdx * 5 + cIdx;
              const bit = 1 << cellIdx;
              const isCenterFree = rIdx === 2 && cIdx === 2 && val === null;
              const isMatched = (matchedMask & bit) !== 0;
              const isWinningCell = (winningMask & bit) !== 0;
              const isLatestCalled = latestCellIdx === cellIdx;
              const isFocusedCell = focusCellIdx === cellIdx;

              if (isCenterFree) {
                return (
                  <div
                    key={cellIdx}
                    className={`flex aspect-square items-center justify-center rounded-md ${
                      isWinningCell
                        ? 'bg-[#115E35] text-white'
                        : 'bg-[#F4F4F0] text-[#115E35]'
                    }`}
                  >
                    <Star
                      className={isCompact ? 'h-3.5 w-3.5' : 'h-4 w-4'}
                      fill={freeSpaceEnabled ? 'currentColor' : 'none'}
                    />
                  </div>
                );
              }

              return (
                <div
                  key={cellIdx}
                  className={`flex aspect-square items-center justify-center rounded-md font-mono font-semibold tabular-nums ${
                    isCompact ? 'text-xs' : 'text-sm'
                  } ${
                    isWinningCell
                      ? isLatestCalled || isFocusedCell
                        ? 'bg-[#115E35] text-white ring-2 ring-[#F59E0B] ring-inset animate-bingo-pop'
                        : 'bg-[#115E35] text-white'
                      : isFocusedCell || isLatestCalled
                        ? 'bg-[#D97706] text-white animate-bingo-pop'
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
  }
);

CheckerCardTile.displayName = 'CheckerCardTile';
