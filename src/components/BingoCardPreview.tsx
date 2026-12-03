import React from 'react';
import { BINGO_LETTERS, type BingoGrid } from '../lib/bingo';
import type { CardDesignConfig } from '../lib/cardDesign';

export type DesignerSectionKey =
  | 'templates'
  | 'logo'
  | 'colors'
  | 'page'
  | 'grid'
  | 'text'
  | 'free_space'
  | 'guides'
  | 'layers';

interface BingoCardPreviewProps {
  design: CardDesignConfig;
  grid: BingoGrid;
  serialText?: string;
  compact?: boolean;
  selectedSection?: DesignerSectionKey | null;
  onSelectSection?: (section: DesignerSectionKey) => void;
}

const CONFETTI_DOTS = [
  '#EAB308',
  '#F59E0B',
  '#3B82F6',
  '#1D4ED8',
  '#C81E1E',
  '#DC2626',
  '#EC4899',
  '#F472B6',
  '#6D28D9',
  '#10B981',
];

export const BingoCardPreview: React.FC<BingoCardPreviewProps> = ({
  design,
  grid,
  serialText = '00000001',
  compact = false,
  selectedSection,
  onSelectSection,
}) => {
  const fontClass =
    design.fontFamily === 'serif'
      ? 'font-serif'
      : design.fontFamily === 'mono'
        ? 'font-mono'
        : design.fontFamily === 'script'
          ? 'font-serif italic'
          : 'font-sans';

  const numberSizeClass = compact
    ? 'text-[10px]'
    : design.numberSize === 'lg'
      ? 'text-[22px]'
      : design.numberSize === 'sm'
        ? 'text-[15px]'
        : 'text-[19px]';

  const interactiveRing = (section: DesignerSectionKey) => {
    if (!onSelectSection) return '';
    return selectedSection === section
      ? 'ring-2 ring-[#3B82F6] ring-offset-1 cursor-pointer'
      : 'hover:ring-1 hover:ring-[#3B82F6]/60 cursor-pointer';
  };

  const renderFreeSpaceContent = () => {
    const color = design.colors.freeSpaceColor;
    const size = compact ? 13 : 24;
    if (!design.freeSpaceEnabled) return null;

    if (design.freeSpaceStyle === 'star') {
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill={color}
          aria-label="Free space star"
        >
          <path d="M12 2.2l2.92 6.08 6.68.92-4.87 4.68 1.19 6.64L12 17.34l-5.92 3.18 1.19-6.64-4.87-4.68 6.68-.92L12 2.2z" />
        </svg>
      );
    }

    if (design.freeSpaceStyle === 'rings') {
      return (
        <svg
          width={size + 4}
          height={size}
          viewBox="0 0 28 24"
          fill="none"
          stroke={color}
          strokeWidth="2"
          aria-label="Wedding rings"
        >
          <circle cx="10" cy="13" r="6" />
          <circle cx="18" cy="13" r="6" />
          <path d="M10 4l1.5 2h-3L10 4z" fill={color} />
        </svg>
      );
    }

    if (design.freeSpaceStyle === 'heart') {
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill={color} aria-label="Heart">
          <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
        </svg>
      );
    }

    if (design.freeSpaceStyle === 'diamond') {
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill={color} aria-label="Diamond">
          <path d="M12 2L21 12L12 22L3 12L12 2Z" />
        </svg>
      );
    }

    const label =
      design.freeSpaceStyle === 'custom'
        ? design.freeSpaceCustomText.trim().slice(0, 6) || 'FREE'
        : 'FREE';

    return (
      <span
        className={`font-bold tracking-tight ${compact ? 'text-[8px]' : 'text-xs'}`}
        style={{ color }}
      >
        {label}
      </span>
    );
  };

  return (
    <div
      className={`relative flex flex-col justify-between overflow-hidden select-none shadow-lg transition-colors ${fontClass} ${
        compact ? 'h-[210px] w-[144px] p-2.5' : 'h-[576px] w-[336px] px-5 py-4'
      }`}
      style={{
        backgroundColor: design.colors.cardBg,
        borderRadius: `${design.borderRadius}px`,
      }}
    >
      {/* Top Decorative Accents */}
      {design.layers.topAccents && (
        <div
          onClick={() => onSelectSection?.('logo')}
          className={`relative z-10 flex items-center justify-between ${
            compact ? 'mb-1 px-0.5' : 'mb-2 px-1'
          } ${interactiveRing('logo')}`}
        >
          {design.templateId === 'blue_floral' ? (
            <>
              <div className="flex items-center gap-1 opacity-85">
                {[0, 1, 2, 3].map((i) => (
                  <span
                    key={i}
                    className={`rounded-full ${compact ? 'h-1.5 w-1.5' : 'h-3 w-3'}`}
                    style={{
                      backgroundColor:
                        i % 2 === 0 ? design.colors.headerColor : '#60A5FA',
                    }}
                  />
                ))}
              </div>
              <div className="flex items-center gap-1 opacity-85">
                {[0, 1, 2, 3].map((i) => (
                  <span
                    key={i}
                    className={`rounded-full ${compact ? 'h-1.5 w-1.5' : 'h-3 w-3'}`}
                    style={{
                      backgroundColor:
                        i % 2 === 0 ? '#60A5FA' : design.colors.headerColor,
                    }}
                  />
                ))}
              </div>
            </>
          ) : (
            <div className="flex w-full items-center justify-between">
              {CONFETTI_DOTS.map((dotColor, i) => (
                <span
                  key={i}
                  className="rounded-full"
                  style={{
                    backgroundColor: dotColor,
                    width: compact ? '4px' : i % 3 === 0 ? '8px' : '6px',
                    height: compact ? '4px' : i % 3 === 0 ? '8px' : '6px',
                    transform: `translateY(${i % 2 === 0 ? '-2px' : '3px'})`,
                  }}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Header Zone: Logo + Title + Card Number Box */}
      <div
        className={`relative z-10 flex items-center justify-between gap-2 ${
          compact ? 'mb-1.5' : 'mb-3'
        }`}
      >
        <div
          className={`flex flex-1 flex-col items-center text-center ${
            design.layers.cardNumberBox ? '' : 'w-full'
          }`}
        >
          {design.layers.logo && (
            <div
              onClick={() => onSelectSection?.('logo')}
              className={`mb-1 flex items-center justify-center rounded-full border-2 overflow-hidden ${
                compact ? 'h-6 w-6 text-[6px]' : 'h-11 w-11 text-[9px]'
              } font-bold ${interactiveRing('logo')}`}
              style={{
                borderColor: design.colors.titleColor,
                color: design.colors.titleColor,
              }}
            >
              {design.logoDataUrl ? (
                <img
                  src={design.logoDataUrl}
                  alt="Card logo"
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="truncate px-0.5">{design.logoText || 'LOGO'}</span>
              )}
            </div>
          )}

          {design.layers.titleHeader && (
            <div
              onClick={() => onSelectSection?.('text')}
              className={`w-full rounded px-1 ${interactiveRing('text')}`}
            >
              <div
                className={`font-bold leading-tight tracking-tight truncate ${
                  compact ? 'text-[8px]' : 'text-[14px]'
                }`}
                style={{ color: design.colors.titleColor }}
              >
                {design.title || 'YOUR TOWN'}
              </div>
              <div
                className={`font-semibold tracking-wider truncate ${
                  compact ? 'text-[5.5px]' : 'text-[9px]'
                }`}
                style={{ color: design.colors.subtitleColor }}
              >
                {design.subtitle || 'FIESTA 2025'}
              </div>
            </div>
          )}
        </div>

        {design.layers.cardNumberBox && (
          <div
            onClick={() => onSelectSection?.('page')}
            className={`flex shrink-0 flex-col items-end ${interactiveRing('page')}`}
          >
            <div
              className={`border bg-white font-mono font-bold tabular-nums text-[#141923] ${
                compact ? 'px-1 py-0.5 text-[6px]' : 'px-2.5 py-1 text-[11px]'
              }`}
              style={{ borderColor: '#141923' }}
            >
              {serialText}
            </div>
            <span
              className={`mt-0.5 font-bold tracking-wider ${
                compact ? 'text-[4.5px]' : 'text-[7.5px]'
              }`}
              style={{ color: design.colors.titleColor }}
            >
              CARD NO.
            </span>
          </div>
        )}
      </div>

      {/* 5x5 BINGO Grid */}
      {design.layers.bingoGrid && (
        <div
          onClick={() => onSelectSection?.('grid')}
          className={`relative z-10 w-full flex-1 flex flex-col justify-center ${interactiveRing('grid')}`}
        >
          <div
            className="grid w-full grid-cols-5 overflow-hidden bg-white"
            style={{
              border: `${compact ? 1 : design.borderWidth}px solid ${design.colors.borderColor}`,
            }}
          >
            {/* BINGO Letters Row */}
            {BINGO_LETTERS.map((letter, idx) => (
              <div
                key={letter}
                className={`flex items-center justify-center font-bold ${
                  compact ? 'h-5 text-[10px]' : 'h-11 text-[23px]'
                }`}
                style={{
                  backgroundColor: design.headerFilled ? design.colors.headerColor : '#FFFFFF',
                  color: design.headerFilled
                    ? design.colors.headerTextColor
                    : design.colors.headerColor,
                  borderRight:
                    idx < 4
                      ? `${compact ? 1 : design.borderWidth}px solid ${design.colors.borderColor}`
                      : undefined,
                  borderBottom: `${compact ? 1 : design.borderWidth}px solid ${design.colors.borderColor}`,
                }}
              >
                {letter}
              </div>
            ))}

            {/* 5x5 Numbers */}
            {grid.map((row, rIdx) =>
              row.map((val, cIdx) => {
                const isCenter = rIdx === 2 && cIdx === 2;
                return (
                  <div
                    key={`${rIdx}-${cIdx}`}
                    onClick={(e) => {
                      if (isCenter && onSelectSection) {
                        e.stopPropagation();
                        onSelectSection('free_space');
                      }
                    }}
                    className={`flex items-center justify-center bg-white font-semibold tabular-nums ${
                      compact ? 'h-5' : 'h-[54px]'
                    } ${numberSizeClass} ${
                      isCenter && onSelectSection ? interactiveRing('free_space') : ''
                    }`}
                    style={{
                      color: design.colors.numberColor,
                      borderRight:
                        cIdx < 4
                          ? `${compact ? 1 : design.borderWidth}px solid ${design.colors.borderColor}`
                          : undefined,
                      borderBottom:
                        rIdx < 4
                          ? `${compact ? 1 : design.borderWidth}px solid ${design.colors.borderColor}`
                          : undefined,
                    }}
                  >
                    {isCenter && design.freeSpaceEnabled ? renderFreeSpaceContent() : val ?? '—'}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Footer Zone */}
      {design.layers.footer && (
        <div
          onClick={() => onSelectSection?.('text')}
          className={`relative z-10 flex items-center justify-center gap-2 ${
            compact ? 'mt-1.5' : 'mt-3'
          } ${interactiveRing('text')}`}
        >
          {design.layers.topAccents && !compact && (
            <div className="flex items-center gap-1.5">
              {['#EC4899', '#3B82F6', '#EAB308', '#C81E1E'].map((c, idx) => (
                <span
                  key={idx}
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          )}

          <span
            className={`font-bold tracking-widest uppercase truncate ${
              compact ? 'text-[5.5px]' : 'text-[10px]'
            }`}
            style={{ color: design.colors.footerColor }}
          >
            {design.footerText || 'GOOD LUCK!'}
          </span>

          {design.layers.topAccents && !compact && (
            <div className="flex items-center gap-1.5">
              {['#1D4ED8', '#EAB308', '#F472B6', '#C81E1E'].map((c, idx) => (
                <span
                  key={idx}
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
