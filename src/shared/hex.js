/**
 * Hex grid geometry, shared by the game and the map editor.
 *
 * Layout: flat-top hexagons in an "odd-q" offset grid. Columns advance by 3/4
 * of a tile width so neighbouring columns interlock, and odd-numbered columns
 * are pushed down by half a tile height.
 *
 *        __        __
 *      /  \__/  \__/       col 0 (even) sits high
 *      \__/  \__/  \       col 1 (odd)  sits half a tile lower
 *      /  \__/  \__/
 */

export const TILE_WIDTH = 64;
export const TILE_HEIGHT = 56;
export const HORIZONTAL_STEP = TILE_WIDTH * 0.75;
export const VERTICAL_STEP = TILE_HEIGHT;

/** The clip-path used to cut a flat-top hexagon out of a box. */
export const HEX_CLIP_PATH =
  "polygon(25% 0%, 75% 0%, 100% 50%, 75% 100%, 25% 100%, 0% 50%)";

/**
 * Math.abs keeps this correct for negative columns, which show up when we walk
 * off the edge of the grid looking for neighbours.
 */
export function isOddColumn(col) {
  return Math.abs(col % 2) === 1;
}

/** Top-left pixel corner of a tile, in unscaled map space. */
export function hexToScreen(row, col) {
  return {
    x: col * HORIZONTAL_STEP,
    y: row * VERTICAL_STEP + (isOddColumn(col) ? VERTICAL_STEP / 2 : 0),
  };
}

// Offsets are ordered N, S, NW, SW, NE, SE.
const EVEN_COLUMN_OFFSETS = [
  [-1, 0],
  [1, 0],
  [-1, -1],
  [0, -1],
  [-1, 1],
  [0, 1],
];

const ODD_COLUMN_OFFSETS = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [1, -1],
  [0, 1],
  [1, 1],
];

/** The six coordinates touching (row, col). May fall outside the grid. */
export function neighboursOf(row, col) {
  const offsets = isOddColumn(col) ? ODD_COLUMN_OFFSETS : EVEN_COLUMN_OFFSETS;

  return offsets.map(([rowOffset, colOffset]) => ({
    row: row + rowOffset,
    col: col + colOffset,
  }));
}

export function tileKey(row, col) {
  return `${row},${col}`;
}

/**
 * Pixel footprint of a rows x cols grid. Computed in closed form rather than by
 * measuring every tile, so this stays O(1) on the largest map sizes.
 */
export function gridPixelSize(rows, cols) {
  if (rows <= 0 || cols <= 0) return { width: 0, height: 0 };

  const hasOddColumn = cols > 1;

  return {
    width: (cols - 1) * HORIZONTAL_STEP + TILE_WIDTH,
    height:
      (rows - 1) * VERTICAL_STEP +
      (hasOddColumn ? VERTICAL_STEP / 2 : 0) +
      TILE_HEIGHT,
  };
}
