import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

import * as balance from "../src/core/balance.js";
import { COMMAND, applyCommand, legalCommands } from "../src/core/rules.js";
import { createInitialState, deserialise, serialise } from "../src/core/state.js";
import { computeProvinces } from "../src/core/provinces.js";

const CORE_DIR = fileURLToPath(new URL("../src/core/", import.meta.url));

describe("core skeleton", () => {
  it("exposes the rules engine's two entry points", () => {
    assert.equal(typeof applyCommand, "function");
    assert.equal(typeof legalCommands, "function");
  });

  it("exposes state construction and serialisation", () => {
    assert.equal(typeof createInitialState, "function");
    assert.equal(typeof serialise, "function");
    assert.equal(typeof deserialise, "function");
  });

  it("exposes province computation", () => {
    assert.equal(typeof computeProvinces, "function");
  });

  it("names every command type it will accept", () => {
    assert.deepEqual(Object.keys(COMMAND).sort(), [
      "BUILD",
      "BUY_UNIT",
      "END_TURN",
      "MOVE_UNIT",
    ]);
    // Values match their keys, so a typo'd command type fails loudly.
    for (const [key, value] of Object.entries(COMMAND)) assert.equal(key, value);
  });

  it("points at the phase that implements each unbuilt piece", () => {
    // Stubs should say when they arrive, not fail with "undefined is not a
    // function" three call frames deep. Phase 1 implemented state and
    // provinces; the turn loop and serialisation are still ahead.
    for (const fn of [() => applyCommand({}, {}), () => legalCommands({})]) {
      assert.throws(fn, /Phase 2/, "a stub should name its phase");
    }
    assert.throws(() => serialise({}), /Phase 7/);
    assert.throws(() => deserialise("{}"), /Phase 7/);
  });
});

/** Comments stripped, so prose mentioning `document` is not read as DOM use. */
function stripComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, " ");
}

/**
 * Every module specifier in `source`, across all import and export forms.
 *
 * Matching only `from "…"` misses side-effect and dynamic imports, either of
 * which would pull the UI into core without failing this check.
 */
function moduleSpecifiers(source) {
  const patterns = [
    /\bfrom\s*["']([^"']+)["']/g, //        import x from "…" / export … from "…"
    /\bimport\s+["']([^"']+)["']/g, //      import "…"              (side effect)
    /\bimport\s*\(\s*["']([^"']+)["']/g, // import("…")             (dynamic)
  ];

  return patterns.flatMap((re) => [...source.matchAll(re)].map((m) => m[1]));
}

describe("core isolation", () => {
  // This guard is load-bearing: the AI in Phase 6 has to run the rules with no
  // screen attached. Test the detector itself, or it can rot into a check that
  // silently passes everything.
  it("detects every form an import can take", () => {
    const source = `
      import { a } from "../game/a.js";
      import "../game/b.js";
      const c = () => import("../game/c.js");
      export { d } from "../game/d.js";
    `;
    assert.deepEqual(moduleSpecifiers(source).sort(), [
      "../game/a.js",
      "../game/b.js",
      "../game/c.js",
      "../game/d.js",
    ]);
  });

  it("never imports from src/game or src/editor", () => {
    for (const file of readdirSync(CORE_DIR).filter((f) => f.endsWith(".js"))) {
      const source = readFileSync(new URL(file, `file://${CORE_DIR}`), "utf8");

      for (const spec of moduleSpecifiers(source)) {
        assert.ok(
          !/src\/(game|editor)|\.\.\/(game|editor)\//.test(spec),
          `src/core/${file} imports "${spec}" — core must not depend on the UI`,
        );
      }
    }
  });

  it("never touches the DOM", () => {
    for (const file of readdirSync(CORE_DIR).filter((f) => f.endsWith(".js"))) {
      const code = stripComments(
        readFileSync(new URL(file, `file://${CORE_DIR}`), "utf8"),
      );
      assert.ok(
        !/\bdocument\b|\bwindow\b/.test(code),
        `src/core/${file} touches the DOM — core must be headless`,
      );
    }
  });
});

describe("balance constants", () => {
  it("defines one strength and one upkeep per tier", () => {
    assert.equal(balance.UNIT_STRENGTH.length, balance.MAX_TIER);
    assert.equal(balance.UNIT_UPKEEP.length, balance.MAX_TIER);
  });

  it("increases strength and upkeep with tier", () => {
    for (let i = 1; i < balance.MAX_TIER; i++) {
      assert.ok(
        balance.UNIT_STRENGTH[i] > balance.UNIT_STRENGTH[i - 1],
        `strength must rise at tier ${i + 1}`,
      );
      assert.ok(
        balance.UNIT_UPKEEP[i] > balance.UNIT_UPKEEP[i - 1],
        `upkeep must rise at tier ${i + 1}`,
      );
    }
  });

  it("keeps every cost and rate positive", () => {
    for (const key of [
      "UNIT_COST",
      "MOVE_RANGE",
      "START_TREASURY",
      "INCOME_PER_TILE",
      "TOWER_COST",
      "TOWER_STRENGTH",
      "FARM_COST_BASE",
      "FARM_INCOME",
      "AI_TIME_CAP_MS",
    ]) {
      assert.ok(balance[key] > 0, `${key} should be positive, got ${balance[key]}`);
    }
    assert.ok(balance.FARM_COST_STEP >= 0, "farm cost must not fall as farms are added");
  });

  it("keeps tree spread a probability", () => {
    assert.ok(balance.TREE_SPREAD_CHANCE > 0 && balance.TREE_SPREAD_CHANCE <= 1);
  });

  it("reads strength and upkeep by 1-based tier", () => {
    assert.equal(balance.strengthOf(1), balance.UNIT_STRENGTH[0]);
    assert.equal(balance.upkeepOf(balance.MAX_TIER), balance.UNIT_UPKEEP.at(-1));
  });

  it("raises farm cost with each farm already in the province", () => {
    assert.equal(balance.farmCost(0), balance.FARM_COST_BASE);
    assert.ok(balance.farmCost(3) > balance.farmCost(0));
  });

  it("weights every term the AI evaluates", () => {
    assert.deepEqual(Object.keys(balance.AI_WEIGHTS).sort(), [
      "army",
      "capital",
      "income",
      "threat",
      "tiles",
    ]);
  });
});
