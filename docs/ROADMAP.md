# Roadmap

Where Mowa is now, and how it could become an actual turn-based strategy game.

**Today:** the editor paints maps; the game loads them and moves one pawn.
Everything below is unbuilt.

Phases are ordered so each one is playable on its own. Do not start a phase
before the one above it — most of them need the turn loop to exist.

---

## Phase 1 — Territory

Give the board an owner model. No economy yet.

- [ ] Add a `players` concept (2 players, one human).
- [ ] Store per-tile ownership separately from terrain, so maps stay terrain-only.
- [ ] Compute **provinces**: connected groups of same-owner tiles (flood fill
      over `neighboursOf`). This is the unit that owns money later.
- [ ] Render ownership as tile tint, with a darker outline around each province.
- [ ] Seed starting territory from the map (see *Map format changes* below).

**Done when:** the board shows two coloured territories and correctly re-splits
a province into two when it is cut in half.

---

## Phase 2 — Turn loop

- [ ] Turn state machine: current player, turn number, end-turn action.
- [ ] "End turn" button and an on-screen indicator of whose turn it is.
- [ ] Per-turn hooks for income and upkeep (empty for now).
- [ ] Block all input while it is not the human's turn.

**Done when:** turns alternate and the turn counter is visible.

---

## Phase 3 — Economy

- [ ] Each province holds a treasury.
- [ ] Income: +1 per owned tile per turn.
- [ ] Upkeep: each unit costs its tier's upkeep per turn.
- [ ] A province that cannot pay upkeep loses its units.
- [ ] Show the selected province's balance and net income.

**Done when:** a province visibly accumulates money and goes bankrupt if
overspent.

---

## Phase 4 — Units and capture

This is the phase that makes it a game.

- [ ] Unit tiers 1–4, each with a strength and an upkeep cost.
- [ ] Buy a unit into a province (costs 10).
- [ ] Merge two units of the same tier into the next tier.
- [ ] Movement: up to 4 tiles per turn within reachable territory.
- [ ] Capture: move onto an enemy tile if your strength exceeds its defence.
- [ ] Defence: a tile is defended by the strongest adjacent friendly unit or
      tower.
- [ ] A unit that has moved or been bought cannot act again this turn.

**Done when:** two humans can take turns capturing each other's tiles.

---

## Phase 5 — Buildings

- [ ] **Farm** — increases province income; cost rises with each farm built.
- [ ] **Tower** — raises the defence of surrounding tiles.
- [ ] **Capital** — one per province, holds the treasury; losing it splits the
      province and zeroes the money.
- [ ] Trees that spread each turn and suppress a tile's income until cleared.

---

## Phase 6 — Opponent

- [ ] A simple AI: buy what it can afford, capture the weakest reachable tile,
      defend its capital.
- [ ] Difficulty by lookahead depth or by how much it is willing to overspend.

---

## Phase 7 — Polish

- [ ] Win/lose detection and an end screen.
- [ ] Undo the last action within a turn.
- [ ] Save and resume a game in progress (`localStorage`).
- [ ] Move animations and sound.
- [ ] Touch support — the board is pointer-driven, but nothing is sized for
      fingers yet.

---

## Map format changes this will need

Phase 1 needs starting positions, which v1 cannot express. When that lands:

- Add a `spawns` array (`[{player, row, col}]`) to the payload.
- Add a **Spawn** tool to the editor.
- Adding a new *tile code* is a breaking change and must bump the format to
  version 2 — see [ADR-0002](adr/0002-mowamap-file-format.md). Adding a new
  optional top-level key is not.

---

## Engineering debt worth clearing

Not features, but they will hurt if left.

- [ ] **No tests.** The pure logic (`hex.js`, `map-format.js`) is easy to test
      and is exactly what a rules engine will be built on. Worth adding before
      Phase 4, not after.
- [ ] **Large maps rebuild the whole DOM.** A 55×55 map is 3,025 elements. Fine
      today, but unit sprites and per-turn ownership repaints will make this the
      bottleneck. Consider canvas rendering if it bites.
- [ ] **Editor keyboard accessibility.** Tiles are deliberately not focusable
      (3,025 tab stops is worse than none), so the canvas is pointer-only. A
      keyboard cursor mode would fix this properly.
- [ ] **No CI.** A GitHub Action running a linter and the future tests would
      catch drift on pull requests.
