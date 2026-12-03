import React from 'react';
import { BINGO_LETTERS } from '../lib/bingo';

interface PatternMiniGridProps {
  mask: boolean[][];
  interactive?: boolean;
  onToggleCell?: (row: number, col: number) => void;
  size?: 'sm' | 'md';
  dark?: boolean;
}

export const PatternMiniGrid: React.FC<PatternMiniGridProps> = ({
  mask,
  interactive = false,
  onToggleCell,
  size = 'sm',
  dark = false,
}) => {
  const cellSize = size === 'sm' ? 'h-5 w-5 text-[9px]' : 'h-9 w-9 text-xs';

  return (
    <div className="inline-block select-none">
      <div className="mb-1 grid grid-cols-5 gap-1">
        {BINGO_LETTERS.map((letter) => (
          <div
            key={letter}
            className={`text-center font-display text-[10px] font-bold ${
              dark ? 'text-slate-400' : 'text-[#5C6470]'
            }`}
          >
            {letter}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-5 gap-1">
        {mask.map((row, rIdx) =>
          row.map((active, cIdx) => {
            const isCenter = rIdx === 2 && cIdx === 2;
            if (interactive) {
              return (
                <button
                  key={`${rIdx}-${cIdx}`}
                  type="button"
                  onClick={() => onToggleCell?.(rIdx, cIdx)}
                  aria-label={`Toggle pattern row ${rIdx + 1} column ${BINGO_LETTERS[cIdx]}`}
                  className={`${cellSize} flex items-center justify-center rounded font-mono font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#C81E1E] text-white'
                      : 'border border-[#D8D8D2] bg-white text-[#8B929E] hover:border-[#141923]'
                  }`}
                >
                  {isCenter ? '★' : ''}
                </button>
              );
            }
            return (
              <div
                key={`${rIdx}-${cIdx}`}
                className={`${cellSize} flex items-center justify-center rounded font-mono font-semibold ${
                  active
                    ? 'bg-[#C81E1E] text-white'
                    : dark
                      ? 'bg-white/10 text-slate-500'
                      : 'bg-[#EEEEEA] text-[#8B929E]'
                }`}
              >
                {isCenter ? '★' : ''}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
