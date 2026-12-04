export type BingoLetter = 'B' | 'I' | 'N' | 'G' | 'O';

export type BingoGrid = (number | null)[][];

export type PatternType =
  | 'LETTER_A'
  | 'LETTER_B'
  | 'C_SHAPE'
  | 'LETTER_D'
  | 'LETTER_E'
  | 'LETTER_F'
  | 'LETTER_G'
  | 'LETTER_H'
  | 'LETTER_I'
  | 'LETTER_J'
  | 'LETTER_K'
  | 'LETTER_L'
  | 'LETTER_M'
  | 'LETTER_N'
  | 'LETTER_O'
  | 'LETTER_P'
  | 'LETTER_Q'
  | 'LETTER_R'
  | 'LETTER_S'
  | 'T_SHAPE'
  | 'LETTER_U'
  | 'V_SHAPE'
  | 'LETTER_W'
  | 'X_PATTERN'
  | 'LETTER_Y'
  | 'LETTER_Z'
  | 'NUMBER_1'
  | 'NUMBER_2'
  | 'NUMBER_3'
  | 'NUMBER_4'
  | 'NUMBER_5'
  | 'NUMBER_6'
  | 'NUMBER_7'
  | 'NUMBER_8'
  | 'NUMBER_9'
  | 'NUMBER_0'
  | 'ANY_LINE'
  | 'FOUR_CORNERS'
  | 'PLUS_SIGN'
  | 'OUTER_FRAME'
  | 'BLACKOUT'
  | 'CUSTOM'
  | 'ROW_ONLY'
  | 'COLUMN_ONLY'
  | 'DIAMOND'
  | 'POSTAGE_STAMP'
  | 'SMALL_SQUARE'
  | 'BLOCK_OF_FOUR';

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
  category: 'classic' | 'letter' | 'number';
}[] = [
  {
    id: 'ANY_LINE',
    label: 'Standard Line',
    description: 'Any complete row, column, or main diagonal of 5 squares.',
    category: 'classic',
  },
  {
    id: 'FOUR_CORNERS',
    label: 'Four Corners',
    description: 'All four outer corner squares of the card.',
    category: 'classic',
  },
  {
    id: 'PLUS_SIGN',
    label: 'Plus Sign',
    description: 'Middle row and middle column intersecting at center.',
    category: 'classic',
  },
  {
    id: 'OUTER_FRAME',
    label: 'Outer Frame',
    description: 'All 16 squares along the outer perimeter of the card.',
    category: 'classic',
  },
  {
    id: 'DIAMOND',
    label: 'Diamond',
    description: 'Diamond shape connecting card edges around the center.',
    category: 'classic',
  },
  {
    id: 'BLACKOUT',
    label: 'Blackout',
    description: 'Every square on the entire 5x5 bingo card.',
    category: 'classic',
  },
  {
    id: 'POSTAGE_STAMP',
    label: 'Postage Stamp',
    description: '2x2 block in the top-right corner.',
    category: 'classic',
  },
  {
    id: 'SMALL_SQUARE',
    label: 'Inner Square',
    description: '3x3 square block in the center of the card.',
    category: 'classic',
  },
  {
    id: 'BLOCK_OF_FOUR',
    label: 'Block of Four',
    description: '2x2 square block in the top-left corner.',
    category: 'classic',
  },
  {
    id: 'CUSTOM',
    label: 'Custom Grid',
    description: 'Admin-defined square mask on the 5x5 pattern grid.',
    category: 'classic',
  },
  // Uppercase Letters A - Z
  {
    id: 'LETTER_A',
    label: 'Letter A',
    description: 'Uppercase A with arched top, crossbar, and side legs.',
    category: 'letter',
  },
  {
    id: 'LETTER_B',
    label: 'Letter B',
    description: 'Uppercase B with left spine and two rounded loops.',
    category: 'letter',
  },
  {
    id: 'C_SHAPE',
    label: 'Letter C',
    description: 'Uppercase C with top row, left column, and bottom row.',
    category: 'letter',
  },
  {
    id: 'LETTER_D',
    label: 'Letter D',
    description: 'Uppercase D with left column and curved right edge.',
    category: 'letter',
  },
  {
    id: 'LETTER_E',
    label: 'Letter E',
    description: 'Uppercase E with left spine and three horizontal bars.',
    category: 'letter',
  },
  {
    id: 'LETTER_F',
    label: 'Letter F',
    description: 'Uppercase F with top row, middle bar, and left column.',
    category: 'letter',
  },
  {
    id: 'LETTER_G',
    label: 'Letter G',
    description: 'Uppercase G framing the card with an inward middle hook.',
    category: 'letter',
  },
  {
    id: 'LETTER_H',
    label: 'Letter H',
    description: 'Uppercase H with left and right columns joined across center.',
    category: 'letter',
  },
  {
    id: 'LETTER_I',
    label: 'Letter I',
    description: 'Uppercase I with top and bottom bars joined by center column.',
    category: 'letter',
  },
  {
    id: 'LETTER_J',
    label: 'Letter J',
    description: 'Uppercase J with top bar, right stem, and curved bottom hook.',
    category: 'letter',
  },
  {
    id: 'LETTER_K',
    label: 'Letter K',
    description: 'Uppercase K with left spine and angled upper/lower arms.',
    category: 'letter',
  },
  {
    id: 'LETTER_L',
    label: 'Letter L',
    description: 'Uppercase L along the left column and bottom row.',
    category: 'letter',
  },
  {
    id: 'LETTER_M',
    label: 'Letter M',
    description: 'Uppercase M with two outer columns and top center chevron.',
    category: 'letter',
  },
  {
    id: 'LETTER_N',
    label: 'Letter N',
    description: 'Uppercase N with left column, main diagonal, and right column.',
    category: 'letter',
  },
  {
    id: 'LETTER_O',
    label: 'Letter O',
    description: 'Uppercase O forming a rounded ring around the card.',
    category: 'letter',
  },
  {
    id: 'LETTER_P',
    label: 'Letter P',
    description: 'Uppercase P with left spine and upper loop.',
    category: 'letter',
  },
  {
    id: 'LETTER_Q',
    label: 'Letter Q',
    description: 'Uppercase Q ring with a bottom-right diagonal tail.',
    category: 'letter',
  },
  {
    id: 'LETTER_R',
    label: 'Letter R',
    description: 'Uppercase R with upper loop and bottom-right leg.',
    category: 'letter',
  },
  {
    id: 'LETTER_S',
    label: 'Letter S',
    description: 'Uppercase S winding from top-right through center to bottom-left.',
    category: 'letter',
  },
  {
    id: 'T_SHAPE',
    label: 'Letter T',
    description: 'Uppercase T with top row and middle column.',
    category: 'letter',
  },
  {
    id: 'LETTER_U',
    label: 'Letter U',
    description: 'Uppercase U with left column, bottom row, and right column.',
    category: 'letter',
  },
  {
    id: 'V_SHAPE',
    label: 'Letter V',
    description: 'Uppercase V converging from top corners down to bottom center.',
    category: 'letter',
  },
  {
    id: 'LETTER_W',
    label: 'Letter W',
    description: 'Uppercase W with outer columns and bottom center peak.',
    category: 'letter',
  },
  {
    id: 'X_PATTERN',
    label: 'Letter X',
    description: 'Uppercase X across both main diagonals intersecting at center.',
    category: 'letter',
  },
  {
    id: 'LETTER_Y',
    label: 'Letter Y',
    description: 'Uppercase Y with top V arms meeting a lower center stem.',
    category: 'letter',
  },
  {
    id: 'LETTER_Z',
    label: 'Letter Z',
    description: 'Uppercase Z with top row, bottom row, and counter diagonal.',
    category: 'letter',
  },
  // Numbers 1 - 0
  {
    id: 'NUMBER_1',
    label: 'Number 1',
    description: 'Numeral 1 with top flag, center stem, and base bar.',
    category: 'number',
  },
  {
    id: 'NUMBER_2',
    label: 'Number 2',
    description: 'Numeral 2 with curved top arch, diagonal stroke, and bottom bar.',
    category: 'number',
  },
  {
    id: 'NUMBER_3',
    label: 'Number 3',
    description: 'Numeral 3 with three horizontal bars joined along the right edge.',
    category: 'number',
  },
  {
    id: 'NUMBER_4',
    label: 'Number 4',
    description: 'Numeral 4 with upper forks, crossbar, and right vertical stem.',
    category: 'number',
  },
  {
    id: 'NUMBER_5',
    label: 'Number 5',
    description: 'Numeral 5 with top bar, upper-left stem, middle curve, and base.',
    category: 'number',
  },
  {
    id: 'NUMBER_6',
    label: 'Number 6',
    description: 'Numeral 6 with top hook, left spine, and enclosed lower loop.',
    category: 'number',
  },
  {
    id: 'NUMBER_7',
    label: 'Number 7',
    description: 'Numeral 7 with full top row and angled downward stroke.',
    category: 'number',
  },
  {
    id: 'NUMBER_8',
    label: 'Number 8',
    description: 'Numeral 8 forming stacked upper and lower rings.',
    category: 'number',
  },
  {
    id: 'NUMBER_9',
    label: 'Number 9',
    description: 'Numeral 9 with enclosed upper loop and curved right tail.',
    category: 'number',
  },
  {
    id: 'NUMBER_0',
    label: 'Number 0',
    description: 'Numeral 0 oval ring with a diagonal zero slash through center.',
    category: 'number',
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

function maskFromRows(rows: [string, string, string, string, string]): boolean[][] {
  return rows.map((row) => Array.from(row, (ch) => ch === '#'));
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
    case 'LETTER_A':
      targets.push({
        name: 'Letter A',
        mask: maskFromRows(['.###.', '#...#', '#####', '#...#', '#...#']),
      });
      break;
    case 'LETTER_B':
      targets.push({
        name: 'Letter B',
        mask: maskFromRows(['####.', '#...#', '####.', '#...#', '####.']),
      });
      break;
    case 'C_SHAPE':
      targets.push({
        name: 'Letter C',
        mask: maskFromRows(['#####', '#....', '#....', '#....', '#####']),
      });
      break;
    case 'LETTER_D':
      targets.push({
        name: 'Letter D',
        mask: maskFromRows(['####.', '#...#', '#...#', '#...#', '####.']),
      });
      break;
    case 'LETTER_E':
      targets.push({
        name: 'Letter E',
        mask: maskFromRows(['#####', '#....', '####.', '#....', '#####']),
      });
      break;
    case 'LETTER_F':
      targets.push({
        name: 'Letter F',
        mask: maskFromRows(['#####', '#....', '####.', '#....', '#....']),
      });
      break;
    case 'LETTER_G':
      targets.push({
        name: 'Letter G',
        mask: maskFromRows(['#####', '#....', '#.###', '#...#', '#####']),
      });
      break;
    case 'LETTER_H':
      targets.push({
        name: 'Letter H',
        mask: maskFromRows(['#...#', '#...#', '#####', '#...#', '#...#']),
      });
      break;
    case 'LETTER_I':
      targets.push({
        name: 'Letter I',
        mask: maskFromRows(['#####', '..#..', '..#..', '..#..', '#####']),
      });
      break;
    case 'LETTER_J':
      targets.push({
        name: 'Letter J',
        mask: maskFromRows(['..###', '....#', '....#', '#...#', '.###.']),
      });
      break;
    case 'LETTER_K':
      targets.push({
        name: 'Letter K',
        mask: maskFromRows(['#...#', '#..#.', '###..', '#..#.', '#...#']),
      });
      break;
    case 'LETTER_L':
      targets.push({
        name: 'Letter L',
        mask: maskFromRows(['#....', '#....', '#....', '#....', '#####']),
      });
      break;
    case 'LETTER_M':
      targets.push({
        name: 'Letter M',
        mask: maskFromRows(['#...#', '##.##', '#.#.#', '#...#', '#...#']),
      });
      break;
    case 'LETTER_N':
      targets.push({
        name: 'Letter N',
        mask: maskFromRows(['#...#', '##..#', '#.#.#', '#..##', '#...#']),
      });
      break;
    case 'LETTER_O':
      targets.push({
        name: 'Letter O',
        mask: maskFromRows(['.###.', '#...#', '#...#', '#...#', '.###.']),
      });
      break;
    case 'LETTER_P':
      targets.push({
        name: 'Letter P',
        mask: maskFromRows(['####.', '#...#', '####.', '#....', '#....']),
      });
      break;
    case 'LETTER_Q':
      targets.push({
        name: 'Letter Q',
        mask: maskFromRows(['.###.', '#...#', '#...#', '#..#.', '.##.#']),
      });
      break;
    case 'LETTER_R':
      targets.push({
        name: 'Letter R',
        mask: maskFromRows(['####.', '#...#', '####.', '#..#.', '#...#']),
      });
      break;
    case 'LETTER_S':
      targets.push({
        name: 'Letter S',
        mask: maskFromRows(['.####', '#....', '.###.', '....#', '####.']),
      });
      break;
    case 'T_SHAPE':
      targets.push({
        name: 'Letter T',
        mask: maskFromRows(['#####', '..#..', '..#..', '..#..', '..#..']),
      });
      break;
    case 'LETTER_U':
      targets.push({
        name: 'Letter U',
        mask: maskFromRows(['#...#', '#...#', '#...#', '#...#', '#####']),
      });
      break;
    case 'V_SHAPE':
      targets.push({
        name: 'Letter V',
        mask: maskFromRows(['#...#', '#...#', '.#.#.', '.#.#.', '..#..']),
      });
      break;
    case 'LETTER_W':
      targets.push({
        name: 'Letter W',
        mask: maskFromRows(['#...#', '#...#', '#.#.#', '##.##', '#...#']),
      });
      break;
    case 'X_PATTERN':
      targets.push({
        name: 'Letter X',
        mask: maskFromRows(['#...#', '.#.#.', '..#..', '.#.#.', '#...#']),
      });
      break;
    case 'LETTER_Y':
      targets.push({
        name: 'Letter Y',
        mask: maskFromRows(['#...#', '.#.#.', '..#..', '..#..', '..#..']),
      });
      break;
    case 'LETTER_Z':
      targets.push({
        name: 'Letter Z',
        mask: maskFromRows(['#####', '...#.', '..#..', '.#...', '#####']),
      });
      break;
    case 'NUMBER_1':
      targets.push({
        name: 'Number 1',
        mask: maskFromRows(['..#..', '.##..', '..#..', '..#..', '#####']),
      });
      break;
    case 'NUMBER_2':
      targets.push({
        name: 'Number 2',
        mask: maskFromRows(['.###.', '#...#', '..##.', '.#...', '#####']),
      });
      break;
    case 'NUMBER_3':
      targets.push({
        name: 'Number 3',
        mask: maskFromRows(['####.', '....#', '.###.', '....#', '####.']),
      });
      break;
    case 'NUMBER_4':
      targets.push({
        name: 'Number 4',
        mask: maskFromRows(['#...#', '#...#', '#####', '....#', '....#']),
      });
      break;
    case 'NUMBER_5':
      targets.push({
        name: 'Number 5',
        mask: maskFromRows(['#####', '#....', '####.', '....#', '####.']),
      });
      break;
    case 'NUMBER_6':
      targets.push({
        name: 'Number 6',
        mask: maskFromRows(['.####', '#....', '####.', '#...#', '.###.']),
      });
      break;
    case 'NUMBER_7':
      targets.push({
        name: 'Number 7',
        mask: maskFromRows(['#####', '....#', '...#.', '..#..', '..#..']),
      });
      break;
    case 'NUMBER_8':
      targets.push({
        name: 'Number 8',
        mask: maskFromRows(['.###.', '#...#', '.###.', '#...#', '.###.']),
      });
      break;
    case 'NUMBER_9':
      targets.push({
        name: 'Number 9',
        mask: maskFromRows(['.###.', '#...#', '.####', '....#', '####.']),
      });
      break;
    case 'NUMBER_0':
      targets.push({
        name: 'Number 0',
        mask: maskFromRows(['.###.', '#..##', '#.#.#', '##..#', '.###.']),
      });
      break;
    case 'PLUS_SIGN':
      targets.push({
        name: 'Plus Sign',
        mask: maskFromRows(['..#..', '..#..', '#####', '..#..', '..#..']),
      });
      break;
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
    case 'FOUR_CORNERS':
      targets.push({
        name: 'Four Corners',
        mask: maskFromRows(['#...#', '.....', '.....', '.....', '#...#']),
      });
      break;
    case 'OUTER_FRAME':
      targets.push({
        name: 'Outer Frame',
        mask: maskFromRows(['#####', '#...#', '#...#', '#...#', '#####']),
      });
      break;
    case 'BLACKOUT':
      targets.push({ name: 'Blackout', mask: createEmptyBooleanGrid(true) });
      break;
    case 'CUSTOM': {
      const hasAny = customPatternMask.some((row) => row.some(Boolean));
      const mask = hasAny ? customPatternMask : createDefaultCustomPattern();
      targets.push({ name: 'Custom Grid', mask });
      break;
    }
    case 'DIAMOND':
      targets.push({
        name: 'Diamond',
        mask: maskFromRows(['..#..', '.#.#.', '#...#', '.#.#.', '..#..']),
      });
      break;
    case 'POSTAGE_STAMP':
      targets.push({
        name: 'Postage Stamp',
        mask: maskFromRows(['...##', '...##', '.....', '.....', '.....']),
      });
      break;
    case 'SMALL_SQUARE':
      targets.push({
        name: 'Inner Square',
        mask: maskFromRows(['.....', '.###.', '.###.', '.###.', '.....']),
      });
      break;
    case 'BLOCK_OF_FOUR':
      targets.push({
        name: 'Block of Four',
        mask: maskFromRows(['##...', '##...', '.....', '.....', '.....']),
      });
      break;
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

export const MAX_HALL_CARDS = 30000;
export const CARD_PACK_SIZE = 300;

export interface CompiledEvalContext {
  calledLookup: Uint8Array;
  targetMasks: number[];
  freeSpaceEnabled: boolean;
}

export interface FastCardStanding {
  isBingo: boolean;
  closestRemaining: number;
  totalMatchedCount: number;
}

export interface CompiledCardBuffer {
  count: number;
  flatNumbers: Uint8Array;
  hasFreeCenter: Uint8Array;
  searchKeys: string[];
  cardHeadings: string[];
}

export interface HallEvaluationSnapshot {
  count: number;
  matchedBitmasks: Int32Array;
  winningBitmasks: Int32Array;
  closestRemaining: Uint8Array;
  totalMatchedCount: Uint8Array;
  isBingoFlags: Uint8Array;
  rankedIndices: Int32Array;
  winnersCount: number;
  oneAwayCount: number;
  threeToGoCount: number;
}

function formatCompiledCardHeading(cardId: string, displayIndex: number): string {
  const match = /^CARD-(\d+)$/i.exec(cardId);
  if (match) {
    return `Card #${match[1].padStart(4, '0')}`;
  }
  return `Card #${String(displayIndex).padStart(4, '0')}`;
}

export function compileCardBuffer(cards: BingoCardRecord[]): CompiledCardBuffer {
  const count = cards.length;
  const flatNumbers = new Uint8Array(count * 25);
  const hasFreeCenter = new Uint8Array(count);
  const searchKeys = new Array<string>(count);
  const cardHeadings = new Array<string>(count);

  for (let i = 0; i < count; i++) {
    const card = cards[i];
    const base = i * 25;
    const grid = card.grid;

    for (let r = 0; r < 5; r++) {
      const row = grid[r];
      const rowOffset = base + r * 5;
      for (let c = 0; c < 5; c++) {
        const val = row?.[c] ?? null;
        if (val !== null && val >= 1 && val <= 75) {
          flatNumbers[rowOffset + c] = val;
        }
      }
    }

    hasFreeCenter[i] = grid[2]?.[2] === null ? 1 : 0;
    const displayNum = i + 1;
    searchKeys[i] = `${card.id.toLowerCase()}\0${card.label.toLowerCase()}\0card #${String(displayNum).padStart(4, '0')}`;
    cardHeadings[i] = formatCompiledCardHeading(card.id, displayNum);
  }

  return {
    count,
    flatNumbers,
    hasFreeCenter,
    searchKeys,
    cardHeadings,
  };
}

export function compileEvalContext(
  calledNumbers: number[],
  pattern: PatternType,
  customPatternMask: boolean[][],
  freeSpaceEnabled: boolean
): CompiledEvalContext {
  const calledLookup = new Uint8Array(76);
  for (let i = 0; i < calledNumbers.length; i++) {
    const n = calledNumbers[i];
    if (n >= 1 && n <= 75) {
      calledLookup[n] = 1;
    }
  }

  const targets = getWinningTargets(pattern, customPatternMask);
  const targetMasks: number[] = [];
  for (let t = 0; t < targets.length; t++) {
    const mask = targets[t].mask;
    let bitMask = 0;
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 5; c++) {
        if (mask[r][c]) {
          bitMask |= 1 << (r * 5 + c);
        }
      }
    }
    targetMasks.push(bitMask);
  }

  return {
    calledLookup,
    targetMasks,
    freeSpaceEnabled,
  };
}

// Total buckets for O(N) counting sort:
// Bingo cards: buckets 0..25 sorted by (25 - matchedCount)
// Non-bingo cards: buckets 26..701 sorted by 26 + closestRemaining * 26 + (25 - matchedCount)
const TOTAL_SORT_BUCKETS = 26 + 26 * 26;

export function evaluateAllCardsFast(
  buffer: CompiledCardBuffer,
  ctx: CompiledEvalContext
): HallEvaluationSnapshot {
  const { count, flatNumbers, hasFreeCenter } = buffer;
  const { calledLookup, targetMasks, freeSpaceEnabled } = ctx;
  const numTargets = targetMasks.length;

  const matchedBitmasks = new Int32Array(count);
  const winningBitmasks = new Int32Array(count);
  const closestRemaining = new Uint8Array(count);
  const totalMatchedCount = new Uint8Array(count);
  const isBingoFlags = new Uint8Array(count);
  const rankedIndices = new Int32Array(count);

  if (count === 0) {
    return {
      count: 0,
      matchedBitmasks,
      winningBitmasks,
      closestRemaining,
      totalMatchedCount,
      isBingoFlags,
      rankedIndices,
      winnersCount: 0,
      oneAwayCount: 0,
      threeToGoCount: 0,
    };
  }

  const bucketCounts = new Int32Array(TOTAL_SORT_BUCKETS);
  const bucketKeys = new Uint16Array(count);

  let winnersCount = 0;
  let oneAwayCount = 0;
  let threeToGoCount = 0;

  for (let i = 0; i < count; i++) {
    const base = i * 25;
    let matchedMask = 0;
    let matchedCount = 0;

    for (let cell = 0; cell < 25; cell++) {
      const val = flatNumbers[base + cell];
      if (val !== 0 && calledLookup[val] === 1) {
        matchedMask |= 1 << cell;
        matchedCount++;
      }
    }

    if (freeSpaceEnabled && hasFreeCenter[i] === 1) {
      matchedMask |= 1 << 12;
    }

    let minMissing = 25;
    let winMask = 0;
    let isBingo = 0;

    for (let t = 0; t < numTargets; t++) {
      const tMask = targetMasks[t];
      let missing = tMask & ~matchedMask;
      if (missing === 0) {
        isBingo = 1;
        minMissing = 0;
        winMask |= tMask;
      } else if (isBingo === 0) {
        missing = missing - ((missing >>> 1) & 0x55555555);
        missing = (missing & 0x33333333) + ((missing >>> 2) & 0x33333333);
        const pop = (((missing + (missing >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
        if (pop < minMissing) {
          minMissing = pop;
        }
      }
    }

    if (numTargets === 0) {
      minMissing = 0;
    }

    matchedBitmasks[i] = matchedMask;
    winningBitmasks[i] = winMask;
    closestRemaining[i] = minMissing;
    totalMatchedCount[i] = matchedCount;
    isBingoFlags[i] = isBingo;

    if (isBingo === 1) {
      winnersCount++;
    } else {
      if (minMissing === 1) oneAwayCount++;
      if (minMissing <= 3) threeToGoCount++;
    }

    const cappedMatched = matchedCount > 25 ? 25 : matchedCount;
    const cappedMissing = minMissing > 25 ? 25 : minMissing;
    const key =
      isBingo === 1
        ? 25 - cappedMatched
        : 26 + cappedMissing * 26 + (25 - cappedMatched);
    bucketKeys[i] = key;
    bucketCounts[key]++;
  }

  // Prefix sums for stable O(N) scatter
  const bucketOffsets = new Int32Array(TOTAL_SORT_BUCKETS);
  let offset = 0;
  for (let b = 0; b < TOTAL_SORT_BUCKETS; b++) {
    bucketOffsets[b] = offset;
    offset += bucketCounts[b];
  }

  for (let i = 0; i < count; i++) {
    const key = bucketKeys[i];
    rankedIndices[bucketOffsets[key]++] = i;
  }

  return {
    count,
    matchedBitmasks,
    winningBitmasks,
    closestRemaining,
    totalMatchedCount,
    isBingoFlags,
    rankedIndices,
    winnersCount,
    oneAwayCount,
    threeToGoCount,
  };
}

export function findNumberCellIndex(
  flatNumbers: Uint8Array,
  cardIndex: number,
  targetNum: number | null
): number {
  if (targetNum === null || targetNum < 1 || targetNum > 75) return -1;
  const base = cardIndex * 25;
  for (let cell = 0; cell < 25; cell++) {
    if (flatNumbers[base + cell] === targetNum) {
      return cell;
    }
  }
  return -1;
}

export function evaluateCardFast(
  grid: BingoGrid,
  ctx: CompiledEvalContext
): FastCardStanding {
  let matchedMask = 0;
  let totalMatchedCount = 0;
  const { calledLookup, targetMasks, freeSpaceEnabled } = ctx;

  for (let r = 0; r < 5; r++) {
    const row = grid[r];
    const rowOffset = r * 5;
    for (let c = 0; c < 5; c++) {
      const val = row?.[c] ?? null;
      if (r === 2 && c === 2 && val === null) {
        if (freeSpaceEnabled) {
          matchedMask |= 1 << 12;
        }
      } else if (val !== null && val >= 1 && val <= 75 && calledLookup[val] === 1) {
        matchedMask |= 1 << (rowOffset + c);
        totalMatchedCount++;
      }
    }
  }

  let closestRemaining = 99;
  let isBingo = false;

  for (let t = 0; t < targetMasks.length; t++) {
    let missing = targetMasks[t] & ~matchedMask;
    if (missing === 0) {
      isBingo = true;
      closestRemaining = 0;
      break;
    }
    // Fast 32-bit Hamming weight (popcount)
    missing = missing - ((missing >>> 1) & 0x55555555);
    missing = (missing & 0x33333333) + ((missing >>> 2) & 0x33333333);
    const count = (((missing + (missing >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
    if (count < closestRemaining) {
      closestRemaining = count;
    }
  }

  if (closestRemaining === 99) {
    closestRemaining = 0;
  }

  return {
    isBingo,
    closestRemaining,
    totalMatchedCount,
  };
}

export function appendGridToPackFlat(grid: BingoGrid, target: number[]): void {
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      const val = grid[r]?.[c] ?? null;
      target.push(val !== null && Number.isInteger(val) && val >= 1 && val <= 75 ? val : 0);
    }
  }
}

export function extractGridFromPackFlat(gridsFlat: unknown[], cardIndex: number): BingoGrid {
  const offset = cardIndex * 25;
  const grid: BingoGrid = [];
  for (let r = 0; r < 5; r++) {
    const row: (number | null)[] = [];
    for (let c = 0; c < 5; c++) {
      const raw = gridsFlat[offset + r * 5 + c];
      row.push(typeof raw === 'number' && raw >= 1 && raw <= 75 ? raw : null);
    }
    grid.push(row);
  }
  return grid;
}



