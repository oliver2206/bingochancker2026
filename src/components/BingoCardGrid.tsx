import React from 'react';
import { Check, AlertTriangle } from 'lucide-react';
import {
  BINGO_LETTERS,
  COLUMN_RANGES,
  type BingoGrid,
  type CardEvaluationResult,
} from '../lib/bingo';

interface BingoCardGridProps {
  grid: BingoGrid;
  evaluation: CardEvaluationResult;
  editable: boolean;
  freeSpaceEnabled: boolean;
  onCellChange?: (row: number, col: number, value: number | null) => void;
}

export const BingoCardGrid: React.FC<BingoCardGridProps> = ({
  grid,
  evaluation,
  editable,
  freeSpaceEnabled,
  onCellChange,
}) => {
  const handleInputChange = (row: number, col: number, raw: string) => {
    if (!onCellChange) return;
    const trimmed = raw.trim();
    if (trimmed === '') {
      onCellChange(row, col, null);
      return;
    }
    const parsed = Number.parseInt(trimmed, 10);
    if (!Number.isNaN(parsed)) {
      onCellChange(row, col, Math.max(1, Math.min(75, parsed)));
    }
  };

  return (
    <div className="w-full rounded-xl border border-[#E4E4E0] bg-white p-3 sm:p-5">
      {/* Column Headers */}
      <div className="mb-2.5 grid grid-cols-5 gap-2 sm:gap-2.5">
        {BINGO_LETTERS.map((letter, colIdx) => {
          const range = COLUMN_RANGES[colIdx];
          return (
            <div
              key={letter}
              className="flex flex-col items-center justify-center rounded-lg bg-[#141923] py-2 text-white"
            >
              <span className="font-display text-xl font-extrabold leading-none tracking-tight sm:text-2xl">
                {letter}
              </span>
              <span className="mt-1 font-mono text-[10px] font-medium text-slate-300 tabular-nums">
                {range.min}–{range.max}
              </span>
            </div>
          );
        })}
      </div>

      {/* 5x5 Squares */}
      <div className="grid grid-cols-5 gap-2 sm:gap-2.5">
        {grid.map((row, rIdx) =>
          row.map((val, cIdx) => {
            const isCenterFree = rIdx === 2 && cIdx === 2 && val === null;
            const isMatched = evaluation.matchedMasks[rIdx]?.[cIdx] ?? false;
            const isWinning = evaluation.winningCellMasks[rIdx]?.[cIdx] ?? false;
            const hasError = evaluation.cellErrors[rIdx]?.[cIdx] ?? false;

            if (isCenterFree) {
              return (
                <div
                  key={`${rIdx}-${cIdx}`}
                  className={`relative flex aspect-square min-h-[54px] flex-col items-center justify-center rounded-lg border text-center transition-colors ${
                    isWinning
                      ? 'border-[#15803D] bg-[#15803D] text-white'
                      : freeSpaceEnabled
                        ? 'border-[#C81E1E] bg-[#C81E1E]/10 text-[#C81E1E]'
                        : 'border-[#E4E4E0] bg-[#F7F7F5] text-[#5C6470]'
                  }`}
                >
                  <span className="font-display text-xs font-extrabold tracking-wide sm:text-sm">
                    FREE
                  </span>
                  <span className="mt-0.5 text-[10px] font-medium opacity-80">
                    {freeSpaceEnabled ? 'Marked' : 'Inactive'}
                  </span>
                </div>
              );
            }

            if (editable) {
              return (
                <div
                  key={`${rIdx}-${cIdx}`}
                  className={`relative flex aspect-square min-h-[54px] items-center justify-center rounded-lg border transition-colors ${
                    hasError
                      ? 'border-[#DC2626] bg-[#FEF2F2]'
                      : isWinning
                        ? 'border-[#15803D] bg-[#ECFDF5]'
                        : isMatched
                          ? 'border-[#C81E1E]/50 bg-[#FEF2F2]'
                          : 'border-[#D8D8D2] bg-[#FAFAF8] focus-within:border-[#141923] focus-within:bg-white'
                  }`}
                >
                  <input
                    type="number"
                    inputMode="numeric"
                    min={COLUMN_RANGES[cIdx].min}
                    max={COLUMN_RANGES[cIdx].max}
                    value={val ?? ''}
                    onChange={(e) => handleInputChange(rIdx, cIdx, e.target.value)}
                    aria-label={`${BINGO_LETTERS[cIdx]} row ${rIdx + 1}`}
                    placeholder={`${COLUMN_RANGES[cIdx].min}–${COLUMN_RANGES[cIdx].max}`}
                    className={`h-full w-full bg-transparent text-center font-mono text-lg font-bold tabular-nums outline-none placeholder:text-[10px] placeholder:font-normal placeholder:text-[#9CA3AF] sm:text-xl [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none ${
                      hasError
                        ? 'text-[#DC2626]'
                        : isWinning
                          ? 'text-[#15803D]'
                          : isMatched
                            ? 'text-[#C81E1E]'
                            : 'text-[#141923]'
                    }`}
                  />
                  {hasError && (
                    <AlertTriangle
                      className="pointer-events-none absolute top-1 right-1 h-3 w-3 text-[#DC2626]"
                      aria-hidden="true"
                    />
                  )}
                  {!hasError && isMatched && (
                    <span
                      className={`pointer-events-none absolute top-1 right-1 flex h-3.5 w-3.5 items-center justify-center rounded-full ${
                        isWinning ? 'bg-[#15803D] text-white' : 'bg-[#C81E1E] text-white'
                      }`}
                    >
                      <Check className="h-2.5 w-2.5" strokeWidth={3} />
                    </span>
                  )}
                </div>
              );
            }

            return (
              <div
                key={`${rIdx}-${cIdx}`}
                className={`relative flex aspect-square min-h-[54px] items-center justify-center rounded-lg border transition-all duration-150 ${
                  hasError
                    ? 'border-[#DC2626] bg-[#FEF2F2] text-[#DC2626]'
                    : isWinning
                      ? 'border-[#15803D] bg-[#15803D] text-white shadow-sm'
                      : isMatched
                        ? 'border-[#C81E1E] bg-[#C81E1E] text-white'
                        : 'border-[#E4E4E0] bg-[#FAFAF8] text-[#141923]'
                }`}
              >
                <span className="font-mono text-lg font-bold tabular-nums sm:text-2xl">
                  {val ?? '—'}
                </span>
                {isMatched && (
                  <span
                    className={`absolute top-1.5 right-1.5 flex h-4 w-4 items-center justify-center rounded-full ${
                      isWinning ? 'bg-white/25 text-white' : 'bg-white/20 text-white'
                    }`}
                  >
                    <Check className="h-2.5 w-2.5" strokeWidth={3} />
                  </span>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
