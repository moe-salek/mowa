/**
 * The rules engine.
 *
 * Every player action is a serialisable command applied by one function. That
 * single decision is what gives us undo, the AI, tests, save/resume and
 * reproducible bug reports — see docs/roadmap/architecture.md.
 *
 *   { type: "BUY_UNIT",  province: 2, tile: "8,11", tier: 1 }
 *   { type: "MOVE_UNIT", from: "8,11", to: "8,12" }
 *   { type: "BUILD",     tile: "9,11", building: "farm" }
 *   { type: "END_TURN" }
 *
 * STATUS: skeleton. Phase 2 adds END_TURN; Phase 3 adds the rest.
 */

/** Every command type the engine will understand. */
export const COMMAND = {
  BUY_UNIT: "BUY_UNIT",
  MOVE_UNIT: "MOVE_UNIT",
  BUILD: "BUILD",
  END_TURN: "END_TURN",
};

const NOT_YET = (phase, what) =>
  new Error(`${what} arrives in Phase ${phase}. See docs/roadmap/.`);

/**
 * Apply a command, returning the next state. Never mutates `state`.
 *
 * Throws on an illegal command rather than returning false: the UI's job is to
 * offer only legal commands, so an illegal one reaching here is a bug, and it
 * should fail loudly in a test rather than silently do nothing.
 *
 * @returns {object} the next state
 */
export function applyCommand(state, command) {
  void state;
  void command;
  throw NOT_YET(2, "The turn loop");
}

/**
 * Every legal command for the current player, right now.
 *
 * This is the only door the AI needs: it picks from this list rather than
 * carrying its own copy of the rules. If the AI ever needs to compute legality
 * itself, this function is missing something.
 *
 * @returns {object[]}
 */
export function legalCommands(state) {
  void state;
  throw NOT_YET(2, "The turn loop");
}
