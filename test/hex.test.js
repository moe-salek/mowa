import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  DIRECTIONS,
  EDGE_BY_DIRECTION,
  HORIZONTAL_STEP,
  TILE_HEIGHT,
  TILE_WIDTH,
  VERTICAL_STEP,
  gridPixelSize,
  hexToScreen,
  isOddColumn,
  neighboursOf,
  tileKey,
} from "../src/shared/hex.js";

/**
 * Expectations here are derived from the grid layout, never copied out of
 * hex.js. Copying the offset tables into the test would only prove the file
 * has not changed.
 *
 * Layout: flat-top hexagons, odd-q offset. Columns advance by 3/4 of a tile
 * width; odd columns sit half a tile lower.
 *
 *   even col c            odd col c
 *   N  (r-1, c  )         N  (r-1, c  )
 *   S  (r+1, c  )         S  (r+1, c  )
 *   NW (r-1, c-1)         NW (r  , c-1)
 *   SW (r  , c-1)         SW (r+1, c-1)
 *   NE (r-1, c+1)         NE (r  , c+1)
 *   SE (r  , c+1)         SE (r+1, c+1)
 */

const centreOf = (row, col) => {
  const { x, y } = hexToScreen(row, col);
  return { x: x + TILE_WIDTH / 2, y: y + TILE_HEIGHT / 2 };
};

const asKeys = (list) => new Set(list.map(({ row, col }) => tileKey(row, col)));

describe("isOddColumn", () => {
  it("classifies columns by parity", () => {
    assert.equal(isOddColumn(0), false);
    assert.equal(isOddColumn(1), true);
    assert.equal(isOddColumn(2), false);
    assert.equal(isOddColumn(3), true);
  });

  it("handles negative columns, which occur when walking off the grid edge", () => {
    assert.equal(isOddColumn(-1), true, "-1 is odd");
    assert.equal(isOddColumn(-2), false, "-2 is even");
    assert.equal(isOddColumn(-3), true, "-3 is odd");
  });
});

describe("neighboursOf", () => {
  it("returns six neighbours", () => {
    assert.equal(neighboursOf(5, 5).length, 6);
    assert.equal(neighboursOf(0, 0).length, 6);
  });

  // Directions are asserted individually so a broken offset table names the
  // direction that broke rather than dumping two unequal sets.
  it("finds the right neighbours of a tile in an EVEN column", () => {
    const got = asKeys(neighboursOf(2, 2));
    const expected = {
      N: tileKey(1, 2),
      S: tileKey(3, 2),
      NW: tileKey(1, 1),
      SW: tileKey(2, 1),
      NE: tileKey(1, 3),
      SE: tileKey(2, 3),
    };
    for (const [direction, key] of Object.entries(expected)) {
      assert.ok(got.has(key), `even column: ${direction} should be ${key}`);
    }
  });

  it("finds the right neighbours of a tile in an ODD column", () => {
    const got = asKeys(neighboursOf(2, 3));
    const expected = {
      N: tileKey(1, 3),
      S: tileKey(3, 3),
      NW: tileKey(2, 2),
      SW: tileKey(3, 2),
      NE: tileKey(2, 4),
      SE: tileKey(3, 4),
    };
    for (const [direction, key] of Object.entries(expected)) {
      assert.ok(got.has(key), `odd column: ${direction} should be ${key}`);
    }
  });

  it("returns off-grid coordinates at a corner rather than clipping them", () => {
    // The grid has no bounds here; callers filter. Silently dropping
    // out-of-range neighbours would hide bugs at map edges.
    const got = asKeys(neighboursOf(0, 0));
    assert.ok(got.has(tileKey(-1, 0)), "north of the top-left tile is off-grid");
    assert.ok(got.has(tileKey(-1, -1)), "north-west of the top-left tile is off-grid");
    assert.equal(got.size, 6);
  });

  it("works at negative coordinates", () => {
    const got = asKeys(neighboursOf(-3, -3));
    assert.equal(got.size, 6);
    // -3 is an odd column, so NW is (r, c-1).
    assert.ok(got.has(tileKey(-3, -4)), "NW of (-3,-3)");
    assert.ok(got.has(tileKey(-4, -3)), "N of (-3,-3)");
  });

  it("is symmetric: every neighbour of X counts X among its own neighbours", () => {
    // This single property catches most offset-table errors on its own.
    for (let row = -2; row <= 6; row++) {
      for (let col = -2; col <= 6; col++) {
        for (const n of neighboursOf(row, col)) {
          const back = asKeys(neighboursOf(n.row, n.col));
          assert.ok(
            back.has(tileKey(row, col)),
            `(${row},${col}) -> (${n.row},${n.col}) is not mirrored back`,
          );
        }
      }
    }
  });

  it("agrees with the rendered geometry", () => {
    // Cross-check the offset tables against hexToScreen: the six neighbours
    // must be the six physically closest tiles. If the tables and the layout
    // ever disagree, the board renders wrong even though the maths "passes".
    for (const [row, col] of [[4, 4], [4, 5], [7, 2], [7, 3]]) {
      const origin = centreOf(row, col);
      const ranked = [];

      for (let r = row - 2; r <= row + 2; r++) {
        for (let c = col - 2; c <= col + 2; c++) {
          if (r === row && c === col) continue;
          const p = centreOf(r, c);
          ranked.push({ key: tileKey(r, c), d: Math.hypot(p.x - origin.x, p.y - origin.y) });
        }
      }

      ranked.sort((a, b) => a.d - b.d);
      const sixNearest = new Set(ranked.slice(0, 6).map((t) => t.key));

      // The adjacent ring sits at ~55.6-56px; the next ring is >=96px away, so
      // the boundary is unambiguous.
      assert.ok(ranked[5].d < 60, `(${row},${col}): adjacent ring should be ~56px`);
      assert.ok(ranked[6].d > 90, `(${row},${col}): second ring should be well beyond`);
      assert.deepEqual(
        asKeys(neighboursOf(row, col)),
        sixNearest,
        `(${row},${col}): offset table disagrees with the rendered layout`,
      );
    }
  });
});

describe("hexToScreen", () => {
  it("places the origin tile at 0,0", () => {
    assert.deepEqual(hexToScreen(0, 0), { x: 0, y: 0 });
  });

  it("advances columns by three quarters of a tile width", () => {
    assert.equal(hexToScreen(0, 1).x, HORIZONTAL_STEP);
    assert.equal(hexToScreen(0, 4).x, 4 * HORIZONTAL_STEP);
  });

  it("drops odd columns by half a tile height", () => {
    assert.equal(hexToScreen(0, 0).y, 0, "even column is not offset");
    assert.equal(hexToScreen(0, 1).y, VERTICAL_STEP / 2, "odd column is offset");
    assert.equal(hexToScreen(3, 1).y, 3 * VERTICAL_STEP + VERTICAL_STEP / 2);
  });
});

describe("gridPixelSize", () => {
  it("measures a single tile", () => {
    assert.deepEqual(gridPixelSize(1, 1), { width: TILE_WIDTH, height: TILE_HEIGHT });
  });

  it("adds the odd-column offset only when a second column exists", () => {
    assert.deepEqual(gridPixelSize(2, 1), { width: 64, height: 112 });
    assert.deepEqual(gridPixelSize(1, 2), { width: 112, height: 84 });
  });

  it("matches the editor's preset sizes", () => {
    assert.deepEqual(gridPixelSize(13, 13), { width: 640, height: 756 });
    assert.deepEqual(gridPixelSize(23, 23), { width: 1120, height: 1316 });
    assert.deepEqual(gridPixelSize(37, 37), { width: 1792, height: 2100 });
    assert.deepEqual(gridPixelSize(55, 55), { width: 2656, height: 3108 });
  });

  it("agrees with measuring every tile", () => {
    // The closed form exists so this stays O(1); prove it matches the O(n^2)
    // version it replaced.
    for (const [rows, cols] of [[1, 1], [3, 7], [13, 13], [23, 23]]) {
      let width = 0;
      let height = 0;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const { x, y } = hexToScreen(r, c);
          width = Math.max(width, x + TILE_WIDTH);
          height = Math.max(height, y + TILE_HEIGHT);
        }
      }
      assert.deepEqual(gridPixelSize(rows, cols), { width, height }, `${rows}x${cols}`);
    }
  });

  it("returns nothing for an empty grid", () => {
    assert.deepEqual(gridPixelSize(0, 0), { width: 0, height: 0 });
    assert.deepEqual(gridPixelSize(0, 5), { width: 0, height: 0 });
    assert.deepEqual(gridPixelSize(-1, 5), { width: 0, height: 0 });
  });
});

describe("tileKey", () => {
  it("formats row,col", () => {
    assert.equal(tileKey(2, 3), "2,3");
    assert.equal(tileKey(0, 0), "0,0");
  });

  it("stays unique for negative coordinates", () => {
    assert.equal(tileKey(-1, 0), "-1,0");
    assert.notEqual(tileKey(-1, 2), tileKey(1, -2));
  });
});

describe("EDGE_BY_DIRECTION", () => {
  it("names an edge for all six directions", () => {
    assert.deepEqual(Object.keys(EDGE_BY_DIRECTION).sort(), [...DIRECTIONS].sort());
  });

  /**
   * Two hexes that share an edge also share that edge's midpoint, and it sits
   * exactly halfway between their centres. Asserting that ties the edge table
   * to the real geometry: a mislabelled edge would draw a territory border
   * along the wrong side of the tile, which looks almost right.
   */
  it("puts each edge on the side facing that neighbour", () => {
    for (const [row, col] of [[3, 4], [3, 5], [0, 0], [6, 7]]) {
      const here = centreOf(row, col);
      const origin = hexToScreen(row, col);

      for (const neighbour of neighboursOf(row, col)) {
        const there = centreOf(neighbour.row, neighbour.col);
        const [a, b] = EDGE_BY_DIRECTION[neighbour.direction];

        const midX = origin.x + (a[0] + b[0]) / 2;
        const midY = origin.y + (a[1] + b[1]) / 2;

        assert.ok(
          Math.abs(midX - (here.x + there.x) / 2) < 0.001 &&
            Math.abs(midY - (here.y + there.y) / 2) < 0.001,
          `(${row},${col}) ${neighbour.direction}: edge midpoint (${midX}, ${midY}) ` +
            `is not between the tile centres`,
        );
      }
    }
  });

  it("traces a closed hexagon when the six edges are walked", () => {
    // Every corner must be shared by exactly two edges, or the outline of a
    // province would have gaps in it.
    const corners = new Map();
    for (const direction of DIRECTIONS) {
      for (const point of EDGE_BY_DIRECTION[direction]) {
        const key = point.join(",");
        corners.set(key, (corners.get(key) ?? 0) + 1);
      }
    }
    assert.equal(corners.size, 6, "a hexagon has six corners");
    for (const [corner, uses] of corners) {
      assert.equal(uses, 2, `corner ${corner} is used by ${uses} edges, not 2`);
    }
  });
});
