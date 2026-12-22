/**
 * Board geometry. Pointy-top hexes in "odd-r" offset rows; the left half (columns 0-3) belongs to
 * the viewing player and the right half to the opponent. Row 0 is the far edge of the table.
 */
export const COLS = 8;
export const ROWS = 6;
export const CELLS = COLS * ROWS;
export const HALF = COLS / 2;
export const PITCH = 1.55;
const ROW_STEP = (PITCH * Math.sqrt(3)) / 2;

export const cellOf = (col: number, row: number) => row * COLS + col;
export const colOf = (cell: number) => cell % COLS;
export const rowOf = (cell: number) => Math.floor(cell / COLS);
export const isHomeCell = (cell: number) => cell >= 0 && cell < CELLS && colOf(cell) < HALF;

/** Half-turn of the board. With an even number of rows this maps the grid exactly onto itself. */
export const rotateCell = (cell: number) => CELLS - 1 - cell;

export function cellPos(cell: number): { x: number; z: number } {
  const row = rowOf(cell);
  return {
    x: (colOf(cell) + (row & 1) * 0.5 - (COLS - 1) / 2 - 0.25) * PITCH,
    z: (row - (ROWS - 1) / 2) * ROW_STEP,
  };
}

function axial(cell: number): [number, number] {
  const row = rowOf(cell);
  return [colOf(cell) - (row - (row & 1)) / 2, row];
}

function computeDist(a: number, b: number): number {
  const [aq, ar] = axial(a);
  const [bq, br] = axial(b);
  const dq = aq - bq;
  const dr = ar - br;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}

const DIST = new Uint8Array(CELLS * CELLS);
export const NEIGHBOURS: number[][] = [];
for (let a = 0; a < CELLS; a++) {
  for (let b = 0; b < CELLS; b++) DIST[a * CELLS + b] = computeDist(a, b);
}
for (let a = 0; a < CELLS; a++) {
  NEIGHBOURS.push(Array.from({ length: CELLS }, (_, b) => b).filter((b) => DIST[a * CELLS + b] === 1));
}

export const dist = (a: number, b: number) => DIST[a * CELLS + b];

export function cellsWithin(centre: number, radius: number): number[] {
  const out: number[] = [];
  for (let c = 0; c < CELLS; c++) if (dist(centre, c) <= radius) out.push(c);
  return out;
}
