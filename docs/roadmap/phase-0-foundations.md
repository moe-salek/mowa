# Phase 0 — Foundations

**Effort:** S (an evening) · **Depends on:** nothing · **Unlocks:** everything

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

- [ ] Add a test runner. `node --test` is built in and needs no dependency.
- [ ] Add `npm test` to `package.json` alongside the existing `check` script.
- [ ] Create `src/core/` with `state.js`, `rules.js`, `provinces.js` and
      `balance.js`, exporting stubs.
- [ ] Populate `balance.js` from [balance.md](balance.md).
- [ ] Add a GitHub Action running `npm run check` and `npm test` on push and
      pull request.

### Tests to write

`hex.js`:

- [ ] Neighbour tables for an even column and an odd column, verified against a
      hand-drawn diagram — not against the implementation.
- [ ] Neighbours of a corner tile, and of a tile at negative coordinates.
- [ ] `gridPixelSize` at 1×1, 1×N, N×1 and 55×55.
- [ ] Round-trip: every neighbour of X counts X among its own neighbours. This
      one property catches most offset-table errors on its own.

`map-format.js`:

- [ ] RLE round-trip on a random grid.
- [ ] Malformed runs: wrong shape, negative count, unknown tile code.
- [ ] Tile count disagreeing with `rows × cols`, both over and under.
- [ ] Invalid dimensions: zero, fractional, negative, above the 256 ceiling.
- [ ] Both gzip and plain-JSON reads produce identical results.
- [ ] The two 21×21 files in `maps/` still load and report `Custom (21x21)`.

---

## Acceptance

- [ ] `npm test` passes.
- [ ] Deliberately flipping one neighbour offset makes a test fail with a
      message that identifies which direction broke.
- [ ] CI runs both scripts and blocks a pull request that breaks either.

---

## Traps

**Testing the implementation instead of the behaviour.** Writing the expected
neighbour list by copying it out of `hex.js` proves only that the file has not
changed. Derive the expectations from a drawing of the grid.

**Letting `src/core/` import from `src/game/`.** It is tempting on day one and
compounds forever. If a helper is needed by both, it belongs in `src/shared/`.
