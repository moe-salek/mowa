# Phase 2 — Turn loop

**Effort:** M (a weekend) · **Depends on:** Phase 1 · **Unlocks:** Phase 3

---

## Goal

Introduce time. Players alternate, a turn can be ended, and — because the
[command model](architecture.md) makes it nearly free right now — actions
within a turn can be undone.

Undo belongs here, not in a polish phase. It costs almost nothing today and is
genuinely expensive once units, money and buildings all mutate state.

---

## Scope

**In:** turn state, end-turn, whose-turn indicator, undo and redo, per-turn
hooks.

**Out:** anything to actually *do* on a turn. At the end of this phase the only
legal command is `END_TURN`, and that is fine.

---

## State added

```js
turn: 1,
currentPlayer: 0,
// held outside game state, in the session:
history: [],   // states, or commands, for undo within the current turn
```

---

## Rules

**Turn boundary.** Ending a turn commits it. Undo cannot cross a turn boundary
— the history clears when the turn ends. This is pillar 3, and it is what makes
the game relaxing to play rather than endlessly second-guessable.

**Turn hooks.** `onTurnStart(state, player)` runs before the player may act.
Empty now; Phase 4 hangs income and upkeep on it, Phase 5 hangs tree spread.
Defining the hook now means those phases add a function rather than restructure
the loop.

---

## Tasks

- [ ] Turn state: current player and turn number.
- [ ] `END_TURN` command; advance player, increment turn after the last player.
- [ ] An end-turn control and a clear indicator of whose turn it is.
- [ ] `onTurnStart` hook, called for the incoming player.
- [ ] Ignore board input while it is not the human's turn.
- [ ] Undo within the turn, wired to the command history.
- [ ] Redo, which is nearly free once undo exists.
- [ ] Keyboard: undo and redo on the platform's usual shortcuts, matching the
      editor's existing bindings.

---

## Acceptance

- [ ] Turns alternate and the turn counter advances after the last player.
- [ ] Undo walks back through the current turn's actions and stops at the turn
      boundary.
- [ ] Redo replays them in order, and is discarded as soon as a new command is
      issued.
- [ ] Unit test: applying N commands then undoing N times yields a state deeply
      equal to the turn's starting state.

---

## Traps

**Undo by inverse operations.** Writing an "undo" for each command type doubles
the rules surface and drifts. Either snapshot the state before each command, or
replay the turn from its start minus the last command. Snapshots are simpler;
replay uses less memory. For maps this size, snapshot first and measure before
changing.

**A hook that fires on the wrong side of the boundary.** Income at turn *end*
versus turn *start* changes who benefits on the final turn. Pick turn start,
and write a test that pins it.

---

## Decisions to settle

- **Turn-one advantage:** does player two get compensation? Defer the fix until
  Phase 4 makes the advantage measurable, but note it here so it is not
  forgotten.
