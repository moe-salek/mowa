# Phase 1 — Territory

**Effort:** M (a weekend) · **Depends on:** Phase 0 · **Unlocks:** Phase 2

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

- [ ] Two players, each with a colour drawn from the design tokens.
- [ ] Per-tile ownership stored separately from terrain.
- [ ] `provinces.js`: flood fill over `neighboursOf` producing the province
      list.
- [ ] Recompute provinces after any ownership change, splitting and merging
      correctly.
- [ ] Render ownership as a tile tint, with a firm outline around each province
      so boundaries are unmistakable.
- [ ] Add a second ownership signal beyond hue — a pattern, or an edge
      treatment — so the board stays readable for colour-blind players.
- [ ] Add optional `spawns` to the map format (see below).
- [ ] Add a **Spawn** tool to the editor, limited to one spawn per player.
- [ ] Seed starting territory from spawn points.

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

- [ ] A map with two spawns loads showing two outlined territories.
- [ ] Unit test: removing the middle tile of a bridge-shaped province yields
      exactly two provinces, with the expected tile counts.
- [ ] Unit test: joining two provinces of the same owner yields one.
- [ ] Unit test: a province never contains a `blocked` or `void` tile.
- [ ] The two ownership colours remain distinguishable in a grayscale
      screenshot.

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

## Decisions to settle

- **Split ownership:** which half keeps the id? *Suggested:* the larger half,
  ties broken by lowest tile index so it is deterministic.
- **Neutral land:** does the map start with unowned tiles between players, or
  is everything claimed from turn one? Unowned land makes the opening about
  expansion rather than immediate conflict.
- **Starting territory size:** one tile per spawn, or a small radius? A radius
  gives players a real first turn.
