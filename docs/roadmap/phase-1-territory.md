# Phase 1 — Territory

**Status:** Complete · **Effort:** M (a weekend) · **Depends on:** Phase 0 ·
**Unlocks:** Phase 2

---

## Goal

Give the board an owner model, and build the algorithm the rest of the game
depends on: grouping owned tiles into **provinces**. No economy, no units, no
turns yet — this phase is about the data structure and making it visible.

---

## Scope

**In:** players, per-tile ownership, province computation, ownership rendering,
spawn points in the map format and editor.

**Out:** anything that *changes* ownership during play. Provinces are computed
from spawns and verified by tests, not by capturing.

---

## State added

```js
players:   [{ id: 0, kind: "human" }, { id: 1, kind: "human" }],
owner:     Int8Array,   // one entry per tile; player id, or -1 for unowned
provinces: [{ id, player, tiles }],   // treasury and capital arrive in Phase 4
```

---

## Rules

**Province.** A maximal connected group of tiles with the same owner, where
connectivity is `neighboursOf` over land tiles. Blocked and void tiles are
never members and never connect two groups.

**Recomputation.** Provinces are derived, never edited directly. Any ownership
change triggers a recompute of the affected area. Deriving rather than
maintaining is slower and vastly harder to get wrong; optimise only if a
profile says to.

---

## Tasks

- [x] Two players, each with a colour drawn from the design tokens.
- [x] Per-tile ownership stored separately from terrain.
- [x] `provinces.js`: flood fill over `neighboursOf` producing the province
      list.
- [x] Recompute provinces after any ownership change, splitting and merging
      correctly.
- [x] Render ownership as a tile tint, with a firm outline around each province
      so boundaries are unmistakable.
- [x] Add a second ownership signal beyond hue — a pattern, or an edge
      treatment — so the board stays readable for colour-blind players.
- [x] Add optional `spawns` to the map format (see below).
- [x] Add a **Spawn** tool to the editor, limited to one spawn per player.
- [x] Seed starting territory from spawn points.

---

## Map format change

Add an optional top-level `spawns` array:

```json
"spawns": [{ "player": 0, "row": 4,  "col": 6 },
           { "player": 1, "row": 18, "col": 16 }]
```

Per [ADR-0002](../adr/0002-mowamap-file-format.md) this is **non-breaking** and
needs no version bump: a reader that ignores an absent optional key behaves
identically. Maps without spawns stay loadable — they simply are not playable
in versus mode, and the game should say so rather than failing.

---

## Acceptance

- [x] A map with two spawns loads showing two outlined territories.
- [x] Unit test: removing the middle tile of a bridge-shaped province yields
      exactly two provinces, with the expected tile counts.
- [x] Unit test: joining two provinces of the same owner yields one.
- [x] Unit test: a province never contains a `blocked` or `void` tile.
- [x] The two ownership colours remain distinguishable in a grayscale
      screenshot — measured at 2.93:1 relative luminance, plus opposing hatch
      directions and differently coloured outlines.

---

## Traps

**Province identity across a split.** When one province becomes two, which half
keeps the id — and later the capital and treasury? Decide now and write it in
the code as a comment; Phase 4 depends on the answer.

**Diagonal neighbours.** Hex grids have six neighbours and the offset table
differs between odd and even columns. A flood fill that uses the wrong table
produces provinces that look almost right, which is worse than obviously wrong.
Phase 0's tests exist for exactly this.

---

## Decisions settled

- **Split ownership:** the largest resulting piece keeps the id, ties broken by
  lowest tile index so the outcome never depends on iteration order.
  Enforced in `reconcileProvinces` and pinned by tests.

  Ancestry is decided by **tile overlap**, not by which tile sorts first. The
  first implementation used the lowest tile, which handed a merged province the
  identity of its *smallest* part — in Phase 4 that would have destroyed the
  larger treasury. Ancestry is also not inherited across players: taking enemy
  ground starts a new province rather than adopting the victim's identity.

- **Neutral land:** yes. Only the area around each spawn starts owned, so the
  opening is about expanding into neutral ground rather than meeting the enemy
  on turn one.

- **Starting territory size:** the spawn tile plus land within one ring
  (`SPAWN_RADIUS`), walked outward so territory cannot leak through a wall of
  blocked tiles. A walled-in spawn simply starts smaller. On open ground that
  is seven tiles — enough for a real first turn.

---

## What Phase 2 inherits

- `createInitialState(map, players)` returns `{ turn, currentPlayer, players,
  map, owner, provinces }`. The turn loop advances the first two.
- `reconcileProvinces(map, owner, previous)` is ready for the first rule that
  actually changes ownership, which arrives in Phase 3.
- The game renders territory from state but has no turn concept yet, and the
  pawn is still the Phase 0 placeholder that Phase 3 replaces with real units.
