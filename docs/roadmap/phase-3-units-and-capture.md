# Phase 3 — Units and capture

**Effort:** L (several sessions) · **Depends on:** Phase 2 · **Unlocks:** Phases 4, 6

---

## Goal

The milestone that matters. At the end of this phase two people can sit down,
play a complete game hot-seat, and one of them wins.

Money is a fixed starting allowance so this phase can land before the economy
exists. That ordering is deliberate: units with a flat budget are playable,
whereas an economy with nothing to spend on is not.

---

## Scope

**In:** unit tiers, buying, merging, movement, defence, capture, win detection.

**Out:** income and upkeep (Phase 4), buildings (Phase 5), AI (Phase 6). Each
province starts with `START_TREASURY` and never earns more.

---

## State added

```js
units: Map,   // tileKey -> { tier: 1..4, actedThisTurn: false }
provinces: [{ id, player, tiles, treasury }],   // treasury added here
winner: null, // player id once the game is decided
```

---

## Rules

Precise definitions. Implement these as pure functions and test them against a
hand-built board before wiring any UI.

**Strength.** A unit of tier *t* has strength `UNIT_STRENGTH[t]`.

**Defence of a tile.** The maximum strength among the tile's own unit and the
units on friendly adjacent tiles:

```
defence(tile) = max(
  strength(unit on tile),
  max over friendly neighbours n of strength(unit on n)
)
```

A tile with no unit and no defended neighbour has defence 0.

**Capture.** A unit may move onto a tile if:

```
strength(unit) > defence(target)
```

Strictly greater. Equal strength does not capture — this is what makes a
defensive line hold and is the rule players most often assume wrong.

**Movement.** Up to `MOVE_RANGE` tiles per turn, travelling through tiles the
mover's own player owns, and finishing either inside own territory or on an
adjacent capturable tile. A unit cannot pass *through* enemy territory.

**Acting.** Buying, moving or merging sets `actedThisTurn`. A unit acts once
per turn. The flag clears at turn start.

**Merging.** Two units of equal tier *t* merge into one of tier *t+1*. Tier 4
is the ceiling; merging two tier-4 units is **illegal**, not a silent no-op —
`applyCommand` throws, and the UI never offers it.

**Capture consequences.** Taking a tile transfers ownership, then recomputes
provinces. The defender's province may split into several.

**Win condition.** A player with no tiles has lost. Detect it the moment
ownership changes and declare the result — do not defer this to a later phase.

---

## Tasks

- [ ] Unit tiers 1–4 with strength and cost from `balance.js`.
- [ ] Give each province `START_TREASURY` on game start.
- [ ] `BUY_UNIT` command, placing into a province you own.
- [ ] `MOVE_UNIT` command covering movement, capture and merging.
- [ ] Defence calculation as a standalone tested function.
- [ ] Province recompute on capture, including splits.
- [ ] `actedThisTurn` set on action, cleared on turn start.
- [ ] Win detection and a stated result.
- [ ] Render units by tier, clearly distinguishable at the zoom the board
      actually sits at.
- [ ] Show, on selecting a unit, exactly which tiles it may reach or take —
      sourced from `legalCommands`, not recomputed in the renderer.

---

## Acceptance

- [ ] Two people can play a complete hot-seat game that ends with a winner.
- [ ] Unit test: a tier-2 unit cannot take a tile defended at strength 2, and
      can take one defended at strength 1.
- [ ] Unit test: capturing the middle of a bridge-shaped enemy province splits
      it into two provinces.
- [ ] Unit test: merging two tier-4 units throws.
- [ ] Unit test: a unit cannot move twice in one turn.
- [ ] Undo from Phase 2 still correctly reverses a capture, including the
      province split it caused.

---

## Traps

**Defence is the hard part.** Because a strong unit protects its neighbours, a
front line behaves as a wall rather than a row of individuals. Almost every
rules bug in this genre lives in the interaction between defence, capture and
the province split that follows. Test it as pure data first.

**Recomputing provinces mid-capture.** Ownership must transfer *before*
provinces recompute, and the split must resolve before win detection runs.
Getting this order wrong produces a phantom province or a premature victory.

**Rendering 3,025 tiles per action.** Terrain rarely changes, but ownership
tints and unit sprites now change every turn. Update only affected tiles;
measure before reaching for a canvas renderer.

---

## Decisions to settle

- **Can a bought unit act immediately?** Yes is faster and more aggressive; no
  is more tactical and gives the defender a turn to answer.
- **Can a unit capture and keep moving?** Stopping on capture is simpler to
  reason about and easier to render.
