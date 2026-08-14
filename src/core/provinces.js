/**
 * Provinces: connected groups of same-owner tiles.
 *
 * This is the core algorithm of the whole game. A province — not a player —
 * owns money, holds a capital, and is what splits when a front line is cut.
 *
 * Provinces are always *derived* from ownership, never edited directly and
 * kept in sync by hand. Deriving is slower and vastly harder to get wrong.
 * Optimise only if a profile says to.
 */

import { neighboursOf, tileKey } from "../shared/hex.js";
import { TILE } from "../shared/map-format.js";

/** No owner. Stored in the owner array, so it must fit in an Int8Array. */
export const UNOWNED = -1;

/**
 * Group owned tiles into provinces by flood fill over `neighboursOf`.
 *
 * Connectivity runs over land tiles only: `blocked` and `void` tiles are never
 * members and never join two groups. Two territories touching across a
 * mountain are two provinces.
 *
 * Ordering is deterministic — provinces come back in ascending order of their
 * lowest tile index, and each province's tiles are in ascending index order.
 * Determinism matters: province ids end up in save files and in the AI's
 * search, and an unstable order would make both irreproducible.
 *
 * @param {object} map      parsed .mowamap, for terrain
 * @param {Int8Array} owner player id per tile, UNOWNED for none
 * @returns {{id: number, player: number, tiles: string[], indices: number[]}[]}
 */
export function computeProvinces(map, owner) {
  const { rows, cols, tiles } = map;
  const total = rows * cols;

  if (owner.length !== total) {
    throw new Error(
      `Owner array has ${owner.length} entries for a ${rows}x${cols} map (${total}).`,
    );
  }

  const seen = new Uint8Array(total);
  const provinces = [];

  for (let start = 0; start < total; start++) {
    if (seen[start]) continue;
    if (tiles[start] !== TILE.LAND) continue;
    if (owner[start] === UNOWNED) continue;

    const player = owner[start];
    const indices = [];
    // Iterative, not recursive: a 55x55 province would blow the call stack.
    const stack = [start];
    seen[start] = 1;

    while (stack.length > 0) {
      const index = stack.pop();
      indices.push(index);

      const row = Math.floor(index / cols);
      const col = index % cols;

      for (const n of neighboursOf(row, col)) {
        if (n.row < 0 || n.row >= rows || n.col < 0 || n.col >= cols) continue;

        const nIndex = n.row * cols + n.col;
        if (seen[nIndex]) continue;
        if (tiles[nIndex] !== TILE.LAND) continue;
        if (owner[nIndex] !== player) continue;

        seen[nIndex] = 1;
        stack.push(nIndex);
      }
    }

    indices.sort((a, b) => a - b);
    provinces.push({
      id: provinces.length,
      player,
      indices,
      tiles: indices.map((i) => tileKey(Math.floor(i / cols), i % cols)),
    });
  }

  return provinces;
}

/**
 * Re-derive provinces after an ownership change, carrying ids across a split.
 *
 * **The split rule:** when one province becomes several, the largest resulting
 * piece keeps the original id. Ties are broken by lowest tile index, so the
 * outcome never depends on iteration order. Every other piece gets a fresh id.
 *
 * Phase 4 hangs the treasury and the capital on this: the half that keeps the
 * id keeps the money. Changing this rule later silently changes who goes
 * bankrupt, so it is pinned by tests.
 *
 * @param {object} map
 * @param {Int8Array} owner
 * @param {object[]} previous provinces from before the change
 * @returns {object[]} provinces with ids preserved where possible
 */
export function reconcileProvinces(map, owner, previous) {
  const fresh = computeProvinces(map, owner);

  // Which old province held each tile, and who owned it. Ancestry is only
  // inherited within a player: taking enemy ground starts a new province
  // rather than adopting the victim's identity and treasury.
  const oldOfTile = new Map();
  for (const province of previous) {
    for (const index of province.indices) {
      oldOfTile.set(index, { id: province.id, player: province.player });
    }
  }

  /**
   * The old province a new piece most came from — by tile count, not by which
   * tile happens to sort first. Using the lowest tile instead would hand a
   * merged province the identity of its smallest part, and in Phase 4 that
   * destroys the larger treasury.
   */
  function ancestorOf(province) {
    const overlap = new Map();

    for (const index of province.indices) {
      const old = oldOfTile.get(index);
      if (old === undefined || old.player !== province.player) continue;
      overlap.set(old.id, (overlap.get(old.id) ?? 0) + 1);
    }
    if (overlap.size === 0) return undefined;

    let best;
    let bestCount = -1;
    // Ties go to the lowest old id, so the result never depends on Map order.
    for (const [id, count] of [...overlap].sort((a, b) => a[0] - b[0])) {
      if (count > bestCount) {
        best = id;
        bestCount = count;
      }
    }
    return best;
  }

  const contenders = new Map();
  for (const province of fresh) {
    const ancestor = ancestorOf(province);
    if (ancestor === undefined) continue;
    if (!contenders.has(ancestor)) contenders.set(ancestor, []);
    contenders.get(ancestor).push(province);
  }

  // Of the pieces descended from one old province, the largest keeps its id.
  // Ties by lowest tile index, so a symmetric split is still deterministic.
  const keepers = new Set();
  const claimed = new Set();

  for (const [oldId, pieces] of contenders) {
    pieces.sort(
      (a, b) => b.indices.length - a.indices.length || a.indices[0] - b.indices[0],
    );
    pieces[0].id = oldId;
    keepers.add(pieces[0]);
    claimed.add(oldId);
  }

  let nextId = 0;
  for (const province of fresh) {
    if (keepers.has(province)) continue;
    while (claimed.has(nextId)) nextId += 1;
    province.id = nextId;
    claimed.add(nextId);
  }

  return fresh;
}
