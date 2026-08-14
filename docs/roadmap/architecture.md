# Architecture direction

Read before Phase 1. Everything after is cheap if this is right and expensive
if it is wrong.

---

## 1. Rules live in a headless core

A new directory, `src/core/`, holding pure functions over plain data and no DOM
access whatsoever. `src/game/` renders that state and sends it player intent.
It decides nothing.

Today's `src/game/game.js` mixes the two — `isWalkable` and `computeReachable`
sit beside `document.createElement`. That is correct for one pawn. It stops
being correct the moment an AI has to ask *"what could I do here?"* with no
screen attached.

```
src/core/          no imports from src/game or src/editor, ever
  state.js         createInitialState, serialise, deserialise
  rules.js         applyCommand, legalCommands
  provinces.js     flood fill, split and merge
  balance.js       every tunable number
```

The dependency rule is one-way and worth enforcing in review: **`src/core/`
must never import from `src/game/` or `src/editor/`.** Shared geometry and file
format stay in `src/shared/`, which core may use.

---

## 2. Every action is a command

One serialisable object per player action, applied by one function.

```js
applyCommand(state, command) -> nextState   // throws on an illegal command
legalCommands(state)         -> command[]   // every legal action right now
```

```js
{ type: "BUY_UNIT",  province: 2, tile: "8,11", tier: 1 }
{ type: "MOVE_UNIT", from: "8,11", to: "8,12" }
{ type: "BUILD",     tile: "9,11", building: "farm" }
{ type: "END_TURN" }
```

Five capabilities fall out of that single decision, each painful to retrofit:

| Capability | How it works | Cost if added later |
| --- | --- | --- |
| **Undo / redo** | Replay the turn's commands minus the last | High — every mutation needs an inverse |
| **AI** | Picks from `legalCommands`; no second rules copy | High — rules get duplicated and drift |
| **Tests** | Pure functions on plain data, no browser | High — logic is tangled in event handlers |
| **Save / resume** | Serialise the state or the command log | Medium — state is spread across the DOM |
| **Bug reports** | A bad state reproduces from its command log | High — "it happened once" is unfixable |

`applyCommand` should **throw** on an illegal command rather than returning
false. The UI's job is to only offer legal commands; a thrown error means a
genuine bug, and it will surface in tests instead of silently doing nothing.

---

## 3. State is data, and terrain is not state

`.mowamap` files stay terrain-only — tiles plus spawn points. Ownership, money
and units are game state and are never written back into a map file. A map
should be playable many times.

A sketch of the full state, for orientation. Each phase file lists what it
adds:

```js
{
  turn: 3,
  currentPlayer: 0,
  players:   [{ id: 0, kind: "human" }, { id: 1, kind: "ai" }],
  map:       { rows, cols, tiles },   // terrain, never mutated during play
  owner:     Int8Array,               // player per tile, -1 = unowned
  provinces: [{ id, player, tiles, treasury, capital }],
  units:     Map,                     // tileKey -> { tier, actedThisTurn }
  buildings: Map,                     // tileKey -> { type }
}
```

Keep it JSON-serialisable, or keep a `serialise`/`deserialise` pair honest with
a round-trip test. `Int8Array` and `Map` are convenient in memory and need
converting at the boundary — decide once, test it, and stop thinking about it.

---

## 4. Rules are deterministic

No `Math.random` in `src/core/`. If randomness is ever wanted — tree spread is
the likely candidate — pass a seeded generator as part of state, so a replay
reproduces exactly. A game you cannot reproduce is a game you cannot debug.

---

## 5. Rendering reads state, never derives rules

The renderer may compute *where* things are drawn. It must not compute *what is
allowed*. If the board needs to highlight legal moves, it asks
`legalCommands(state)` and filters — it does not re-implement the reachability
check.

This is the rule that keeps the AI and the UI honest about agreeing on the
rules, and it is the one most easily broken in a hurry.
