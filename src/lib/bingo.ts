export type BingoLetter = 'B' | 'I' | 'N' | 'G' | 'O';

export type BingoGrid = (number | null)[][];

export type PatternType =
  | 'LETTER_U'
  | 'LETTER_N'
  | 'ANY_LINE'
  | 'FOUR_CORNERS'
  | 'X_PATTERN'
  | 'PLUS_SIGN'
  | 'OUTER_FRAME'
  | 'BLACKOUT'
  | 'CUSTOM'
  | 'ROW_ONLY'
  | 'COLUMN_ONLY'
  | 'DIAMOND'
  | 'LETTER_H'
  | 'LETTER_Z'
  | 'POSTAGE_STAMP'
  | 'SMALL_SQUARE'
  | 'BLOCK_OF_FOUR'
  | 'T_SHAPE'
  | 'V_SHAPE'
  | 'C_SHAPE';

export type ClaimStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface BingoCardRecord {
  id: string;
  label: string;
  grid: BingoGrid;
  createdAt: string;
}

export interface BingoClaim {
  id: string;
  cardId: string;
  playerName: string;
  grid: BingoGrid;
  isValid: boolean;
  matchedPatternNames: string[];
  missingCount: number;
  status: ClaimStatus;
  submittedAt: string;
}

export interface BingoGameState {
  roundNumber: number;
  roundTitle: string;
  calledNumbers: number[];
  pattern: PatternType;
  customPatternMask: boolean[][];
  freeSpaceEnabled: boolean;
  cards: BingoCardRecord[];
  claims: BingoClaim[];
  updatedAt: string;
}

export interface CardEvaluationResult {
  isValidGrid: boolean;
  gridErrors: string[];
  cellErrors: boolean[][];
  isBingo: boolean;
  matchedMasks: boolean[][];
  winningCellMasks: boolean[][];
  matchedPatternNames: string[];
  closestRemaining: number;
  closestMissingNumbers: number[];
  closestTargetName: string;
  totalMatchedCount: number;
}

export const BINGO_LETTERS: BingoLetter[] = ['B', 'I', 'N', 'G', 'O'];

export const COLUMN_RANGES: Record<number, { letter: BingoLetter; min: number; max: number }> = {
  0: { letter: 'B', min: 1, max: 15 },
  1: { letter: 'I', min: 16, max: 30 },
  2: { letter: 'N', min: 31, max: 45 },
  3: { letter: 'G', min: 46, max: 60 },
  4: { letter: 'O', min: 61, max: 75 },
};

export const PATTERN_OPTIONS: {
  id: PatternType;
  label: string;
  description: string;
}[] = [
  {
    id: 'LETTER_U',
    label: 'Letter U',
    description: 'Left column, bottom row, and right column.',
  },
  {
    id: 'LETTER_N',
    label: 'Letter N',
    description: 'Left column, main diagonal, and right column.',
  },
  {
    id: 'ANY_LINE',
    label: 'Standard Line',
    description: 'Any complete row, column, or main diagonal of 5 squares.',
  },
  {
    id: 'FOUR_CORNERS',
    label: 'Four Corners',
    description: 'All four outer corner squares of the card.',
  },
  {
    id: 'X_PATTERN',
    label: 'Letter X',
    description: 'Both main diagonals intersecting at the center square.',
  },
  {
    id: 'PLUS_SIGN',
    label: 'Plus Sign',
    description: 'Middle row and middle column intersecting at center.',
  },
  {
    id: 'OUTER_FRAME',
    label: 'Outer Frame',
    description: 'All 16 squares along the outer perimeter of the card.',
  },
  {
    id: 'BLACKOUT',
    label: 'Blackout',
    description: 'Every square on the entire 5x5 bingo card.',
  },
  {
    id: 'CUSTOM',
    label: 'Custom Grid',
    description: 'Admin-defined square mask on the 5x5 pattern grid.',
  },
  {
    id: 'DIAMOND',
    label: 'Diamond',
    description: 'Diamond shape connecting card edges around the center.',
  },
  {
    id: 'LETTER_H',
    label: 'Letter H',
    description: 'Left and right columns connected by the middle row.',
  },
  {
    id: 'LETTER_Z',
    label: 'Letter Z',
    description: 'Top row, bottom row, and counter diagonal.',
  },
  {
    id: 'POSTAGE_STAMP',
    label: 'Postage Stamp',
    description: '2x2 block in the top-right corner.',
  },
  {
    id: 'SMALL_SQUARE',
    label: 'Inner Square',
    description: '3x3 square block in the center of the card.',
  },
  {
    id: 'BLOCK_OF_FOUR',
    label: 'Block of Four',
    description: '2x2 square block in the top-left corner.',
  },
  {
    id: 'T_SHAPE',
    label: 'Letter T',
    description: 'Top row and middle column.',
  },
  {
    id: 'V_SHAPE',
    label: 'Letter V',
    description: 'V chevron from top corners down to center.',
  },
  {
    id: 'C_SHAPE',
    label: 'Letter C',
    description: 'Top row, left column, and bottom row.',
  },
];

export function getColumnForNumber(num: number): BingoLetter {
  if (num <= 15) return 'B';
  if (num <= 30) return 'I';
  if (num <= 45) return 'N';
  if (num <= 60) return 'G';
  return 'O';
}

export function formatBall(num: number): string {
  return `${getColumnForNumber(num)}-${num}`;
}

export function createEmptyBooleanGrid(fill = false): boolean[][] {
  return Array.from({ length: 5 }, () => Array.from({ length: 5 }, () => fill));
}

export function createDefaultCustomPattern(): boolean[][] {
  // Default custom shape: Plus sign (+)
  const mask = createEmptyBooleanGrid(false);
  for (let i = 0; i < 5; i++) {
    mask[2][i] = true;
    mask[i][2] = true;
  }
  return mask;
}

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function generateRandomCardGrid(seed?: number): BingoGrid {
  const rand = seed !== undefined ? seededRandom(seed) : Math.random;
  const grid: BingoGrid = Array.from({ length: 5 }, () => Array(5).fill(null));

  for (let col = 0; col < 5; col++) {
    const { min, max } = COLUMN_RANGES[col];
    const pool: number[] = [];
    for (let n = min; n <= max; n++) {
      pool.push(n);
    }
    // Fisher-Yates shuffle
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const tmp = pool[i];
      pool[i] = pool[j];
      pool[j] = tmp;
    }
    for (let row = 0; row < 5; row++) {
      if (row === 2 && col === 2) {
        grid[row][col] = null; // FREE center
      } else {
        grid[row][col] = pool[row];
      }
    }
  }
  return grid;
}

export function validateCardGrid(grid: BingoGrid): {
  valid: boolean;
  errors: string[];
  cellErrors: boolean[][];
} {
  const errors: string[] = [];
  const cellErrors = createEmptyBooleanGrid(false);
  const seen = new Map<number, { row: number; col: number }[]>();

  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 5; col++) {
      const val = grid[row]?.[col];
      if (row === 2 && col === 2 && val === null) {
        continue;
      }
      if (val === null || val === undefined || Number.isNaN(val) || !Number.isInteger(val)) {
        cellErrors[row][col] = true;
        errors.push(`Missing number at ${BINGO_LETTERS[col]} row ${row + 1}`);
        continue;
      }
      const range = COLUMN_RANGES[col];
      if (val < range.min || val > range.max) {
        cellErrors[row][col] = true;
        errors.push(`${val} is outside column ${range.letter} range (${range.min}-${range.max})`);
      }
      const existing = seen.get(val) ?? [];
      existing.push({ row, col });
      seen.set(val, existing);
    }
  }

  for (const [num, coords] of seen.entries()) {
    if (coords.length > 1) {
      errors.push(`Duplicate number ${num} on card`);
      for (const c of coords) {
        cellErrors[c.row][c.col] = true;
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    cellErrors,
  };
}

interface TargetMask {
  name: string;
  mask: boolean[][];
}

export function getWinningTargets(
  pattern: PatternType,
  customPatternMask: boolean[][]
): TargetMask[] {
  const targets: TargetMask[] = [];

  const addRows = () => {
    for (let r = 0; r < 5; r++) {
      const mask = createEmptyBooleanGrid(false);
      for (let c = 0; c < 5; c++) mask[r][c] = true;
      targets.push({ name: `Row ${r + 1}`, mask });
    }
  };

  const addCols = () => {
    for (let c = 0; c < 5; c++) {
      const mask = createEmptyBooleanGrid(false);
      for (let r = 0; r < 5; r++) mask[r][c] = true;
      targets.push({ name: `Column ${BINGO_LETTERS[c]}`, mask });
    }
  };

  const addDiags = () => {
    const d1 = createEmptyBooleanGrid(false);
    const d2 = createEmptyBooleanGrid(false);
    for (let i = 0; i < 5; i++) {
      d1[i][i] = true;
      d2[i][4 - i] = true;
    }
    targets.push({ name: 'Main Diagonal (TL-BR)', mask: d1 });
    targets.push({ name: 'Counter Diagonal (BL-TR)', mask: d2 });
  };

  switch (pattern) {
    case 'LETTER_U': {
      const mask = createEmptyBooleanGrid(false);
      for (let i = 0; i < 5; i++) {
        mask[i][0] = true;
        mask[i][4] = true;
        mask[4][i] = true;
      }
      targets.push({ name: 'Letter U', mask });
      break;
    }
    case 'LETTER_N': {
      const mask = createEmptyBooleanGrid(false);
      for (let i = 0; i < 5; i++) {
        mask[i][0] = true;
        mask[i][i] = true;
        mask[i][4] = true;
      }
      targets.push({ name: 'Letter N', mask });
      break;
    }
    case 'PLUS_SIGN': {
      const mask = createEmptyBooleanGrid(false);
      for (let i = 0; i < 5; i++) {
        mask[2][i] = true;
        mask[i][2] = true;
      }
      targets.push({ name: 'Plus Sign', mask });
      break;
    }
    case 'ANY_LINE':
      addRows();
      addCols();
      addDiags();
      break;
    case 'ROW_ONLY':
      addRows();
      break;
    case 'COLUMN_ONLY':
      addCols();
      break;
    case 'FOUR_CORNERS': {
      const mask = createEmptyBooleanGrid(false);
      mask[0][0] = true;
      mask[0][4] = true;
      mask[4][0] = true;
      mask[4][4] = true;
      targets.push({ name: 'Four Corners', mask });
      break;
    }
    case 'X_PATTERN': {
      const mask = createEmptyBooleanGrid(false);
      for (let i = 0; i < 5; i++) {
        mask[i][i] = true;
        mask[i][4 - i] = true;
      }
      targets.push({ name: 'Letter X', mask });
      break;
    }
    case 'OUTER_FRAME': {
      const mask = createEmptyBooleanGrid(false);
      for (let i = 0; i < 5; i++) {
        mask[0][i] = true;
        mask[4][i] = true;
        mask[i][0] = true;
        mask[i][4] = true;
      }
      targets.push({ name: 'Outer Frame', mask });
      break;
    }
    case 'BLACKOUT': {
      targets.push({ name: 'Blackout', mask: createEmptyBooleanGrid(true) });
      break;
    }
    case 'CUSTOM': {
      const hasAny = customPatternMask.some((row) => row.some(Boolean));
      const mask = hasAny ? customPatternMask : createDefaultCustomPattern();
      targets.push({ name: 'Custom Grid', mask });
      break;
    }
    case 'DIAMOND': {
      const mask = createEmptyBooleanGrid(false);
      mask[0][2] = true;
      mask[1][1] = true;
      mask[1][3] = true;
      mask[2][0] = true;
      mask[2][4] = true;
      mask[3][1] = true;
      mask[3][3] = true;
      mask[4][2] = true;
      targets.push({ name: 'Diamond', mask });
      break;
    }
    case 'LETTER_H': {
      const mask = createEmptyBooleanGrid(false);
      for (let i = 0; i < 5; i++) {
        mask[i][0] = true;
        mask[i][4] = true;
        mask[2][i] = true;
      }
      targets.push({ name: 'Letter H', mask });
      break;
    }
    case 'LETTER_Z': {
      const mask = createEmptyBooleanGrid(false);
      for (let c = 0; c < 5; c++) {
        mask[0][c] = true;
        mask[4][c] = true;
      }
      for (let i = 0; i < 5; i++) {
        mask[i][4 - i] = true;
      }
      targets.push({ name: 'Letter Z', mask });
      break;
    }
    case 'POSTAGE_STAMP': {
      const mask = createEmptyBooleanGrid(false);
      mask[0][3] = true;
      mask[0][4] = true;
      mask[1][3] = true;
      mask[1][4] = true;
      targets.push({ name: 'Postage Stamp', mask });
      break;
    }
    case 'SMALL_SQUARE': {
      const mask = createEmptyBooleanGrid(false);
      for (let r = 1; r <= 3; r++) {
        for (let c = 1; c <= 3; c++) {
          mask[r][c] = true;
        }
      }
      targets.push({ name: 'Inner Square', mask });
      break;
    }
    case 'BLOCK_OF_FOUR': {
      const mask = createEmptyBooleanGrid(false);
      mask[0][0] = true;
      mask[0][1] = true;
      mask[1][0] = true;
      mask[1][1] = true;
      targets.push({ name: 'Block of Four', mask });
      break;
    }
    case 'T_SHAPE': {
      const mask = createEmptyBooleanGrid(false);
      for (let c = 0; c < 5; c++) mask[0][c] = true;
      for (let r = 0; r < 5; r++) mask[r][2] = true;
      targets.push({ name: 'Letter T', mask });
      break;
    }
    case 'V_SHAPE': {
      const mask = createEmptyBooleanGrid(false);
      mask[0][0] = true; mask[1][1] = true; mask[2][2] = true; mask[3][3] = true; mask[4][4] = true;
      mask[0][4] = true; mask[1][3] = true;
      targets.push({ name: 'Letter V', mask });
      break;
    }
    case 'C_SHAPE': {
      const mask = createEmptyBooleanGrid(false);
      for (let c = 0; c < 5; c++) {
        mask[0][c] = true;
        mask[4][c] = true;
      }
      for (let r = 0; r < 5; r++) {
        mask[r][0] = true;
      }
      targets.push({ name: 'Letter C', mask });
      break;
    }
  }

  return targets;
}

export function getPatternPreviewMask(
  pattern: PatternType,
  customPatternMask: boolean[][]
): boolean[][] {
  if (pattern === 'ANY_LINE') {
    const mask = createEmptyBooleanGrid(false);
    for (let c = 0; c < 5; c++) mask[2][c] = true;
    return mask;
  }
  if (pattern === 'ROW_ONLY') {
    const mask = createEmptyBooleanGrid(false);
    for (let c = 0; c < 5; c++) mask[1][c] = true;
    return mask;
  }
  if (pattern === 'COLUMN_ONLY') {
    const mask = createEmptyBooleanGrid(false);
    for (let r = 0; r < 5; r++) mask[r][2] = true;
    return mask;
  }
  const targets = getWinningTargets(pattern, customPatternMask);
  return targets[0]?.mask ?? createEmptyBooleanGrid(false);
}

export function evaluateCard(
  grid: BingoGrid,
  calledNumbers: number[],
  pattern: PatternType,
  customPatternMask: boolean[][],
  freeSpaceEnabled: boolean
): CardEvaluationResult {
  const validation = validateCardGrid(grid);
  const calledSet = new Set(calledNumbers);
  const matchedMasks = createEmptyBooleanGrid(false);
  const winningCellMasks = createEmptyBooleanGrid(false);
  let totalMatchedCount = 0;

  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      const val = grid[r]?.[c] ?? null;
      if (r === 2 && c === 2 && val === null) {
        if (freeSpaceEnabled) {
          matchedMasks[r][c] = true;
        }
      } else if (val !== null && calledSet.has(val)) {
        matchedMasks[r][c] = true;
        totalMatchedCount++;
      }
    }
  }

  const targets = getWinningTargets(pattern, customPatternMask);
  const matchedPatternNames: string[] = [];

  let closestRemaining = Infinity;
  let closestMissingNumbers: number[] = [];
  let closestTargetName = targets[0]?.name ?? 'Pattern';

  for (const target of targets) {
    let missingCount = 0;
    const missingNums: number[] = [];

    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 5; c++) {
        if (!target.mask[r][c]) continue;
        if (!matchedMasks[r][c]) {
          missingCount++;
          const val = grid[r]?.[c];
          if (typeof val === 'number') {
            missingNums.push(val);
          }
        }
      }
    }

    if (missingCount === 0 && validation.valid) {
      matchedPatternNames.push(target.name);
      for (let r = 0; r < 5; r++) {
        for (let c = 0; c < 5; c++) {
          if (target.mask[r][c]) {
            winningCellMasks[r][c] = true;
          }
        }
      }
    }

    if (missingCount < closestRemaining) {
      closestRemaining = missingCount;
      closestMissingNumbers = missingNums;
      closestTargetName = target.name;
    }
  }

  if (closestRemaining === Infinity) {
    closestRemaining = 0;
  }

  return {
    isValidGrid: validation.valid,
    gridErrors: validation.errors,
    cellErrors: validation.cellErrors,
    isBingo: validation.valid && matchedPatternNames.length > 0,
    matchedMasks,
    winningCellMasks,
    matchedPatternNames,
    closestRemaining,
    closestMissingNumbers,
    closestTargetName,
    totalMatchedCount,
  };
}

export function createInitialCards(count = 12): BingoCardRecord[] {
  const names = [
    'Table 1 · Seat A',
    'Table 1 · Seat B',
    'Table 2 · Seat A',
    'Table 2 · Seat B',
    'Table 3 · Seat A',
    'Table 3 · Seat B',
    'Table 4 · Seat A',
    'Table 4 · Seat B',
    'VIP Booth 1',
    'VIP Booth 2',
    'Caller Sample A',
    'Caller Sample B',
  ];

  const now = new Date().toISOString();
  const cards: BingoCardRecord[] = [];
  for (let i = 0; i < count; i++) {
    const num = 101 + i;
    cards.push({
      id: `CARD-${num}`,
      label: names[i] ?? `Hall Card #${num}`,
      grid: generateRandomCardGrid(num * 7919 + 42),
      createdAt: now,
    });
  }
  return cards;
}

export const BLUEPRINT_CONSTRAINTS = {
  ROUND_TITLE_MIN: 1,
  ROUND_TITLE_MAX: 80,
  CARD_LABEL_MIN: 1,
  CARD_LABEL_MAX: 60,
  PLAYER_NAME_MIN: 1,
  PLAYER_NAME_MAX: 50,
  ID_MAX: 64,
  UID_MAX: 128,
  EMAIL_MAX: 120,
  DISPLAY_NAME_MAX: 60,
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  EMAIL_PATTERN: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
} as const;

export function gridToFlat(grid: BingoGrid): (number | null)[] {
  const flat: (number | null)[] = [];
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      const val = grid[r]?.[c] ?? null;
      flat.push(val === null || !Number.isInteger(val) ? null : val);
    }
  }
  return flat;
}

export function flatToGrid(flat: unknown): BingoGrid {
  if (!Array.isArray(flat) || flat.length !== 25) {
    return generateRandomCardGrid();
  }
  const grid: BingoGrid = [];
  for (let r = 0; r < 5; r++) {
    const row: (number | null)[] = [];
    for (let c = 0; c < 5; c++) {
      const val = flat[r * 5 + c];
      row.push(typeof val === 'number' && Number.isInteger(val) ? val : null);
    }
    grid.push(row);
  }
  return grid;
}

export function maskToFlat(mask: boolean[][]): boolean[] {
  const flat: boolean[] = [];
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      flat.push(Boolean(mask[r]?.[c]));
    }
  }
  return flat;
}

export function flatToMask(flat: unknown): boolean[][] {
  if (!Array.isArray(flat) || flat.length !== 25) {
    return createDefaultCustomPattern();
  }
  const mask: boolean[][] = [];
  for (let r = 0; r < 5; r++) {
    const row: boolean[] = [];
    for (let c = 0; c < 5; c++) {
      row.push(Boolean(flat[r * 5 + c]));
    }
    mask.push(row);
  }
  return mask;
}

