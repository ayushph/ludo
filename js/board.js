/* ===========================================================================
 * board.js — Board geometry & constants (15x15 grid)
 * All positions are in CELL units; a cell center is at (row+0.5, col+0.5).
 * ======================================================================== */

const COLORS = ['red', 'green', 'yellow', 'blue'];

const COLOR_LABEL = { red: 'Red', green: 'Green', yellow: 'Yellow', blue: 'Blue' };

/* 52-cell main track, clockwise. Index 0 is Red's starting square. */
const MAIN_TRACK = [
  [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],      // 0-4
  [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6], // 5-10
  [0, 7],                                        // 11
  [0, 8], [1, 8], [2, 8], [3, 8], [4, 8], [5, 8], // 12-17
  [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14], // 18-23
  [7, 14],                                       // 24
  [8, 14], [8, 13], [8, 12], [8, 11], [8, 10], [8, 9], // 25-30
  [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8], // 31-36
  [14, 7],                                       // 37
  [14, 6], [13, 6], [12, 6], [11, 6], [10, 6], [9, 6], // 38-43
  [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0], // 44-49
  [7, 0], [6, 0]                                 // 50-51
];

/* Where each color enters the main track (relative position 0). */
const START_INDEX = { red: 0, green: 13, yellow: 26, blue: 39 };

/* Safe squares (cannot be captured). Starts + star squares. */
const SAFE_INDICES = new Set([0, 8, 13, 21, 26, 34, 39, 47]);

/* Home columns (5 colored cells) leading to the center, per color. */
const HOME_COLS = {
  red:    [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]],
  green:  [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]],
  yellow: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]],
  blue:   [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]]
};

/* Final home cell (relative position 56). */
const HOME_CENTER = {
  red:    [7, 6],
  green:  [6, 7],
  yellow: [7, 8],
  blue:   [8, 7]
};

/* Parking spots in each base yard (cell indices). */
const BASE_SPOTS = {
  red:    [[1, 1], [1, 4], [4, 1], [4, 4]],
  green:  [[1, 10], [1, 13], [4, 10], [4, 13]],
  yellow: [[10, 10], [10, 13], [13, 10], [13, 13]],
  blue:   [[10, 1], [10, 4], [13, 1], [13, 4]]
};

/* Base yard bounding boxes (top-left cell) for drawing. */
const BASE_BOX = {
  red:    { r0: 0, c0: 0 },
  green:  { r0: 0, c0: 9 },
  yellow: { r0: 9, c0: 9 },
  blue:   { r0: 9, c0: 0 }
};

const TRACK_LEN = 52;   // main track cells
const HOME_POS = 56;    // relative position of the final home cell

/* Which color seats are used for a given player count (board-ordered). */
const SEAT_LAYOUT = {
  2: ['red', 'yellow'],
  3: ['red', 'green', 'yellow'],
  4: ['red', 'green', 'yellow', 'blue']
};

/* Relative position (0..56) -> [row, col] cell coords for a color. */
function relToCell(color, rel, spot) {
  if (rel < 0) return BASE_SPOTS[color][spot];
  if (rel <= 51 - 0 && rel <= 50) {
    return MAIN_TRACK[(START_INDEX[color] + rel) % TRACK_LEN];
  }
  if (rel >= 51 && rel <= 55) return HOME_COLS[color][rel - 51];
  return HOME_CENTER[color];
}

/* Absolute main-track index for a color at relative pos (0..50), else -1. */
function relToMainIndex(color, rel) {
  if (rel < 0 || rel > 50) return -1;
  return (START_INDEX[color] + rel) % TRACK_LEN;
}

function isSafeRel(color, rel) {
  if (rel >= 51) return true;            // home column is always safe
  const idx = relToMainIndex(color, rel);
  return idx >= 0 && SAFE_INDICES.has(idx);
}
