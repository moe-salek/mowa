/**
 * Provinces: connected groups of same-owner tiles.
 *
 * This is the core algorithm of the whole game. A province — not a player —
 * owns money, holds a capital, and is what splits when a front line is cut.
 *
 * Provinces are always *derived* from ownership, never edited directly and
 * kept in sync by hand. Deriving is slower and vastly harder to get wrong.
 * Optimise only if a profile says to.
 *
 * STATUS: skeleton. Phase 1 implements this.
 */

/**
 * Group owned tiles into provinces by flood fill over `neighboursOf`.
 *
 * Connectivity runs over land tiles only: `blocked` and `void` tiles are never
 * members and never join two groups.
 *
 * @param {object} map    parsed .mowamap, for terrain
 * @param {Int8Array} owner  player id per tile, -1 for unowned
 * @returns {{id: number, player: number, tiles: string[]}[]}
 */
export function computeProvinces(map, owner) {
  void map;
  void owner;
  throw new Error("Provinces arrive in Phase 1. See docs/roadmap/phase-1-territory.md.");
}
