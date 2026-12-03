import React from 'react';
import { Lock } from 'lucide-react';

export type AppPage = 'checker' | 'admin';

interface TopBarProps {
  currentPage: AppPage;
  onNavigate: (page: AppPage) => void;
  showAdminNav?: boolean;
  primaryActionLabel?: string;
  primaryActionVariant?: 'primary' | 'secondary';
  onPrimaryAction?: () => void;
  primaryActionDisabled?: boolean;
}

export const TopBar: React.FC<TopBarProps> = ({
  currentPage,
  onNavigate,
  showAdminNav = false,
  primaryActionLabel,
  primaryActionVariant = 'primary',
  onPrimaryAction,
  primaryActionDisabled = false,
}) => {
  return (
    <header className="sticky top-0 z-30 border-b border-[#E4E4E0] bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('checker');
          }}
          className="font-display text-lg font-bold tracking-tight text-[#141923] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#C81E1E]"
        >
          Grand Hall Bingo
        </a>

        <nav className="flex items-center gap-6 sm:gap-8" aria-label="Primary pages">
          <button
            type="button"
            onClick={() => onNavigate('checker')}
            className={`relative py-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#C81E1E] ${
              currentPage === 'checker'
                ? 'text-[#141923] font-semibold'
                : 'text-[#5C6470] hover:text-[#141923]'
            }`}
          >
            Card Checker
            {currentPage === 'checker' && (
              <span className="absolute inset-x-0 -bottom-[15px] h-0.5 bg-[#C81E1E]" />
            )}
          </button>

          {showAdminNav && (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className={`relative py-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#C81E1E] ${
                currentPage === 'admin'
                  ? 'text-[#141923] font-semibold'
                  : 'text-[#5C6470] hover:text-[#141923]'
              }`}
            >
              Admin Control
              {currentPage === 'admin' && (
                <span className="absolute inset-x-0 -bottom-[15px] h-0.5 bg-[#C81E1E]" />
              )}
            </button>
          )}
        </nav>

        <div className="flex items-center shrink-0 min-w-[20px] justify-end">
          {primaryActionLabel && onPrimaryAction && (
            <button
              type="button"
              onClick={onPrimaryAction}
              disabled={primaryActionDisabled}
              className={
                primaryActionVariant === 'secondary'
                  ? 'inline-flex items-center gap-1.5 rounded-lg border border-[#D8D8D2] bg-white px-3.5 py-2 text-xs font-semibold text-[#141923] transition-colors hover:bg-[#F1F1ED] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#141923]'
                  : 'rounded-lg bg-[#C81E1E] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#A81818] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C81E1E]'
              }
            >
              {primaryActionVariant === 'secondary' && <Lock className="h-3.5 w-3.5 text-[#5C6470]" />}
              {primaryActionLabel}
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
