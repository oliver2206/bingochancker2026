import React, { useRef, useState } from 'react';
import type { BingoGrid } from '../lib/bingo';
import {
  createDefaultLayout,
  type CardDesignConfig,
  type CardElementKey,
  type CustomCardShape,
} from '../lib/cardDesign';

export type DesignerSectionKey =
  | 'templates'
  | 'logo'
  | 'colors'
  | 'page'
  | 'grid'
  | 'text'
  | 'footer'
  | 'free_space'
  | 'guides'
  | 'layers';

export type DeletableElementKey =
  | 'topAccents'
  | 'logo'
  | 'titleHeader'
  | 'cardNumberBox'
  | 'bingoGrid'
  | 'freeSpace'
  | 'footer';

export type StudioCanvasTool = 'move' | 'text' | 'shape' | 'hand' | 'zoom';

type InlineField =
  | 'title'
  | 'subtitle'
  | 'footerText'
  | 'logoText'
  | 'freeSpaceCustomText'
  | `letter-${number}`
  | `customText-${string}`;

type ResizeDirection = 'se' | 'nw' | 'e' | 'w' | 's';

interface BingoCardPreviewProps {
  design: CardDesignConfig;
  grid: BingoGrid;
  serialText?: string;
  compact?: boolean;
  activeTool?: StudioCanvasTool;
  snapToGrid?: boolean;
  selectedSection?: DesignerSectionKey | null;
  selectedImageId?: string | null;
  selectedCustomTextId?: string | null;
  selectedCustomShapeId?: string | null;
  onSelectSection?: (section: DesignerSectionKey) => void;
  onSelectImage?: (imageId: string | null) => void;
  onSelectCustomText?: (textId: string | null) => void;
  onSelectCustomShape?: (shapeId: string | null) => void;
  onDeleteElement?: (element: DeletableElementKey) => void;
  onDeleteImage?: (imageId: string) => void;
  onDeleteCustomText?: (textId: string) => void;
  onDeleteCustomShape?: (shapeId: string) => void;
  onInteractionStart?: () => void;
  onCanvasToolClick?: (xPct: number, yPct: number, altKey: boolean) => void;
  onChangeDesign?: (updater: (prev: CardDesignConfig) => CardDesignConfig) => void;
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

const SelectionOverlay: React.FC<{
  locked?: boolean;
  onDelete?: () => void;
  onStartResize?: (e: React.PointerEvent, dir: ResizeDirection) => void;
  allowVerticalResize?: boolean;
}> = ({ locked = false, onDelete, onStartResize, allowVerticalResize = false }) => {
  const handleColor = locked ? 'border-[#F59E0B] bg-[#FEF3C7]' : 'border-[#2563EB] bg-white';
  return (
    <>
      {/* Top-left resize handle */}
      <span
        onPointerDown={!locked && onStartResize ? (e) => onStartResize(e, 'nw') : undefined}
        title={locked ? 'Locked layer' : 'Drag corner to resize'}
        className={`absolute -top-1.5 -left-1.5 z-30 h-2.5 w-2.5 border ${handleColor} ${
          !locked && onStartResize ? 'cursor-nwse-resize hover:bg-[#DBEAFE]' : 'pointer-events-none'
        }`}
      />
      {/* Bottom-left handle */}
      <span
        className={`pointer-events-none absolute -bottom-1.5 -left-1.5 z-20 h-2.5 w-2.5 border ${handleColor}`}
      />
      {/* Bottom-right resize handle */}
      <span
        onPointerDown={!locked && onStartResize ? (e) => onStartResize(e, 'se') : undefined}
        title={locked ? 'Locked layer' : 'Drag corner to resize'}
        className={`absolute -bottom-1.5 -right-1.5 z-30 h-2.5 w-2.5 border ${handleColor} ${
          !locked && onStartResize ? 'cursor-nwse-resize hover:bg-[#DBEAFE]' : 'pointer-events-none'
        }`}
      />
      {/* Left & Right side width handles */}
      {!locked && onStartResize && (
        <>
          <span
            onPointerDown={(e) => onStartResize(e, 'w')}
            title="Drag edge to resize width"
            className="absolute top-1/2 -left-1.5 z-30 h-3 w-2 -translate-y-1/2 border border-[#2563EB] bg-white cursor-ew-resize hover:bg-[#DBEAFE]"
          />
          <span
            onPointerDown={(e) => onStartResize(e, 'e')}
            title="Drag edge to resize width"
            className="absolute top-1/2 -right-1.5 z-30 h-3 w-2 -translate-y-1/2 border border-[#2563EB] bg-white cursor-ew-resize hover:bg-[#DBEAFE]"
          />
        </>
      )}
      {/* Bottom height handle */}
      {!locked && onStartResize && allowVerticalResize && (
        <span
          onPointerDown={(e) => onStartResize(e, 's')}
          title="Drag edge to resize height"
          className="absolute -bottom-1.5 left-1/2 z-30 h-2 w-3 -translate-x-1/2 border border-[#2563EB] bg-white cursor-ns-resize hover:bg-[#DBEAFE]"
        />
      )}
      {/* Top-right Delete button (hidden when locked) */}
      {!locked && onDelete ? (
        <button
          type="button"
          title="Delete element"
          aria-label="Delete element"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
          className="absolute -top-2.5 -right-2.5 z-40 flex h-5 w-5 items-center justify-center rounded-full bg-[#DC2626] text-[10px] font-bold text-white shadow hover:bg-[#B91C1C] cursor-pointer"
        >
          ×
        </button>
      ) : (
        <span
          className={`pointer-events-none absolute -top-1.5 -right-1.5 z-20 h-2.5 w-2.5 border ${handleColor}`}
        />
      )}
    </>
  );
};

export const BingoCardPreview: React.FC<BingoCardPreviewProps> = ({
  design,
  grid,
  serialText = '00000001',
  compact = false,
  activeTool = 'move',
  snapToGrid = false,
  selectedSection,
  selectedImageId,
  selectedCustomTextId,
  selectedCustomShapeId,
  onSelectSection,
  onSelectImage,
  onSelectCustomText,
  onSelectCustomShape,
  onDeleteElement,
  onDeleteImage,
  onDeleteCustomText,
  onDeleteCustomShape,
  onInteractionStart,
  onCanvasToolClick,
  onChangeDesign,
}) => {
  const [editingField, setEditingField] = useState<InlineField | null>(null);
  const [snapGuides, setSnapGuides] = useState<{ vertical: boolean; horizontal: boolean }>({
    vertical: false,
    horizontal: false,
  });
  const cardRef = useRef<HTMLDivElement | null>(null);

  const layout = design.layout ?? createDefaultLayout(design.headerLayout);
  const customTexts = design.customTexts ?? [];
  const customShapes = design.customShapes ?? [];

  const fontClass =
    design.fontFamily === 'serif'
      ? 'font-serif'
      : design.fontFamily === 'mono'
        ? 'font-mono'
        : design.fontFamily === 'script'
          ? 'font-serif italic'
          : 'font-sans';

  const numberSizeClass = compact
    ? 'text-[9.5px]'
    : design.numberSize === 'lg'
      ? 'text-[22px]'
      : design.numberSize === 'sm'
        ? 'text-[15px]'
        : 'text-[19px]';

  const canEditInline = !compact && Boolean(onChangeDesign) && activeTool !== 'hand' && activeTool !== 'zoom';
  const canDragElements = !compact && Boolean(onChangeDesign) && activeTool !== 'hand' && activeTool !== 'zoom';

  const hasCustomSelection = Boolean(selectedImageId || selectedCustomTextId || selectedCustomShapeId);

  const isSelected = (section: DesignerSectionKey) =>
    !compact && !hasCustomSelection && Boolean(onSelectSection) && selectedSection === section;

  const interactiveBoxClass = (section: DesignerSectionKey, locked?: boolean) => {
    if (compact || !onSelectSection) return '';
    if (activeTool === 'hand') return 'cursor-grab';
    if (activeTool === 'zoom') return 'cursor-zoom-in';
    const ringColor = locked ? 'ring-[#F59E0B]' : 'ring-[#2563EB]';
    const cursor = locked ? 'cursor-not-allowed' : 'cursor-move';
    return isSelected(section)
      ? `ring-1.5 ${ringColor} ${cursor}`
      : `hover:ring-1 hover:ring-[#60A5FA]/80 ${cursor}`;
  };

  const clearAllCustomSelections = () => {
    onSelectImage?.(null);
    onSelectCustomText?.(null);
    onSelectCustomShape?.(null);
  };

  const applySnap = (rawX: number, rawY: number, shiftKey: boolean) => {
    let nextX = Math.min(96, Math.max(4, rawX));
    let nextY = Math.min(97, Math.max(3, rawY));

    if (!shiftKey && snapToGrid) {
      nextX = Math.round(nextX / 4) * 4;
      nextY = Math.round(nextY / 3) * 3;
    }

    const snapV = !shiftKey && Math.abs(nextX - 50) <= 1.8;
    const snapH = !shiftKey && Math.abs(nextY - 50) <= 1.4;
    if (snapV) nextX = 50;
    if (snapH) nextY = 50;

    return {
      x: Number(nextX.toFixed(2)),
      y: Number(nextY.toFixed(2)),
      snapV,
      snapH,
    };
  };

  const commitInlineText = (field: InlineField, value: string) => {
    if (!onChangeDesign) return;
    if (field.startsWith('letter-')) {
      const idx = Number.parseInt(field.replace('letter-', ''), 10);
      const nextChar = (value.trim().slice(0, 1) || 'B').toUpperCase();
      onChangeDesign((prev) => {
        const nextLetters = [...prev.bingoLetters] as [string, string, string, string, string];
        nextLetters[idx] = nextChar;
        return { ...prev, bingoLetters: nextLetters };
      });
    } else if (field.startsWith('customText-')) {
      const id = field.replace('customText-', '');
      onChangeDesign((prev) => ({
        ...prev,
        customTexts: prev.customTexts.map((t) => (t.id === id ? { ...t, text: value } : t)),
      }));
    } else {
      onChangeDesign((prev) => ({
        ...prev,
        [field]: value,
      }));
    }
  };

  const handleElementPointerDown = (
    e: React.PointerEvent,
    elementKey: CardElementKey,
    section: DesignerSectionKey
  ) => {
    if (activeTool === 'hand' || activeTool === 'zoom') return;
    if (!canDragElements || !cardRef.current || editingField !== null) return;
    if (e.button !== 0) return;

    e.stopPropagation();
    clearAllCustomSelections();
    onSelectSection?.(section);

    const startTransform = layout[elementKey];
    if (startTransform.locked) return;

    const rect = cardRef.current.getBoundingClientRect();
    const startClientX = e.clientX;
    const startClientY = e.clientY;
    let moved = false;

    const handleMove = (moveEvent: PointerEvent) => {
      const dxPx = moveEvent.clientX - startClientX;
      const dyPx = moveEvent.clientY - startClientY;
      if (!moved && Math.hypot(dxPx, dyPx) < 4) return;
      if (!moved) {
        moved = true;
        onInteractionStart?.();
      }

      const dxPct = (dxPx / rect.width) * 100;
      const dyPct = (dyPx / rect.height) * 100;
      const snapped = applySnap(
        startTransform.x + dxPct,
        startTransform.y + dyPct,
        moveEvent.shiftKey
      );

      setSnapGuides({ vertical: snapped.snapV, horizontal: snapped.snapH });

      onChangeDesign?.((prev) => ({
        ...prev,
        layout: {
          ...prev.layout,
          [elementKey]: {
            ...prev.layout[elementKey],
            x: snapped.x,
            y: snapped.y,
          },
        },
      }));
    };

    const handleUp = () => {
      setSnapGuides({ vertical: false, horizontal: false });
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  const handleElementResizeStart = (
    e: React.PointerEvent,
    elementKey: CardElementKey,
    dir: ResizeDirection
  ) => {
    if (!canDragElements || !cardRef.current) return;
    const startTransform = layout[elementKey];
    if (startTransform.locked) return;

    e.stopPropagation();
    e.preventDefault();
    onInteractionStart?.();

    const rect = cardRef.current.getBoundingClientRect();
    const startClientX = e.clientX;
    const startClientY = e.clientY;

    const handleMove = (moveEvent: PointerEvent) => {
      const dxPct = ((moveEvent.clientX - startClientX) / rect.width) * 100;
      const dyPct = ((moveEvent.clientY - startClientY) / rect.height) * 100;

      let nextW = startTransform.w;
      let nextH = startTransform.h;

      if (dir === 'e' || dir === 'se') {
        nextW = startTransform.w + dxPct * 2;
      } else if (dir === 'w' || dir === 'nw') {
        nextW = startTransform.w - dxPct * 2;
      }

      const minW = elementKey === 'logo' ? 8 : 16;
      nextW = Math.min(98, Math.max(minW, nextW));

      if (elementKey === 'bingoGrid') {
        const baseH = startTransform.h ?? 55;
        if (dir === 's' || dir === 'se') {
          nextH = Math.min(82, Math.max(28, baseH + dyPct * 2));
        } else if (dir === 'nw') {
          nextH = Math.min(82, Math.max(28, baseH - dyPct * 2));
        }
      }

      onChangeDesign?.((prev) => ({
        ...prev,
        layout: {
          ...prev.layout,
          [elementKey]: {
            ...prev.layout[elementKey],
            w: Number(nextW.toFixed(2)),
            ...(nextH !== undefined ? { h: Number(nextH.toFixed(2)) } : {}),
          },
        },
      }));
    };

    const handleUp = () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  const handleImagePointerDown = (
    e: React.PointerEvent,
    imgId: string,
    startX: number,
    startY: number,
    locked?: boolean
  ) => {
    if (activeTool === 'hand' || activeTool === 'zoom') return;
    if (compact || !onChangeDesign || !cardRef.current || e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    onSelectCustomText?.(null);
    onSelectCustomShape?.(null);
    onSelectImage?.(imgId);
    if (locked) return;

    const rect = cardRef.current.getBoundingClientRect();
    const initialClientX = e.clientX;
    const initialClientY = e.clientY;
    let moved = false;

    const handleMove = (moveEvent: PointerEvent) => {
      const dxPx = moveEvent.clientX - initialClientX;
      const dyPx = moveEvent.clientY - initialClientY;
      if (!moved && Math.hypot(dxPx, dyPx) < 3) return;
      if (!moved) {
        moved = true;
        onInteractionStart?.();
      }

      const dxPct = (dxPx / rect.width) * 100;
      const dyPct = (dyPx / rect.height) * 100;
      const snapped = applySnap(startX + dxPct, startY + dyPct, moveEvent.shiftKey);

      setSnapGuides({ vertical: snapped.snapV, horizontal: snapped.snapH });

      onChangeDesign((prev) => ({
        ...prev,
        customImages: prev.customImages.map((item) =>
          item.id === imgId ? { ...item, x: snapped.x, y: snapped.y } : item
        ),
      }));
    };

    const handleUp = () => {
      setSnapGuides({ vertical: false, horizontal: false });
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  const handleImageResizeStart = (
    e: React.PointerEvent,
    imgId: string,
    startWidth: number,
    dir: ResizeDirection
  ) => {
    if (compact || !onChangeDesign || !cardRef.current) return;
    e.stopPropagation();
    e.preventDefault();
    onInteractionStart?.();

    const rect = cardRef.current.getBoundingClientRect();
    const startClientX = e.clientX;
    const scaleFactor = 336 / rect.width;

    const handleMove = (moveEvent: PointerEvent) => {
      const dxCardPx = (moveEvent.clientX - startClientX) * scaleFactor;
      const delta = dir === 'w' || dir === 'nw' ? -dxCardPx * 2 : dxCardPx * 2;
      const nextWidth = Math.min(320, Math.max(20, Math.round(startWidth + delta)));
      onChangeDesign((prev) => ({
        ...prev,
        customImages: prev.customImages.map((item) =>
          item.id === imgId ? { ...item, width: nextWidth } : item
        ),
      }));
    };

    const handleUp = () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  const handleCustomTextPointerDown = (
    e: React.PointerEvent,
    textId: string,
    startX: number,
    startY: number,
    locked?: boolean
  ) => {
    if (activeTool === 'hand' || activeTool === 'zoom') return;
    if (compact || !onChangeDesign || !cardRef.current || editingField === `customText-${textId}`) {
      return;
    }
    if (e.button !== 0) return;

    e.stopPropagation();
    onSelectImage?.(null);
    onSelectCustomShape?.(null);
    onSelectCustomText?.(textId);
    if (locked) return;

    const rect = cardRef.current.getBoundingClientRect();
    const initialClientX = e.clientX;
    const initialClientY = e.clientY;
    let moved = false;

    const handleMove = (moveEvent: PointerEvent) => {
      const dxPx = moveEvent.clientX - initialClientX;
      const dyPx = moveEvent.clientY - initialClientY;
      if (!moved && Math.hypot(dxPx, dyPx) < 4) return;
      if (!moved) {
        moved = true;
        onInteractionStart?.();
      }

      const dxPct = (dxPx / rect.width) * 100;
      const dyPct = (dyPx / rect.height) * 100;
      const snapped = applySnap(startX + dxPct, startY + dyPct, moveEvent.shiftKey);

      setSnapGuides({ vertical: snapped.snapV, horizontal: snapped.snapH });

      onChangeDesign((prev) => ({
        ...prev,
        customTexts: prev.customTexts.map((t) =>
          t.id === textId ? { ...t, x: snapped.x, y: snapped.y } : t
        ),
      }));
    };

    const handleUp = () => {
      setSnapGuides({ vertical: false, horizontal: false });
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  const handleCustomTextResizeStart = (
    e: React.PointerEvent,
    textId: string,
    startW: number,
    dir: ResizeDirection
  ) => {
    if (compact || !onChangeDesign || !cardRef.current) return;
    e.stopPropagation();
    e.preventDefault();
    onInteractionStart?.();

    const rect = cardRef.current.getBoundingClientRect();
    const startClientX = e.clientX;

    const handleMove = (moveEvent: PointerEvent) => {
      const dxPct = ((moveEvent.clientX - startClientX) / rect.width) * 100;
      const delta = dir === 'w' || dir === 'nw' ? -dxPct * 2 : dxPct * 2;
      const nextW = Math.min(98, Math.max(12, Number((startW + delta).toFixed(2))));
      onChangeDesign((prev) => ({
        ...prev,
        customTexts: prev.customTexts.map((t) => (t.id === textId ? { ...t, w: nextW } : t)),
      }));
    };

    const handleUp = () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  const handleShapePointerDown = (
    e: React.PointerEvent,
    shape: CustomCardShape
  ) => {
    if (activeTool === 'hand' || activeTool === 'zoom') return;
    if (compact || !onChangeDesign || !cardRef.current || e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    onSelectImage?.(null);
    onSelectCustomText?.(null);
    onSelectCustomShape?.(shape.id);
    if (shape.locked) return;

    const rect = cardRef.current.getBoundingClientRect();
    const initialClientX = e.clientX;
    const initialClientY = e.clientY;
    let moved = false;

    const handleMove = (moveEvent: PointerEvent) => {
      const dxPx = moveEvent.clientX - initialClientX;
      const dyPx = moveEvent.clientY - initialClientY;
      if (!moved && Math.hypot(dxPx, dyPx) < 3) return;
      if (!moved) {
        moved = true;
        onInteractionStart?.();
      }

      const dxPct = (dxPx / rect.width) * 100;
      const dyPct = (dyPx / rect.height) * 100;
      const snapped = applySnap(shape.x + dxPct, shape.y + dyPct, moveEvent.shiftKey);

      setSnapGuides({ vertical: snapped.snapV, horizontal: snapped.snapH });

      onChangeDesign((prev) => ({
        ...prev,
        customShapes: prev.customShapes.map((s) =>
          s.id === shape.id ? { ...s, x: snapped.x, y: snapped.y } : s
        ),
      }));
    };

    const handleUp = () => {
      setSnapGuides({ vertical: false, horizontal: false });
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  const handleShapeResizeStart = (
    e: React.PointerEvent,
    shape: CustomCardShape,
    dir: ResizeDirection
  ) => {
    if (compact || !onChangeDesign || !cardRef.current) return;
    e.stopPropagation();
    e.preventDefault();
    onInteractionStart?.();

    const rect = cardRef.current.getBoundingClientRect();
    const startClientX = e.clientX;
    const startClientY = e.clientY;

    const handleMove = (moveEvent: PointerEvent) => {
      const dxPct = ((moveEvent.clientX - startClientX) / rect.width) * 100;
      const dyPct = ((moveEvent.clientY - startClientY) / rect.height) * 100;

      let nextW = shape.w;
      let nextH = shape.h;

      if (dir === 'e' || dir === 'se') {
        nextW = shape.w + dxPct * 2;
      } else if (dir === 'w' || dir === 'nw') {
        nextW = shape.w - dxPct * 2;
      }

      if (dir === 's' || dir === 'se') {
        nextH = shape.h + dyPct * 2;
      } else if (dir === 'nw') {
        nextH = shape.h - dyPct * 2;
      }

      nextW = Math.min(100, Math.max(4, Number(nextW.toFixed(2))));
      nextH = Math.min(100, Math.max(shape.kind === 'line' ? 0.5 : 2, Number(nextH.toFixed(2))));

      onChangeDesign((prev) => ({
        ...prev,
        customShapes: prev.customShapes.map((s) =>
          s.id === shape.id ? { ...s, w: nextW, h: nextH } : s
        ),
      }));
    };

    const handleUp = () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  const renderFreeSpaceContent = () => {
    const color = design.colors.freeSpaceColor;
    const size = compact ? 12 : 24;
    if (!design.freeSpaceEnabled) return null;

    if (design.freeSpaceStyle === 'star') {
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill={color} aria-label="Free space star">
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

    if (canEditInline && editingField === 'freeSpaceCustomText') {
      return (
        <input
          autoFocus
          type="text"
          maxLength={6}
          value={design.freeSpaceStyle === 'custom' ? design.freeSpaceCustomText : 'FREE'}
          onChange={(e) => {
            onChangeDesign?.((prev) => ({
              ...prev,
              freeSpaceStyle: 'custom',
              freeSpaceCustomText: e.target.value,
            }));
          }}
          onBlur={() => setEditingField(null)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === 'Escape') setEditingField(null);
          }}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          className="w-12 rounded border border-[#2563EB] bg-white px-0.5 text-center text-xs font-bold focus:outline-none"
          style={{ color }}
        />
      );
    }

    const label =
      design.freeSpaceStyle === 'custom'
        ? design.freeSpaceCustomText.trim().slice(0, 6) || 'FREE'
        : 'FREE';

    return (
      <span
        onDoubleClick={(e) => {
          if (!canEditInline) return;
          e.stopPropagation();
          setEditingField('freeSpaceCustomText');
        }}
        className={`font-bold tracking-tight ${compact ? 'text-[7.5px]' : 'text-xs'}`}
        style={{ color }}
      >
        {label}
      </span>
    );
  };

  const posStyle = (key: CardElementKey): React.CSSProperties => {
    const t = layout[key];
    return {
      left: `${t.x}%`,
      top: `${t.y}%`,
      width: `${t.w}%`,
      ...(t.h !== undefined ? { height: `${t.h}%` } : {}),
      opacity: t.opacity ?? 1,
      transform: 'translate(-50%, -50%)',
    };
  };

  const renderShapeLayer = (shape: CustomCardShape) => {
    const isShapeSelected = !compact && selectedCustomShapeId === shape.id;
    const isLine = shape.kind === 'line';
    return (
      <div
        key={shape.id}
        onPointerDown={(e) => handleShapePointerDown(e, shape)}
        onClick={(e) => {
          e.stopPropagation();
          if (activeTool === 'hand' || activeTool === 'zoom') return;
          onSelectImage?.(null);
          onSelectCustomText?.(null);
          onSelectCustomShape?.(shape.id);
        }}
        style={{
          left: `${shape.x}%`,
          top: `${shape.y}%`,
          width: `${shape.w}%`,
          height: isLine ? `${Math.max(2, shape.strokeWidth)}px` : `${shape.h}%`,
          transform: 'translate(-50%, -50%)',
          opacity: shape.opacity,
          zIndex: shape.zLayer === 'front' ? 24 : 5,
        }}
        className={`absolute ${
          compact
            ? 'pointer-events-none'
            : activeTool === 'hand'
              ? 'cursor-grab'
              : activeTool === 'zoom'
                ? 'cursor-zoom-in'
                : isShapeSelected
                  ? `ring-1.5 ${shape.locked ? 'ring-[#F59E0B] cursor-not-allowed' : 'ring-[#2563EB] cursor-move'}`
                  : `hover:ring-1 hover:ring-[#60A5FA]/80 ${shape.locked ? 'cursor-not-allowed' : 'cursor-move'}`
        }`}
      >
        {isShapeSelected && (
          <SelectionOverlay
            locked={shape.locked}
            allowVerticalResize={!isLine}
            onStartResize={(e, dir) => handleShapeResizeStart(e, shape, dir)}
            onDelete={onDeleteCustomShape ? () => onDeleteCustomShape(shape.id) : undefined}
          />
        )}
        {isLine ? (
          <div
            className="h-full w-full"
            style={{
              backgroundColor: shape.strokeColor,
            }}
          />
        ) : (
          <div
            className="h-full w-full"
            style={{
              backgroundColor: shape.fillEnabled ? shape.fillColor : 'transparent',
              border:
                shape.strokeWidth > 0
                  ? `${compact ? Math.max(0.5, shape.strokeWidth * 0.45) : shape.strokeWidth}px solid ${shape.strokeColor}`
                  : 'none',
              borderRadius:
                shape.kind === 'circle'
                  ? '9999px'
                  : `${compact ? shape.borderRadius * 0.4 : shape.borderRadius}px`,
            }}
          />
        )}
      </div>
    );
  };

  const canvasCursorClass =
    compact
      ? ''
      : activeTool === 'text'
        ? 'cursor-crosshair'
        : activeTool === 'shape'
          ? 'cursor-crosshair'
          : activeTool === 'hand'
            ? 'cursor-grab'
            : activeTool === 'zoom'
              ? 'cursor-zoom-in'
              : '';

  return (
    <div
      ref={cardRef}
      onClick={(e) => {
        setEditingField(null);
        if (!compact && cardRef.current && (activeTool === 'text' || activeTool === 'shape' || activeTool === 'zoom')) {
          const rect = cardRef.current.getBoundingClientRect();
          const xPct = Number((((e.clientX - rect.left) / rect.width) * 100).toFixed(2));
          const yPct = Number((((e.clientY - rect.top) / rect.height) * 100).toFixed(2));
          onCanvasToolClick?.(xPct, yPct, e.altKey);
          return;
        }
        clearAllCustomSelections();
      }}
      className={`relative overflow-hidden select-none shadow-lg transition-colors ${fontClass} ${canvasCursorClass} ${
        compact ? 'h-[234px] w-[136px]' : 'h-[576px] w-[336px]'
      }`}
      style={{
        backgroundColor: design.colors.cardBg,
        borderRadius: `${design.borderRadius}px`,
      }}
    >
      {/* Optional Uploaded Background Art */}
      {design.backgroundImageUrl && (
        <img
          src={design.backgroundImageUrl}
          alt=""
          className="pointer-events-none absolute inset-0 h-full w-full object-cover"
          style={{ opacity: design.backgroundOpacity }}
        />
      )}

      {/* Built-in Floral Corner SVG Art for Blue Floral Template */}
      {design.templateId === 'blue_floral' && !design.backgroundImageUrl && design.layers.topAccents && (
        <svg
          className="pointer-events-none absolute inset-x-0 top-0 w-full opacity-35"
          viewBox="0 0 336 90"
          fill="none"
          aria-hidden="true"
        >
          <circle cx="28" cy="18" r="20" fill="#60A5FA" />
          <circle cx="52" cy="12" r="14" fill="#1E3A8A" />
          <circle cx="14" cy="36" r="12" fill="#93C5FD" />
          <circle cx="308" cy="18" r="20" fill="#60A5FA" />
          <circle cx="284" cy="12" r="14" fill="#1E3A8A" />
          <circle cx="322" cy="36" r="12" fill="#93C5FD" />
        </svg>
      )}

      {/* Custom Shapes (Back layer) */}
      {customShapes.filter((s) => s.zLayer === 'back').map(renderShapeLayer)}

      {/* Photoshop Smart Alignment Snap Guides */}
      {!compact && snapGuides.vertical && (
        <div className="pointer-events-none absolute inset-y-0 left-1/2 z-40 w-px -translate-x-1/2 bg-[#06B6D4]" />
      )}
      {!compact && snapGuides.horizontal && (
        <div className="pointer-events-none absolute inset-x-0 top-1/2 z-40 h-px -translate-y-1/2 bg-[#06B6D4]" />
      )}

      {/* 1. Top Decorative Accents */}
      {design.layers.topAccents && (
        <div
          style={posStyle('topAccents')}
          onPointerDown={(e) => handleElementPointerDown(e, 'topAccents', 'layers')}
          onClick={(e) => {
            e.stopPropagation();
            if (activeTool === 'hand' || activeTool === 'zoom') return;
            clearAllCustomSelections();
            onSelectSection?.('layers');
          }}
          className={`absolute z-10 flex items-center justify-between px-1 py-1 ${interactiveBoxClass('layers', layout.topAccents.locked)}`}
        >
          {isSelected('layers') && (
            <SelectionOverlay
              locked={layout.topAccents.locked}
              onStartResize={(e, dir) => handleElementResizeStart(e, 'topAccents', dir)}
              onDelete={onDeleteElement ? () => onDeleteElement('topAccents') : undefined}
            />
          )}
          {design.templateId === 'blue_floral' ? (
            <>
              <div className="flex items-center gap-1 opacity-85">
                {[0, 1, 2, 3].map((i) => (
                  <span
                    key={i}
                    className={`rounded-full ${compact ? 'h-1.5 w-1.5' : 'h-2.5 w-2.5'}`}
                    style={{
                      backgroundColor: i % 2 === 0 ? design.colors.headerColor : '#60A5FA',
                    }}
                  />
                ))}
              </div>
              <div className="flex items-center gap-1 opacity-85">
                {[0, 1, 2, 3].map((i) => (
                  <span
                    key={i}
                    className={`rounded-full ${compact ? 'h-1.5 w-1.5' : 'h-2.5 w-2.5'}`}
                    style={{
                      backgroundColor: i % 2 === 0 ? '#60A5FA' : design.colors.headerColor,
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
                    width: compact ? '3.5px' : i % 3 === 0 ? '8px' : '6px',
                    height: compact ? '3.5px' : i % 3 === 0 ? '8px' : '6px',
                    transform: `translateY(${i % 2 === 0 ? '-2px' : '3px'})`,
                  }}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* 2. Logo Badge */}
      {design.layers.logo && (
        <div
          style={{
            ...posStyle('logo'),
            borderColor: design.colors.titleColor,
            color: design.colors.titleColor,
          }}
          onPointerDown={(e) => handleElementPointerDown(e, 'logo', 'logo')}
          onClick={(e) => {
            e.stopPropagation();
            if (activeTool === 'hand' || activeTool === 'zoom') return;
            clearAllCustomSelections();
            onSelectSection?.('logo');
          }}
          onDoubleClick={(e) => {
            if (!canEditInline || design.logoDataUrl || layout.logo.locked) return;
            e.stopPropagation();
            setEditingField('logoText');
          }}
          className={`absolute z-10 flex aspect-square items-center justify-center rounded-full border-2 font-bold ${
            compact ? 'text-[5.5px]' : 'text-[9px]'
          } ${interactiveBoxClass('logo', layout.logo.locked)}`}
        >
          {isSelected('logo') && (
            <SelectionOverlay
              locked={layout.logo.locked}
              onStartResize={(e, dir) => handleElementResizeStart(e, 'logo', dir)}
              onDelete={onDeleteElement ? () => onDeleteElement('logo') : undefined}
            />
          )}
          {design.logoDataUrl ? (
            <img
              src={design.logoDataUrl}
              alt="Card logo"
              draggable={false}
              className="h-full w-full rounded-full object-cover"
            />
          ) : canEditInline && editingField === 'logoText' ? (
            <input
              autoFocus
              type="text"
              maxLength={8}
              value={design.logoText}
              onChange={(e) => commitInlineText('logoText', e.target.value)}
              onBlur={() => setEditingField(null)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === 'Escape') setEditingField(null);
              }}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              className="w-full bg-transparent text-center text-[9px] font-bold focus:outline-none"
              style={{ color: design.colors.titleColor }}
            />
          ) : (
            <span className="truncate px-0.5">{design.logoText || 'LOGO'}</span>
          )}
        </div>
      )}

      {/* 3. Title & Subtitle Header */}
      {design.layers.titleHeader && (
        <div
          style={posStyle('titleHeader')}
          onPointerDown={(e) => handleElementPointerDown(e, 'titleHeader', 'text')}
          onClick={(e) => {
            e.stopPropagation();
            if (activeTool === 'hand' || activeTool === 'zoom') return;
            clearAllCustomSelections();
            onSelectSection?.('text');
          }}
          className={`absolute z-10 flex flex-col items-center rounded px-1 py-0.5 text-center ${interactiveBoxClass('text', layout.titleHeader.locked)}`}
        >
          {isSelected('text') && (
            <SelectionOverlay
              locked={layout.titleHeader.locked}
              onStartResize={(e, dir) => handleElementResizeStart(e, 'titleHeader', dir)}
              onDelete={onDeleteElement ? () => onDeleteElement('titleHeader') : undefined}
            />
          )}
          {canEditInline && editingField === 'title' ? (
            <input
              autoFocus
              type="text"
              value={design.title}
              onChange={(e) => commitInlineText('title', e.target.value)}
              onBlur={() => setEditingField(null)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === 'Escape') setEditingField(null);
              }}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              className="w-full rounded border border-[#2563EB] bg-white/90 px-1 text-center font-bold focus:outline-none"
              style={{
                color: design.colors.titleColor,
                fontSize: `${design.titleSize}px`,
              }}
            />
          ) : (
            <div
              onDoubleClick={(e) => {
                if (!canEditInline || layout.titleHeader.locked) return;
                e.stopPropagation();
                setEditingField('title');
              }}
              className="w-full font-bold leading-tight tracking-tight"
              style={{
                color: design.colors.titleColor,
                fontSize: compact ? '7.5px' : `${design.titleSize}px`,
              }}
            >
              {design.title || 'YOUR TOWN'}
            </div>
          )}

          {canEditInline && editingField === 'subtitle' ? (
            <input
              autoFocus
              type="text"
              value={design.subtitle}
              onChange={(e) => commitInlineText('subtitle', e.target.value)}
              onBlur={() => setEditingField(null)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === 'Escape') setEditingField(null);
              }}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              className="mt-0.5 w-full rounded border border-[#2563EB] bg-white/90 px-1 text-center font-semibold tracking-wider focus:outline-none"
              style={{
                color: design.colors.subtitleColor,
                fontSize: `${design.subtitleSize}px`,
              }}
            />
          ) : (
            <div
              onDoubleClick={(e) => {
                if (!canEditInline || layout.titleHeader.locked) return;
                e.stopPropagation();
                setEditingField('subtitle');
              }}
              className="w-full font-semibold tracking-wider"
              style={{
                color: design.colors.subtitleColor,
                fontSize: compact ? '5px' : `${design.subtitleSize}px`,
              }}
            >
              {design.subtitle || 'FIESTA 2025'}
            </div>
          )}
        </div>
      )}

      {/* 4. Serial Number Box (CARD NO.) */}
      {design.layers.cardNumberBox && (
        <div
          style={posStyle('cardNumberBox')}
          onPointerDown={(e) => handleElementPointerDown(e, 'cardNumberBox', 'page')}
          onClick={(e) => {
            e.stopPropagation();
            if (activeTool === 'hand' || activeTool === 'zoom') return;
            clearAllCustomSelections();
            onSelectSection?.('page');
          }}
          className={`absolute z-10 flex flex-col items-end p-0.5 ${interactiveBoxClass('page', layout.cardNumberBox.locked)}`}
        >
          {isSelected('page') && (
            <SelectionOverlay
              locked={layout.cardNumberBox.locked}
              onStartResize={(e, dir) => handleElementResizeStart(e, 'cardNumberBox', dir)}
              onDelete={onDeleteElement ? () => onDeleteElement('cardNumberBox') : undefined}
            />
          )}
          <div
            className={`w-full border bg-white text-center font-mono font-bold tabular-nums text-[#141923] ${
              compact ? 'px-1 py-0.5 text-[5.5px]' : 'px-2 py-1 text-[11px]'
            }`}
            style={{ borderColor: '#141923' }}
          >
            {serialText}
          </div>
          <span
            className={`mt-0.5 font-bold tracking-wider ${
              compact ? 'text-[4px]' : 'text-[7.5px]'
            }`}
            style={{ color: design.colors.titleColor }}
          >
            CARD NO.
          </span>
        </div>
      )}

      {/* 5. 5x5 BINGO Grid */}
      {design.layers.bingoGrid && (
        <div
          style={posStyle('bingoGrid')}
          onPointerDown={(e) => handleElementPointerDown(e, 'bingoGrid', 'grid')}
          onClick={(e) => {
            e.stopPropagation();
            if (activeTool === 'hand' || activeTool === 'zoom') return;
            clearAllCustomSelections();
            onSelectSection?.('grid');
          }}
          className={`absolute z-10 ${interactiveBoxClass('grid', layout.bingoGrid.locked)}`}
        >
          {isSelected('grid') && (
            <SelectionOverlay
              locked={layout.bingoGrid.locked}
              allowVerticalResize
              onStartResize={(e, dir) => handleElementResizeStart(e, 'bingoGrid', dir)}
              onDelete={onDeleteElement ? () => onDeleteElement('bingoGrid') : undefined}
            />
          )}
          <div
            className="grid h-full w-full grid-cols-5 overflow-hidden"
            style={{
              gridTemplateRows: '0.88fr repeat(5, minmax(0, 1fr))',
              border: `${compact ? 1 : design.borderWidth}px solid ${design.colors.borderColor}`,
              backgroundColor: design.colors.cellBg,
              opacity: design.cellOpacity,
            }}
          >
            {/* BINGO Letters Row */}
            {design.bingoLetters.map((letter, idx) => (
              <div
                key={idx}
                onDoubleClick={(e) => {
                  if (!canEditInline || layout.bingoGrid.locked) return;
                  e.stopPropagation();
                  setEditingField(`letter-${idx}`);
                }}
                className={`flex items-center justify-center font-bold ${
                  compact ? 'text-[9.5px]' : 'text-[23px]'
                }`}
                style={{
                  backgroundColor: design.headerFilled
                    ? design.colors.headerColor
                    : design.colors.cellBg,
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
                {canEditInline && editingField === `letter-${idx}` ? (
                  <input
                    autoFocus
                    type="text"
                    maxLength={1}
                    value={letter}
                    onChange={(e) => commitInlineText(`letter-${idx}`, e.target.value)}
                    onBlur={() => setEditingField(null)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === 'Escape') setEditingField(null);
                    }}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => e.stopPropagation()}
                    className="w-8 bg-transparent text-center font-bold uppercase focus:outline-none"
                    style={{
                      color: design.headerFilled
                        ? design.colors.headerTextColor
                        : design.colors.headerColor,
                    }}
                  />
                ) : (
                  letter
                )}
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
                      if (isCenter && onSelectSection && !compact && activeTool !== 'hand' && activeTool !== 'zoom') {
                        e.stopPropagation();
                        clearAllCustomSelections();
                        onSelectSection('free_space');
                      }
                    }}
                    className={`relative flex items-center justify-center font-semibold tabular-nums ${numberSizeClass} ${
                      isCenter && !compact && onSelectSection
                        ? isSelected('free_space')
                          ? 'ring-2 ring-inset ring-[#2563EB] cursor-pointer'
                          : 'hover:bg-black/5 cursor-pointer'
                        : ''
                    }`}
                    style={{
                      backgroundColor: design.colors.cellBg,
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
                    {isCenter && isSelected('free_space') && onDeleteElement && design.freeSpaceEnabled && (
                      <button
                        type="button"
                        title="Remove free space icon"
                        aria-label="Remove free space icon"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteElement('freeSpace');
                        }}
                        className="absolute top-0.5 right-0.5 z-30 flex h-4 w-4 items-center justify-center rounded-full bg-[#DC2626] text-[9px] font-bold text-white hover:bg-[#B91C1C] cursor-pointer"
                      >
                        ×
                      </button>
                    )}
                    {isCenter && design.freeSpaceEnabled ? renderFreeSpaceContent() : val ?? '—'}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* 6. Footer Zone */}
      {design.layers.footer && (
        <div
          style={posStyle('footer')}
          onPointerDown={(e) => handleElementPointerDown(e, 'footer', 'footer')}
          onClick={(e) => {
            e.stopPropagation();
            if (activeTool === 'hand' || activeTool === 'zoom') return;
            clearAllCustomSelections();
            onSelectSection?.('footer');
          }}
          onDoubleClick={(e) => {
            if (!canEditInline || layout.footer.locked) return;
            e.stopPropagation();
            setEditingField('footerText');
          }}
          className={`absolute z-10 flex items-center justify-center gap-2 px-1 py-0.5 ${interactiveBoxClass('footer', layout.footer.locked)}`}
        >
          {isSelected('footer') && (
            <SelectionOverlay
              locked={layout.footer.locked}
              onStartResize={(e, dir) => handleElementResizeStart(e, 'footer', dir)}
              onDelete={onDeleteElement ? () => onDeleteElement('footer') : undefined}
            />
          )}

          {design.layers.topAccents && !compact && design.footerText.length <= 18 && (
            <div className="flex shrink-0 items-center gap-1">
              {['#EC4899', '#3B82F6', '#EAB308', '#C81E1E'].map((c, idx) => (
                <span
                  key={idx}
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          )}

          {canEditInline && editingField === 'footerText' ? (
            <input
              autoFocus
              type="text"
              value={design.footerText}
              onChange={(e) => commitInlineText('footerText', e.target.value)}
              onBlur={() => setEditingField(null)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === 'Escape') setEditingField(null);
              }}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              className="w-full rounded border border-[#2563EB] bg-white/95 px-1 text-center font-bold uppercase tracking-wider focus:outline-none"
              style={{
                color: design.colors.footerColor,
                fontSize: `${design.footerSize}px`,
              }}
            />
          ) : (
            <span
              className="text-center font-bold tracking-widest uppercase leading-tight"
              style={{
                color: design.colors.footerColor,
                fontSize: compact ? '5px' : `${design.footerSize}px`,
              }}
            >
              {design.footerText || 'GOOD LUCK!'}
            </span>
          )}

          {design.layers.topAccents && !compact && design.footerText.length <= 18 && (
            <div className="flex shrink-0 items-center gap-1">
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

      {/* Draggable & Resizable Custom Uploaded Images / Stickers */}
      {design.customImages.map((img) => {
        const isImgSelected = !compact && selectedImageId === img.id;
        const scaledWidth = compact ? (img.width / 336) * 136 : img.width;
        return (
          <div
            key={img.id}
            onPointerDown={(e) => handleImagePointerDown(e, img.id, img.x, img.y, img.locked)}
            onClick={(e) => {
              e.stopPropagation();
              if (activeTool === 'hand' || activeTool === 'zoom') return;
              onSelectCustomText?.(null);
              onSelectCustomShape?.(null);
              onSelectImage?.(img.id);
            }}
            style={{
              left: `${img.x}%`,
              top: `${img.y}%`,
              width: `${scaledWidth}px`,
              transform: 'translate(-50%, -50%)',
              opacity: img.opacity,
            }}
            className={`absolute z-20 ${
              compact
                ? 'pointer-events-none'
                : activeTool === 'hand'
                  ? 'cursor-grab'
                  : activeTool === 'zoom'
                    ? 'cursor-zoom-in'
                    : isImgSelected
                      ? `ring-1.5 ${img.locked ? 'ring-[#F59E0B] cursor-not-allowed' : 'ring-[#2563EB] cursor-move'}`
                      : `hover:ring-1 hover:ring-[#60A5FA]/80 ${img.locked ? 'cursor-not-allowed' : 'cursor-move'}`
            }`}
          >
            {isImgSelected && (
              <SelectionOverlay
                locked={img.locked}
                onStartResize={(e, dir) => handleImageResizeStart(e, img.id, img.width, dir)}
                onDelete={onDeleteImage ? () => onDeleteImage(img.id) : undefined}
              />
            )}
            <img
              src={img.dataUrl}
              alt={img.name}
              draggable={false}
              className={`block w-full h-auto ${img.rounded ? 'rounded-full aspect-square object-cover' : ''}`}
            />
          </div>
        );
      })}

      {/* Custom Freeform Text Layers */}
      {customTexts.map((ct) => {
        const isTxtSelected = !compact && selectedCustomTextId === ct.id;
        return (
          <div
            key={ct.id}
            onPointerDown={(e) => handleCustomTextPointerDown(e, ct.id, ct.x, ct.y, ct.locked)}
            onClick={(e) => {
              e.stopPropagation();
              if (activeTool === 'hand' || activeTool === 'zoom') return;
              onSelectImage?.(null);
              onSelectCustomShape?.(null);
              onSelectCustomText?.(ct.id);
            }}
            onDoubleClick={(e) => {
              if (!canEditInline || ct.locked) return;
              e.stopPropagation();
              setEditingField(`customText-${ct.id}`);
            }}
            style={{
              left: `${ct.x}%`,
              top: `${ct.y}%`,
              width: `${ct.w}%`,
              transform: 'translate(-50%, -50%)',
              opacity: ct.opacity,
            }}
            className={`absolute z-25 px-1 py-0.5 ${
              compact
                ? 'pointer-events-none'
                : activeTool === 'hand'
                  ? 'cursor-grab'
                  : activeTool === 'zoom'
                    ? 'cursor-zoom-in'
                    : isTxtSelected
                      ? `ring-1.5 ${ct.locked ? 'ring-[#F59E0B] cursor-not-allowed' : 'ring-[#2563EB] cursor-move'}`
                      : `hover:ring-1 hover:ring-[#60A5FA]/80 ${ct.locked ? 'cursor-not-allowed' : 'cursor-move'}`
            }`}
          >
            {isTxtSelected && (
              <SelectionOverlay
                locked={ct.locked}
                onStartResize={(e, dir) => handleCustomTextResizeStart(e, ct.id, ct.w, dir)}
                onDelete={onDeleteCustomText ? () => onDeleteCustomText(ct.id) : undefined}
              />
            )}
            {canEditInline && editingField === `customText-${ct.id}` ? (
              <input
                autoFocus
                type="text"
                value={ct.text}
                onChange={(e) => commitInlineText(`customText-${ct.id}`, e.target.value)}
                onBlur={() => setEditingField(null)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === 'Escape') setEditingField(null);
                }}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
                className="w-full rounded border border-[#2563EB] bg-white/95 px-1 focus:outline-none"
                style={{
                  color: ct.color,
                  fontSize: `${ct.fontSize}px`,
                  fontWeight: ct.bold ? 700 : 400,
                  fontStyle: ct.italic ? 'italic' : 'normal',
                  textAlign: ct.align,
                }}
              />
            ) : (
              <div
                className="w-full leading-tight break-words"
                style={{
                  color: ct.color,
                  fontSize: compact ? `${Math.max(5, ct.fontSize * 0.4)}px` : `${ct.fontSize}px`,
                  fontWeight: ct.bold ? 700 : 400,
                  fontStyle: ct.italic ? 'italic' : 'normal',
                  textAlign: ct.align,
                }}
              >
                {ct.text || 'Double-click to edit'}
              </div>
            )}
          </div>
        );
      })}

      {/* Custom Shapes (Front layer) */}
      {customShapes.filter((s) => s.zLayer === 'front').map(renderShapeLayer)}
    </div>
  );
};
