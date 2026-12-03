import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Bold,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Eye,
  EyeOff,
  FilePlus,
  Grid,
  Hand,
  Home,
  Image as ImageIcon,
  ImagePlus,
  Italic,
  Layers,
  LayoutGrid,
  Lock,
  MousePointer,
  Palette,
  Redo2,
  Ruler,
  Save,
  Search,
  Shuffle,
  Sparkles,
  Square,
  Star,
  Trash2,
  Type,
  Undo2,
  Unlock,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { generateRandomCardGrid, type BingoGrid } from '../lib/bingo';
import {
  TEMPLATE_PRESETS,
  createDefaultLayout,
  createDesignFromTemplate,
  deleteDesignFromStorage,
  loadSavedDesigns,
  normalizeDesignConfig,
  saveDesignToStorage,
  type CardDesignConfig,
  type CardElementKey,
  type CardFontFamily,
  type CardTemplateId,
  type CardsPerPage,
  type CustomCardImage,
  type CustomCardShape,
  type CustomCardText,
  type CustomShapeKind,
  type FreeSpaceStyle,
  type PaperSize,
  type PdfExportSettings,
} from '../lib/cardDesign';
import { generateStyledBingoPdf } from '../lib/pdfParser';
import {
  BingoCardPreview,
  type DeletableElementKey,
  type DesignerSectionKey,
  type StudioCanvasTool,
} from './BingoCardPreview';

interface BingoCardStudioModalProps {
  open: boolean;
  onClose: () => void;
  onRegisterBatchToChecker?: (
    count: number,
    onProgress?: (done: number, total: number) => void
  ) => Promise<number>;
}

const SWATCH_PALETTES = [
  {
    name: 'Fiesta Purple & Red',
    titleColor: '#C81E1E',
    headerColor: '#6D28D9',
    borderColor: '#374151',
    freeSpaceColor: '#EAB308',
    footerColor: '#6D28D9',
    cardBg: '#FFFFFF',
  },
  {
    name: 'Wedding Navy & Sky',
    titleColor: '#1E3A8A',
    headerColor: '#1E3A8A',
    borderColor: '#1E3A8A',
    freeSpaceColor: '#2563EB',
    footerColor: '#1E3A8A',
    cardBg: '#EFF6FF',
  },
  {
    name: 'Hall Crimson & Charcoal',
    titleColor: '#B91C1C',
    headerColor: '#C81E1E',
    borderColor: '#141923',
    freeSpaceColor: '#C81E1E',
    footerColor: '#B91C1C',
    cardBg: '#FFFDF9',
  },
  {
    name: 'Royal Blue & Gold',
    titleColor: '#1D4ED8',
    headerColor: '#1E40AF',
    borderColor: '#1E3A8A',
    freeSpaceColor: '#D97706',
    footerColor: '#1E40AF',
    cardBg: '#F8FAFC',
  },
  {
    name: 'Emerald Grand Hall',
    titleColor: '#115E35',
    headerColor: '#115E35',
    borderColor: '#141923',
    freeSpaceColor: '#D97706',
    footerColor: '#115E35',
    cardBg: '#FFFFFF',
  },
];

const ZOOM_LEVELS = [50, 70, 88, 100, 125, 150, 200];

export const BingoCardStudioModal: React.FC<BingoCardStudioModalProps> = ({
  open,
  onClose,
  onRegisterBatchToChecker,
}) => {
  const [studioView, setStudioView] = useState<'home' | 'editor'>('home');
  const [recentDesigns, setRecentDesigns] = useState<CardDesignConfig[]>(() =>
    loadSavedDesigns()
  );
  const [recentFilter, setRecentFilter] = useState('');

  const [design, setDesign] = useState<CardDesignConfig>(() =>
    createDesignFromTemplate('fiesta_strip')
  );
  const designRef = useRef<CardDesignConfig>(design);
  designRef.current = design;

  const [undoStack, setUndoStack] = useState<CardDesignConfig[]>([]);
  const [redoStack, setRedoStack] = useState<CardDesignConfig[]>([]);

  const [sampleGrid, setSampleGrid] = useState<BingoGrid>(() =>
    generateRandomCardGrid(1 * 7919 + 42)
  );
  const [zoom, setZoom] = useState<number>(88);
  const [showRulers, setShowRulers] = useState<boolean>(true);
  const [showAlignGrid, setShowAlignGrid] = useState<boolean>(false);
  const [snapToGrid, setSnapToGrid] = useState<boolean>(false);
  const [activeTool, setActiveTool] = useState<StudioCanvasTool>('move');
  const [pendingShapeKind, setPendingShapeKind] = useState<CustomShapeKind>('rect');

  const [openSection, setOpenSection] = useState<DesignerSectionKey | null>('page');
  const [selectedImageId, setSelectedImageId] = useState<string | null>(null);
  const [selectedCustomTextId, setSelectedCustomTextId] = useState<string | null>(null);
  const [selectedCustomShapeId, setSelectedCustomShapeId] = useState<string | null>(null);

  const [exportSettings, setExportSettings] = useState<PdfExportSettings>({
    count: 100,
    startNumber: 1,
    cardsPerPage: 2,
    paperSize: 'letter',
    prefix: 'CARD-',
  });
  const [alsoSyncToChecker, setAlsoSyncToChecker] = useState(false);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [progressText, setProgressText] = useState<string | null>(null);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);

  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const bgInputRef = useRef<HTMLInputElement | null>(null);
  const overlayImageInputRef = useRef<HTMLInputElement | null>(null);
  const canvasScrollRef = useRef<HTMLDivElement | null>(null);

  const pushHistorySnapshot = useCallback(() => {
    const snap = JSON.parse(JSON.stringify(designRef.current)) as CardDesignConfig;
    setUndoStack((prev) => [...prev.slice(-39), snap]);
    setRedoStack([]);
  }, []);

  const commitDesign = useCallback(
    (updater: (prev: CardDesignConfig) => CardDesignConfig) => {
      pushHistorySnapshot();
      setDesign(updater);
    },
    [pushHistorySnapshot]
  );

  const handleUndo = useCallback(() => {
    setUndoStack((prevUndo) => {
      if (prevUndo.length === 0) return prevUndo;
      const previous = prevUndo[prevUndo.length - 1];
      const currentSnap = JSON.parse(JSON.stringify(designRef.current)) as CardDesignConfig;
      setRedoStack((prevRedo) => [...prevRedo.slice(-39), currentSnap]);
      setDesign(previous);
      return prevUndo.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setRedoStack((prevRedo) => {
      if (prevRedo.length === 0) return prevRedo;
      const nextState = prevRedo[prevRedo.length - 1];
      const currentSnap = JSON.parse(JSON.stringify(designRef.current)) as CardDesignConfig;
      setUndoStack((prevUndo) => [...prevUndo.slice(-39), currentSnap]);
      setDesign(nextState);
      return prevRedo.slice(0, -1);
    });
  }, []);

  const filteredRecent = useMemo(() => {
    const q = recentFilter.trim().toLowerCase();
    if (!q) return recentDesigns;
    return recentDesigns.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        d.title.toLowerCase().includes(q) ||
        TEMPLATE_PRESETS[d.templateId].name.toLowerCase().includes(q)
    );
  }, [recentDesigns, recentFilter]);

  const handleDeleteElement = useCallback(
    (el: DeletableElementKey) => {
      const layoutMap: Partial<Record<DeletableElementKey, CardElementKey>> = {
        topAccents: 'topAccents',
        logo: 'logo',
        titleHeader: 'titleHeader',
        cardNumberBox: 'cardNumberBox',
        bingoGrid: 'bingoGrid',
        footer: 'footer',
      };
      const lk = layoutMap[el];
      if (lk && designRef.current.layout[lk]?.locked) return;

      commitDesign((prev) => {
        if (el === 'freeSpace') {
          return { ...prev, freeSpaceEnabled: false };
        }
        return {
          ...prev,
          layers: {
            ...prev.layers,
            [el]: false,
          },
        };
      });
      setOpenSection((prev) => {
        const sectionByEl: Record<DeletableElementKey, DesignerSectionKey> = {
          topAccents: 'layers',
          logo: 'logo',
          titleHeader: 'text',
          cardNumberBox: 'page',
          bingoGrid: 'grid',
          freeSpace: 'free_space',
          footer: 'footer',
        };
        return prev === sectionByEl[el] ? null : prev;
      });
    },
    [commitDesign]
  );

  const handleDeleteImage = useCallback(
    (imageId: string) => {
      const targetImg = designRef.current.customImages.find((img) => img.id === imageId);
      if (targetImg?.locked) return;
      commitDesign((prev) => ({
        ...prev,
        customImages: prev.customImages.filter((img) => img.id !== imageId),
      }));
      setSelectedImageId((prev) => (prev === imageId ? null : prev));
    },
    [commitDesign]
  );

  const handleDeleteCustomText = useCallback(
    (textId: string) => {
      const targetTxt = designRef.current.customTexts.find((t) => t.id === textId);
      if (targetTxt?.locked) return;
      commitDesign((prev) => ({
        ...prev,
        customTexts: prev.customTexts.filter((t) => t.id !== textId),
      }));
      setSelectedCustomTextId((prev) => (prev === textId ? null : prev));
    },
    [commitDesign]
  );

  const handleDeleteCustomShape = useCallback(
    (shapeId: string) => {
      const targetShape = designRef.current.customShapes.find((s) => s.id === shapeId);
      if (targetShape?.locked) return;
      commitDesign((prev) => ({
        ...prev,
        customShapes: prev.customShapes.filter((s) => s.id !== shapeId),
      }));
      setSelectedCustomShapeId((prev) => (prev === shapeId ? null : prev));
    },
    [commitDesign]
  );

  const addCustomTextAt = useCallback(
    (xPct = 50, yPct = 28) => {
      const id = `txt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const nextText: CustomCardText = {
        id,
        text: 'CUSTOM TEXT',
        x: xPct,
        y: yPct,
        w: 56,
        fontSize: 13,
        color: designRef.current.colors.titleColor || '#141923',
        bold: true,
        italic: false,
        align: 'center',
        opacity: 1,
      };
      commitDesign((prev) => ({
        ...prev,
        customTexts: [...prev.customTexts, nextText],
      }));
      setSelectedImageId(null);
      setSelectedCustomShapeId(null);
      setSelectedCustomTextId(id);
      setActiveTool('move');
      setOpenSection('text');
    },
    [commitDesign]
  );

  const addCustomShapeAt = useCallback(
    (kind: CustomShapeKind, xPct = 50, yPct = 50) => {
      const id = `shp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const labelMap: Record<CustomShapeKind, string> = {
        rect: 'Rectangle',
        circle: 'Circle',
        line: 'Divider Line',
      };
      const nextShape: CustomCardShape = {
        id,
        name: `${labelMap[kind]} ${designRef.current.customShapes.length + 1}`,
        kind,
        x: xPct,
        y: yPct,
        w: kind === 'circle' ? 24 : kind === 'line' ? 84 : 60,
        h: kind === 'circle' ? 14 : kind === 'line' ? 1 : 10,
        fillColor: designRef.current.colors.headerColor || '#2563EB',
        fillEnabled: kind !== 'line',
        strokeColor: designRef.current.colors.borderColor || '#141923',
        strokeWidth: kind === 'line' ? 2 : 1,
        borderRadius: kind === 'rect' ? 6 : 0,
        opacity: kind === 'line' ? 1 : 0.2,
        zLayer: 'back',
      };
      commitDesign((prev) => ({
        ...prev,
        customShapes: [...prev.customShapes, nextShape],
      }));
      setSelectedImageId(null);
      setSelectedCustomTextId(null);
      setSelectedCustomShapeId(id);
      setActiveTool('move');
      setOpenSection('layers');
    },
    [commitDesign]
  );

  const handleDuplicateSelected = useCallback(() => {
    if (selectedImageId) {
      const src = designRef.current.customImages.find((i) => i.id === selectedImageId);
      if (!src) return;
      const id = `img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      commitDesign((prev) => ({
        ...prev,
        customImages: [
          ...prev.customImages,
          {
            ...src,
            id,
            name: `${src.name} copy`,
            x: Math.min(94, src.x + 4),
            y: Math.min(94, src.y + 4),
            locked: false,
          },
        ],
      }));
      setSelectedImageId(id);
      return;
    }
    if (selectedCustomTextId) {
      const src = designRef.current.customTexts.find((t) => t.id === selectedCustomTextId);
      if (!src) return;
      const id = `txt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      commitDesign((prev) => ({
        ...prev,
        customTexts: [
          ...prev.customTexts,
          {
            ...src,
            id,
            x: Math.min(94, src.x + 4),
            y: Math.min(94, src.y + 4),
            locked: false,
          },
        ],
      }));
      setSelectedCustomTextId(id);
      return;
    }
    if (selectedCustomShapeId) {
      const src = designRef.current.customShapes.find((s) => s.id === selectedCustomShapeId);
      if (!src) return;
      const id = `shp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      commitDesign((prev) => ({
        ...prev,
        customShapes: [
          ...prev.customShapes,
          {
            ...src,
            id,
            name: `${src.name} copy`,
            x: Math.min(94, src.x + 4),
            y: Math.min(94, src.y + 4),
            locked: false,
          },
        ],
      }));
      setSelectedCustomShapeId(id);
    }
  }, [selectedImageId, selectedCustomTextId, selectedCustomShapeId, commitDesign]);

  useEffect(() => {
    if (!open || studioView !== 'editor') return;

    const layoutKeyBySection: Partial<Record<DesignerSectionKey, CardElementKey>> = {
      logo: 'logo',
      text: 'titleHeader',
      footer: 'footer',
      page: 'cardNumberBox',
      grid: 'bingoGrid',
      layers: 'topAccents',
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditingInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      // Ctrl/Cmd shortcuts work everywhere except native text editing for Z/Y
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !isEditingInput) {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y' && !isEditingInput) {
        e.preventDefault();
        handleRedo();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd' && !isEditingInput) {
        e.preventDefault();
        handleDuplicateSelected();
        return;
      }

      if (isEditingInput) return;

      if (e.key === 'Escape') {
        setSelectedImageId(null);
        setSelectedCustomTextId(null);
        setSelectedCustomShapeId(null);
        setOpenSection(null);
        setActiveTool('move');
        return;
      }

      // Single-key Photoshop tool shortcuts
      if (!e.metaKey && !e.ctrlKey && !e.altKey) {
        const lower = e.key.toLowerCase();
        if (lower === 'v') {
          setActiveTool('move');
          return;
        }
        if (lower === 't') {
          setActiveTool('text');
          return;
        }
        if (lower === 'u') {
          setActiveTool('shape');
          return;
        }
        if (lower === 'h') {
          setActiveTool('hand');
          return;
        }
        if (lower === 'z') {
          setActiveTool('zoom');
          return;
        }
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedImageId) {
          e.preventDefault();
          handleDeleteImage(selectedImageId);
          return;
        }
        if (selectedCustomTextId) {
          e.preventDefault();
          handleDeleteCustomText(selectedCustomTextId);
          return;
        }
        if (selectedCustomShapeId) {
          e.preventDefault();
          handleDeleteCustomShape(selectedCustomShapeId);
          return;
        }
        const elementBySection: Partial<Record<DesignerSectionKey, DeletableElementKey>> = {
          logo: 'logo',
          text: 'titleHeader',
          footer: 'footer',
          page: 'cardNumberBox',
          grid: 'bingoGrid',
          free_space: 'freeSpace',
          layers: 'topAccents',
        };
        const el = openSection ? elementBySection[openSection] : undefined;
        if (el) {
          e.preventDefault();
          handleDeleteElement(el);
        }
        return;
      }

      if (
        e.key === 'ArrowLeft' ||
        e.key === 'ArrowRight' ||
        e.key === 'ArrowUp' ||
        e.key === 'ArrowDown'
      ) {
        const step = e.shiftKey ? 2 : 0.5;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;

        if (selectedImageId) {
          const targetImg = designRef.current.customImages.find((i) => i.id === selectedImageId);
          if (targetImg?.locked) return;
          e.preventDefault();
          setDesign((prev) => ({
            ...prev,
            customImages: prev.customImages.map((img) =>
              img.id === selectedImageId
                ? {
                    ...img,
                    x: Number(Math.min(96, Math.max(4, img.x + dx)).toFixed(2)),
                    y: Number(Math.min(96, Math.max(4, img.y + dy)).toFixed(2)),
                  }
                : img
            ),
          }));
          return;
        }

        if (selectedCustomTextId) {
          const targetTxt = designRef.current.customTexts.find((t) => t.id === selectedCustomTextId);
          if (targetTxt?.locked) return;
          e.preventDefault();
          setDesign((prev) => ({
            ...prev,
            customTexts: prev.customTexts.map((t) =>
              t.id === selectedCustomTextId
                ? {
                    ...t,
                    x: Number(Math.min(96, Math.max(4, t.x + dx)).toFixed(2)),
                    y: Number(Math.min(97, Math.max(3, t.y + dy)).toFixed(2)),
                  }
                : t
            ),
          }));
          return;
        }

        if (selectedCustomShapeId) {
          const targetShp = designRef.current.customShapes.find(
            (s) => s.id === selectedCustomShapeId
          );
          if (targetShp?.locked) return;
          e.preventDefault();
          setDesign((prev) => ({
            ...prev,
            customShapes: prev.customShapes.map((s) =>
              s.id === selectedCustomShapeId
                ? {
                    ...s,
                    x: Number(Math.min(96, Math.max(4, s.x + dx)).toFixed(2)),
                    y: Number(Math.min(97, Math.max(3, s.y + dy)).toFixed(2)),
                  }
                : s
            ),
          }));
          return;
        }

        const layoutKey = openSection ? layoutKeyBySection[openSection] : undefined;
        if (layoutKey && !designRef.current.layout[layoutKey]?.locked) {
          e.preventDefault();
          setDesign((prev) => ({
            ...prev,
            layout: {
              ...prev.layout,
              [layoutKey]: {
                ...prev.layout[layoutKey],
                x: Number(Math.min(96, Math.max(4, prev.layout[layoutKey].x + dx)).toFixed(2)),
                y: Number(Math.min(97, Math.max(3, prev.layout[layoutKey].y + dy)).toFixed(2)),
              },
            },
          }));
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    open,
    studioView,
    selectedImageId,
    selectedCustomTextId,
    selectedCustomShapeId,
    openSection,
    handleUndo,
    handleRedo,
    handleDuplicateSelected,
    handleDeleteElement,
    handleDeleteImage,
    handleDeleteCustomText,
    handleDeleteCustomShape,
  ]);

  const selectedImage = useMemo(
    () => design.customImages.find((img) => img.id === selectedImageId) ?? null,
    [design.customImages, selectedImageId]
  );

  const selectedCustomText = useMemo(
    () => design.customTexts.find((t) => t.id === selectedCustomTextId) ?? null,
    [design.customTexts, selectedCustomTextId]
  );

  const selectedCustomShape = useMemo(
    () => design.customShapes.find((s) => s.id === selectedCustomShapeId) ?? null,
    [design.customShapes, selectedCustomShapeId]
  );

  const activeDeletableElement: {
    key: DeletableElementKey;
    layoutKey?: CardElementKey;
    label: string;
  } | null = useMemo(() => {
    if (selectedImageId || selectedCustomTextId || selectedCustomShapeId) return null;
    if (openSection === 'logo' && design.layers.logo)
      return { key: 'logo', layoutKey: 'logo', label: 'Logo Badge' };
    if (openSection === 'text' && design.layers.titleHeader)
      return { key: 'titleHeader', layoutKey: 'titleHeader', label: 'Title & Subtitle' };
    if (openSection === 'footer' && design.layers.footer)
      return { key: 'footer', layoutKey: 'footer', label: 'Footer Text' };
    if (openSection === 'page' && design.layers.cardNumberBox)
      return { key: 'cardNumberBox', layoutKey: 'cardNumberBox', label: 'Card Number Box' };
    if (openSection === 'grid' && design.layers.bingoGrid)
      return { key: 'bingoGrid', layoutKey: 'bingoGrid', label: 'BINGO 5×5 Grid' };
    if (openSection === 'free_space' && design.freeSpaceEnabled)
      return { key: 'freeSpace', label: 'Free Space Icon' };
    if (openSection === 'layers' && design.layers.topAccents)
      return { key: 'topAccents', layoutKey: 'topAccents', label: 'Decorative Dots' };
    return null;
  }, [
    selectedImageId,
    selectedCustomTextId,
    selectedCustomShapeId,
    openSection,
    design.layers,
    design.freeSpaceEnabled,
  ]);

  if (!open) return null;

  const openTemplateInEditor = (templateId: CardTemplateId) => {
    const next = createDesignFromTemplate(templateId);
    setDesign(next);
    setUndoStack([]);
    setRedoStack([]);
    setSelectedImageId(null);
    setSelectedCustomTextId(null);
    setSelectedCustomShapeId(null);
    setSampleGrid(generateRandomCardGrid(1 * 7919 + 42));
    setStudioView('editor');
    setOpenSection('text');
  };

  const openSavedInEditor = (saved: CardDesignConfig) => {
    setDesign(normalizeDesignConfig(JSON.parse(JSON.stringify(saved))));
    setUndoStack([]);
    setRedoStack([]);
    setSelectedImageId(null);
    setSelectedCustomTextId(null);
    setSelectedCustomShapeId(null);
    setStudioView('editor');
    setOpenSection('page');
  };

  const handleDeleteSaved = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    const updated = deleteDesignFromStorage(id);
    setRecentDesigns(updated);
  };

  const handleSaveCurrentDesign = () => {
    const updated = saveDesignToStorage(design);
    setRecentDesigns(updated);
    setSaveFeedback('Design saved');
    window.setTimeout(() => setSaveFeedback(null), 2200);
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : null;
      if (result) {
        commitDesign((prev) => ({
          ...prev,
          logoDataUrl: result,
          layers: { ...prev.layers, logo: true },
        }));
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleBackgroundUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : null;
      if (result) {
        commitDesign((prev) => ({
          ...prev,
          backgroundImageUrl: result,
        }));
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleOverlayImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const cleanName = file.name.replace(/\.[^/.]+$/, '').slice(0, 24) || 'Image';
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : null;
      if (!result) return;
      const addImageWithAspect = (aspectRatio: number) => {
        const id = `img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const nextImg: CustomCardImage = {
          id,
          name: cleanName,
          dataUrl: result,
          x: 50,
          y: 26,
          width: 84,
          aspectRatio,
          opacity: 1,
          rounded: false,
        };
        commitDesign((prev) => ({
          ...prev,
          customImages: [...prev.customImages, nextImg],
        }));
        setSelectedCustomTextId(null);
        setSelectedCustomShapeId(null);
        setSelectedImageId(id);
        setActiveTool('move');
        setOpenSection('logo');
      };
      const probe = new Image();
      probe.onload = () => {
        const ar =
          probe.naturalWidth > 0 && probe.naturalHeight > 0
            ? probe.naturalWidth / probe.naturalHeight
            : 1;
        addImageWithAspect(ar);
      };
      probe.onerror = () => addImageWithAspect(1);
      probe.src = result;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleGeneratePdf = async () => {
    if (generatingPdf) return;
    const safeCount = Math.min(Math.max(1, Math.floor(exportSettings.count)), 30000);
    setGeneratingPdf(true);
    setProgressText(`Preparing ${safeCount.toLocaleString()} cards...`);

    try {
      const updatedRecent = saveDesignToStorage(design);
      setRecentDesigns(updatedRecent);

      if (alsoSyncToChecker && onRegisterBatchToChecker) {
        setProgressText(`Saving ${safeCount.toLocaleString()} cards to live checker...`);
        await onRegisterBatchToChecker(safeCount, (done, total) => {
          setProgressText(
            `Syncing to checker: ${done.toLocaleString()} / ${total.toLocaleString()}`
          );
        });
      }

      await generateStyledBingoPdf(
        design,
        { ...exportSettings, count: safeCount },
        (done, total) => {
          setProgressText(
            `Rendering PDF: ${done.toLocaleString()} / ${total.toLocaleString()} cards`
          );
        }
      );

      setProgressText(`Downloaded PDF (${safeCount.toLocaleString()} cards)!`);
      window.setTimeout(() => {
        setProgressText(null);
      }, 3500);
    } catch (err: unknown) {
      setProgressText(err instanceof Error ? err.message : 'PDF generation failed.');
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handleViewportPanStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activeTool !== 'hand' || !canvasScrollRef.current) return;
    e.preventDefault();
    const container = canvasScrollRef.current;
    const startX = e.clientX;
    const startY = e.clientY;
    const initialScrollLeft = container.scrollLeft;
    const initialScrollTop = container.scrollTop;

    const handleMove = (mv: PointerEvent) => {
      container.scrollLeft = initialScrollLeft - (mv.clientX - startX);
      container.scrollTop = initialScrollTop - (mv.clientY - startY);
    };
    const handleUp = () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  const handleZoomStep = (delta: number) => {
    const idx = ZOOM_LEVELS.indexOf(zoom);
    if (idx >= 0) {
      const nextIdx = Math.min(ZOOM_LEVELS.length - 1, Math.max(0, idx + delta));
      setZoom(ZOOM_LEVELS[nextIdx]);
    } else {
      setZoom((prev) => Math.min(200, Math.max(50, prev + delta * 15)));
    }
  };

  const toggleAccordion = (section: DesignerSectionKey) => {
    setOpenSection((prev) => (prev === section ? null : section));
  };

  const visibleLayerCount =
    Object.values(design.layers).filter(Boolean).length +
    design.customImages.length +
    design.customTexts.length +
    design.customShapes.length;

  const moveCustomArrayItem = <T extends { id: string }>(
    key: 'customTexts' | 'customShapes' | 'customImages',
    id: string,
    dir: -1 | 1
  ) => {
    commitDesign((prev) => {
      const list = [...(prev[key] as unknown as T[])];
      const idx = list.findIndex((item) => item.id === id);
      if (idx < 0) return prev;
      const targetIdx = idx + dir;
      if (targetIdx < 0 || targetIdx >= list.length) return prev;
      const [item] = list.splice(idx, 1);
      list.splice(targetIdx, 0, item);
      return { ...prev, [key]: list };
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#1F1F21] text-[#E5E7EB]"
      role="dialog"
      aria-modal="true"
      aria-label="Bingo Card Designer Studio"
    >
      {studioView === 'home' ? (
        /* STUDIO HOME VIEW (Templates & Recent) */
        <div className="flex h-full flex-1 overflow-hidden">
          <aside className="flex w-56 shrink-0 flex-col justify-between border-r border-[#333336] bg-[#18181A] p-4">
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => openTemplateInEditor('fiesta_strip')}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-[#2563EB] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#1D4ED8] cursor-pointer"
              >
                <FilePlus className="h-4 w-4" />
                New card design
              </button>

              <nav className="space-y-1">
                <button
                  type="button"
                  onClick={() => setStudioView('home')}
                  className="flex w-full items-center gap-2.5 rounded-lg bg-[#2A2A2E] px-3 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  <Home className="h-4 w-4" />
                  Home
                </button>
                <button
                  type="button"
                  onClick={() => openTemplateInEditor(design.templateId)}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-[#9CA3AF] hover:bg-[#242428] hover:text-white cursor-pointer"
                >
                  <LayoutGrid className="h-4 w-4" />
                  Open Designer
                </button>
              </nav>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#3F3F46] bg-[#242428] px-3 py-2 text-xs font-semibold text-[#D1D5DB] hover:bg-[#323236] hover:text-white cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
              Back to Admin
            </button>
          </aside>

          <div className="flex-1 overflow-y-auto bg-[#202023] p-6 sm:p-8">
            <div className="mx-auto max-w-[1120px] space-y-8">
              <div className="flex flex-col justify-between gap-6 rounded-xl border border-[#333336] bg-[#27272A] p-6 md:flex-row md:items-center">
                <div className="max-w-lg">
                  <h2 className="font-display text-2xl font-bold tracking-tight text-white">
                    Bingo Card Designer &amp; PDF Studio
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-[#A1A1AA]">
                    Full layer-based editor with drag-and-drop placement, shapes, custom text, uploaded stickers, undo/redo, and 30,000-card checker-readable PDF export.
                  </p>
                  <div className="mt-5 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => openTemplateInEditor('blue_floral')}
                      className="rounded-full border border-white/60 bg-transparent px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-white hover:text-[#18181B] cursor-pointer"
                    >
                      Start designing
                    </button>
                    <button
                      type="button"
                      onClick={() => openTemplateInEditor('fiesta_strip')}
                      className="text-xs font-semibold text-[#D4D4D8] hover:text-white hover:underline underline-offset-4 cursor-pointer"
                    >
                      Open Fiesta strip
                    </button>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-3 self-center">
                  <BingoCardPreview
                    design={createDesignFromTemplate('fiesta_strip')}
                    grid={sampleGrid}
                    serialText="00000001"
                    compact
                  />
                  <BingoCardPreview
                    design={createDesignFromTemplate('blue_floral')}
                    grid={generateRandomCardGrid(2 * 7919 + 42)}
                    serialText="00000002"
                    compact
                  />
                </div>
              </div>

              <section>
                <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <h3 className="font-display text-base font-bold text-white">Recent</h3>
                  <div className="relative w-full sm:w-64">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#71717A]" />
                    <input
                      type="text"
                      value={recentFilter}
                      onChange={(e) => setRecentFilter(e.target.value)}
                      placeholder="Filter Recent Designs"
                      className="w-full rounded-md border border-[#3F3F46] bg-[#18181B] py-1.5 pr-3 pl-8 text-xs text-white placeholder:text-[#71717A] focus:border-[#60A5FA] focus:outline-none"
                    />
                  </div>
                </div>

                {filteredRecent.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-[#3F3F46] bg-[#18181B] px-4 py-8 text-center text-xs text-[#9CA3AF]">
                    No saved card designs match your filter. Select a template below to start designing.
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-4">
                    {filteredRecent.map((item) => (
                      <div
                        key={item.id}
                        onClick={() => openSavedInEditor(item)}
                        className="group relative flex w-[170px] flex-col rounded-lg border border-[#333336] bg-[#27272A] p-3 transition-colors hover:border-[#60A5FA] cursor-pointer"
                      >
                        <div className="flex justify-center overflow-hidden rounded bg-[#18181B] py-2">
                          <BingoCardPreview
                            design={item}
                            grid={sampleGrid}
                            serialText="00000001"
                            compact
                          />
                        </div>
                        <div className="mt-2.5 flex items-center justify-between gap-1">
                          <span className="truncate text-xs font-semibold text-white">
                            {item.name}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => handleDeleteSaved(e, item.id)}
                            aria-label={`Remove ${item.name}`}
                            className="rounded p-0.5 text-[#71717A] hover:bg-[#3F3F46] hover:text-white cursor-pointer"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                        <span className="mt-0.5 text-[11px] text-[#9CA3AF]">
                          {TEMPLATE_PRESETS[item.templateId].name}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section>
                <h3 className="mb-4 font-display text-base font-bold text-white">Templates</h3>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {(Object.keys(TEMPLATE_PRESETS) as CardTemplateId[]).map((tplId) => {
                    const preset = TEMPLATE_PRESETS[tplId];
                    const tplDesign = createDesignFromTemplate(tplId);
                    return (
                      <button
                        key={tplId}
                        type="button"
                        onClick={() => openTemplateInEditor(tplId)}
                        className="flex flex-col items-center rounded-xl border border-[#333336] bg-[#27272A] p-4 text-left transition-colors hover:border-[#60A5FA] hover:bg-[#2E2E32] cursor-pointer"
                      >
                        <div className="mb-3 flex justify-center">
                          <BingoCardPreview
                            design={tplDesign}
                            grid={sampleGrid}
                            serialText="00000001"
                            compact
                          />
                        </div>
                        <div className="w-full">
                          <p className="text-xs font-bold text-white">{preset.name}</p>
                          <p className="mt-1 line-clamp-2 text-[11px] text-[#A1A1AA]">
                            {preset.description}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            </div>
          </div>
        </div>
      ) : (
        /* INTERACTIVE PHOTOSHOP-STYLE CARD DESIGNER EDITOR */
        <div className="flex h-full flex-col overflow-hidden">
          {/* Top Studio Header Bar */}
          <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[#333336] bg-[#18181A] px-3 py-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setStudioView('home')}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#3F3F46] bg-[#27272A] px-2.5 py-1.5 text-xs font-semibold text-[#E5E7EB] hover:bg-[#323236] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Home className="h-3.5 w-3.5" />
                Templates
              </button>
              <input
                type="text"
                value={design.name}
                onChange={(e) => setDesign((prev) => ({ ...prev, name: e.target.value }))}
                aria-label="Design name"
                className="w-40 sm:w-52 rounded-md border border-[#3F3F46] bg-[#27272A] px-2.5 py-1.5 text-xs font-semibold text-white focus:border-[#60A5FA] focus:outline-none"
              />

              <div className="flex items-center gap-1 border-l border-[#333336] pl-2">
                <button
                  type="button"
                  title="Undo (Ctrl+Z)"
                  aria-label="Undo"
                  disabled={undoStack.length === 0}
                  onClick={handleUndo}
                  className="rounded border border-[#3F3F46] bg-[#27272A] p-1.5 text-[#E5E7EB] hover:bg-[#323236] disabled:opacity-35 cursor-pointer"
                >
                  <Undo2 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="Redo (Ctrl+Shift+Z)"
                  aria-label="Redo"
                  disabled={redoStack.length === 0}
                  onClick={handleRedo}
                  className="rounded border border-[#3F3F46] bg-[#27272A] p-1.5 text-[#E5E7EB] hover:bg-[#323236] disabled:opacity-35 cursor-pointer"
                >
                  <Redo2 className="h-3.5 w-3.5" />
                </button>
              </div>

              {saveFeedback && (
                <span className="text-xs font-medium text-[#4ADE80]">{saveFeedback}</span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSampleGrid(generateRandomCardGrid())}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#3F3F46] bg-[#27272A] px-2.5 py-1.5 text-xs font-semibold text-[#E5E7EB] hover:bg-[#323236] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Shuffle className="h-3.5 w-3.5" />
                Shuffle Numbers
              </button>

              <div className="flex items-center rounded-md border border-[#3F3F46] bg-[#27272A]">
                <button
                  type="button"
                  title="Zoom out"
                  aria-label="Zoom out"
                  onClick={() => handleZoomStep(-1)}
                  className="px-1.5 py-1 text-[#9CA3AF] hover:text-white cursor-pointer"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <select
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                  aria-label="Canvas zoom"
                  className="bg-transparent px-1 py-1 text-xs font-semibold text-[#E5E7EB] focus:outline-none cursor-pointer"
                >
                  {ZOOM_LEVELS.map((zl) => (
                    <option key={zl} value={zl} className="bg-[#27272A]">
                      {zl}%
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  title="Zoom in"
                  aria-label="Zoom in"
                  onClick={() => handleZoomStep(1)}
                  className="px-1.5 py-1 text-[#9CA3AF] hover:text-white cursor-pointer"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={handleSaveCurrentDesign}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#3F3F46] bg-[#27272A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#323236] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" />
                Save
              </button>

              <button
                type="button"
                disabled={generatingPdf}
                onClick={() => void handleGeneratePdf()}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#115E35] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0D4A2A] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                {generatingPdf
                  ? 'Exporting PDF...'
                  : `Export PDF (${exportSettings.count.toLocaleString()})`}
              </button>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close Designer"
                className="rounded-md p-1.5 text-[#9CA3AF] hover:bg-[#27272A] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </header>

          {/* Main Editor Workspace */}
          <div className="flex flex-1 overflow-hidden">
            {/* Left Vertical Photoshop Tool Rail */}
            <aside className="flex w-12 shrink-0 flex-col items-center justify-between border-r border-[#333336] bg-[#242426] py-2.5">
              <div className="flex flex-col items-center gap-1.5">
                {[
                  { id: 'move' as StudioCanvasTool, icon: MousePointer, label: 'Move / Select (V)' },
                  { id: 'text' as StudioCanvasTool, icon: Type, label: 'Text Tool — click card to add text (T)' },
                  { id: 'shape' as StudioCanvasTool, icon: Square, label: 'Shape Tool — click card to drop shape (U)' },
                  { id: 'hand' as StudioCanvasTool, icon: Hand, label: 'Hand / Pan Tool (H)' },
                  { id: 'zoom' as StudioCanvasTool, icon: ZoomIn, label: 'Zoom Tool — click to zoom in, Alt+click out (Z)' },
                ].map((tool) => {
                  const Icon = tool.icon;
                  const active = activeTool === tool.id;
                  return (
                    <button
                      key={tool.id}
                      type="button"
                      title={tool.label}
                      aria-label={tool.label}
                      onClick={() => {
                        setActiveTool(tool.id);
                        if (tool.id === 'text') setOpenSection('text');
                      }}
                      className={`flex h-9 w-9 items-center justify-center rounded-md transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#2563EB] text-white shadow'
                          : 'text-[#9CA3AF] hover:bg-[#303034] hover:text-white'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </button>
                  );
                })}

                <button
                  type="button"
                  title="Upload Image / Sticker onto Card"
                  aria-label="Upload Image onto Card"
                  onClick={() => overlayImageInputRef.current?.click()}
                  className="flex h-9 w-9 items-center justify-center rounded-md text-[#9CA3AF] hover:bg-[#303034] hover:text-white cursor-pointer"
                >
                  <ImagePlus className="h-4 w-4" />
                </button>

                <div className="my-1 h-px w-6 bg-[#3F3F46]" />

                {[
                  { id: 'colors' as DesignerSectionKey, icon: Palette, label: 'Color & Swatches' },
                  { id: 'free_space' as DesignerSectionKey, icon: Star, label: 'Free Space' },
                  { id: 'layers' as DesignerSectionKey, icon: Layers, label: 'Layers Panel' },
                ].map((panel) => {
                  const Icon = panel.icon;
                  const active = openSection === panel.id;
                  return (
                    <button
                      key={panel.id}
                      type="button"
                      title={panel.label}
                      aria-label={panel.label}
                      onClick={() => setOpenSection(panel.id)}
                      className={`flex h-9 w-9 items-center justify-center rounded-md transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#3F3F46] text-white'
                          : 'text-[#9CA3AF] hover:bg-[#303034] hover:text-white'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </button>
                  );
                })}

                <div className="my-1 h-px w-6 bg-[#3F3F46]" />

                <button
                  type="button"
                  title="Toggle Rulers"
                  aria-label="Toggle Rulers"
                  onClick={() => setShowRulers((v) => !v)}
                  className={`flex h-9 w-9 items-center justify-center rounded-md transition-colors cursor-pointer ${
                    showRulers
                      ? 'bg-[#3F3F46] text-white'
                      : 'text-[#9CA3AF] hover:bg-[#303034] hover:text-white'
                  }`}
                >
                  <Ruler className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  title="Toggle Alignment Grid & Snap"
                  aria-label="Toggle Alignment Grid and Snap"
                  onClick={() => {
                    setShowAlignGrid((v) => !v);
                    setSnapToGrid((v) => !v);
                  }}
                  className={`flex h-9 w-9 items-center justify-center rounded-md transition-colors cursor-pointer ${
                    showAlignGrid
                      ? 'bg-[#3F3F46] text-white'
                      : 'text-[#9CA3AF] hover:bg-[#303034] hover:text-white'
                  }`}
                >
                  <Grid className="h-4 w-4" />
                </button>
              </div>

              {/* Photoshop-style Foreground / Background Swatch Indicator */}
              <div
                title="Active Title & Card Background Swatches (click to edit Colors)"
                onClick={() => setOpenSection('colors')}
                className="relative h-8 w-8 cursor-pointer"
              >
                <span
                  className="absolute right-0.5 bottom-0.5 h-4 w-4 rounded-xs border border-white/60 shadow"
                  style={{ backgroundColor: design.colors.cardBg }}
                />
                <span
                  className="absolute top-0.5 left-0.5 h-4 w-4 rounded-xs border border-white shadow"
                  style={{ backgroundColor: design.colors.titleColor }}
                />
              </div>
            </aside>

            {/* Center Canvas Viewport */}
            <div className="relative flex flex-1 flex-col overflow-hidden bg-[#333336]">
              {/* Photoshop Options Bar (Context-Sensitive Top Bar) */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#3F3F46] bg-[#2D2D30] px-3 py-1.5 text-[11px] text-[#D4D4D8]">
                <input
                  ref={overlayImageInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleOverlayImageUpload}
                  className="hidden"
                />

                {selectedCustomText ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-white">Text Layer</span>
                    <input
                      type="text"
                      value={selectedCustomText.text}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDesign((prev) => ({
                          ...prev,
                          customTexts: prev.customTexts.map((t) =>
                            t.id === selectedCustomText.id ? { ...t, text: val } : t
                          ),
                        }));
                      }}
                      className="w-28 rounded border border-[#3F3F46] bg-[#18181B] px-1.5 py-0.5 text-[11px] text-white"
                    />
                    <label className="flex items-center gap-1">
                      <span className="text-[#A1A1AA]">X</span>
                      <input
                        type="number"
                        min={4}
                        max={96}
                        value={Math.round(selectedCustomText.x)}
                        onChange={(e) => {
                          const nx = Math.min(96, Math.max(4, Number(e.target.value) || 50));
                          commitDesign((prev) => ({
                            ...prev,
                            customTexts: prev.customTexts.map((t) =>
                              t.id === selectedCustomText.id ? { ...t, x: nx } : t
                            ),
                          }));
                        }}
                        className="w-11 rounded border border-[#3F3F46] bg-[#18181B] px-1 py-0.5 text-center font-mono text-[11px] text-white"
                      />
                    </label>
                    <label className="flex items-center gap-1">
                      <span className="text-[#A1A1AA]">Y</span>
                      <input
                        type="number"
                        min={3}
                        max={97}
                        value={Math.round(selectedCustomText.y)}
                        onChange={(e) => {
                          const ny = Math.min(97, Math.max(3, Number(e.target.value) || 50));
                          commitDesign((prev) => ({
                            ...prev,
                            customTexts: prev.customTexts.map((t) =>
                              t.id === selectedCustomText.id ? { ...t, y: ny } : t
                            ),
                          }));
                        }}
                        className="w-11 rounded border border-[#3F3F46] bg-[#18181B] px-1 py-0.5 text-center font-mono text-[11px] text-white"
                      />
                    </label>
                    <label className="flex items-center gap-1">
                      <span className="text-[#A1A1AA]">Size</span>
                      <input
                        type="number"
                        min={8}
                        max={42}
                        value={selectedCustomText.fontSize}
                        onChange={(e) => {
                          const fs = Math.min(42, Math.max(8, Number(e.target.value) || 12));
                          commitDesign((prev) => ({
                            ...prev,
                            customTexts: prev.customTexts.map((t) =>
                              t.id === selectedCustomText.id ? { ...t, fontSize: fs } : t
                            ),
                          }));
                        }}
                        className="w-11 rounded border border-[#3F3F46] bg-[#18181B] px-1 py-0.5 text-center font-mono text-[11px] text-white"
                      />
                    </label>
                    <input
                      type="color"
                      value={selectedCustomText.color}
                      onChange={(e) => {
                        const col = e.target.value;
                        setDesign((prev) => ({
                          ...prev,
                          customTexts: prev.customTexts.map((t) =>
                            t.id === selectedCustomText.id ? { ...t, color: col } : t
                          ),
                        }));
                      }}
                      title="Text Color"
                      className="h-5 w-6 cursor-pointer rounded border-0 bg-transparent p-0"
                    />
                    <button
                      type="button"
                      title="Bold"
                      onClick={() =>
                        commitDesign((prev) => ({
                          ...prev,
                          customTexts: prev.customTexts.map((t) =>
                            t.id === selectedCustomText.id ? { ...t, bold: !t.bold } : t
                          ),
                        }))
                      }
                      className={`rounded border p-1 cursor-pointer ${
                        selectedCustomText.bold
                          ? 'border-[#60A5FA] bg-[#1E3A8A]/50 text-white'
                          : 'border-[#3F3F46] bg-[#242426] text-[#D4D4D8]'
                      }`}
                    >
                      <Bold className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      title="Italic"
                      onClick={() =>
                        commitDesign((prev) => ({
                          ...prev,
                          customTexts: prev.customTexts.map((t) =>
                            t.id === selectedCustomText.id ? { ...t, italic: !t.italic } : t
                          ),
                        }))
                      }
                      className={`rounded border p-1 cursor-pointer ${
                        selectedCustomText.italic
                          ? 'border-[#60A5FA] bg-[#1E3A8A]/50 text-white'
                          : 'border-[#3F3F46] bg-[#242426] text-[#D4D4D8]'
                      }`}
                    >
                      <Italic className="h-3 w-3" />
                    </button>
                    <div className="flex overflow-hidden rounded border border-[#3F3F46]">
                      {(
                        [
                          ['left', AlignLeft],
                          ['center', AlignCenter],
                          ['right', AlignRight],
                        ] as const
                      ).map(([al, Icon]) => (
                        <button
                          key={al}
                          type="button"
                          title={`Align ${al}`}
                          onClick={() =>
                            commitDesign((prev) => ({
                              ...prev,
                              customTexts: prev.customTexts.map((t) =>
                                t.id === selectedCustomText.id ? { ...t, align: al } : t
                              ),
                            }))
                          }
                          className={`p-1 cursor-pointer ${
                            selectedCustomText.align === al
                              ? 'bg-[#2563EB] text-white'
                              : 'bg-[#242426] text-[#A1A1AA] hover:text-white'
                          }`}
                        >
                          <Icon className="h-3 w-3" />
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      title="Duplicate layer (Ctrl+D)"
                      onClick={handleDuplicateSelected}
                      className="rounded border border-[#3F3F46] bg-[#242426] p-1 text-[#D4D4D8] hover:text-white cursor-pointer"
                    >
                      <Copy className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      title={selectedCustomText.locked ? 'Unlock layer' : 'Lock layer'}
                      onClick={() =>
                        commitDesign((prev) => ({
                          ...prev,
                          customTexts: prev.customTexts.map((t) =>
                            t.id === selectedCustomText.id ? { ...t, locked: !t.locked } : t
                          ),
                        }))
                      }
                      className={`rounded border p-1 cursor-pointer ${
                        selectedCustomText.locked
                          ? 'border-[#F59E0B] bg-[#78350F]/40 text-[#FCD34D]'
                          : 'border-[#3F3F46] bg-[#242426] text-[#D4D4D8]'
                      }`}
                    >
                      {selectedCustomText.locked ? (
                        <Lock className="h-3 w-3" />
                      ) : (
                        <Unlock className="h-3 w-3" />
                      )}
                    </button>
                    {!selectedCustomText.locked && (
                      <button
                        type="button"
                        onClick={() => handleDeleteCustomText(selectedCustomText.id)}
                        className="inline-flex items-center gap-1 rounded border border-[#DC2626]/60 bg-[#7F1D1D]/40 px-2 py-0.5 text-[11px] font-semibold text-[#FCA5A5] hover:bg-[#991B1B] hover:text-white cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                        Delete
                      </button>
                    )}
                  </div>
                ) : selectedCustomShape ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-white">{selectedCustomShape.name}</span>
                    <label className="flex items-center gap-1">
                      <span className="text-[#A1A1AA]">X</span>
                      <input
                        type="number"
                        min={4}
                        max={96}
                        value={Math.round(selectedCustomShape.x)}
                        onChange={(e) => {
                          const nx = Math.min(96, Math.max(4, Number(e.target.value) || 50));
                          commitDesign((prev) => ({
                            ...prev,
                            customShapes: prev.customShapes.map((s) =>
                              s.id === selectedCustomShape.id ? { ...s, x: nx } : s
                            ),
                          }));
                        }}
                        className="w-11 rounded border border-[#3F3F46] bg-[#18181B] px-1 py-0.5 text-center font-mono text-[11px] text-white"
                      />
                    </label>
                    <label className="flex items-center gap-1">
                      <span className="text-[#A1A1AA]">Y</span>
                      <input
                        type="number"
                        min={3}
                        max={97}
                        value={Math.round(selectedCustomShape.y)}
                        onChange={(e) => {
                          const ny = Math.min(97, Math.max(3, Number(e.target.value) || 50));
                          commitDesign((prev) => ({
                            ...prev,
                            customShapes: prev.customShapes.map((s) =>
                              s.id === selectedCustomShape.id ? { ...s, y: ny } : s
                            ),
                          }));
                        }}
                        className="w-11 rounded border border-[#3F3F46] bg-[#18181B] px-1 py-0.5 text-center font-mono text-[11px] text-white"
                      />
                    </label>
                    {selectedCustomShape.kind !== 'line' && (
                      <label className="flex items-center gap-1">
                        <span className="text-[#A1A1AA]">Fill</span>
                        <input
                          type="checkbox"
                          checked={selectedCustomShape.fillEnabled}
                          onChange={(e) =>
                            commitDesign((prev) => ({
                              ...prev,
                              customShapes: prev.customShapes.map((s) =>
                                s.id === selectedCustomShape.id
                                  ? { ...s, fillEnabled: e.target.checked }
                                  : s
                              ),
                            }))
                          }
                          className="accent-[#2563EB]"
                        />
                        <input
                          type="color"
                          value={selectedCustomShape.fillColor}
                          onChange={(e) => {
                            const col = e.target.value;
                            setDesign((prev) => ({
                              ...prev,
                              customShapes: prev.customShapes.map((s) =>
                                s.id === selectedCustomShape.id ? { ...s, fillColor: col } : s
                              ),
                            }));
                          }}
                          className="h-5 w-5 cursor-pointer rounded border-0 bg-transparent p-0"
                        />
                      </label>
                    )}
                    <label className="flex items-center gap-1">
                      <span className="text-[#A1A1AA]">Stroke</span>
                      <input
                        type="color"
                        value={selectedCustomShape.strokeColor}
                        onChange={(e) => {
                          const col = e.target.value;
                          setDesign((prev) => ({
                            ...prev,
                            customShapes: prev.customShapes.map((s) =>
                              s.id === selectedCustomShape.id ? { ...s, strokeColor: col } : s
                            ),
                          }));
                        }}
                        className="h-5 w-5 cursor-pointer rounded border-0 bg-transparent p-0"
                      />
                      <input
                        type="number"
                        min={0}
                        max={8}
                        value={selectedCustomShape.strokeWidth}
                        onChange={(e) => {
                          const sw = Math.min(8, Math.max(0, Number(e.target.value) || 0));
                          commitDesign((prev) => ({
                            ...prev,
                            customShapes: prev.customShapes.map((s) =>
                              s.id === selectedCustomShape.id ? { ...s, strokeWidth: sw } : s
                            ),
                          }));
                        }}
                        className="w-10 rounded border border-[#3F3F46] bg-[#18181B] px-1 py-0.5 text-center font-mono text-[11px] text-white"
                      />
                    </label>
                    <label className="flex items-center gap-1">
                      <span className="text-[#A1A1AA]">Opacity</span>
                      <input
                        type="range"
                        min={0.05}
                        max={1}
                        step={0.05}
                        value={selectedCustomShape.opacity}
                        onChange={(e) => {
                          const op = Number(e.target.value);
                          setDesign((prev) => ({
                            ...prev,
                            customShapes: prev.customShapes.map((s) =>
                              s.id === selectedCustomShape.id ? { ...s, opacity: op } : s
                            ),
                          }));
                        }}
                        className="w-14 accent-[#2563EB]"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        commitDesign((prev) => ({
                          ...prev,
                          customShapes: prev.customShapes.map((s) =>
                            s.id === selectedCustomShape.id
                              ? { ...s, zLayer: s.zLayer === 'back' ? 'front' : 'back' }
                              : s
                          ),
                        }))
                      }
                      className="rounded border border-[#3F3F46] bg-[#242426] px-2 py-0.5 text-[11px] font-medium text-[#D4D4D8] hover:text-white cursor-pointer"
                    >
                      {selectedCustomShape.zLayer === 'back' ? 'Behind Grid' : 'In Front'}
                    </button>
                    <button
                      type="button"
                      title="Duplicate shape (Ctrl+D)"
                      onClick={handleDuplicateSelected}
                      className="rounded border border-[#3F3F46] bg-[#242426] p-1 text-[#D4D4D8] hover:text-white cursor-pointer"
                    >
                      <Copy className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      title={selectedCustomShape.locked ? 'Unlock' : 'Lock'}
                      onClick={() =>
                        commitDesign((prev) => ({
                          ...prev,
                          customShapes: prev.customShapes.map((s) =>
                            s.id === selectedCustomShape.id ? { ...s, locked: !s.locked } : s
                          ),
                        }))
                      }
                      className={`rounded border p-1 cursor-pointer ${
                        selectedCustomShape.locked
                          ? 'border-[#F59E0B] bg-[#78350F]/40 text-[#FCD34D]'
                          : 'border-[#3F3F46] bg-[#242426] text-[#D4D4D8]'
                      }`}
                    >
                      {selectedCustomShape.locked ? (
                        <Lock className="h-3 w-3" />
                      ) : (
                        <Unlock className="h-3 w-3" />
                      )}
                    </button>
                    {!selectedCustomShape.locked && (
                      <button
                        type="button"
                        onClick={() => handleDeleteCustomShape(selectedCustomShape.id)}
                        className="inline-flex items-center gap-1 rounded border border-[#DC2626]/60 bg-[#7F1D1D]/40 px-2 py-0.5 text-[11px] font-semibold text-[#FCA5A5] hover:bg-[#991B1B] hover:text-white cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                        Delete
                      </button>
                    )}
                  </div>
                ) : selectedImage ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-white">{selectedImage.name}</span>
                    <label className="flex items-center gap-1">
                      <span className="text-[#A1A1AA]">X</span>
                      <input
                        type="number"
                        min={4}
                        max={96}
                        value={Math.round(selectedImage.x)}
                        onChange={(e) => {
                          const nx = Math.min(96, Math.max(4, Number(e.target.value) || 50));
                          commitDesign((prev) => ({
                            ...prev,
                            customImages: prev.customImages.map((img) =>
                              img.id === selectedImage.id ? { ...img, x: nx } : img
                            ),
                          }));
                        }}
                        className="w-11 rounded border border-[#3F3F46] bg-[#18181B] px-1 py-0.5 text-center font-mono text-[11px] text-white"
                      />
                    </label>
                    <label className="flex items-center gap-1">
                      <span className="text-[#A1A1AA]">Y</span>
                      <input
                        type="number"
                        min={4}
                        max={96}
                        value={Math.round(selectedImage.y)}
                        onChange={(e) => {
                          const ny = Math.min(96, Math.max(4, Number(e.target.value) || 50));
                          commitDesign((prev) => ({
                            ...prev,
                            customImages: prev.customImages.map((img) =>
                              img.id === selectedImage.id ? { ...img, y: ny } : img
                            ),
                          }));
                        }}
                        className="w-11 rounded border border-[#3F3F46] bg-[#18181B] px-1 py-0.5 text-center font-mono text-[11px] text-white"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        commitDesign((prev) => ({
                          ...prev,
                          customImages: prev.customImages.map((img) =>
                            img.id === selectedImage.id ? { ...img, x: 50 } : img
                          ),
                        }))
                      }
                      className="rounded border border-[#3F3F46] bg-[#242426] px-2 py-0.5 text-[11px] font-medium text-[#D4D4D8] hover:text-white cursor-pointer"
                    >
                      Center H
                    </button>
                    <label className="flex items-center gap-1">
                      <span className="text-[#A1A1AA]">Size</span>
                      <input
                        type="range"
                        min={20}
                        max={320}
                        step={2}
                        value={selectedImage.width}
                        onChange={(e) => {
                          const nextWidth = Number(e.target.value);
                          setDesign((prev) => ({
                            ...prev,
                            customImages: prev.customImages.map((img) =>
                              img.id === selectedImage.id ? { ...img, width: nextWidth } : img
                            ),
                          }));
                        }}
                        className="w-16 accent-[#2563EB]"
                      />
                    </label>
                    <label className="flex items-center gap-1">
                      <span className="text-[#A1A1AA]">Opacity</span>
                      <input
                        type="range"
                        min={0.1}
                        max={1}
                        step={0.05}
                        value={selectedImage.opacity}
                        onChange={(e) => {
                          const nextOpacity = Number(e.target.value);
                          setDesign((prev) => ({
                            ...prev,
                            customImages: prev.customImages.map((img) =>
                              img.id === selectedImage.id ? { ...img, opacity: nextOpacity } : img
                            ),
                          }));
                        }}
                        className="w-14 accent-[#2563EB]"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        commitDesign((prev) => ({
                          ...prev,
                          customImages: prev.customImages.map((img) =>
                            img.id === selectedImage.id ? { ...img, rounded: !img.rounded } : img
                          ),
                        }))
                      }
                      className={`rounded border px-2 py-0.5 text-[11px] font-medium cursor-pointer ${
                        selectedImage.rounded
                          ? 'border-[#60A5FA] bg-[#1E3A8A]/50 text-white'
                          : 'border-[#3F3F46] bg-[#242426] text-[#D4D4D8] hover:text-white'
                      }`}
                    >
                      Circle
                    </button>
                    <button
                      type="button"
                      title="Duplicate image (Ctrl+D)"
                      onClick={handleDuplicateSelected}
                      className="rounded border border-[#3F3F46] bg-[#242426] p-1 text-[#D4D4D8] hover:text-white cursor-pointer"
                    >
                      <Copy className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      title={selectedImage.locked ? 'Unlock' : 'Lock'}
                      onClick={() =>
                        commitDesign((prev) => ({
                          ...prev,
                          customImages: prev.customImages.map((img) =>
                            img.id === selectedImage.id ? { ...img, locked: !img.locked } : img
                          ),
                        }))
                      }
                      className={`rounded border p-1 cursor-pointer ${
                        selectedImage.locked
                          ? 'border-[#F59E0B] bg-[#78350F]/40 text-[#FCD34D]'
                          : 'border-[#3F3F46] bg-[#242426] text-[#D4D4D8]'
                      }`}
                    >
                      {selectedImage.locked ? (
                        <Lock className="h-3 w-3" />
                      ) : (
                        <Unlock className="h-3 w-3" />
                      )}
                    </button>
                    {!selectedImage.locked && (
                      <button
                        type="button"
                        onClick={() => handleDeleteImage(selectedImage.id)}
                        className="inline-flex items-center gap-1 rounded border border-[#DC2626]/60 bg-[#7F1D1D]/40 px-2 py-0.5 text-[11px] font-semibold text-[#FCA5A5] hover:bg-[#991B1B] hover:text-white cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                        Delete
                      </button>
                    )}
                  </div>
                ) : activeDeletableElement?.layoutKey ? (
                  (() => {
                    const lk = activeDeletableElement.layoutKey;
                    const t = design.layout[lk];
                    return (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-white">
                          {activeDeletableElement.label}
                        </span>
                        <label className="flex items-center gap-1">
                          <span className="text-[#A1A1AA]">X</span>
                          <input
                            type="number"
                            min={4}
                            max={96}
                            value={Math.round(t.x)}
                            onChange={(e) => {
                              const nx = Math.min(96, Math.max(4, Number(e.target.value) || 50));
                              commitDesign((prev) => ({
                                ...prev,
                                layout: {
                                  ...prev.layout,
                                  [lk]: { ...prev.layout[lk], x: nx },
                                },
                              }));
                            }}
                            className="w-11 rounded border border-[#3F3F46] bg-[#18181B] px-1 py-0.5 text-center font-mono text-[11px] text-white"
                          />
                        </label>
                        <label className="flex items-center gap-1">
                          <span className="text-[#A1A1AA]">Y</span>
                          <input
                            type="number"
                            min={3}
                            max={97}
                            value={Math.round(t.y)}
                            onChange={(e) => {
                              const ny = Math.min(97, Math.max(3, Number(e.target.value) || 50));
                              commitDesign((prev) => ({
                                ...prev,
                                layout: {
                                  ...prev.layout,
                                  [lk]: { ...prev.layout[lk], y: ny },
                                },
                              }));
                            }}
                            className="w-11 rounded border border-[#3F3F46] bg-[#18181B] px-1 py-0.5 text-center font-mono text-[11px] text-white"
                          />
                        </label>
                        <label className="flex items-center gap-1">
                          <span className="text-[#A1A1AA]">W</span>
                          <input
                            type="number"
                            min={8}
                            max={98}
                            value={Math.round(t.w)}
                            onChange={(e) => {
                              const nw = Math.min(98, Math.max(8, Number(e.target.value) || 50));
                              commitDesign((prev) => ({
                                ...prev,
                                layout: {
                                  ...prev.layout,
                                  [lk]: { ...prev.layout[lk], w: nw },
                                },
                              }));
                            }}
                            className="w-11 rounded border border-[#3F3F46] bg-[#18181B] px-1 py-0.5 text-center font-mono text-[11px] text-white"
                          />
                        </label>
                        {lk === 'bingoGrid' && (
                          <label className="flex items-center gap-1">
                            <span className="text-[#A1A1AA]">H</span>
                            <input
                              type="number"
                              min={28}
                              max={82}
                              value={Math.round(t.h ?? 55)}
                              onChange={(e) => {
                                const nh = Math.min(82, Math.max(28, Number(e.target.value) || 55));
                                commitDesign((prev) => ({
                                  ...prev,
                                  layout: {
                                    ...prev.layout,
                                    bingoGrid: { ...prev.layout.bingoGrid, h: nh },
                                  },
                                }));
                              }}
                              className="w-11 rounded border border-[#3F3F46] bg-[#18181B] px-1 py-0.5 text-center font-mono text-[11px] text-white"
                            />
                          </label>
                        )}
                        <label className="flex items-center gap-1">
                          <span className="text-[#A1A1AA]">Opacity</span>
                          <input
                            type="range"
                            min={0.15}
                            max={1}
                            step={0.05}
                            value={t.opacity ?? 1}
                            onChange={(e) => {
                              const op = Number(e.target.value);
                              setDesign((prev) => ({
                                ...prev,
                                layout: {
                                  ...prev.layout,
                                  [lk]: { ...prev.layout[lk], opacity: op },
                                },
                              }));
                            }}
                            className="w-14 accent-[#2563EB]"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            commitDesign((prev) => ({
                              ...prev,
                              layout: {
                                ...prev.layout,
                                [lk]: { ...prev.layout[lk], x: 50 },
                              },
                            }))
                          }
                          className="rounded border border-[#3F3F46] bg-[#242426] px-2 py-0.5 text-[11px] font-medium text-[#D4D4D8] hover:text-white cursor-pointer"
                        >
                          Center H
                        </button>
                        <button
                          type="button"
                          title={t.locked ? 'Unlock element' : 'Lock element'}
                          onClick={() =>
                            commitDesign((prev) => ({
                              ...prev,
                              layout: {
                                ...prev.layout,
                                [lk]: { ...prev.layout[lk], locked: !prev.layout[lk].locked },
                              },
                            }))
                          }
                          className={`rounded border p-1 cursor-pointer ${
                            t.locked
                              ? 'border-[#F59E0B] bg-[#78350F]/40 text-[#FCD34D]'
                              : 'border-[#3F3F46] bg-[#242426] text-[#D4D4D8]'
                          }`}
                        >
                          {t.locked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                        </button>
                        {!t.locked && (
                          <button
                            type="button"
                            onClick={() => handleDeleteElement(activeDeletableElement.key)}
                            className="inline-flex items-center gap-1 rounded border border-[#DC2626]/60 bg-[#7F1D1D]/40 px-2 py-0.5 text-[11px] font-semibold text-[#FCA5A5] hover:bg-[#991B1B] hover:text-white cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" />
                            Delete
                          </button>
                        )}
                      </div>
                    );
                  })()
                ) : activeTool === 'shape' ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-white">Shape Tool:</span>
                    {(['rect', 'circle', 'line'] as CustomShapeKind[]).map((sk) => (
                      <button
                        key={sk}
                        type="button"
                        onClick={() => setPendingShapeKind(sk)}
                        className={`rounded px-2 py-0.5 text-[11px] font-semibold capitalize cursor-pointer ${
                          pendingShapeKind === sk
                            ? 'bg-[#2563EB] text-white'
                            : 'bg-[#242426] text-[#D4D4D8]'
                        }`}
                      >
                        {sk}
                      </button>
                    ))}
                    <span className="text-[#A1A1AA]">Click anywhere on the card to drop shape.</span>
                  </div>
                ) : activeTool === 'text' ? (
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-white">Text Tool:</span>
                    <span className="text-[#A1A1AA]">
                      Click anywhere on the card to add a new text layer, or double-click existing text.
                    </span>
                  </div>
                ) : activeTool === 'hand' ? (
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-white">Hand Tool:</span>
                    <span className="text-[#A1A1AA]">Drag canvas to pan. Press V to return to Move Tool.</span>
                  </div>
                ) : activeTool === 'zoom' ? (
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-white">Zoom Tool:</span>
                    <span className="text-[#A1A1AA]">Click card to zoom in, Alt+click to zoom out.</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <span>
                      Drag any element to position, drag blue handles to resize, double-click text to edit.
                    </span>
                  </div>
                )}

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => addCustomTextAt(50, 29)}
                    className="inline-flex items-center gap-1 rounded border border-[#3F3F46] bg-[#242426] px-2 py-1 text-[11px] font-semibold text-white hover:bg-[#3A3A40] cursor-pointer"
                  >
                    <Type className="h-3 w-3 text-[#60A5FA]" />
                    + Text
                  </button>
                  <button
                    type="button"
                    onClick={() => addCustomShapeAt(pendingShapeKind, 50, 50)}
                    className="inline-flex items-center gap-1 rounded border border-[#3F3F46] bg-[#242426] px-2 py-1 text-[11px] font-semibold text-white hover:bg-[#3A3A40] cursor-pointer"
                  >
                    <Square className="h-3 w-3 text-[#60A5FA]" />
                    + Shape
                  </button>
                  <button
                    type="button"
                    onClick={() => overlayImageInputRef.current?.click()}
                    className="inline-flex items-center gap-1 rounded border border-[#3F3F46] bg-[#242426] px-2 py-1 text-[11px] font-semibold text-white hover:bg-[#3A3A40] cursor-pointer"
                  >
                    <Upload className="h-3 w-3 text-[#60A5FA]" />
                    Image
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      commitDesign((prev) => ({
                        ...prev,
                        layout: createDefaultLayout(prev.headerLayout),
                      }))
                    }
                    className="rounded border border-[#3F3F46] bg-[#242426] px-2 py-1 text-[11px] font-medium text-[#D4D4D8] hover:bg-[#3A3A40] hover:text-white cursor-pointer"
                  >
                    Reset Layout
                  </button>
                  {(openSection || selectedImageId || selectedCustomTextId || selectedCustomShapeId) && (
                    <button
                      type="button"
                      onClick={() => {
                        setOpenSection(null);
                        setSelectedImageId(null);
                        setSelectedCustomTextId(null);
                        setSelectedCustomShapeId(null);
                      }}
                      className="text-[11px] font-medium text-[#9CA3AF] hover:text-white cursor-pointer pl-1"
                    >
                      Deselect
                    </button>
                  )}
                </div>
              </div>

              {/* Top Pixel Ruler */}
              {showRulers && (
                <div className="flex h-5 shrink-0 items-end border-b border-[#454549] bg-[#28282B] pl-6 text-[9px] font-mono text-[#9CA3AF] select-none">
                  <div className="flex w-full justify-between px-8">
                    {['-200', '-100', '0', '100', '200', '300', '400', '500'].map((mark) => (
                      <span key={mark}>{mark}</span>
                    ))}
                  </div>
                </div>
              )}

              <div
                ref={canvasScrollRef}
                onPointerDown={handleViewportPanStart}
                className={`relative flex flex-1 overflow-auto ${activeTool === 'hand' ? 'cursor-grab active:cursor-grabbing' : ''}`}
              >
                {/* Left Pixel Ruler */}
                {showRulers && (
                  <div className="flex w-5 shrink-0 flex-col justify-between border-r border-[#454549] bg-[#28282B] py-8 text-[9px] font-mono text-[#9CA3AF] select-none">
                    {['0', '100', '200', '300', '400', '500'].map((mark) => (
                      <span key={mark} className="-rotate-90 text-center">
                        {mark}
                      </span>
                    ))}
                  </div>
                )}

                {/* Centered Card Artboard */}
                <div
                  className="relative flex flex-1 items-center justify-center p-8"
                  style={
                    showAlignGrid
                      ? {
                          backgroundImage:
                            'linear-gradient(to right, rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.06) 1px, transparent 1px)',
                          backgroundSize: '24px 24px',
                        }
                      : undefined
                  }
                >
                  <div
                    style={{
                      transform: `scale(${zoom / 100})`,
                      transformOrigin: 'center center',
                    }}
                    className="transition-transform duration-150"
                  >
                    <BingoCardPreview
                      design={design}
                      grid={sampleGrid}
                      serialText={String(exportSettings.startNumber).padStart(8, '0')}
                      activeTool={activeTool}
                      snapToGrid={snapToGrid}
                      selectedSection={openSection}
                      selectedImageId={selectedImageId}
                      selectedCustomTextId={selectedCustomTextId}
                      selectedCustomShapeId={selectedCustomShapeId}
                      onSelectSection={(sec) => {
                        setSelectedImageId(null);
                        setSelectedCustomTextId(null);
                        setSelectedCustomShapeId(null);
                        setOpenSection(sec);
                      }}
                      onSelectImage={(imgId) => {
                        setSelectedImageId(imgId);
                        if (imgId) setOpenSection('logo');
                      }}
                      onSelectCustomText={(txtId) => {
                        setSelectedCustomTextId(txtId);
                        if (txtId) setOpenSection('text');
                      }}
                      onSelectCustomShape={(shpId) => {
                        setSelectedCustomShapeId(shpId);
                        if (shpId) setOpenSection('layers');
                      }}
                      onDeleteElement={handleDeleteElement}
                      onDeleteImage={handleDeleteImage}
                      onDeleteCustomText={handleDeleteCustomText}
                      onDeleteCustomShape={handleDeleteCustomShape}
                      onInteractionStart={pushHistorySnapshot}
                      onCanvasToolClick={(xPct, yPct, altKey) => {
                        if (activeTool === 'text') {
                          addCustomTextAt(xPct, yPct);
                        } else if (activeTool === 'shape') {
                          addCustomShapeAt(pendingShapeKind, xPct, yPct);
                        } else if (activeTool === 'zoom') {
                          handleZoomStep(altKey ? -1 : 1);
                        }
                      }}
                      onChangeDesign={setDesign}
                    />
                  </div>
                </div>
              </div>

              {/* Bottom Studio Status Strip */}
              <div className="flex items-center justify-between border-t border-[#454549] bg-[#242426] px-4 py-1.5 text-[11px] font-mono text-[#A1A1AA] tabular-nums">
                <span>
                  {zoom}% · 336 × 576 px · {visibleLayerCount} layers · Tool: {activeTool}
                </span>
                <span>
                  {progressText ||
                    'Shortcuts: V Move · T Text · U Shape · H Hand · Z Zoom · Ctrl+Z Undo'}
                </span>
              </div>
            </div>

            {/* Right Accordion Inspector Panel */}
            <aside className="w-80 shrink-0 overflow-y-auto border-l border-[#333336] bg-[#262629] text-xs">
              {/* 1. Page & PDF Export (up to 10k) */}
              <div className="border-b border-[#333336]">
                <button
                  type="button"
                  onClick={() => toggleAccordion('page')}
                  className="flex w-full items-center justify-between px-4 py-3 text-left font-semibold text-white hover:bg-[#2F2F33] cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Download className="h-3.5 w-3.5 text-[#4ADE80]" />
                    Generate &amp; Export PDF (1–30k)
                  </span>
                  {openSection === 'page' ? (
                    <ChevronDown className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5" />
                  )}
                </button>
                {openSection === 'page' && (
                  <div className="space-y-3 bg-[#1E1E20] px-4 py-3.5">
                    <div>
                      <label
                        htmlFor="studio-export-count"
                        className="mb-1 block text-[11px] font-semibold text-[#D4D4D8]"
                      >
                        Total Cards to Generate (1 – 30,000)
                      </label>
                      <input
                        id="studio-export-count"
                        type="number"
                        min={1}
                        max={30000}
                        value={exportSettings.count}
                        onChange={(e) =>
                          setExportSettings((prev) => ({
                            ...prev,
                            count: Math.min(30000, Math.max(1, Number(e.target.value) || 1)),
                          }))
                        }
                        className="w-full rounded border border-[#3F3F46] bg-[#27272A] px-2.5 py-1.5 font-mono text-xs font-bold text-white focus:border-[#60A5FA] focus:outline-none"
                      />
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {[10, 100, 500, 1000, 5000, 10000, 20000, 30000].map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() =>
                              setExportSettings((prev) => ({ ...prev, count: n }))
                            }
                            className={`rounded px-2 py-1 font-mono text-[11px] font-semibold cursor-pointer ${
                              exportSettings.count === n
                                ? 'bg-[#115E35] text-white'
                                : 'bg-[#2E2E32] text-[#A1A1AA] hover:text-white'
                            }`}
                          >
                            {n.toLocaleString()}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label
                          htmlFor="studio-start-num"
                          className="mb-1 block text-[11px] font-semibold text-[#D4D4D8]"
                        >
                          Starting Card #
                        </label>
                        <input
                          id="studio-start-num"
                          type="number"
                          min={1}
                          value={exportSettings.startNumber}
                          onChange={(e) =>
                            setExportSettings((prev) => ({
                              ...prev,
                              startNumber: Math.max(1, Number(e.target.value) || 1),
                            }))
                          }
                          className="w-full rounded border border-[#3F3F46] bg-[#27272A] px-2.5 py-1.5 font-mono text-xs text-white focus:border-[#60A5FA] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="studio-paper-size"
                          className="mb-1 block text-[11px] font-semibold text-[#D4D4D8]"
                        >
                          Paper Size
                        </label>
                        <select
                          id="studio-paper-size"
                          value={exportSettings.paperSize}
                          onChange={(e) =>
                            setExportSettings((prev) => ({
                              ...prev,
                              paperSize: e.target.value as PaperSize,
                            }))
                          }
                          className="w-full rounded border border-[#3F3F46] bg-[#27272A] px-2 py-1.5 text-xs text-white focus:outline-none"
                        >
                          <option value="letter">US Letter</option>
                          <option value="a4">A4</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <span className="mb-1 block text-[11px] font-semibold text-[#D4D4D8]">
                        Cards per PDF Page
                      </span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {([1, 2, 4] as CardsPerPage[]).map((per) => (
                          <button
                            key={per}
                            type="button"
                            onClick={() =>
                              setExportSettings((prev) => ({ ...prev, cardsPerPage: per }))
                            }
                            className={`rounded py-1.5 text-[11px] font-semibold cursor-pointer ${
                              exportSettings.cardsPerPage === per
                                ? 'bg-[#2563EB] text-white'
                                : 'bg-[#2E2E32] text-[#A1A1AA] hover:text-white'
                            }`}
                          >
                            {per} / page
                          </button>
                        ))}
                      </div>
                    </div>

                    {onRegisterBatchToChecker && (
                      <label className="flex items-start gap-2 rounded border border-[#333336] bg-[#242428] p-2.5 text-[11px] text-[#D4D4D8] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={alsoSyncToChecker}
                          onChange={(e) => setAlsoSyncToChecker(e.target.checked)}
                          className="mt-0.5 accent-[#115E35]"
                        />
                        <span>
                          Also save generated cards into Live Checker standings (uses packed storage, supports up to 30,000 cards smoothly).
                        </span>
                      </label>
                    )}

                    {progressText && (
                      <div className="rounded border border-[#15803D]/50 bg-[#052E16] px-3 py-2 text-[11px] font-medium text-[#86EFAC]">
                        {progressText}
                      </div>
                    )}

                    <button
                      type="button"
                      disabled={generatingPdf}
                      onClick={() => void handleGeneratePdf()}
                      className="flex w-full items-center justify-center gap-2 rounded-md bg-[#115E35] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0D4A2A] disabled:opacity-50 cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                      {generatingPdf
                        ? 'Building PDF...'
                        : `Generate & Download ${exportSettings.count.toLocaleString()} Cards PDF`}
                    </button>
                  </div>
                )}
              </div>

              {/* 2. Templates */}
              <div className="border-b border-[#333336]">
                <button
                  type="button"
                  onClick={() => toggleAccordion('templates')}
                  className="flex w-full items-center justify-between px-4 py-3 text-left font-semibold text-white hover:bg-[#2F2F33] cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Sparkles className="h-3.5 w-3.5 text-[#9CA3AF]" />
                    Templates
                  </span>
                  {openSection === 'templates' ? (
                    <ChevronDown className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5" />
                  )}
                </button>
                {openSection === 'templates' && (
                  <div className="grid grid-cols-2 gap-2 bg-[#1E1E20] px-4 py-3">
                    {(Object.keys(TEMPLATE_PRESETS) as CardTemplateId[]).map((tplId) => {
                      const active = design.templateId === tplId;
                      return (
                        <button
                          key={tplId}
                          type="button"
                          onClick={() => {
                            const preset = createDesignFromTemplate(tplId);
                            commitDesign((prev) => ({
                              ...preset,
                              id: prev.id,
                            }));
                          }}
                          className={`rounded-md border px-2.5 py-2 text-left text-[11px] font-semibold cursor-pointer ${
                            active
                              ? 'border-[#60A5FA] bg-[#1E3A8A]/40 text-white'
                              : 'border-[#3F3F46] bg-[#27272A] text-[#D4D4D8] hover:border-[#71717A]'
                          }`}
                        >
                          {TEMPLATE_PRESETS[tplId].name}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 3. Photos & Logo */}
              <div className="border-b border-[#333336]">
                <button
                  type="button"
                  onClick={() => toggleAccordion('logo')}
                  className="flex w-full items-center justify-between px-4 py-3 text-left font-semibold text-white hover:bg-[#2F2F33] cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <ImageIcon className="h-3.5 w-3.5 text-[#9CA3AF]" />
                    Photos &amp; Logo
                  </span>
                  {openSection === 'logo' ? (
                    <ChevronDown className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5" />
                  )}
                </button>
                {openSection === 'logo' && (
                  <div className="space-y-3 bg-[#1E1E20] px-4 py-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] text-[#D4D4D8]">Show Logo Badge</span>
                      <input
                        type="checkbox"
                        checked={design.layers.logo}
                        onChange={(e) =>
                          commitDesign((prev) => ({
                            ...prev,
                            layers: { ...prev.layers, logo: e.target.checked },
                          }))
                        }
                        className="accent-[#2563EB]"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[#D4D4D8]">
                        Logo Text (when no image uploaded)
                      </label>
                      <input
                        type="text"
                        value={design.logoText}
                        onChange={(e) =>
                          setDesign((prev) => ({ ...prev, logoText: e.target.value }))
                        }
                        className="w-full rounded border border-[#3F3F46] bg-[#27272A] px-2.5 py-1.5 text-xs text-white focus:border-[#60A5FA] focus:outline-none"
                      />
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => logoInputRef.current?.click()}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded border border-[#3F3F46] bg-[#27272A] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#323236] cursor-pointer"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        {design.logoDataUrl ? 'Replace Logo Image' : 'Upload Logo Image'}
                      </button>
                      {design.logoDataUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            commitDesign((prev) => ({ ...prev, logoDataUrl: null }))
                          }
                          className="rounded border border-[#DC2626]/40 px-2.5 py-1.5 text-[11px] font-semibold text-[#FCA5A5] hover:bg-[#450A0A] cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                      <input
                        ref={logoInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handleLogoUpload}
                        className="hidden"
                      />
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[11px] text-[#D4D4D8]">
                        Decorative Confetti / Floral Dots
                      </span>
                      <input
                        type="checkbox"
                        checked={design.layers.topAccents}
                        onChange={(e) =>
                          commitDesign((prev) => ({
                            ...prev,
                            layers: { ...prev.layers, topAccents: e.target.checked },
                          }))
                        }
                        className="accent-[#2563EB]"
                      />
                    </div>

                    <div className="border-t border-[#333336] pt-2.5 space-y-2">
                      <span className="block text-[11px] font-semibold text-[#D4D4D8]">
                        Card Background Photo / Artwork
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => bgInputRef.current?.click()}
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded border border-[#3F3F46] bg-[#27272A] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#323236] cursor-pointer"
                        >
                          <Upload className="h-3.5 w-3.5" />
                          {design.backgroundImageUrl ? 'Replace Background' : 'Upload Background'}
                        </button>
                        {design.backgroundImageUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              commitDesign((prev) => ({ ...prev, backgroundImageUrl: null }))
                            }
                            className="rounded border border-[#DC2626]/40 px-2.5 py-1.5 text-[11px] font-semibold text-[#FCA5A5] hover:bg-[#450A0A] cursor-pointer"
                          >
                            Remove
                          </button>
                        )}
                        <input
                          ref={bgInputRef}
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={handleBackgroundUpload}
                          className="hidden"
                        />
                      </div>

                      {design.backgroundImageUrl && (
                        <div>
                          <div className="flex justify-between text-[11px] text-[#A1A1AA]">
                            <span>Background Opacity</span>
                            <span>{Math.round(design.backgroundOpacity * 100)}%</span>
                          </div>
                          <input
                            type="range"
                            min={0.1}
                            max={1}
                            step={0.05}
                            value={design.backgroundOpacity}
                            onChange={(e) =>
                              setDesign((prev) => ({
                                ...prev,
                                backgroundOpacity: Number(e.target.value),
                              }))
                            }
                            className="w-full accent-[#2563EB]"
                          />
                        </div>
                      )}
                    </div>

                    <div className="border-t border-[#333336] pt-2.5 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-[#D4D4D8]">
                          Uploaded Images &amp; Stickers ({design.customImages.length})
                        </span>
                        <button
                          type="button"
                          onClick={() => overlayImageInputRef.current?.click()}
                          className="inline-flex items-center gap-1 rounded border border-[#3F3F46] bg-[#27272A] px-2 py-1 text-[11px] font-semibold text-white hover:bg-[#323236] cursor-pointer"
                        >
                          <Upload className="h-3 w-3" />
                          Add Image
                        </button>
                      </div>

                      {design.customImages.length === 0 ? (
                        <p className="text-[11px] text-[#9CA3AF]">
                          Upload PNG/JPG stickers, sponsors, or photos and drag them anywhere on the card.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {design.customImages.map((img) => {
                            const isImgActive = selectedImageId === img.id;
                            return (
                              <div
                                key={img.id}
                                onClick={() => {
                                  setSelectedCustomTextId(null);
                                  setSelectedCustomShapeId(null);
                                  setSelectedImageId(img.id);
                                }}
                                className={`rounded border p-2 space-y-2 cursor-pointer ${
                                  isImgActive
                                    ? 'border-[#60A5FA] bg-[#1E3A8A]/25'
                                    : 'border-[#333336] bg-[#27272A]'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <img
                                      src={img.dataUrl}
                                      alt={img.name}
                                      className="h-7 w-7 rounded object-cover bg-[#18181B]"
                                    />
                                    <span className="truncate text-[11px] font-semibold text-white">
                                      {img.name}
                                    </span>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleDeleteImage(img.id);
                                    }}
                                    aria-label={`Delete ${img.name}`}
                                    className="rounded p-1 text-[#FCA5A5] hover:bg-[#450A0A] cursor-pointer"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>

                                <div className="grid grid-cols-2 gap-2">
                                  <div>
                                    <div className="flex justify-between text-[10px] text-[#A1A1AA]">
                                      <span>Width</span>
                                      <span>{img.width}px</span>
                                    </div>
                                    <input
                                      type="range"
                                      min={20}
                                      max={320}
                                      step={2}
                                      value={img.width}
                                      onChange={(e) => {
                                        const nextWidth = Number(e.target.value);
                                        setDesign((prev) => ({
                                          ...prev,
                                          customImages: prev.customImages.map((item) =>
                                            item.id === img.id ? { ...item, width: nextWidth } : item
                                          ),
                                        }));
                                      }}
                                      className="w-full accent-[#2563EB]"
                                    />
                                  </div>
                                  <div>
                                    <div className="flex justify-between text-[10px] text-[#A1A1AA]">
                                      <span>Opacity</span>
                                      <span>{Math.round(img.opacity * 100)}%</span>
                                    </div>
                                    <input
                                      type="range"
                                      min={0.1}
                                      max={1}
                                      step={0.05}
                                      value={img.opacity}
                                      onChange={(e) => {
                                        const nextOpacity = Number(e.target.value);
                                        setDesign((prev) => ({
                                          ...prev,
                                          customImages: prev.customImages.map((item) =>
                                            item.id === img.id
                                              ? { ...item, opacity: nextOpacity }
                                              : item
                                          ),
                                        }));
                                      }}
                                      className="w-full accent-[#2563EB]"
                                    />
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* 4. Color / Swatches */}
              <div className="border-b border-[#333336]">
                <button
                  type="button"
                  onClick={() => toggleAccordion('colors')}
                  className="flex w-full items-center justify-between px-4 py-3 text-left font-semibold text-white hover:bg-[#2F2F33] cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Palette className="h-3.5 w-3.5 text-[#9CA3AF]" />
                    Color / Swatches
                  </span>
                  {openSection === 'colors' ? (
                    <ChevronDown className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5" />
                  )}
                </button>
                {openSection === 'colors' && (
                  <div className="space-y-3 bg-[#1E1E20] px-4 py-3">
                    <div>
                      <span className="mb-1.5 block text-[11px] font-semibold text-[#D4D4D8]">
                        Quick Swatch Palettes
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {SWATCH_PALETTES.map((pal) => (
                          <button
                            key={pal.name}
                            type="button"
                            title={pal.name}
                            onClick={() =>
                              commitDesign((prev) => ({
                                ...prev,
                                colors: {
                                  ...prev.colors,
                                  cardBg: pal.cardBg,
                                  titleColor: pal.titleColor,
                                  headerColor: pal.headerColor,
                                  borderColor: pal.borderColor,
                                  freeSpaceColor: pal.freeSpaceColor,
                                  footerColor: pal.footerColor,
                                },
                              }))
                            }
                            className="flex items-center gap-0.5 rounded border border-[#3F3F46] bg-[#27272A] p-1 hover:border-white cursor-pointer"
                          >
                            <span
                              className="h-3.5 w-3.5 rounded-sm"
                              style={{ backgroundColor: pal.titleColor }}
                            />
                            <span
                              className="h-3.5 w-3.5 rounded-sm"
                              style={{ backgroundColor: pal.headerColor }}
                            />
                            <span
                              className="h-3.5 w-3.5 rounded-sm"
                              style={{ backgroundColor: pal.freeSpaceColor }}
                            />
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 pt-1">
                      {(
                        [
                          ['cardBg', 'Card Background'],
                          ['cellBg', 'Cell Background'],
                          ['titleColor', 'Title Accent'],
                          ['subtitleColor', 'Subtitle Text'],
                          ['headerColor', 'BINGO Header'],
                          ['headerTextColor', 'Header Letters'],
                          ['borderColor', 'Grid Borders'],
                          ['numberColor', 'Grid Numbers'],
                          ['freeSpaceColor', 'Free Space'],
                          ['footerColor', 'Footer Text'],
                        ] as const
                      ).map(([key, label]) => (
                        <label
                          key={key}
                          className="flex items-center justify-between gap-2 rounded border border-[#333336] bg-[#27272A] px-2 py-1.5 text-[11px] text-[#D4D4D8]"
                        >
                          <span className="truncate">{label}</span>
                          <input
                            type="color"
                            value={design.colors[key]}
                            onChange={(e) =>
                              setDesign((prev) => ({
                                ...prev,
                                colors: { ...prev.colors, [key]: e.target.value },
                              }))
                            }
                            className="h-5 w-6 cursor-pointer rounded border-0 bg-transparent p-0"
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* 5. Text Style (many at once) */}
              <div className="border-b border-[#333336]">
                <button
                  type="button"
                  onClick={() => toggleAccordion('text')}
                  className="flex w-full items-center justify-between px-4 py-3 text-left font-semibold text-white hover:bg-[#2F2F33] cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Type className="h-3.5 w-3.5 text-[#9CA3AF]" />
                    Text style &amp; Typography
                  </span>
                  {openSection === 'text' || openSection === 'footer' ? (
                    <ChevronDown className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5" />
                  )}
                </button>
                {(openSection === 'text' || openSection === 'footer') && (
                  <div className="space-y-3 bg-[#1E1E20] px-4 py-3">
                    <div className="flex items-center justify-between gap-2 border-b border-[#333336] pb-2.5">
                      <span className="text-[11px] font-semibold text-[#D4D4D8]">
                        Custom Text Layers ({design.customTexts.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => addCustomTextAt(50, 29)}
                        className="inline-flex items-center gap-1 rounded bg-[#2563EB] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer"
                      >
                        <Type className="h-3 w-3" />
                        + Add Text
                      </button>
                    </div>

                    <div>
                      <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-[#D4D4D8]">
                        <span>Event Title</span>
                        <span className="font-mono text-[#9CA3AF]">{design.titleSize}px</span>
                      </div>
                      <input
                        type="text"
                        value={design.title}
                        onChange={(e) =>
                          setDesign((prev) => ({ ...prev, title: e.target.value }))
                        }
                        className="w-full rounded border border-[#3F3F46] bg-[#27272A] px-2.5 py-1.5 text-xs text-white focus:border-[#60A5FA] focus:outline-none"
                      />
                      <input
                        type="range"
                        min={10}
                        max={24}
                        step={1}
                        value={design.titleSize}
                        onChange={(e) =>
                          setDesign((prev) => ({ ...prev, titleSize: Number(e.target.value) }))
                        }
                        className="mt-1 w-full accent-[#2563EB]"
                      />
                    </div>
                    <div>
                      <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-[#D4D4D8]">
                        <span>Subtitle / Date</span>
                        <span className="font-mono text-[#9CA3AF]">{design.subtitleSize}px</span>
                      </div>
                      <input
                        type="text"
                        value={design.subtitle}
                        onChange={(e) =>
                          setDesign((prev) => ({ ...prev, subtitle: e.target.value }))
                        }
                        className="w-full rounded border border-[#3F3F46] bg-[#27272A] px-2.5 py-1.5 text-xs text-white focus:border-[#60A5FA] focus:outline-none"
                      />
                      <input
                        type="range"
                        min={7}
                        max={14}
                        step={0.5}
                        value={design.subtitleSize}
                        onChange={(e) =>
                          setDesign((prev) => ({ ...prev, subtitleSize: Number(e.target.value) }))
                        }
                        className="mt-1 w-full accent-[#2563EB]"
                      />
                    </div>
                    <div>
                      <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-[#D4D4D8]">
                        <span>Footer Text</span>
                        <span className="font-mono text-[#9CA3AF]">{design.footerSize}px</span>
                      </div>
                      <input
                        type="text"
                        value={design.footerText}
                        onChange={(e) =>
                          setDesign((prev) => ({ ...prev, footerText: e.target.value }))
                        }
                        className="w-full rounded border border-[#3F3F46] bg-[#27272A] px-2.5 py-1.5 text-xs text-white focus:border-[#60A5FA] focus:outline-none"
                      />
                      <input
                        type="range"
                        min={7}
                        max={14}
                        step={0.5}
                        value={design.footerSize}
                        onChange={(e) =>
                          setDesign((prev) => ({ ...prev, footerSize: Number(e.target.value) }))
                        }
                        className="mt-1 w-full accent-[#2563EB]"
                      />
                    </div>

                    <div>
                      <span className="mb-1 block text-[11px] font-semibold text-[#D4D4D8]">
                        Header Layout Preset
                      </span>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            commitDesign((prev) => {
                              const preset = createDefaultLayout('split');
                              return {
                                ...prev,
                                headerLayout: 'split',
                                layout: {
                                  ...prev.layout,
                                  logo: preset.logo,
                                  titleHeader: preset.titleHeader,
                                  cardNumberBox: preset.cardNumberBox,
                                },
                              };
                            })
                          }
                          className={`rounded py-1.5 text-[11px] font-semibold cursor-pointer ${
                            design.headerLayout === 'split'
                              ? 'bg-[#2563EB] text-white'
                              : 'bg-[#2E2E32] text-[#A1A1AA]'
                          }`}
                        >
                          Split (Side Serial)
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            commitDesign((prev) => {
                              const preset = createDefaultLayout('centered');
                              return {
                                ...prev,
                                headerLayout: 'centered',
                                layout: {
                                  ...prev.layout,
                                  logo: preset.logo,
                                  titleHeader: preset.titleHeader,
                                  cardNumberBox: preset.cardNumberBox,
                                },
                              };
                            })
                          }
                          className={`rounded py-1.5 text-[11px] font-semibold cursor-pointer ${
                            design.headerLayout === 'centered'
                              ? 'bg-[#2563EB] text-white'
                              : 'bg-[#2E2E32] text-[#A1A1AA]'
                          }`}
                        >
                          Centered Stack
                        </button>
                      </div>
                    </div>

                    <div>
                      <span className="mb-1 block text-[11px] font-semibold text-[#D4D4D8]">
                        Header Letters (5 Columns)
                      </span>
                      <div className="grid grid-cols-5 gap-1.5">
                        {design.bingoLetters.map((ltr, idx) => (
                          <input
                            key={idx}
                            type="text"
                            maxLength={1}
                            value={ltr}
                            onChange={(e) => {
                              const ch = (e.target.value.slice(0, 1) || '').toUpperCase();
                              commitDesign((prev) => {
                                const next = [...prev.bingoLetters] as [
                                  string,
                                  string,
                                  string,
                                  string,
                                  string,
                                ];
                                next[idx] = ch;
                                return { ...prev, bingoLetters: next };
                              });
                            }}
                            className="rounded border border-[#3F3F46] bg-[#27272A] py-1 text-center font-bold uppercase text-white focus:border-[#60A5FA] focus:outline-none"
                          />
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-[#D4D4D8]">
                          Font Style
                        </label>
                        <select
                          value={design.fontFamily}
                          onChange={(e) =>
                            commitDesign((prev) => ({
                              ...prev,
                              fontFamily: e.target.value as CardFontFamily,
                            }))
                          }
                          className="w-full rounded border border-[#3F3F46] bg-[#27272A] px-2 py-1.5 text-xs text-white focus:outline-none"
                        >
                          <option value="sans">Modern Sans</option>
                          <option value="serif">Classic Serif</option>
                          <option value="script">Wedding Script</option>
                          <option value="mono">Monospace</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-[#D4D4D8]">
                          Number Size
                        </label>
                        <select
                          value={design.numberSize}
                          onChange={(e) =>
                            commitDesign((prev) => ({
                              ...prev,
                              numberSize: e.target.value as 'sm' | 'md' | 'lg',
                            }))
                          }
                          className="w-full rounded border border-[#3F3F46] bg-[#27272A] px-2 py-1.5 text-xs text-white focus:outline-none"
                        >
                          <option value="sm">Compact</option>
                          <option value="md">Standard</option>
                          <option value="lg">Large Bold</option>
                        </select>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* 6. Grid Size & Borders */}
              <div className="border-b border-[#333336]">
                <button
                  type="button"
                  onClick={() => toggleAccordion('grid')}
                  className="flex w-full items-center justify-between px-4 py-3 text-left font-semibold text-white hover:bg-[#2F2F33] cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Grid className="h-3.5 w-3.5 text-[#9CA3AF]" />
                    Grid size &amp; Borders
                  </span>
                  {openSection === 'grid' ? (
                    <ChevronDown className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5" />
                  )}
                </button>
                {openSection === 'grid' && (
                  <div className="space-y-3 bg-[#1E1E20] px-4 py-3">
                    <div>
                      <span className="mb-1 block text-[11px] font-semibold text-[#D4D4D8]">
                        BINGO Header Fill
                      </span>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            commitDesign((prev) => ({ ...prev, headerFilled: false }))
                          }
                          className={`rounded py-1.5 text-[11px] font-semibold cursor-pointer ${
                            !design.headerFilled
                              ? 'bg-[#2563EB] text-white'
                              : 'bg-[#2E2E32] text-[#A1A1AA]'
                          }`}
                        >
                          Minimal White
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            commitDesign((prev) => ({ ...prev, headerFilled: true }))
                          }
                          className={`rounded py-1.5 text-[11px] font-semibold cursor-pointer ${
                            design.headerFilled
                              ? 'bg-[#2563EB] text-white'
                              : 'bg-[#2E2E32] text-[#A1A1AA]'
                          }`}
                        >
                          Solid Colored
                        </button>
                      </div>
                    </div>

                    <div>
                      <span className="mb-1 block text-[11px] font-semibold text-[#D4D4D8]">
                        Grid Line Weight
                      </span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {([1, 2, 3] as const).map((bw) => (
                          <button
                            key={bw}
                            type="button"
                            onClick={() =>
                              commitDesign((prev) => ({ ...prev, borderWidth: bw }))
                            }
                            className={`rounded py-1 text-[11px] font-semibold cursor-pointer ${
                              design.borderWidth === bw
                                ? 'bg-[#2563EB] text-white'
                                : 'bg-[#2E2E32] text-[#A1A1AA]'
                            }`}
                          >
                            {bw}px
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <span className="mb-1 block text-[11px] font-semibold text-[#D4D4D8]">
                        Card Corners
                      </span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {([
                          [0, 'Sharp'],
                          [6, 'Soft'],
                          [12, 'Rounded'],
                        ] as const).map(([rad, lbl]) => (
                          <button
                            key={rad}
                            type="button"
                            onClick={() =>
                              commitDesign((prev) => ({ ...prev, borderRadius: rad }))
                            }
                            className={`rounded py-1 text-[11px] font-semibold cursor-pointer ${
                              design.borderRadius === rad
                                ? 'bg-[#2563EB] text-white'
                                : 'bg-[#2E2E32] text-[#A1A1AA]'
                            }`}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between text-[11px] font-semibold text-[#D4D4D8]">
                        <span>Grid Cell Opacity</span>
                        <span className="font-mono text-[#9CA3AF]">
                          {Math.round(design.cellOpacity * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.5}
                        max={1}
                        step={0.05}
                        value={design.cellOpacity}
                        onChange={(e) =>
                          setDesign((prev) => ({
                            ...prev,
                            cellOpacity: Number(e.target.value),
                          }))
                        }
                        className="mt-1 w-full accent-[#2563EB]"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* 7. Free Space */}
              <div className="border-b border-[#333336]">
                <button
                  type="button"
                  onClick={() => toggleAccordion('free_space')}
                  className="flex w-full items-center justify-between px-4 py-3 text-left font-semibold text-white hover:bg-[#2F2F33] cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Star className="h-3.5 w-3.5 text-[#9CA3AF]" />
                    Free space
                  </span>
                  {openSection === 'free_space' ? (
                    <ChevronDown className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5" />
                  )}
                </button>
                {openSection === 'free_space' && (
                  <div className="space-y-3 bg-[#1E1E20] px-4 py-3">
                    <label className="flex items-center justify-between text-[11px] text-[#D4D4D8] cursor-pointer">
                      <span>Enable Center Free Space</span>
                      <input
                        type="checkbox"
                        checked={design.freeSpaceEnabled}
                        onChange={(e) =>
                          commitDesign((prev) => ({
                            ...prev,
                            freeSpaceEnabled: e.target.checked,
                          }))
                        }
                        className="accent-[#2563EB]"
                      />
                    </label>

                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          ['star', '★ Star'],
                          ['free_text', 'FREE'],
                          ['rings', 'Rings'],
                          ['heart', 'Heart'],
                          ['diamond', 'Diamond'],
                          ['custom', 'Custom'],
                        ] as [FreeSpaceStyle, string][]
                      ).map(([st, lbl]) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() =>
                            commitDesign((prev) => ({ ...prev, freeSpaceStyle: st }))
                          }
                          className={`rounded py-1.5 text-[11px] font-semibold cursor-pointer ${
                            design.freeSpaceStyle === st
                              ? 'bg-[#2563EB] text-white'
                              : 'bg-[#2E2E32] text-[#A1A1AA] hover:text-white'
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>

                    {design.freeSpaceStyle === 'custom' && (
                      <input
                        type="text"
                        maxLength={6}
                        value={design.freeSpaceCustomText}
                        onChange={(e) =>
                          setDesign((prev) => ({
                            ...prev,
                            freeSpaceCustomText: e.target.value,
                          }))
                        }
                        placeholder="FREE"
                        className="w-full rounded border border-[#3F3F46] bg-[#27272A] px-2.5 py-1.5 text-xs text-white focus:border-[#60A5FA] focus:outline-none"
                      />
                    )}
                  </div>
                )}
              </div>

              {/* 8. Rulers, Guides & Grid */}
              <div className="border-b border-[#333336]">
                <button
                  type="button"
                  onClick={() => toggleAccordion('guides')}
                  className="flex w-full items-center justify-between px-4 py-3 text-left font-semibold text-white hover:bg-[#2F2F33] cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Ruler className="h-3.5 w-3.5 text-[#9CA3AF]" />
                    Rulers, Guides &amp; Snap
                  </span>
                  {openSection === 'guides' ? (
                    <ChevronDown className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5" />
                  )}
                </button>
                {openSection === 'guides' && (
                  <div className="space-y-2.5 bg-[#1E1E20] px-4 py-3 text-[11px] text-[#D4D4D8]">
                    <label className="flex items-center justify-between cursor-pointer">
                      <span>Show Canvas Rulers</span>
                      <input
                        type="checkbox"
                        checked={showRulers}
                        onChange={(e) => setShowRulers(e.target.checked)}
                        className="accent-[#2563EB]"
                      />
                    </label>
                    <label className="flex items-center justify-between cursor-pointer">
                      <span>Show Alignment Grid</span>
                      <input
                        type="checkbox"
                        checked={showAlignGrid}
                        onChange={(e) => setShowAlignGrid(e.target.checked)}
                        className="accent-[#2563EB]"
                      />
                    </label>
                    <label className="flex items-center justify-between cursor-pointer">
                      <span>Snap to Grid</span>
                      <input
                        type="checkbox"
                        checked={snapToGrid}
                        onChange={(e) => setSnapToGrid(e.target.checked)}
                        className="accent-[#2563EB]"
                      />
                    </label>
                  </div>
                )}
              </div>

              {/* 9. Photoshop-Style Layers Panel */}
              <div className="border-b border-[#333336]">
                <button
                  type="button"
                  onClick={() => toggleAccordion('layers')}
                  className="flex w-full items-center justify-between px-4 py-3 text-left font-semibold text-white hover:bg-[#2F2F33] cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Layers className="h-3.5 w-3.5 text-[#9CA3AF]" />
                    Layers ({visibleLayerCount})
                  </span>
                  {openSection === 'layers' ? (
                    <ChevronDown className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5" />
                  )}
                </button>
                {openSection === 'layers' && (
                  <div className="space-y-1.5 bg-[#1E1E20] px-4 py-3">
                    {/* Quick Add Custom Layer Buttons */}
                    <div className="grid grid-cols-3 gap-1.5 pb-2">
                      <button
                        type="button"
                        onClick={() => addCustomTextAt(50, 29)}
                        className="rounded border border-[#3F3F46] bg-[#27272A] py-1 text-[10px] font-semibold text-white hover:bg-[#323236] cursor-pointer"
                      >
                        + Text
                      </button>
                      <button
                        type="button"
                        onClick={() => addCustomShapeAt('rect', 50, 50)}
                        className="rounded border border-[#3F3F46] bg-[#27272A] py-1 text-[10px] font-semibold text-white hover:bg-[#323236] cursor-pointer"
                      >
                        + Rect
                      </button>
                      <button
                        type="button"
                        onClick={() => overlayImageInputRef.current?.click()}
                        className="rounded border border-[#3F3F46] bg-[#27272A] py-1 text-[10px] font-semibold text-white hover:bg-[#323236] cursor-pointer"
                      >
                        + Image
                      </button>
                    </div>

                    {/* Custom Text Layers */}
                    {design.customTexts.map((ct, idx) => (
                      <div
                        key={ct.id}
                        onClick={() => {
                          setSelectedImageId(null);
                          setSelectedCustomShapeId(null);
                          setSelectedCustomTextId(ct.id);
                        }}
                        className={`flex items-center justify-between gap-1 rounded px-2 py-1.5 text-[11px] cursor-pointer ${
                          selectedCustomTextId === ct.id
                            ? 'bg-[#1E3A8A]/50 text-white ring-1 ring-[#60A5FA]'
                            : 'bg-[#27272A] text-[#E5E7EB] hover:bg-[#323236]'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Type className="h-3 w-3 shrink-0 text-[#60A5FA]" />
                          <span className="truncate">{ct.text || 'Text'}</span>
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={(e) => {
                              e.stopPropagation();
                              moveCustomArrayItem('customTexts', ct.id, -1);
                            }}
                            className="p-0.5 text-[#9CA3AF] hover:text-white disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowUp className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === design.customTexts.length - 1}
                            onClick={(e) => {
                              e.stopPropagation();
                              moveCustomArrayItem('customTexts', ct.id, 1);
                            }}
                            className="p-0.5 text-[#9CA3AF] hover:text-white disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowDown className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              commitDesign((prev) => ({
                                ...prev,
                                customTexts: prev.customTexts.map((item) =>
                                  item.id === ct.id ? { ...item, locked: !item.locked } : item
                                ),
                              }));
                            }}
                            className="p-0.5 text-[#9CA3AF] hover:text-white cursor-pointer"
                          >
                            {ct.locked ? (
                              <Lock className="h-3 w-3 text-[#FCD34D]" />
                            ) : (
                              <Unlock className="h-3 w-3" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteCustomText(ct.id);
                            }}
                            aria-label="Delete text layer"
                            className="p-0.5 text-[#FCA5A5] hover:text-white cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    ))}

                    {/* Custom Shape Layers */}
                    {design.customShapes.map((shp, idx) => (
                      <div
                        key={shp.id}
                        onClick={() => {
                          setSelectedImageId(null);
                          setSelectedCustomTextId(null);
                          setSelectedCustomShapeId(shp.id);
                        }}
                        className={`flex items-center justify-between gap-1 rounded px-2 py-1.5 text-[11px] cursor-pointer ${
                          selectedCustomShapeId === shp.id
                            ? 'bg-[#1E3A8A]/50 text-white ring-1 ring-[#60A5FA]'
                            : 'bg-[#27272A] text-[#E5E7EB] hover:bg-[#323236]'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Square className="h-3 w-3 shrink-0 text-[#34D399]" />
                          <span className="truncate">{shp.name}</span>
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={(e) => {
                              e.stopPropagation();
                              moveCustomArrayItem('customShapes', shp.id, -1);
                            }}
                            className="p-0.5 text-[#9CA3AF] hover:text-white disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowUp className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === design.customShapes.length - 1}
                            onClick={(e) => {
                              e.stopPropagation();
                              moveCustomArrayItem('customShapes', shp.id, 1);
                            }}
                            className="p-0.5 text-[#9CA3AF] hover:text-white disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowDown className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              commitDesign((prev) => ({
                                ...prev,
                                customShapes: prev.customShapes.map((item) =>
                                  item.id === shp.id ? { ...item, locked: !item.locked } : item
                                ),
                              }));
                            }}
                            className="p-0.5 text-[#9CA3AF] hover:text-white cursor-pointer"
                          >
                            {shp.locked ? (
                              <Lock className="h-3 w-3 text-[#FCD34D]" />
                            ) : (
                              <Unlock className="h-3 w-3" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteCustomShape(shp.id);
                            }}
                            aria-label={`Delete ${shp.name}`}
                            className="p-0.5 text-[#FCA5A5] hover:text-white cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    ))}

                    {/* Custom Uploaded Image Layers */}
                    {design.customImages.map((img, idx) => (
                      <div
                        key={img.id}
                        onClick={() => {
                          setSelectedCustomTextId(null);
                          setSelectedCustomShapeId(null);
                          setSelectedImageId(img.id);
                        }}
                        className={`flex items-center justify-between gap-1 rounded px-2 py-1.5 text-[11px] cursor-pointer ${
                          selectedImageId === img.id
                            ? 'bg-[#1E3A8A]/50 text-white ring-1 ring-[#60A5FA]'
                            : 'bg-[#27272A] text-[#E5E7EB] hover:bg-[#323236]'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <ImageIcon className="h-3 w-3 shrink-0 text-[#F472B6]" />
                          <span className="truncate">{img.name}</span>
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={(e) => {
                              e.stopPropagation();
                              moveCustomArrayItem('customImages', img.id, -1);
                            }}
                            className="p-0.5 text-[#9CA3AF] hover:text-white disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowUp className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === design.customImages.length - 1}
                            onClick={(e) => {
                              e.stopPropagation();
                              moveCustomArrayItem('customImages', img.id, 1);
                            }}
                            className="p-0.5 text-[#9CA3AF] hover:text-white disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowDown className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              commitDesign((prev) => ({
                                ...prev,
                                customImages: prev.customImages.map((item) =>
                                  item.id === img.id ? { ...item, locked: !item.locked } : item
                                ),
                              }));
                            }}
                            className="p-0.5 text-[#9CA3AF] hover:text-white cursor-pointer"
                          >
                            {img.locked ? (
                              <Lock className="h-3 w-3 text-[#FCD34D]" />
                            ) : (
                              <Unlock className="h-3 w-3" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteImage(img.id);
                            }}
                            aria-label={`Delete ${img.name}`}
                            className="p-0.5 text-[#FCA5A5] hover:text-white cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    ))}

                    {/* Built-in Card Element Layers */}
                    {(
                      [
                        ['topAccents', 'layers', 'Top & Footer Accents'],
                        ['logo', 'logo', 'Logo Stamp'],
                        ['titleHeader', 'text', 'Title & Subtitle'],
                        ['cardNumberBox', 'page', 'Serial Card No. Box'],
                        ['bingoGrid', 'grid', 'BINGO 5×5 Grid'],
                        ['footer', 'footer', 'Footer Text'],
                      ] as const
                    ).map(([layerKey, secKey, label]) => {
                      const visible = design.layers[layerKey];
                      const isLocked = Boolean(design.layout[layerKey]?.locked);
                      const rowSelected =
                        !selectedImageId &&
                        !selectedCustomTextId &&
                        !selectedCustomShapeId &&
                        openSection === secKey;
                      return (
                        <div
                          key={layerKey}
                          onClick={() => {
                            setSelectedImageId(null);
                            setSelectedCustomTextId(null);
                            setSelectedCustomShapeId(null);
                            setOpenSection(secKey);
                          }}
                          className={`flex items-center justify-between gap-2 rounded px-2 py-1.5 text-[11px] cursor-pointer ${
                            rowSelected
                              ? 'bg-[#1E3A8A]/35 text-white'
                              : 'bg-[#27272A] text-[#E5E7EB] hover:bg-[#323236]'
                          }`}
                        >
                          <span className={visible ? '' : 'text-[#71717A] line-through'}>
                            {label}
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              title={isLocked ? 'Unlock layer' : 'Lock layer'}
                              onClick={(e) => {
                                e.stopPropagation();
                                commitDesign((prev) => ({
                                  ...prev,
                                  layout: {
                                    ...prev.layout,
                                    [layerKey]: {
                                      ...prev.layout[layerKey],
                                      locked: !prev.layout[layerKey].locked,
                                    },
                                  },
                                }));
                              }}
                              className="p-0.5 text-[#9CA3AF] hover:text-white cursor-pointer"
                            >
                              {isLocked ? (
                                <Lock className="h-3 w-3 text-[#FCD34D]" />
                              ) : (
                                <Unlock className="h-3 w-3" />
                              )}
                            </button>
                            <button
                              type="button"
                              title={visible ? 'Hide layer' : 'Show layer'}
                              onClick={(e) => {
                                e.stopPropagation();
                                commitDesign((prev) => ({
                                  ...prev,
                                  layers: {
                                    ...prev.layers,
                                    [layerKey]: !prev.layers[layerKey],
                                  },
                                }));
                              }}
                              className="p-0.5 cursor-pointer"
                            >
                              {visible ? (
                                <Eye className="h-3.5 w-3.5 text-[#60A5FA]" />
                              ) : (
                                <EyeOff className="h-3.5 w-3.5 text-[#71717A]" />
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })}

                    <button
                      type="button"
                      onClick={() =>
                        commitDesign((prev) => ({
                          ...prev,
                          freeSpaceEnabled: !prev.freeSpaceEnabled,
                        }))
                      }
                      className="flex w-full items-center justify-between rounded bg-[#27272A] px-2 py-1.5 text-[11px] text-[#E5E7EB] hover:bg-[#323236] cursor-pointer"
                    >
                      <span>Center Free Space</span>
                      {design.freeSpaceEnabled ? (
                        <Eye className="h-3.5 w-3.5 text-[#60A5FA]" />
                      ) : (
                        <EyeOff className="h-3.5 w-3.5 text-[#71717A]" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        commitDesign((prev) => ({
                          ...prev,
                          freeSpaceEnabled: true,
                          layers: {
                            topAccents: true,
                            logo: true,
                            cardNumberBox: true,
                            titleHeader: true,
                            bingoGrid: true,
                            footer: true,
                          },
                        }))
                      }
                      className="mt-2 w-full rounded border border-[#3F3F46] bg-[#242428] py-1.5 text-[11px] font-semibold text-[#D4D4D8] hover:bg-[#323236] hover:text-white cursor-pointer"
                    >
                      Restore All Elements
                    </button>
                  </div>
                )}
              </div>
            </aside>
          </div>
        </div>
      )}
    </div>
  );
};
