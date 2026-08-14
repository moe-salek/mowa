# Phase 0 — Foundations

**Status:** Complete · **Effort:** S (an evening) · **Depends on:** nothing ·
**Unlocks:** everything

---

## Goal

No player-visible change. This phase exists so that every later phase is cheap
to build and safe to change. It puts a test harness around the pure logic the
whole rules engine will sit on, and creates the empty shape of
[the core](architecture.md).

Skipping this is the single most expensive decision available in this project.
The hex neighbour tables are the easiest thing here to get subtly wrong, and
every capture rule will be built on top of them.

---

## Scope

**In:** test runner, tests for existing pure modules, empty core modules, CI.

**Out:** any gameplay. Nothing renders differently at the end of this phase.

---

## Tasks

- [x] Add a test runner. `node --test` is built in and needs no dependency.
- [x] Add `npm test` to `package.json` alongside the existing `check` script.
- [x] Create `src/core/` with `state.js`, `rules.js`, `provinces.js` and
      `balance.js`, exporting stubs.
- [x] Populate `balance.js` from [balance.md](balance.md).
- [x] Add a GitHub Action running `npm run check` and `npm test` on push and
      pull request.
- [x] Add `.nvmrc`, and require Node 18+ in `engines` — `node --test` does not
      exist before it.

### Tests written

`hex.js`:

- [x] Neighbour tables for an even column and an odd column, derived from the
      layout rather than copied out of the implementation.
- [x] Neighbours of a corner tile, and of a tile at negative coordinates.
- [x] `gridPixelSize` at 1×1, 1×N, N×1 and every editor preset, cross-checked
      against the O(n²) measurement it replaced.
- [x] Symmetry: every neighbour of X counts X among its own neighbours. This
      one property catches most offset-table errors on its own.
- [x] The offset tables agree with the rendered geometry — the six neighbours
      are the six physically nearest tiles under `hexToScreen`. If the tables
      and the layout ever disagree, the board renders wrong even though the
      arithmetic "passes".

`map-format.js`:

- [x] RLE round-trip, long-run collapsing, and the empty grid.
- [x] Malformed runs: wrong shape, negative and fractional counts, unknown
      tile code, and that code `0` decodes rather than being read as falsy.
- [x] Tile count disagreeing with `rows × cols`, both over and under.
- [x] Invalid dimensions: zero, fractional, negative, non-numeric, and the 256
      ceiling from both sides.
- [x] Both gzip and plain-JSON reads produce identical results.
- [x] A legacy v1 payload carrying the stale `size` key loads, ignores it, and
      reports an honest `Custom (21x21)`.
- [x] Every map in `maps/index.json` loads and contains land, and the manifest
      and the directory agree in both directions.

`src/core/`:

- [x] The skeleton exports what later phases will call, and each stub names the
      phase that implements it.
- [x] **Isolation:** no file in `src/core/` imports from `src/game/` or
      `src/editor/`, or touches `document`/`window`. This is the rule that
      keeps a headless AI possible in Phase 6, and the easiest one to break.
      The check covers every import form — `from`, side-effect, dynamic and
      re-export — and the detector is itself tested, because a guard that
      quietly stops detecting anything is worse than no guard.
- [x] Balance constants are internally consistent — one strength and upkeep per
      tier, both rising, costs positive, spread chance a probability.

---

## Acceptance

- [x] `npm test` passes on both Node 18 and 20. (Deliberately not quoting a
      test count here: every later phase adds tests, and a number in a document
      is stale the moment it is written.)
- [x] Deliberately flipping one neighbour offset makes a test fail with a
      message that identifies which direction broke. Verified: changing the
      even-column NW offset fails four tests, reporting
      `even column: NW should be 1,1`.
- [x] CI runs both scripts and blocks a pull request that breaks either.

---

## Traps

**Testing the implementation instead of the behaviour.** Writing the expected
neighbour list by copying it out of `hex.js` proves only that the file has not
changed. Derive the expectations from a drawing of the grid.

**Letting `src/core/` import from `src/game/`.** It is tempting on day one and
compounds forever. If a helper is needed by both, it belongs in `src/shared/`.
