import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { TILE, createBlankMap } from "../src/shared/map-format.js";
import { UNOWNED } from "../src/core/provinces.js";
import { SPAWN_RADIUS, createInitialState, tilesOwnedBy } from "../src/core/state.js";

const PLAYERS = [
  { id: 0, kind: "human" },
  { id: 1, kind: "human" },
];

/** An all-land map with the given spawns. */
function landMap(rows, cols, spawns = []) {
  const map = createBlankMap(rows, cols, "Test");
  map.tiles = new Array(rows * cols).fill(TILE.LAND);
  map.spawns = spawns;
  return map;
}

const twoSpawns = [
  { player: 0, row: 2, col: 2 },
  { player: 1, row: 2, col: 8 },
];

describe("createInitialState", () => {
  it("refuses a map with no spawn for a player", () => {
    const map = landMap(5, 11, [{ player: 0, row: 2, col: 2 }]);
    assert.throws(
      () => createInitialState(map, PLAYERS),
      /no spawn point for player 1/,
    );
  });

  it("refuses more players than the game supports", () => {
    const map = landMap(5, 11, twoSpawns);
    assert.throws(
      () => createInitialState(map, [...PLAYERS, { id: 2, kind: "human" }]),
      /at most 2 players/,
    );
  });

  it("starts on turn 1 with the first player to move", () => {
    const state = createInitialState(landMap(5, 11, twoSpawns), PLAYERS);
    assert.equal(state.turn, 1);
    assert.equal(state.currentPlayer, 0);
  });

  it("gives each player a province around their spawn", () => {
    const state = createInitialState(landMap(5, 11, twoSpawns), PLAYERS);

    assert.equal(state.provinces.length, 2, "one province each, not touching");
    assert.deepEqual(state.provinces.map((p) => p.player).sort(), [0, 1]);
  });

  it("claims the spawn tile and its neighbours, and no more", () => {
    const map = landMap(5, 11, twoSpawns);
    const state = createInitialState(map, PLAYERS);

    // Open land, so a radius of one reaches all six neighbours.
    const expected = 1 + 6 * SPAWN_RADIUS;
    assert.equal(tilesOwnedBy(state, 0).length, expected);
    assert.equal(tilesOwnedBy(state, 1).length, expected);

    const spawnIndex = twoSpawns[0].row * map.cols + twoSpawns[0].col;
    assert.equal(state.owner[spawnIndex], 0, "the spawn tile itself is owned");
  });

  it("leaves the rest of the map unowned, so the opening is about expansion", () => {
    const map = landMap(5, 11, twoSpawns);
    const state = createInitialState(map, PLAYERS);

    const owned = tilesOwnedBy(state, 0).length + tilesOwnedBy(state, 1).length;
    const unowned = [...state.owner].filter((o) => o === UNOWNED).length;

    assert.equal(owned + unowned, map.rows * map.cols);
    assert.ok(unowned > owned, "most of the board starts neutral");
  });

  it("does not spread starting territory through blocked tiles", () => {
    const map = landMap(5, 11, [
      { player: 0, row: 2, col: 2 },
      { player: 1, row: 2, col: 8 },
    ]);
    // Wall player 0 in on every side.
    for (const [r, c] of [[1, 2], [3, 2], [1, 1], [2, 1], [1, 3], [2, 3]]) {
      map.tiles[r * map.cols + c] = TILE.BLOCKED;
    }

    const state = createInitialState(map, PLAYERS);
    assert.deepEqual(
      tilesOwnedBy(state, 0),
      [2 * map.cols + 2],
      "a walled-in spawn owns only its own tile",
    );
  });

  it("refuses a spawn that is not on land", () => {
    // parsePayload rejects this when reading a file, but core is also called
    // directly, and starting a player with no territory at all is worse than
    // failing here.
    const map = landMap(5, 11, twoSpawns);
    map.tiles[2 * map.cols + 2] = TILE.BLOCKED;

    assert.throws(
      () => createInitialState(map, PLAYERS),
      /Player 0's start at row 2, column 2 is not on land/,
    );
  });

  it("never claims a blocked or void tile", () => {
    const map = landMap(5, 11, twoSpawns);
    map.tiles[2 * map.cols + 3] = TILE.BLOCKED;
    map.tiles[1 * map.cols + 2] = TILE.VOID;

    const state = createInitialState(map, PLAYERS);
    for (let i = 0; i < state.owner.length; i++) {
      if (state.owner[i] !== UNOWNED) {
        assert.equal(map.tiles[i], TILE.LAND, `tile ${i} is owned but not land`);
      }
    }
  });

  it("does not mutate the map it was given", () => {
    const map = landMap(5, 11, twoSpawns);
    const before = JSON.stringify(map);

    createInitialState(map, PLAYERS);
    assert.equal(JSON.stringify(map), before, "terrain is read-only during play");
  });

  it("is deterministic", () => {
    const map = landMap(5, 11, twoSpawns);
    const a = createInitialState(map, PLAYERS);
    const b = createInitialState(map, PLAYERS);

    assert.deepEqual([...a.owner], [...b.owner]);
    assert.deepEqual(a.provinces, b.provinces);
  });
});
