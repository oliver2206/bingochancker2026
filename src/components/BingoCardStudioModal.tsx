import React, { useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  FilePlus,
  Grid,
  Home,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  MousePointer,
  Palette,
  Ruler,
  Save,
  Search,
  Shuffle,
  Sparkles,
  Square,
  Star,
  Type,
  Upload,
  X,
} from 'lucide-react';
import { generateRandomCardGrid, type BingoGrid } from '../lib/bingo';
import {
  TEMPLATE_PRESETS,
  createDesignFromTemplate,
  deleteDesignFromStorage,
  loadSavedDesigns,
  saveDesignToStorage,
  type CardDesignConfig,
  type CardFontFamily,
  type CardTemplateId,
  type CardsPerPage,
  type FreeSpaceStyle,
  type PaperSize,
  type PdfExportSettings,
} from '../lib/cardDesign';
import { generateStyledBingoPdf } from '../lib/pdfParser';
import { BingoCardPreview, type DesignerSectionKey } from './BingoCardPreview';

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
  const [sampleGrid, setSampleGrid] = useState<BingoGrid>(() =>
    generateRandomCardGrid(1 * 7919 + 42)
  );
  const [zoom, setZoom] = useState<number>(88);
  const [showRulers, setShowRulers] = useState<boolean>(true);
  const [showAlignGrid, setShowAlignGrid] = useState<boolean>(false);
  const [openSection, setOpenSection] = useState<DesignerSectionKey | null>('page');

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

  if (!open) return null;

  const openTemplateInEditor = (templateId: CardTemplateId) => {
    const next = createDesignFromTemplate(templateId);
    setDesign(next);
    setSampleGrid(generateRandomCardGrid(1 * 7919 + 42));
    setStudioView('editor');
    setOpenSection('text');
  };

  const openSavedInEditor = (saved: CardDesignConfig) => {
    setDesign(JSON.parse(JSON.stringify(saved)));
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
        setDesign((prev) => ({
          ...prev,
          logoDataUrl: result,
          layers: { ...prev.layers, logo: true },
        }));
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleGeneratePdf = async () => {
    if (generatingPdf) return;
    const safeCount = Math.min(Math.max(1, Math.floor(exportSettings.count)), 10000);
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

  const toggleAccordion = (section: DesignerSectionKey) => {
    setOpenSection((prev) => (prev === section ? null : section));
  };

  const visibleLayerCount = Object.values(design.layers).filter(Boolean).length;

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
          {/* Left Navigation Rail */}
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

          {/* Main Home Workspace */}
          <div className="flex-1 overflow-y-auto bg-[#202023] p-6 sm:p-8">
            <div className="mx-auto max-w-[1120px] space-y-8">
              {/* Featured Banner */}
              <div className="flex flex-col justify-between gap-6 rounded-xl border border-[#333336] bg-[#27272A] p-6 md:flex-row md:items-center">
                <div className="max-w-lg">
                  <h2 className="font-display text-2xl font-bold tracking-tight text-white">
                    Bingo Card Designer &amp; PDF Studio
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-[#A1A1AA]">
                    Customize templates, upload your logo, edit titles, colors, grid size, and free space icon — then generate up to 10,000 unique, checker-readable PDF cards.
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

              {/* Recent Designs */}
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

              {/* Templates Gallery */}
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
        /* INTERACTIVE CARD DESIGNER EDITOR VIEW */
        <div className="flex h-full flex-col overflow-hidden">
          {/* Top Studio Header Bar */}
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#333336] bg-[#18181A] px-4 py-2.5">
            <div className="flex items-center gap-3">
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
                className="w-44 sm:w-56 rounded-md border border-[#3F3F46] bg-[#27272A] px-2.5 py-1.5 text-xs font-semibold text-white focus:border-[#60A5FA] focus:outline-none"
              />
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

              <select
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                aria-label="Canvas zoom"
                className="rounded-md border border-[#3F3F46] bg-[#27272A] px-2 py-1.5 text-xs font-semibold text-[#E5E7EB] focus:outline-none cursor-pointer"
              >
                <option value={70}>70%</option>
                <option value={88}>88%</option>
                <option value={100}>100%</option>
                <option value={115}>115%</option>
              </select>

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

          {/* Main Editor Workspace: Left Tool Rail + Center Canvas + Right Inspector */}
          <div className="flex flex-1 overflow-hidden">
            {/* Left Vertical Tool Rail */}
            <aside className="flex w-12 shrink-0 flex-col items-center gap-1.5 border-r border-[#333336] bg-[#242426] py-3">
              {[
                { id: 'page' as DesignerSectionKey, icon: MousePointer, label: 'Page & Export' },
                { id: 'text' as DesignerSectionKey, icon: Type, label: 'Text Style' },
                { id: 'grid' as DesignerSectionKey, icon: Square, label: 'Grid & Borders' },
                { id: 'logo' as DesignerSectionKey, icon: ImageIcon, label: 'Logo & Graphics' },
                { id: 'colors' as DesignerSectionKey, icon: Palette, label: 'Color & Swatches' },
                { id: 'free_space' as DesignerSectionKey, icon: Star, label: 'Free Space' },
                { id: 'layers' as DesignerSectionKey, icon: Layers, label: 'Layers' },
              ].map((tool) => {
                const Icon = tool.icon;
                const active = openSection === tool.id;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    title={tool.label}
                    aria-label={tool.label}
                    onClick={() => setOpenSection(tool.id)}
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
                title="Toggle Rulers & Guides"
                aria-label="Toggle Rulers and Guides"
                onClick={() => setShowRulers((v) => !v)}
                className={`flex h-9 w-9 items-center justify-center rounded-md transition-colors cursor-pointer ${
                  showRulers
                    ? 'bg-[#3F3F46] text-white'
                    : 'text-[#9CA3AF] hover:bg-[#303034] hover:text-white'
                }`}
              >
                <Ruler className="h-4 w-4" />
              </button>
            </aside>

            {/* Center Canvas Viewport */}
            <div className="relative flex flex-1 flex-col overflow-hidden bg-[#333336]">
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

              <div className="relative flex flex-1 overflow-auto">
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
                      selectedSection={openSection}
                      onSelectSection={(sec) => setOpenSection(sec)}
                    />
                  </div>
                </div>
              </div>

              {/* Bottom Studio Info Strip */}
              <div className="flex items-center justify-between border-t border-[#454549] bg-[#242426] px-4 py-1.5 text-[11px] font-mono text-[#A1A1AA] tabular-nums">
                <span>
                  {zoom}% · 336 × 576 px · {visibleLayerCount} layers visible
                </span>
                <span>
                  {progressText || `Ready · Click any part of the card to edit`}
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
                    Generate &amp; Export PDF (1–10k)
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
                        Total Cards to Generate (1 – 10,000)
                      </label>
                      <input
                        id="studio-export-count"
                        type="number"
                        min={1}
                        max={10000}
                        value={exportSettings.count}
                        onChange={(e) =>
                          setExportSettings((prev) => ({
                            ...prev,
                            count: Math.min(10000, Math.max(1, Number(e.target.value) || 1)),
                          }))
                        }
                        className="w-full rounded border border-[#3F3F46] bg-[#27272A] px-2.5 py-1.5 font-mono text-xs font-bold text-white focus:border-[#60A5FA] focus:outline-none"
                      />
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {[10, 100, 500, 1000, 5000, 10000].map((n) => (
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
                          Also save generated cards into Live Checker standings (recommended for up to 1,000 active hall cards).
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
                            setDesign((prev) => ({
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

              {/* 3. Logo & Graphics */}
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
                          setDesign((prev) => ({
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
                            setDesign((prev) => ({ ...prev, logoDataUrl: null }))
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
                          setDesign((prev) => ({
                            ...prev,
                            layers: { ...prev.layers, topAccents: e.target.checked },
                          }))
                        }
                        className="accent-[#2563EB]"
                      />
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
                              setDesign((prev) => ({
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
                          ['titleColor', 'Title Accent'],
                          ['headerColor', 'BINGO Header'],
                          ['borderColor', 'Grid Borders'],
                          ['numberColor', 'Grid Numbers'],
                          ['freeSpaceColor', 'Free Space'],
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
                    Text style (many at once)
                  </span>
                  {openSection === 'text' ? (
                    <ChevronDown className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5" />
                  )}
                </button>
                {openSection === 'text' && (
                  <div className="space-y-3 bg-[#1E1E20] px-4 py-3">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[#D4D4D8]">
                        Event Title
                      </label>
                      <input
                        type="text"
                        value={design.title}
                        onChange={(e) =>
                          setDesign((prev) => ({ ...prev, title: e.target.value }))
                        }
                        className="w-full rounded border border-[#3F3F46] bg-[#27272A] px-2.5 py-1.5 text-xs text-white focus:border-[#60A5FA] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[#D4D4D8]">
                        Subtitle / Date
                      </label>
                      <input
                        type="text"
                        value={design.subtitle}
                        onChange={(e) =>
                          setDesign((prev) => ({ ...prev, subtitle: e.target.value }))
                        }
                        className="w-full rounded border border-[#3F3F46] bg-[#27272A] px-2.5 py-1.5 text-xs text-white focus:border-[#60A5FA] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[#D4D4D8]">
                        Footer Text
                      </label>
                      <input
                        type="text"
                        value={design.footerText}
                        onChange={(e) =>
                          setDesign((prev) => ({ ...prev, footerText: e.target.value }))
                        }
                        className="w-full rounded border border-[#3F3F46] bg-[#27272A] px-2.5 py-1.5 text-xs text-white focus:border-[#60A5FA] focus:outline-none"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-[#D4D4D8]">
                          Font Style
                        </label>
                        <select
                          value={design.fontFamily}
                          onChange={(e) =>
                            setDesign((prev) => ({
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
                            setDesign((prev) => ({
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
                            setDesign((prev) => ({ ...prev, headerFilled: false }))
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
                            setDesign((prev) => ({ ...prev, headerFilled: true }))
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
                              setDesign((prev) => ({ ...prev, borderWidth: bw }))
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
                              setDesign((prev) => ({ ...prev, borderRadius: rad }))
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
                          setDesign((prev) => ({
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
                            setDesign((prev) => ({ ...prev, freeSpaceStyle: st }))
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
                    Rulers, Guides &amp; Grid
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
                  </div>
                )}
              </div>

              {/* 9. Layers */}
              <div className="border-b border-[#333336]">
                <button
                  type="button"
                  onClick={() => toggleAccordion('layers')}
                  className="flex w-full items-center justify-between px-4 py-3 text-left font-semibold text-white hover:bg-[#2F2F33] cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Layers className="h-3.5 w-3.5 text-[#9CA3AF]" />
                    Layers
                  </span>
                  {openSection === 'layers' ? (
                    <ChevronDown className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5" />
                  )}
                </button>
                {openSection === 'layers' && (
                  <div className="space-y-1.5 bg-[#1E1E20] px-4 py-3">
                    {(
                      [
                        ['topAccents', 'Top & Footer Accents'],
                        ['logo', 'Logo Stamp'],
                        ['titleHeader', 'Title & Subtitle'],
                        ['cardNumberBox', 'Serial Card No. Box'],
                        ['bingoGrid', 'BINGO 5×5 Grid'],
                        ['footer', 'Footer Text'],
                      ] as const
                    ).map(([layerKey, label]) => {
                      const visible = design.layers[layerKey];
                      return (
                        <button
                          key={layerKey}
                          type="button"
                          onClick={() =>
                            setDesign((prev) => ({
                              ...prev,
                              layers: {
                                ...prev.layers,
                                [layerKey]: !prev.layers[layerKey],
                              },
                            }))
                          }
                          className="flex w-full items-center justify-between rounded bg-[#27272A] px-2.5 py-1.5 text-[11px] text-[#E5E7EB] hover:bg-[#323236] cursor-pointer"
                        >
                          <span>{label}</span>
                          {visible ? (
                            <Eye className="h-3.5 w-3.5 text-[#60A5FA]" />
                          ) : (
                            <EyeOff className="h-3.5 w-3.5 text-[#71717A]" />
                          )}
                        </button>
                      );
                    })}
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
