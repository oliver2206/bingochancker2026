export type CardTemplateId = 'fiesta_strip' | 'blue_floral' | 'classic_red' | 'royal_blue';

export type CardFontFamily = 'sans' | 'serif' | 'mono' | 'script';

export type FreeSpaceStyle = 'star' | 'free_text' | 'rings' | 'heart' | 'diamond' | 'custom';

export type CardsPerPage = 1 | 2 | 4;

export type PaperSize = 'letter' | 'a4';

export interface CardLayersVisibility {
  topAccents: boolean;
  logo: boolean;
  cardNumberBox: boolean;
  titleHeader: boolean;
  bingoGrid: boolean;
  footer: boolean;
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
  fontFamily: CardFontFamily;
  numberSize: 'sm' | 'md' | 'lg';
  headerFilled: boolean;
  freeSpaceEnabled: boolean;
  freeSpaceStyle: FreeSpaceStyle;
  freeSpaceCustomText: string;
  borderWidth: 1 | 2 | 3;
  borderRadius: 0 | 6 | 12;
  colors: {
    cardBg: string;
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
      fontFamily: 'sans',
      numberSize: 'md',
      headerFilled: false,
      freeSpaceEnabled: true,
      freeSpaceStyle: 'star',
      freeSpaceCustomText: 'FREE',
      borderWidth: 1,
      borderRadius: 0,
      colors: {
        cardBg: '#FFFFFF',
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
      fontFamily: 'script',
      numberSize: 'md',
      headerFilled: true,
      freeSpaceEnabled: true,
      freeSpaceStyle: 'rings',
      freeSpaceCustomText: 'LOVE',
      borderWidth: 1,
      borderRadius: 6,
      colors: {
        cardBg: '#EFF6FF',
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
      fontFamily: 'serif',
      numberSize: 'lg',
      headerFilled: true,
      freeSpaceEnabled: true,
      freeSpaceStyle: 'free_text',
      freeSpaceCustomText: 'FREE',
      borderWidth: 2,
      borderRadius: 6,
      colors: {
        cardBg: '#FFFDF9',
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
      fontFamily: 'sans',
      numberSize: 'md',
      headerFilled: true,
      freeSpaceEnabled: true,
      freeSpaceStyle: 'diamond',
      freeSpaceCustomText: 'FREE',
      borderWidth: 2,
      borderRadius: 12,
      colors: {
        cardBg: '#F8FAFC',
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
    },
  },
};

export function createDesignFromTemplate(templateId: CardTemplateId): CardDesignConfig {
  const preset = TEMPLATE_PRESETS[templateId];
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
    return Array.isArray(parsed) ? parsed : [];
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
      // Ignore storage quota errors (e.g. large custom logo)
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
