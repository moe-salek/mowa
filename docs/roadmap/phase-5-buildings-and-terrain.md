# Phase 5 — Buildings and terrain

**Effort:** M (a weekend) · **Depends on:** Phase 4 · **Unlocks:** Phase 7

---

## Goal

Give players something to spend money on besides units, and give the board its
own agenda. Trees are the pressure that stops a player from turtling: doing
nothing has to cost something, or the dominant strategy is to sit still.

---

## Scope

**In:** farms, towers, trees, graves.

**Out:** any building that changes the capture rules. Towers modify defence
values; nothing here should add a special case to `applyCommand`'s capture
branch.

---

## State added

```js
buildings: Map,   // tileKey -> { type: "capital" | "farm" | "tower" }
trees:     Set,   // tileKeys currently covered by trees
graves:    Map,   // tileKey -> turns remaining before it becomes a tree
```

---

## Rules

**Farm.** Adds `FARM_INCOME` to its province's income. Cost is
`FARM_COST_BASE + FARM_COST_STEP × (farms already in the province)`, so it is a
rising lever rather than an infinite one.

**Tower.** Contributes `TOWER_STRENGTH` to the defence of its own tile and all
adjacent friendly tiles, exactly as a unit of that strength would. It has no
upkeep and cannot move. This means the Phase 3 defence function gains a term,
not a special case:

```
defence(tile) = max over { tile, friendly neighbours } of
                  max(strength of unit there, strength of tower there)
```

**Trees.** A tree suppresses its tile's income to 0. At turn start, each tree
has a `TREE_SPREAD_CHANCE` of spreading to one adjacent empty land tile. A unit
may clear a tree by moving onto it, which uses its action for that turn.

Tree spread is the one place randomness enters the rules. It must use the
seeded generator from [architecture.md](architecture.md), never `Math.random`.

**Graves.** A destroyed unit leaves a grave on its tile. After
`GRAVE_TO_TREE_TURNS`, the grave becomes a tree. Losing a battle therefore
degrades the ground you were fighting over.

---

## Tasks

- [ ] `BUILD` command for farm and tower, with province funds checked.
- [ ] Rising farm cost, shown in the UI before purchase.
- [ ] Extend the defence function to include towers, as a term not a branch.
- [ ] Tree income suppression.
- [ ] Tree spread on the turn-start hook, using the seeded generator.
- [ ] Clearing a tree by moving onto it.
- [ ] Graves on unit destruction, maturing into trees.
- [ ] Render all four clearly enough to be identified at working zoom.

---

## Acceptance

- [ ] An unattended province visibly decays as trees spread and its income
      falls.
- [ ] A tower measurably changes which tiles the enemy can take — verifiable by
      a unit test on the defence function.
- [ ] Unit test: the same seed produces the same tree spread across two runs.
- [ ] Unit test: farm cost rises with each farm in that province, and not with
      farms elsewhere.
- [ ] Undo still reverses a turn that included a tree spread.

---

## Traps

**Tree spread rate is the most sensitive number in the game.** Too fast and the
map turns to scrub and the game becomes gardening; too slow and trees are
decoration. Expect to tune `TREE_SPREAD_CHANCE` more than any other constant.

**Randomness breaking undo.** If spread is re-rolled during an undo, the state
will not match. The seed must be part of state and advance deterministically,
so replaying the same commands gives the same board.

**Trees as terrain.** It is tempting to make trees a fourth tile code. Don't —
that is a breaking map-format change requiring version 2, per
[ADR-0002](../adr/0002-mowamap-file-format.md). Trees are game state and belong
in the save file, not the map file.

---

## Decisions to settle

- **Can trees spread onto owned tiles**, or only unowned ones? Owned-tile
  spread is far more aggressive.
- **Do towers block movement** or only raise defence? Only raising defence
  keeps the movement rule simple.
