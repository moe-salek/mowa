/**
 * Game state: construction and serialisation.
 *
 * State is plain data. Nothing in src/core/ may import from src/game/ or
 * src/editor/ — the rules must run with no screen attached, or the AI in
 * Phase 6 cannot use them.
 *
 * See docs/roadmap/architecture.md for the full shape and the reasoning.
 *
 * STATUS: skeleton. Phase 1 fills in ownership and provinces.
 */

const NOT_YET = (phase, what) =>
  new Error(`${what} arrives in Phase ${phase}. See docs/roadmap/.`);

/**
 * Build the starting state for a map.
 *
 * @param {object} map      a parsed .mowamap (terrain only, never mutated)
 * @param {object[]} players e.g. [{ id: 0, kind: "human" }, { id: 1, kind: "ai" }]
 * @returns {object} game state
 */
export function createInitialState(map, players) {
  void map;
  void players;
  throw NOT_YET(1, "Territory and provinces");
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
