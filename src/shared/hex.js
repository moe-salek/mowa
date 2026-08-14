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

/**
 * The six directions, in the order the offset tables below use them.
 *
 * Named rather than positional: drawing a territory border means matching a
 * neighbour to the hex edge it sits behind, and doing that by array index
 * couples the renderer to the order of a table it cannot see.
 */
export const DIRECTIONS = ["N", "S", "NW", "SW", "NE", "SE"];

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

/**
 * The six coordinates touching (row, col), each tagged with its direction.
 * May fall outside the grid.
 */
export function neighboursOf(row, col) {
  const offsets = isOddColumn(col) ? ODD_COLUMN_OFFSETS : EVEN_COLUMN_OFFSETS;

  return offsets.map(([rowOffset, colOffset], i) => ({
    row: row + rowOffset,
    col: col + colOffset,
    direction: DIRECTIONS[i],
  }));
}

/**
 * The hexagon's corners in tile-local pixels, matching the clip-path in
 * hex.css. Listed clockwise from the top-left corner.
 */
const V = {
  topLeft: [TILE_WIDTH * 0.25, 0],
  topRight: [TILE_WIDTH * 0.75, 0],
  right: [TILE_WIDTH, TILE_HEIGHT * 0.5],
  bottomRight: [TILE_WIDTH * 0.75, TILE_HEIGHT],
  bottomLeft: [TILE_WIDTH * 0.25, TILE_HEIGHT],
  left: [0, TILE_HEIGHT * 0.5],
};

/**
 * The edge of the hexagon facing each direction, as a pair of tile-local
 * points. Used to trace the outline of a territory.
 */
export const EDGE_BY_DIRECTION = {
  N: [V.topLeft, V.topRight],
  NE: [V.topRight, V.right],
  SE: [V.right, V.bottomRight],
  S: [V.bottomRight, V.bottomLeft],
  SW: [V.bottomLeft, V.left],
  NW: [V.left, V.topLeft],
};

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
