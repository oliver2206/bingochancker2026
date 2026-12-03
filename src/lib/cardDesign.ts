export type CardTemplateId = 'fiesta_strip' | 'blue_floral' | 'classic_red' | 'royal_blue';

export type CardFontFamily = 'sans' | 'serif' | 'mono' | 'script';

export type FreeSpaceStyle = 'star' | 'free_text' | 'rings' | 'heart' | 'diamond' | 'custom';

export type CardsPerPage = 1 | 2 | 4;

export type PaperSize = 'letter' | 'a4';

export type HeaderLayout = 'split' | 'centered';

export type CardElementKey =
  | 'topAccents'
  | 'logo'
  | 'titleHeader'
  | 'cardNumberBox'
  | 'bingoGrid'
  | 'footer';

export interface ElementTransform {
  x: number; // center X % (0..100)
  y: number; // center Y % (0..100)
  w: number; // width % (5..100)
  h?: number; // optional height % (5..100), used for bingoGrid
  opacity?: number; // 0.1..1
  locked?: boolean;
}

export type CardLayoutConfig = Record<CardElementKey, ElementTransform>;

export interface CardLayersVisibility {
  topAccents: boolean;
  logo: boolean;
  cardNumberBox: boolean;
  titleHeader: boolean;
  bingoGrid: boolean;
  footer: boolean;
}

export function createDefaultLayout(headerLayout: HeaderLayout = 'split'): CardLayoutConfig {
  if (headerLayout === 'centered') {
    return {
      topAccents: { x: 50, y: 4.5, w: 88 },
      logo: { x: 50, y: 11.5, w: 13.5 },
      titleHeader: { x: 50, y: 20.5, w: 84 },
      cardNumberBox: { x: 50, y: 27.5, w: 28 },
      bingoGrid: { x: 50, y: 60.5, w: 88, h: 55 },
      footer: { x: 50, y: 94.5, w: 88 },
    };
  }
  return {
    topAccents: { x: 50, y: 4.5, w: 88 },
    logo: { x: 32, y: 12, w: 13.5 },
    titleHeader: { x: 32, y: 20.5, w: 54 },
    cardNumberBox: { x: 79, y: 15.5, w: 28 },
    bingoGrid: { x: 50, y: 60.5, w: 88, h: 55 },
    footer: { x: 50, y: 94.5, w: 88 },
  };
}

export interface CustomCardImage {
  id: string;
  name: string;
  dataUrl: string;
  x: number; // percentage 0..100
  y: number; // percentage 0..100
  width: number; // px relative to 336px card width
  aspectRatio: number; // naturalWidth / naturalHeight
  opacity: number;
  rounded: boolean;
  locked?: boolean;
}

export interface CustomCardText {
  id: string;
  text: string;
  x: number; // % 0..100
  y: number; // % 0..100
  w: number; // % 10..98
  fontSize: number; // px at 336px card scale
  color: string;
  bold: boolean;
  italic: boolean;
  align: 'left' | 'center' | 'right';
  opacity: number;
  locked?: boolean;
}

export type CustomShapeKind = 'rect' | 'circle' | 'line';

export interface CustomCardShape {
  id: string;
  name: string;
  kind: CustomShapeKind;
  x: number; // % 0..100
  y: number; // % 0..100
  w: number; // % 4..100
  h: number; // % 1..100
  fillColor: string;
  fillEnabled: boolean;
  strokeColor: string;
  strokeWidth: number;
  borderRadius: number;
  opacity: number;
  zLayer: 'back' | 'front';
  locked?: boolean;
}

export interface CardDesignConfig {
  id: string;
  name: string;
  templateId: CardTemplateId;
  title: string;
  subtitle: string;
  footerText: string;
  logoText: string;
  logoDataUrl: string | null;
  backgroundImageUrl: string | null;
  backgroundOpacity: number;
  customImages: CustomCardImage[];
  customTexts: CustomCardText[];
  customShapes: CustomCardShape[];
  headerLayout: HeaderLayout;
  bingoLetters: [string, string, string, string, string];
  fontFamily: CardFontFamily;
  titleSize: number;
  subtitleSize: number;
  footerSize: number;
  numberSize: 'sm' | 'md' | 'lg';
  headerFilled: boolean;
  freeSpaceEnabled: boolean;
  freeSpaceStyle: FreeSpaceStyle;
  freeSpaceCustomText: string;
  borderWidth: 1 | 2 | 3;
  borderRadius: 0 | 6 | 12;
  cellOpacity: number;
  colors: {
    cardBg: string;
    cellBg: string;
    titleColor: string;
    subtitleColor: string;
    headerColor: string;
    headerTextColor: string;
    borderColor: string;
    numberColor: string;
    freeSpaceColor: string;
    footerColor: string;
  };
  layers: CardLayersVisibility;
  layout: CardLayoutConfig;
  updatedAt: string;
}

export interface PdfExportSettings {
  count: number;
  startNumber: number;
  cardsPerPage: CardsPerPage;
  paperSize: PaperSize;
  prefix: string;
}

export const TEMPLATE_PRESETS: Record<
  CardTemplateId,
  {
    name: string;
    description: string;
    config: Omit<CardDesignConfig, 'id' | 'updatedAt'>;
  }
> = {
  fiesta_strip: {
    name: 'Fiesta strip',
    description: 'Vibrant confetti dots, circular logo stamp, serial box, and gold star center.',
    config: {
      name: 'Fiesta strip bingo',
      templateId: 'fiesta_strip',
      title: 'YOUR TOWN',
      subtitle: 'FIESTA 2025',
      footerText: 'GOOD LUCK!',
      logoText: 'LOGO',
      logoDataUrl: null,
      backgroundImageUrl: null,
      backgroundOpacity: 0.35,
      customImages: [],
      customTexts: [],
      customShapes: [],
      headerLayout: 'split',
      bingoLetters: ['B', 'I', 'N', 'G', 'O'],
      fontFamily: 'sans',
      titleSize: 14,
      subtitleSize: 9,
      footerSize: 10,
      numberSize: 'md',
      headerFilled: false,
      freeSpaceEnabled: true,
      freeSpaceStyle: 'star',
      freeSpaceCustomText: 'FREE',
      borderWidth: 1,
      borderRadius: 0,
      cellOpacity: 1,
      colors: {
        cardBg: '#FFFFFF',
        cellBg: '#FFFFFF',
        titleColor: '#C81E1E',
        subtitleColor: '#374151',
        headerColor: '#6D28D9',
        headerTextColor: '#FFFFFF',
        borderColor: '#374151',
        numberColor: '#141923',
        freeSpaceColor: '#EAB308',
        footerColor: '#6D28D9',
      },
      layers: {
        topAccents: true,
        logo: true,
        cardNumberBox: true,
        titleHeader: true,
        bingoGrid: true,
        footer: true,
      },
      layout: createDefaultLayout('split'),
    },
  },
  blue_floral: {
    name: 'Blue floral wedding',
    description: 'Watercolor sky blue backdrop, floral frame accents, script title, and wedding rings.',
    config: {
      name: 'Blue floral wedding bingo',
      templateId: 'blue_floral',
      title: 'Lewis and Ria',
      subtitle: '#OURWEDDING2025',
      footerText: 'THANK YOU FOR CELEBRATING',
      logoText: 'L & R',
      logoDataUrl: null,
      backgroundImageUrl: null,
      backgroundOpacity: 0.35,
      customImages: [],
      customTexts: [],
      customShapes: [],
      headerLayout: 'split',
      bingoLetters: ['B', 'I', 'N', 'G', 'O'],
      fontFamily: 'script',
      titleSize: 15,
      subtitleSize: 8.5,
      footerSize: 8.5,
      numberSize: 'md',
      headerFilled: true,
      freeSpaceEnabled: true,
      freeSpaceStyle: 'rings',
      freeSpaceCustomText: 'LOVE',
      borderWidth: 1,
      borderRadius: 6,
      cellOpacity: 0.94,
      colors: {
        cardBg: '#EAF2FF',
        cellBg: '#FFFFFF',
        titleColor: '#1E3A8A',
        subtitleColor: '#3B5998',
        headerColor: '#1E3A8A',
        headerTextColor: '#FFFFFF',
        borderColor: '#1E3A8A',
        numberColor: '#1E293B',
        freeSpaceColor: '#2563EB',
        footerColor: '#1E3A8A',
      },
      layers: {
        topAccents: true,
        logo: false,
        cardNumberBox: true,
        titleHeader: true,
        bingoGrid: true,
        footer: true,
      },
      layout: {
        ...createDefaultLayout('split'),
        titleHeader: { x: 32, y: 17, w: 54 },
      },
    },
  },
  classic_red: {
    name: 'Classic red',
    description: 'Traditional hall red header bar, crisp grid borders, and bold crimson accents.',
    config: {
      name: 'Classic red hall card',
      templateId: 'classic_red',
      title: 'GRAND HALL BINGO',
      subtitle: 'EVENING SESSION',
      footerText: 'GOOD LUCK!',
      logoText: 'HALL',
      logoDataUrl: null,
      backgroundImageUrl: null,
      backgroundOpacity: 0.35,
      customImages: [],
      customTexts: [],
      customShapes: [],
      headerLayout: 'split',
      bingoLetters: ['B', 'I', 'N', 'G', 'O'],
      fontFamily: 'serif',
      titleSize: 14,
      subtitleSize: 9,
      footerSize: 10,
      numberSize: 'lg',
      headerFilled: true,
      freeSpaceEnabled: true,
      freeSpaceStyle: 'free_text',
      freeSpaceCustomText: 'FREE',
      borderWidth: 2,
      borderRadius: 6,
      cellOpacity: 1,
      colors: {
        cardBg: '#FFFDF9',
        cellBg: '#FFFFFF',
        titleColor: '#B91C1C',
        subtitleColor: '#4B5563',
        headerColor: '#C81E1E',
        headerTextColor: '#FFFFFF',
        borderColor: '#141923',
        numberColor: '#141923',
        freeSpaceColor: '#C81E1E',
        footerColor: '#B91C1C',
      },
      layers: {
        topAccents: false,
        logo: true,
        cardNumberBox: true,
        titleHeader: true,
        bingoGrid: true,
        footer: true,
      },
      layout: createDefaultLayout('split'),
    },
  },
  royal_blue: {
    name: 'Royal blue',
    description: 'Deep navy & gold charity gala card with crisp borders and diamond center.',
    config: {
      name: 'Royal blue gala bingo',
      templateId: 'royal_blue',
      title: 'ROYAL CHARITY HALL',
      subtitle: 'GALA NIGHT 2025',
      footerText: 'PLAY FOR A CAUSE',
      logoText: 'ROYAL',
      logoDataUrl: null,
      backgroundImageUrl: null,
      backgroundOpacity: 0.35,
      customImages: [],
      customTexts: [],
      customShapes: [],
      headerLayout: 'split',
      bingoLetters: ['B', 'I', 'N', 'G', 'O'],
      fontFamily: 'sans',
      titleSize: 14,
      subtitleSize: 9,
      footerSize: 9.5,
      numberSize: 'md',
      headerFilled: true,
      freeSpaceEnabled: true,
      freeSpaceStyle: 'diamond',
      freeSpaceCustomText: 'FREE',
      borderWidth: 2,
      borderRadius: 12,
      cellOpacity: 1,
      colors: {
        cardBg: '#F8FAFC',
        cellBg: '#FFFFFF',
        titleColor: '#1D4ED8',
        subtitleColor: '#475569',
        headerColor: '#1E40AF',
        headerTextColor: '#FFFFFF',
        borderColor: '#1E3A8A',
        numberColor: '#0F172A',
        freeSpaceColor: '#D97706',
        footerColor: '#1E40AF',
      },
      layers: {
        topAccents: true,
        logo: true,
        cardNumberBox: true,
        titleHeader: true,
        bingoGrid: true,
        footer: true,
      },
      layout: createDefaultLayout('split'),
    },
  },
};

export function normalizeDesignConfig(partial: Partial<CardDesignConfig>): CardDesignConfig {
  const base = createDesignFromTemplate(partial.templateId || 'fiesta_strip');
  return {
    ...base,
    ...partial,
    colors: {
      ...base.colors,
      ...(partial.colors || {}),
    },
    layers: {
      ...base.layers,
      ...(partial.layers || {}),
    },
    layout: {
      topAccents: { ...base.layout.topAccents, ...(partial.layout?.topAccents || {}) },
      logo: { ...base.layout.logo, ...(partial.layout?.logo || {}) },
      titleHeader: { ...base.layout.titleHeader, ...(partial.layout?.titleHeader || {}) },
      cardNumberBox: { ...base.layout.cardNumberBox, ...(partial.layout?.cardNumberBox || {}) },
      bingoGrid: { ...base.layout.bingoGrid, ...(partial.layout?.bingoGrid || {}) },
      footer: { ...base.layout.footer, ...(partial.layout?.footer || {}) },
    },
    bingoLetters:
      Array.isArray(partial.bingoLetters) && partial.bingoLetters.length === 5
        ? (partial.bingoLetters as [string, string, string, string, string])
        : base.bingoLetters,
    customImages: Array.isArray(partial.customImages) ? partial.customImages : [],
    customTexts: Array.isArray(partial.customTexts) ? partial.customTexts : [],
    customShapes: Array.isArray(partial.customShapes) ? partial.customShapes : [],
  };
}

export function createDesignFromTemplate(templateId: CardTemplateId): CardDesignConfig {
  const preset = TEMPLATE_PRESETS[templateId] ?? TEMPLATE_PRESETS.fiesta_strip;
  return {
    ...JSON.parse(JSON.stringify(preset.config)),
    id: `design-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    updatedAt: new Date().toISOString(),
  };
}

const STORAGE_KEY = 'grandhall_bingo_recent_designs_v1';

export function loadSavedDesigns(): CardDesignConfig[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return [
        { ...createDesignFromTemplate('fiesta_strip'), id: 'preset-fiesta-1' },
        { ...createDesignFromTemplate('blue_floral'), id: 'preset-floral-1' },
      ];
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map((item) => normalizeDesignConfig(item)) : [];
  } catch {
    return [];
  }
}

export function saveDesignToStorage(design: CardDesignConfig): CardDesignConfig[] {
  const current = loadSavedDesigns();
  const updatedDesign = { ...design, updatedAt: new Date().toISOString() };
  const filtered = current.filter((d) => d.id !== updatedDesign.id);
  const next = [updatedDesign, ...filtered].slice(0, 12);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}

export function deleteDesignFromStorage(designId: string): CardDesignConfig[] {
  const current = loadSavedDesigns();
  const next = current.filter((d) => d.id !== designId);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage error
    }
  }
  return next;
}
