import * as pdfjsLib from 'pdfjs-dist';
import { GState, jsPDF } from 'jspdf';
import {
  COLUMN_RANGES,
  generateRandomCardGrid,
  type BingoCardRecord,
  type BingoGrid,
} from './bingo';
import {
  createDefaultLayout,
  createDesignFromTemplate,
  type CardDesignConfig,
  type CustomCardShape,
  type CustomCardText,
  type PdfExportSettings,
} from './cardDesign';

// Configure PDF.js worker
if (typeof window !== 'undefined') {
  pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;
}

export interface ImportedCardPayload {
  id?: string;
  label: string;
  grid: BingoGrid;
}

function inCol(val: number, col: number): boolean {
  const range = COLUMN_RANGES[col];
  return val >= range.min && val <= range.max;
}

function matchesRowMajor24(nums: number[], start: number): boolean {
  const expectedCols = [
    0, 1, 2, 3, 4,
    0, 1, 2, 3, 4,
    0, 1,    3, 4,
    0, 1, 2, 3, 4,
    0, 1, 2, 3, 4,
  ];
  if (start + 24 > nums.length) return false;
  for (let i = 0; i < 24; i++) {
    if (!inCol(nums[start + i], expectedCols[i])) return false;
  }
  return true;
}

function matchesRowMajor25(nums: number[], start: number): boolean {
  if (start + 25 > nums.length) return false;
  for (let i = 0; i < 25; i++) {
    if (i === 12) {
      if (nums[start + i] !== 0) return false;
    } else {
      if (!inCol(nums[start + i], i % 5)) return false;
    }
  }
  return true;
}

function matchesColMajor24(nums: number[], start: number): boolean {
  const expectedCols = [
    0, 0, 0, 0, 0,
    1, 1, 1, 1, 1,
    2, 2, 2, 2,
    3, 3, 3, 3, 3,
    4, 4, 4, 4, 4,
  ];
  if (start + 24 > nums.length) return false;
  for (let i = 0; i < 24; i++) {
    if (!inCol(nums[start + i], expectedCols[i])) return false;
  }
  return true;
}

function buildGridFrom24RowMajor(nums: number[], start: number): BingoGrid {
  const grid: BingoGrid = Array.from({ length: 5 }, () => Array(5).fill(null));
  let idx = start;
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      if (r === 2 && c === 2) {
        grid[r][c] = null;
      } else {
        grid[r][c] = nums[idx++];
      }
    }
  }
  return grid;
}

function buildGridFrom25RowMajor(nums: number[], start: number): BingoGrid {
  const grid: BingoGrid = Array.from({ length: 5 }, () => Array(5).fill(null));
  let idx = start;
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      const val = nums[idx++];
      grid[r][c] = r === 2 && c === 2 ? null : val;
    }
  }
  return grid;
}

function buildGridFrom24ColMajor(nums: number[], start: number): BingoGrid {
  const grid: BingoGrid = Array.from({ length: 5 }, () => Array(5).fill(null));
  let idx = start;
  for (let c = 0; c < 5; c++) {
    for (let r = 0; r < 5; r++) {
      if (r === 2 && c === 2) {
        grid[r][c] = null;
      } else {
        grid[r][c] = nums[idx++];
      }
    }
  }
  return grid;
}

export async function parseBingoCardsFromFile(file: File): Promise<ImportedCardPayload[]> {
  const extension = file.name.split('.').pop()?.toLowerCase();
  let pageTexts: string[] = [];

  if (extension === 'pdf') {
    const arrayBuffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
    const pdfDoc = await loadingTask.promise;
    for (let i = 1; i <= pdfDoc.numPages; i++) {
      const page = await pdfDoc.getPage(i);
      const text = await page.getTextContent();
      const pageStr = text.items
        .map((item: unknown) =>
          typeof item === 'object' && item !== null && 'str' in item
            ? String((item as { str: unknown }).str)
            : ''
        )
        .join(' ');
      pageTexts.push(pageStr);
    }
  } else {
    pageTexts = [await file.text()];
  }

  const baseName = file.name.replace(/\.[^/.]+$/, '');
  const cards: ImportedCardPayload[] = [];
  let globalCardSeq = 1;

  for (const rawPageText of pageTexts) {
    // Capture explicit serial numbers like 00000001 or CARD-1234 in order
    const serialMatches = [...rawPageText.matchAll(/\b(?:CARD[-\s]*)?(\d{5,10})\b/gi)].map((m) =>
      m[1].replace(/^0+/, '') || '0'
    );

    // Strip out serial numbers (5+ digits), years, and replace FREE with 0
    const sanitized = rawPageText
      .replace(/\b\d{5,}\b/g, ' ')
      .replace(/\bFREE\b/gi, ' 0 ');

    const rawTokens = sanitized.match(/\b\d{1,4}\b/g) || [];
    const numbers = rawTokens
      .map((t) => Number.parseInt(t, 10))
      .filter((n) => n === 0 || (n >= 1 && n <= 75));

    let i = 0;
    let pageCardIdx = 0;
    while (i < numbers.length) {
      if (matchesRowMajor25(numbers, i)) {
        const serial = serialMatches[pageCardIdx];
        cards.push({
          id: serial ? `CARD-${serial}` : undefined,
          label: serial ? `${baseName} #${serial.padStart(4, '0')}` : `${baseName} #${globalCardSeq}`,
          grid: buildGridFrom25RowMajor(numbers, i),
        });
        i += 25;
        pageCardIdx++;
        globalCardSeq++;
      } else if (matchesRowMajor24(numbers, i)) {
        const serial = serialMatches[pageCardIdx];
        cards.push({
          id: serial ? `CARD-${serial}` : undefined,
          label: serial ? `${baseName} #${serial.padStart(4, '0')}` : `${baseName} #${globalCardSeq}`,
          grid: buildGridFrom24RowMajor(numbers, i),
        });
        i += 24;
        pageCardIdx++;
        globalCardSeq++;
      } else if (matchesColMajor24(numbers, i)) {
        const serial = serialMatches[pageCardIdx];
        cards.push({
          id: serial ? `CARD-${serial}` : undefined,
          label: serial ? `${baseName} #${serial.padStart(4, '0')}` : `${baseName} #${globalCardSeq}`,
          grid: buildGridFrom24ColMajor(numbers, i),
        });
        i += 24;
        pageCardIdx++;
        globalCardSeq++;
      } else {
        i++;
      }
    }
  }

  // Fallback for loose TXT/CSV number lists without strict BINGO column order
  if (cards.length === 0) {
    const joined = pageTexts.join(' ').replace(/\bFREE\b/gi, ' 0 ').replace(/\b\d{5,}\b/g, ' ');
    const fallbackNums = (joined.match(/\b\d+\b/g) || [])
      .map((t) => Number.parseInt(t, 10))
      .filter((n) => n === 0 || (n >= 1 && n <= 75));

    let chunkIndex = 0;
    while (chunkIndex + 20 <= fallbackNums.length) {
      const grid: BingoGrid = Array.from({ length: 5 }, () => Array(5).fill(null));
      let numIdx = chunkIndex;
      const template = generateRandomCardGrid(globalCardSeq * 31);
      for (let r = 0; r < 5; r++) {
        for (let c = 0; c < 5; c++) {
          if (r === 2 && c === 2) {
            grid[r][c] = null;
            if (numIdx < fallbackNums.length && fallbackNums[numIdx] === 0) numIdx++;
          } else if (numIdx < fallbackNums.length) {
            const val = fallbackNums[numIdx++];
            grid[r][c] = val >= 1 && val <= 75 ? val : template[r][c];
          } else {
            grid[r][c] = template[r][c];
          }
        }
      }
      cards.push({
        label: `${baseName} #${globalCardSeq}`,
        grid,
      });
      globalCardSeq++;
      chunkIndex += 24;
    }
  }

  return cards;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = Number.parseInt(full, 16);
  if (Number.isNaN(num)) return [20, 25, 35];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function drawVectorStar(pdf: jsPDF, cx: number, cy: number, outerR: number, colorHex: string) {
  const innerR = outerR * 0.42;
  const pts: [number, number][] = [];
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? outerR : innerR;
    pts.push([cx + Math.cos(angle) * r, cy + Math.sin(angle) * r]);
  }
  const relLines: [number, number][] = [];
  for (let i = 1; i < pts.length; i++) {
    relLines.push([pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]]);
  }
  const [r, g, b] = hexToRgb(colorHex);
  pdf.setFillColor(r, g, b);
  pdf.lines(relLines, pts[0][0], pts[0][1], [1, 1], 'F', true);
}

function drawVectorDiamond(pdf: jsPDF, cx: number, cy: number, radius: number, colorHex: string) {
  const [r, g, b] = hexToRgb(colorHex);
  pdf.setFillColor(r, g, b);
  pdf.lines(
    [
      [radius, radius],
      [-radius, radius],
      [-radius, -radius],
    ],
    cx,
    cy - radius,
    [1, 1],
    'F',
    true
  );
}

function drawVectorRings(pdf: jsPDF, cx: number, cy: number, radius: number, colorHex: string) {
  const [r, g, b] = hexToRgb(colorHex);
  pdf.setDrawColor(r, g, b);
  pdf.setLineWidth(0.5);
  pdf.circle(cx - radius * 0.42, cy, radius * 0.55, 'S');
  pdf.circle(cx + radius * 0.42, cy, radius * 0.55, 'S');
}

function drawVectorHeart(pdf: jsPDF, cx: number, cy: number, size: number, colorHex: string) {
  const [r, g, b] = hexToRgb(colorHex);
  pdf.setFillColor(r, g, b);
  const offset = size * 0.36;
  const rad = size * 0.42;
  pdf.circle(cx - offset, cy - offset * 0.4, rad, 'F');
  pdf.circle(cx + offset, cy - offset * 0.4, rad, 'F');
  pdf.lines(
    [
      [size * 1.56, 0],
      [-size * 0.78, size * 0.95],
    ],
    cx - size * 0.78,
    cy - offset * 0.1,
    [1, 1],
    'F',
    true
  );
}

function withPdfOpacity(pdf: jsPDF, opacity: number | undefined, drawFn: () => void) {
  const op = opacity ?? 1;
  if (op >= 0.99) {
    drawFn();
    return;
  }
  const clamped = Math.max(0.05, Math.min(1, op));
  let saved = false;
  try {
    pdf.saveGraphicsState();
    saved = true;
    pdf.setGState(new GState({ opacity: clamped }));
    drawFn();
  } catch {
    drawFn();
  } finally {
    if (saved) {
      try {
        pdf.restoreGraphicsState();
      } catch {
        // Ignore restore failure
      }
    }
  }
}

function drawCustomShapeOnPdf(
  pdf: jsPDF,
  shape: CustomCardShape,
  cardX: number,
  cardY: number,
  cardW: number,
  cardH: number,
  scale: number
) {
  withPdfOpacity(pdf, shape.opacity, () => {
    const cx = cardX + (shape.x / 100) * cardW;
    const cy = cardY + (shape.y / 100) * cardH;
    const sw = (shape.w / 100) * cardW;
    const sh = (shape.h / 100) * cardH;

    const [fR, fG, fB] = hexToRgb(shape.fillColor || '#2563EB');
    const [sR, sG, sB] = hexToRgb(shape.strokeColor || '#1E40AF');
    const strokeMm = Math.max(0, shape.strokeWidth * 0.28 * scale);

    if (shape.kind === 'line') {
      pdf.setDrawColor(sR, sG, sB);
      pdf.setLineWidth(Math.max(0.25 * scale, strokeMm));
      pdf.line(cx - sw / 2, cy, cx + sw / 2, cy);
      return;
    }

    const hasFill = Boolean(shape.fillEnabled);
    const hasStroke = shape.strokeWidth > 0;
    if (!hasFill && !hasStroke) return;

    const style = hasFill && hasStroke ? 'FD' : hasFill ? 'F' : 'S';
    if (hasFill) pdf.setFillColor(fR, fG, fB);
    if (hasStroke) {
      pdf.setDrawColor(sR, sG, sB);
      pdf.setLineWidth(Math.max(0.2 * scale, strokeMm));
    }

    if (shape.kind === 'circle') {
      pdf.ellipse(cx, cy, sw / 2, sh / 2, style);
      return;
    }

    const rad = Math.min(sw / 2, sh / 2, (shape.borderRadius || 0) * 0.3 * scale);
    pdf.roundedRect(cx - sw / 2, cy - sh / 2, sw, sh, rad, rad, style);
  });
}

function drawCustomTextOnPdf(
  pdf: jsPDF,
  ct: CustomCardText,
  pdfFont: string,
  cardX: number,
  cardY: number,
  cardW: number,
  cardH: number,
  scale: number
) {
  const content = (ct.text || '').trim();
  if (!content) return;

  withPdfOpacity(pdf, ct.opacity, () => {
    const cx = cardX + (ct.x / 100) * cardW;
    const cy = cardY + (ct.y / 100) * cardH;
    const tw = (ct.w / 100) * cardW;
    const [tR, tG, tB] = hexToRgb(ct.color || '#141923');
    const fontStyle =
      ct.bold && ct.italic ? 'bolditalic' : ct.bold ? 'bold' : ct.italic ? 'italic' : 'normal';
    const fontSizePt = Math.max(5, ct.fontSize * 0.72) * scale;

    pdf.setFont(pdfFont, fontStyle);
    pdf.setFontSize(fontSizePt);
    pdf.setTextColor(tR, tG, tB);

    const anchorX =
      ct.align === 'left' ? cx - tw / 2 : ct.align === 'right' ? cx + tw / 2 : cx;
    const lines = pdf.splitTextToSize(content, Math.max(8, tw)) as string[];
    const lineHeightMm = fontSizePt * 0.42;
    const startY = cy - ((lines.length - 1) * lineHeightMm) / 2 + fontSizePt * 0.12;
    pdf.text(lines, anchorX, startY, {
      align: ct.align || 'center',
      maxWidth: Math.max(8, tw),
    });
  });
}

function drawStyledCardOnPdf(
  pdf: jsPDF,
  design: CardDesignConfig,
  cardSerialText: string,
  grid: BingoGrid,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const scale = w / 90; // base width ~90mm
  const layout = design.layout ?? createDefaultLayout(design.headerLayout);
  const customShapes = Array.isArray(design.customShapes) ? design.customShapes : [];
  const customTexts = Array.isArray(design.customTexts) ? design.customTexts : [];

  // Card surface
  const [bgR, bgG, bgB] = hexToRgb(design.colors.cardBg);
  pdf.setFillColor(bgR, bgG, bgB);
  pdf.setDrawColor(210, 210, 206);
  pdf.setLineWidth(0.3);
  pdf.roundedRect(x, y, w, h, design.borderRadius * 0.35 * scale, design.borderRadius * 0.35 * scale, 'FD');

  if (design.backgroundImageUrl) {
    withPdfOpacity(pdf, design.backgroundOpacity, () => {
      try {
        const bgFmt =
          design.backgroundImageUrl!.startsWith('data:image/jpeg') ||
          design.backgroundImageUrl!.startsWith('data:image/jpg')
            ? 'JPEG'
            : 'PNG';
        pdf.addImage(design.backgroundImageUrl!, bgFmt, x, y, w, h);
      } catch {
        // Fallback safely if image format is incompatible
      }
    });
  }

  // Custom Shapes (Back layer)
  for (const shape of customShapes) {
    if (shape.zLayer === 'back') {
      drawCustomShapeOnPdf(pdf, shape, x, y, w, h, scale);
    }
  }

  // Top decorative accents
  if (design.layers.topAccents) {
    withPdfOpacity(pdf, layout.topAccents.opacity, () => {
      const accCenterX = x + (layout.topAccents.x / 100) * w;
      const accCenterY = y + (layout.topAccents.y / 100) * h;
      const accW = (layout.topAccents.w / 100) * w;
      const accLeft = accCenterX - accW / 2;

      if (design.templateId === 'blue_floral') {
        const [hR, hG, hB] = hexToRgb(design.colors.headerColor);
        pdf.setFillColor(hR, hG, hB);
        for (let i = 0; i < 4; i++) {
          pdf.circle(accLeft + 2 * scale + i * 3.2 * scale, accCenterY, 1.15 * scale, 'F');
          pdf.circle(accLeft + accW - 2 * scale - i * 3.2 * scale, accCenterY, 1.15 * scale, 'F');
        }
      } else {
        const dotPalette: [number, number, number][] = [
          [234, 179, 8],
          [59, 130, 246],
          [200, 30, 30],
          [236, 72, 153],
          [109, 40, 217],
          [16, 185, 129],
        ];
        for (let i = 0; i < 10; i++) {
          const [dr, dg, db] = dotPalette[i % dotPalette.length];
          pdf.setFillColor(dr, dg, db);
          const dx = accLeft + 2 * scale + i * ((accW - 4 * scale) / 9);
          const dy = accCenterY + (i % 2 === 0 ? -0.6 * scale : 0.7 * scale);
          pdf.circle(dx, dy, 1.05 * scale, 'F');
        }
      }
    });
  }

  const pdfFont =
    design.fontFamily === 'serif' || design.fontFamily === 'script'
      ? 'times'
      : design.fontFamily === 'mono'
        ? 'courier'
        : 'helvetica';

  // Logo badge
  if (design.layers.logo) {
    withPdfOpacity(pdf, layout.logo.opacity, () => {
      const logoCenterX = x + (layout.logo.x / 100) * w;
      const logoCenterY = y + (layout.logo.y / 100) * h;
      const logoDia = (layout.logo.w / 100) * w;
      const logoRad = logoDia / 2;

      if (design.logoDataUrl) {
        try {
          const logoFmt =
            design.logoDataUrl.startsWith('data:image/jpeg') ||
            design.logoDataUrl.startsWith('data:image/jpg')
              ? 'JPEG'
              : 'PNG';
          pdf.addImage(
            design.logoDataUrl,
            logoFmt,
            logoCenterX - logoRad,
            logoCenterY - logoRad,
            logoDia,
            logoDia
          );
        } catch {
          const [tR, tG, tB] = hexToRgb(design.colors.titleColor);
          pdf.setDrawColor(tR, tG, tB);
          pdf.setLineWidth(0.45 * scale);
          pdf.circle(logoCenterX, logoCenterY, logoRad, 'S');
        }
      } else {
        const [tR, tG, tB] = hexToRgb(design.colors.titleColor);
        pdf.setDrawColor(tR, tG, tB);
        pdf.setLineWidth(0.45 * scale);
        pdf.circle(logoCenterX, logoCenterY, logoRad, 'S');
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(Math.max(4.5, logoDia * 0.45));
        pdf.setTextColor(tR, tG, tB);
        pdf.text(design.logoText.slice(0, 8), logoCenterX, logoCenterY + 1.1 * scale, {
          align: 'center',
        });
      }
    });
  }

  // Title & Subtitle
  if (design.layers.titleHeader) {
    withPdfOpacity(pdf, layout.titleHeader.opacity, () => {
      const titleX = x + (layout.titleHeader.x / 100) * w;
      const titleCenterY = y + (layout.titleHeader.y / 100) * h;
      const [tR, tG, tB] = hexToRgb(design.colors.titleColor);
      pdf.setFont(pdfFont, design.fontFamily === 'script' ? 'italic' : 'bold');
      pdf.setFontSize(Math.max(7, design.titleSize * 0.72) * scale);
      pdf.setTextColor(tR, tG, tB);
      pdf.text(design.title.slice(0, 32), titleX, titleCenterY - 0.6 * scale, { align: 'center' });

      const [sR, sG, sB] = hexToRgb(design.colors.subtitleColor);
      pdf.setFont(pdfFont, 'normal');
      pdf.setFontSize(Math.max(5, design.subtitleSize * 0.68) * scale);
      pdf.setTextColor(sR, sG, sB);
      pdf.text(design.subtitle.slice(0, 36), titleX, titleCenterY + 3.4 * scale, { align: 'center' });
    });
  }

  // Serial Number Box (CARD NO.)
  if (design.layers.cardNumberBox) {
    withPdfOpacity(pdf, layout.cardNumberBox.opacity, () => {
      const boxW = (layout.cardNumberBox.w / 100) * w;
      const boxH = 7.2 * scale;
      const boxCenterX = x + (layout.cardNumberBox.x / 100) * w;
      const boxCenterY = y + (layout.cardNumberBox.y / 100) * h;
      const boxX = boxCenterX - boxW / 2;
      const boxY = boxCenterY - boxH / 2 - 1.2 * scale;

      pdf.setFillColor(255, 255, 255);
      pdf.setDrawColor(20, 25, 35);
      pdf.setLineWidth(0.4 * scale);
      pdf.rect(boxX, boxY, boxW, boxH, 'FD');

      pdf.setFont('courier', 'bold');
      pdf.setFontSize(8.8 * scale);
      pdf.setTextColor(20, 25, 35);
      pdf.text(cardSerialText, boxX + boxW / 2, boxY + 4.8 * scale, { align: 'center' });

      const [tR, tG, tB] = hexToRgb(design.colors.titleColor);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(5.5 * scale);
      pdf.setTextColor(tR, tG, tB);
      pdf.text('CARD NO.', boxX + boxW, boxY + boxH + 3.3 * scale, { align: 'right' });
    });
  }

  // BINGO 5x5 Grid
  if (design.layers.bingoGrid) {
    withPdfOpacity(pdf, layout.bingoGrid.opacity, () => {
      const gridCenterX = x + (layout.bingoGrid.x / 100) * w;
      const gridCenterY = y + (layout.bingoGrid.y / 100) * h;
      const gridW = (layout.bingoGrid.w / 100) * w;
      const gridH = ((layout.bingoGrid.h ?? 55) / 100) * h;
      const gridLeft = gridCenterX - gridW / 2;
      const gridTop = gridCenterY - gridH / 2;
      const cellW = gridW / 5;
      const headerRowH = gridH * (0.88 / 5.88);
      const cellH = gridH * (1 / 5.88);

      const [bR, bG, bB] = hexToRgb(design.colors.borderColor);
      const [cellR, cellG, cellB] = hexToRgb(design.colors.cellBg || '#FFFFFF');
      const [hdrR, hdrG, hdrB] = hexToRgb(design.colors.headerColor);
      const [hdrTxtR, hdrTxtG, hdrTxtB] = hexToRgb(design.colors.headerTextColor);
      const [numR, numG, numB] = hexToRgb(design.colors.numberColor);

      pdf.setDrawColor(bR, bG, bB);
      pdf.setLineWidth(design.borderWidth * 0.25 * scale);

      // Header Row (B I N G O)
      for (let c = 0; c < 5; c++) {
        const cx = gridLeft + c * cellW;
        if (design.headerFilled) {
          pdf.setFillColor(hdrR, hdrG, hdrB);
          pdf.rect(cx, gridTop, cellW, headerRowH, 'FD');
          pdf.setTextColor(hdrTxtR, hdrTxtG, hdrTxtB);
        } else {
          pdf.setFillColor(cellR, cellG, cellB);
          pdf.rect(cx, gridTop, cellW, headerRowH, 'FD');
          pdf.setTextColor(hdrR, hdrG, hdrB);
        }
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(Math.min(16, headerRowH * 1.35));
        pdf.text(design.bingoLetters[c] || 'B', cx + cellW / 2, gridTop + headerRowH * 0.7, {
          align: 'center',
        });
      }

      // 5x5 Number Cells
      const numberFontSize =
        design.numberSize === 'lg' ? 14.5 * scale : design.numberSize === 'sm' ? 10.5 * scale : 12.5 * scale;

      for (let r = 0; r < 5; r++) {
        for (let c = 0; c < 5; c++) {
          const cx = gridLeft + c * cellW;
          const cy = gridTop + headerRowH + r * cellH;
          pdf.setFillColor(cellR, cellG, cellB);
          pdf.setDrawColor(bR, bG, bB);
          pdf.rect(cx, cy, cellW, cellH, 'FD');

          const centerX = cx + cellW / 2;
          const centerY = cy + cellH / 2;

          if (r === 2 && c === 2 && design.freeSpaceEnabled) {
            if (design.freeSpaceStyle === 'star') {
              drawVectorStar(pdf, centerX, centerY, Math.min(cellW, cellH) * 0.34, design.colors.freeSpaceColor);
            } else if (design.freeSpaceStyle === 'diamond') {
              drawVectorDiamond(pdf, centerX, centerY, Math.min(cellW, cellH) * 0.3, design.colors.freeSpaceColor);
            } else if (design.freeSpaceStyle === 'rings') {
              drawVectorRings(pdf, centerX, centerY, Math.min(cellW, cellH) * 0.28, design.colors.freeSpaceColor);
            } else if (design.freeSpaceStyle === 'heart') {
              drawVectorHeart(pdf, centerX, centerY, Math.min(cellW, cellH) * 0.32, design.colors.freeSpaceColor);
            } else {
              const [fR, fG, fB] = hexToRgb(design.colors.freeSpaceColor);
              pdf.setFont('helvetica', 'bold');
              pdf.setFontSize(8 * scale);
              pdf.setTextColor(fR, fG, fB);
              const txt =
                design.freeSpaceStyle === 'custom'
                  ? design.freeSpaceCustomText.slice(0, 6) || 'FREE'
                  : 'FREE';
              pdf.text(txt, centerX, centerY + 1.8 * scale, { align: 'center' });
            }
          } else {
            const val = grid[r][c];
            if (val !== null) {
              pdf.setFont(pdfFont, 'bold');
              pdf.setFontSize(numberFontSize);
              pdf.setTextColor(numR, numG, numB);
              pdf.text(String(val), centerX, centerY + numberFontSize * 0.14, {
                align: 'center',
              });
            }
          }
        }
      }
    });
  }

  // Footer
  if (design.layers.footer) {
    withPdfOpacity(pdf, layout.footer.opacity, () => {
      const footerCenterX = x + (layout.footer.x / 100) * w;
      const footerY = y + (layout.footer.y / 100) * h + 1.1 * scale;
      const footerW = (layout.footer.w / 100) * w;
      const [ftR, ftG, ftB] = hexToRgb(design.colors.footerColor);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(Math.max(5, design.footerSize * 0.68) * scale);
      pdf.setTextColor(ftR, ftG, ftB);
      pdf.text(design.footerText.slice(0, 38), footerCenterX, footerY, { align: 'center' });

      if (design.layers.topAccents && design.footerText.length <= 18) {
        const miniPalette: [number, number, number][] = [
          [236, 72, 153],
          [59, 130, 246],
          [234, 179, 8],
          [200, 30, 30],
        ];
        for (let i = 0; i < 4; i++) {
          const [mr, mg, mb] = miniPalette[i];
          pdf.setFillColor(mr, mg, mb);
          pdf.circle(footerCenterX - footerW / 2 + 3 * scale + i * 2.5 * scale, footerY - 0.8 * scale, 0.7 * scale, 'F');
          pdf.circle(footerCenterX + footerW / 2 - 3 * scale - i * 2.5 * scale, footerY - 0.8 * scale, 0.7 * scale, 'F');
        }
      }
    });
  }

  // Custom Uploaded Overlay Images / Stickers
  if (Array.isArray(design.customImages) && design.customImages.length > 0) {
    for (const img of design.customImages) {
      withPdfOpacity(pdf, img.opacity, () => {
        try {
          const imgW = (img.width / 336) * w;
          const aspect = img.aspectRatio && img.aspectRatio > 0 ? img.aspectRatio : 1;
          const imgH = img.rounded ? imgW : imgW / aspect;
          const cx = x + (img.x / 100) * w;
          const cy = y + (img.y / 100) * h;
          const fmt =
            img.dataUrl.startsWith('data:image/jpeg') || img.dataUrl.startsWith('data:image/jpg')
              ? 'JPEG'
              : 'PNG';
          pdf.addImage(img.dataUrl, fmt, cx - imgW / 2, cy - imgH / 2, imgW, imgH);
        } catch {
          // Ignore incompatible image encoding
        }
      });
    }
  }

  // Custom Freeform Text Layers
  for (const ct of customTexts) {
    drawCustomTextOnPdf(pdf, ct, pdfFont, x, y, w, h, scale);
  }

  // Custom Shapes (Front layer)
  for (const shape of customShapes) {
    if (shape.zLayer === 'front') {
      drawCustomShapeOnPdf(pdf, shape, x, y, w, h, scale);
    }
  }
}

export async function generateStyledBingoPdf(
  design: CardDesignConfig,
  exportSettings: PdfExportSettings,
  onProgress?: (done: number, total: number) => void,
  existingCards?: BingoCardRecord[]
): Promise<void> {
  const total = existingCards
    ? existingCards.length
    : Math.min(Math.max(1, Math.floor(exportSettings.count)), 30000);

  const format = exportSettings.paperSize === 'a4' ? 'a4' : 'letter';
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format,
    compress: true,
  });

  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const perPage = exportSettings.cardsPerPage;

  for (let i = 0; i < total; i++) {
    const slot = i % perPage;
    if (i > 0 && slot === 0) {
      pdf.addPage();
    }

    const seq = exportSettings.startNumber + i;
    const cardRecord = existingCards?.[i];
    const serialText = cardRecord
      ? cardRecord.id.replace(/^CARD-/, '').padStart(8, '0')
      : String(seq).padStart(8, '0');
    const grid = cardRecord ? cardRecord.grid : generateRandomCardGrid(seq * 7919 + 42);

    let cardX = 0;
    let cardY = 0;
    let cardW = 90;
    let cardH = 154;

    if (perPage === 1) {
      cardW = 115;
      cardH = 197;
      cardX = (pageW - cardW) / 2;
      cardY = (pageH - cardH) / 2;
    } else if (perPage === 2) {
      cardW = 92;
      cardH = 158;
      const gapX = (pageW - cardW * 2) / 3;
      cardX = gapX + slot * (cardW + gapX);
      cardY = (pageH - cardH) / 2;
    } else {
      // 4 per page (2x2 grid)
      const col = slot % 2;
      const row = Math.floor(slot / 2);
      cardW = 76;
      cardH = 128;
      const gapX = (pageW - cardW * 2) / 3;
      const gapY = (pageH - cardH * 2) / 3;
      cardX = gapX + col * (cardW + gapX);
      cardY = gapY + row * (cardH + gapY);
    }

    drawStyledCardOnPdf(pdf, design, serialText, grid, cardX, cardY, cardW, cardH);

    if ((i + 1) % 50 === 0 || i + 1 === total) {
      if (onProgress) onProgress(i + 1, total);
      // Yield to browser UI thread so progress bar updates cleanly up to 10k cards
      await new Promise((resolve) => window.setTimeout(resolve, 0));
    }
  }

  const safeSlug = (design.name || 'bingo-cards')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  pdf.save(`${safeSlug || 'bingo-cards'}-${total}-cards.pdf`);
}

export function exportCardsPdf(
  cardsToExport: BingoCardRecord[],
  eventTitle = 'GRAND HALL BINGO',
  subtitle = 'FIESTA 2025'
) {
  const baseDesign = createDesignFromTemplate('fiesta_strip');
  baseDesign.title = eventTitle;
  baseDesign.subtitle = subtitle;
  void generateStyledBingoPdf(
    baseDesign,
    {
      count: cardsToExport.length,
      startNumber: 1,
      cardsPerPage: 2,
      paperSize: 'letter',
      prefix: 'CARD-',
    },
    undefined,
    cardsToExport
  );
}
