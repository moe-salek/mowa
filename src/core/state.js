/**
 * Game state: construction and serialisation.
 *
 * State is plain data. Nothing in src/core/ may import from src/game/ or
 * src/editor/ — the rules must run with no screen attached, or the AI in
 * Phase 6 cannot use them.
 *
 * See docs/roadmap/architecture.md for the full shape and the reasoning.
 *
 * STATUS: Phase 1 — ownership and provinces. Turns arrive in Phase 2, units in
 * Phase 3, and serialisation in Phase 7.
 */

import { neighboursOf } from "../shared/hex.js";
import { MAX_PLAYERS, TILE } from "../shared/map-format.js";
import { UNOWNED, computeProvinces } from "./provinces.js";

const NOT_YET = (phase, what) =>
  new Error(`${what} arrives in Phase ${phase}. See docs/roadmap/.`);

/**
 * How far a player's starting territory reaches from their spawn tile.
 *
 * One tile would leave the first turn with nothing to decide; a radius of one
 * gives each player up to seven tiles and a real opening position. Blocked and
 * void tiles are skipped, so a spawn against a mountain simply starts smaller.
 */
export const SPAWN_RADIUS = 1;

/**
 * Build the starting state for a map.
 *
 * Land not reached by a spawn starts unowned. That is deliberate: the opening
 * is about expanding into neutral ground rather than meeting the enemy on turn
 * one.
 *
 * @param {object} map       a parsed .mowamap (terrain only, never mutated)
 * @param {object[]} players e.g. [{ id: 0, kind: "human" }, { id: 1, kind: "ai" }]
 * @returns {object} game state
 */
export function createInitialState(map, players) {
  if (!Array.isArray(players) || players.length === 0) {
    throw new Error("A game needs at least one player.");
  }
  if (players.length > MAX_PLAYERS) {
    throw new Error(`Mowa supports at most ${MAX_PLAYERS} players.`);
  }

  const spawns = map.spawns ?? [];
  for (const player of players) {
    if (!spawns.some((s) => s.player === player.id)) {
      throw new Error(
        `This map has no spawn point for player ${player.id}. ` +
          "Place one in the map editor.",
      );
    }
  }

  const owner = new Int8Array(map.rows * map.cols).fill(UNOWNED);

  for (const spawn of spawns) {
    if (!players.some((p) => p.id === spawn.player)) continue;

    const territory = territoryAround(map, spawn);
    // Reading a .mowamap validates this, but core is also called directly, and
    // a player who silently starts with nothing produces an unplayable game
    // that only fails much later and much more confusingly.
    if (territory.length === 0) {
      throw new Error(
        `Player ${spawn.player}'s start at row ${spawn.row}, column ${spawn.col} ` +
          "is not on land.",
      );
    }

    for (const index of territory) owner[index] = spawn.player;
  }

  return {
    turn: 1,
    currentPlayer: players[0].id,
    players: players.map((p) => ({ ...p })),
    map,
    owner,
    provinces: computeProvinces(map, owner),
  };
}

/**
 * Tile indices a spawn claims: the spawn itself plus land within SPAWN_RADIUS.
 *
 * Walks outward one ring at a time rather than taking everything within a
 * straight-line distance, so territory cannot jump a wall of blocked tiles.
 */
function territoryAround(map, spawn) {
  const { rows, cols, tiles } = map;
  const start = spawn.row * cols + spawn.col;

  if (tiles[start] !== TILE.LAND) return [];

  const claimed = new Set([start]);
  let frontier = [{ row: spawn.row, col: spawn.col }];

  for (let step = 0; step < SPAWN_RADIUS; step++) {
    const next = [];

    for (const tile of frontier) {
      for (const n of neighboursOf(tile.row, tile.col)) {
        if (n.row < 0 || n.row >= rows || n.col < 0 || n.col >= cols) continue;

        const index = n.row * cols + n.col;
        if (claimed.has(index)) continue;
        if (tiles[index] !== TILE.LAND) continue;

        claimed.add(index);
        next.push(n);
      }
    }

    frontier = next;
  }

  return [...claimed];
}

/** Every tile index owned by `player`. */
export function tilesOwnedBy(state, player) {
  const owned = [];
  for (let i = 0; i < state.owner.length; i++) {
    if (state.owner[i] === player) owned.push(i);
  }
  return owned;
}

/**
 * Convert state to something JSON.stringify can handle.
 *
 * Typed arrays and Maps are convenient in memory and are not JSON. Converting
 * happens here and only here, so the rest of the core never thinks about it.
 */
export function serialise(state) {
  void state;
  throw NOT_YET(7, "Save and resume");
}

/** Inverse of {@link serialise}. Must round-trip exactly. */
export function deserialise(json) {
  void json;
  throw NOT_YET(7, "Save and resume");
}
