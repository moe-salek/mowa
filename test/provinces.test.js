import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { TILE } from "../src/shared/map-format.js";
import {
  UNOWNED,
  computeProvinces,
  reconcileProvinces,
} from "../src/core/provinces.js";

/**
 * Boards are written as text so the shape under test is visible in the test.
 *
 *   . land, unowned      # blocked      _ void
 *   A land owned by player 0
 *   B land owned by player 1
 */
function board(rows) {
  const lines = rows.trim().split("\n").map((l) => l.trim().split(/\s+/));
  const height = lines.length;
  const width = lines[0].length;

  for (const line of lines) {
    assert.equal(line.length, width, "every board row must be the same width");
  }

  const tiles = [];
  const owner = new Int8Array(height * width).fill(UNOWNED);

  lines.forEach((line, row) => {
    line.forEach((cell, col) => {
      const index = row * width + col;
      if (cell === "#") tiles.push(TILE.BLOCKED);
      else if (cell === "_") tiles.push(TILE.VOID);
      else tiles.push(TILE.LAND);

      if (cell === "A") owner[index] = 0;
      if (cell === "B") owner[index] = 1;
    });
  });

  return { map: { rows: height, cols: width, tiles }, owner };
}

const sizes = (provinces) => provinces.map((p) => p.indices.length);

describe("computeProvinces", () => {
  it("finds nothing on a board with no owned tiles", () => {
    const { map, owner } = board(`
      . . .
      . . .
    `);
    assert.deepEqual(computeProvinces(map, owner), []);
  });

  it("groups touching same-owner tiles into one province", () => {
    // Column 0 is even, column 1 is odd and sits half a tile lower, so (0,0)
    // and (0,1) are neighbours in this layout.
    const { map, owner } = board(`
      A A .
      . . .
    `);
    const provinces = computeProvinces(map, owner);
    assert.equal(provinces.length, 1);
    assert.equal(provinces[0].player, 0);
    assert.equal(provinces[0].indices.length, 2);
  });

  it("keeps different players apart even when adjacent", () => {
    const { map, owner } = board(`
      A B .
      . . .
    `);
    const provinces = computeProvinces(map, owner);
    assert.equal(provinces.length, 2);
    assert.deepEqual(provinces.map((p) => p.player).sort(), [0, 1]);
  });

  it("never includes a blocked or void tile", () => {
    const { map, owner } = board(`
      A # A
      _ A _
    `);
    for (const province of computeProvinces(map, owner)) {
      for (const index of province.indices) {
        assert.equal(map.tiles[index], TILE.LAND, `tile ${index} should be land`);
      }
    }
  });

  it("does not connect two territories across a blocked tile", () => {
    // A wall of blocked tiles down the middle: the two halves cannot be one
    // province even though they belong to the same player.
    const { map, owner } = board(`
      A # A
      A # A
      A # A
    `);
    const provinces = computeProvinces(map, owner);
    assert.equal(provinces.length, 2, "a mountain range separates provinces");
    assert.deepEqual(sizes(provinces), [3, 3]);
  });

  it("does not swallow a blocked tile even when the owner array claims it", () => {
    // Terrain can change under an owned tile, so the owner array can outlive
    // the land. Membership is decided by terrain, not by ownership alone.
    const { map, owner } = board(`
      A # A
    `);
    owner[1] = 0;

    const provinces = computeProvinces(map, owner);
    assert.deepEqual(
      sizes(provinces),
      [1, 1],
      "the blocked tile must not join the two sides into one province",
    );
    for (const province of provinces) {
      for (const index of province.indices) {
        assert.equal(map.tiles[index], TILE.LAND);
      }
    }
  });

  it("returns provinces and their tiles in a deterministic order", () => {
    // Big enough that a depth-first walk does not visit tiles in index order:
    // a two-tile province would pass even without sorting.
    const { map, owner } = board(`
      A A A
      A A A
      A A A
    `);
    const once = computeProvinces(map, owner);
    const twice = computeProvinces(map, owner);
    assert.deepEqual(once, twice);

    assert.equal(once.length, 1);
    assert.deepEqual(
      once[0].indices,
      [...once[0].indices].sort((a, b) => a - b),
      "tiles must come back in ascending index order",
    );
  });

  it("orders provinces by their lowest tile", () => {
    const { map, owner } = board(`
      A . B
      A . B
    `);
    const provinces = computeProvinces(map, owner);
    assert.ok(provinces[0].indices[0] < provinces[1].indices[0]);
  });

  it("rejects an owner array that does not match the map", () => {
    const { map } = board(`
      . .
      . .
    `);
    assert.throws(
      () => computeProvinces(map, new Int8Array(3)),
      /3 entries for a 2x2 map/,
    );
  });
});

describe("splitting a province", () => {
  /**
   * A bridge: two blobs joined by a single tile. Cutting the middle is the
   * canonical split, and the reason provinces are derived rather than
   * maintained by hand.
   */
  const bridge = () =>
    board(`
      A . A
      A A A
      A . A
    `);

  it("is one province while the bridge stands", () => {
    const { map, owner } = bridge();
    assert.equal(computeProvinces(map, owner).length, 1);
  });

  it("becomes two when the bridge is cut", () => {
    const { map, owner } = bridge();
    const middle = 1 * map.cols + 1;

    owner[middle] = UNOWNED;
    const provinces = computeProvinces(map, owner);

    assert.equal(provinces.length, 2, "cutting the bridge splits the province");
    assert.equal(
      provinces.reduce((n, p) => n + p.indices.length, 0),
      6,
      "no tile is lost or duplicated in the split",
    );
  });

  it("merges back into one when the bridge is restored", () => {
    const { map, owner } = bridge();
    const middle = 1 * map.cols + 1;

    owner[middle] = UNOWNED;
    assert.equal(computeProvinces(map, owner).length, 2);

    owner[middle] = 0;
    assert.equal(computeProvinces(map, owner).length, 1);
  });
});

describe("reconcileProvinces — the split identity rule", () => {
  it("gives the larger half the original id", () => {
    // Five tiles left of the cut, two right of it.
    const { map, owner } = board(`
      A A A A A A A
      . . . A . . .
      . . . . . . .
    `);
    const cut = 1 * map.cols + 3;
    owner[cut] = 0;

    const before = computeProvinces(map, owner);
    assert.equal(before.length, 1);
    const originalId = before[0].id;

    // Cut the row so the left side keeps four tiles and the right keeps two.
    owner[0 * map.cols + 4] = UNOWNED;

    const after = reconcileProvinces(map, owner, before);
    assert.equal(after.length, 2);

    const larger = after.reduce((a, b) => (a.indices.length >= b.indices.length ? a : b));
    const smaller = after.find((p) => p !== larger);

    assert.ok(larger.indices.length > smaller.indices.length, "sanity: sizes differ");
    assert.equal(larger.id, originalId, "the larger half keeps the id");
    assert.notEqual(smaller.id, originalId, "the smaller half gets a fresh id");
  });

  it("breaks a tie by lowest tile index, so the result is deterministic", () => {
    // Two halves of exactly three tiles each.
    const { map, owner } = board(`
      A A A . A A A
      . . . . . . .
    `);
    const before = computeProvinces(map, owner);
    assert.equal(before.length, 2, "already two provinces; ids are 0 and 1");

    // Join them, then split again at the same place.
    owner[3] = 0;
    const joined = reconcileProvinces(map, owner, before);
    assert.equal(joined.length, 1);

    owner[3] = UNOWNED;
    const resplit = reconcileProvinces(map, owner, joined);

    assert.equal(resplit.length, 2);
    assert.deepEqual(sizes(resplit), [3, 3], "sanity: the halves are equal");

    const keeper = resplit.find((p) => p.id === joined[0].id);
    assert.ok(keeper, "one half keeps the joined province's id");
    assert.equal(
      keeper.indices[0],
      Math.min(...resplit.map((p) => p.indices[0])),
      "the tie goes to the half holding the lowest tile index",
    );
  });

  it("gives a merged province the id of its largest contributor", () => {
    // A lone tile and a four-tile province, same player, separated by a gap.
    // Phase 4 hangs the treasury on the surviving id, so a merge must not hand
    // the combined province the identity of its smallest part.
    const { map, owner } = board(`
      A . A A A A
    `);
    const before = computeProvinces(map, owner);
    assert.deepEqual(sizes(before), [1, 4], "sanity: one lone tile, one block");

    const lone = before.find((p) => p.indices.length === 1);
    const block = before.find((p) => p.indices.length === 4);

    owner[1] = 0; // close the gap
    const after = reconcileProvinces(map, owner, before);

    assert.equal(after.length, 1, "sanity: they merged");
    assert.equal(
      after[0].id,
      block.id,
      `merged province should inherit ${block.id} from the four-tile half, not ${lone.id}`,
    );
  });

  it("keeps a province's id when it grows into a lower-numbered tile", () => {
    const { map, owner } = board(`
      . A A A
    `);
    const before = computeProvinces(map, owner);
    const originalId = before[0].id;

    owner[0] = 0; // capture the tile before the province's current first
    const after = reconcileProvinces(map, owner, before);

    assert.equal(after.length, 1);
    assert.equal(after[0].id, originalId, "growing must not renumber a province");
  });

  it("does not inherit an enemy province's identity when taking its ground", () => {
    // The attacker starts with one tile and takes three, so the *enemy* is the
    // larger contributor to the resulting province. Anything that ranks
    // ancestry by tile count alone would hand over the defender's id here — and
    // in Phase 4, their treasury.
    const { map, owner } = board(`
      A B B B
    `);
    const before = computeProvinces(map, owner);
    const mine = before.find((p) => p.player === 0);
    const enemy = before.find((p) => p.player === 1);
    assert.equal(enemy.indices.length, 3, "sanity: the defender is bigger");

    owner[1] = 0;
    owner[2] = 0;
    owner[3] = 0;
    const after = reconcileProvinces(map, owner, before);

    assert.equal(after.length, 1);
    assert.equal(after[0].player, 0);
    assert.notEqual(after[0].id, enemy.id, "must not adopt the defender's id");
    assert.equal(after[0].id, mine.id, "should keep the attacker's own id");
  });

  it("never issues the same id to two provinces", () => {
    const { map, owner } = board(`
      A A A A A
      A . . . A
      A A A A A
    `);
    const before = computeProvinces(map, owner);

    // Break the ring in two places, producing several pieces at once.
    owner[2] = UNOWNED;
    owner[2 * map.cols + 2] = UNOWNED;

    const after = reconcileProvinces(map, owner, before);
    const ids = after.map((p) => p.id);
    assert.equal(new Set(ids).size, ids.length, `duplicate id in ${ids}`);
  });
});
