/**
 * Every tunable number in the game, in one place.
 *
 * Rules code must import from here rather than inlining a literal, so that
 * balancing the game is a data edit instead of a search through logic.
 *
 * These values are starting guesses. See docs/roadmap/balance.md for what each
 * one controls and which symptom points at which constant.
 *
 * Tiers are 1-indexed in the rules and 0-indexed in these arrays; use the
 * accessors at the bottom rather than subtracting 1 at every call site.
 */

/* =========================
   UNITS — Phase 3
========================= */

/** Cost to buy a unit. The same at every tier: higher tiers come from merging. */
export const UNIT_COST = 10;

/** Attack value per tier, and what the unit contributes to a tile's defence. */
export const UNIT_STRENGTH = [1, 2, 3, 4];

/** Highest tier a unit can reach. Merging two of these is illegal. */
export const MAX_TIER = UNIT_STRENGTH.length;

/** Tiles a unit may travel per turn. */
export const MOVE_RANGE = 4;

/** Phase 3 only: a flat allowance, removed once income exists in Phase 4. */
export const START_TREASURY = 25;

/* =========================
   ECONOMY — Phase 4
========================= */

/** Income per owned tile per turn. Income scales with territory, so a lead compounds. */
export const INCOME_PER_TILE = 1;

/** Upkeep per turn by tier. Tripling makes large armies genuinely risky. */
export const UNIT_UPKEEP = [2, 6, 18, 54];

/* =========================
   BUILDINGS AND TERRAIN — Phase 5
========================= */

export const TOWER_COST = 15;

/** A tower defends its tile and its neighbours exactly as a unit of this strength would. */
export const TOWER_STRENGTH = 2;

export const FARM_COST_BASE = 12;

/** Added to the farm cost for each farm already in that province. */
export const FARM_COST_STEP = 2;

/** Flat addition to a province's income per farm. */
export const FARM_INCOME = 4;

/** Chance per tree per turn to spread to an adjacent tile. The most sensitive number here. */
export const TREE_SPREAD_CHANCE = 0.25;

/** Turns a grave persists before it becomes a tree. */
export const GRAVE_TO_TREE_TURNS = 1;

/* =========================
   OPPONENT — Phase 6
========================= */

/** Weights for the AI's position evaluation. One function, every difficulty. */
export const AI_WEIGHTS = {
  tiles: 1.0,
  income: 2.0,
  army: 1.5,
  capital: 3.0,
  threat: 2.0,
};

/** An AI turn must never feel like a hang. */
export const AI_TIME_CAP_MS = 1000;

/* =========================
   ACCESSORS
========================= */

/** Strength of a unit at `tier` (1-based). */
export function strengthOf(tier) {
  return UNIT_STRENGTH[tier - 1];
}

/** Upkeep of a unit at `tier` (1-based). */
export function upkeepOf(tier) {
  return UNIT_UPKEEP[tier - 1];
}

/** Cost of the next farm in a province that already has `existingFarms`. */
export function farmCost(existingFarms) {
  return FARM_COST_BASE + FARM_COST_STEP * existingFarms;
}
