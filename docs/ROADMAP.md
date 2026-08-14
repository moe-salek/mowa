# Roadmap

Where Mowa is now, and how it becomes an actual turn-based strategy game.

**Today:** the editor paints maps; the game loads them and moves one pawn.
Everything below is unbuilt.

---

## What the finished game should feel like

Design pillars. When a decision is unclear, the one that serves these wins.

1. **A turn is a puzzle, not a chore.** Every turn should present a small,
   readable decision: this province can afford one unit, and there are three
   sensible places to put it. If a turn feels like admin, the economy is too
   fiddly or the map is too big.
2. **The board tells you everything.** Territory, defence and money should be
   legible from the board itself. Reaching for a panel to understand the
   position is a design failure.
3. **Mistakes are recoverable inside a turn, permanent after it.** Undo until
   you end the turn; then it counts. This is what makes a thinky game relaxing
   instead of stressful.
4. **A whole game fits in one sitting.** Ten to fifteen minutes. That sets the
   map sizes, the income rates, and how quickly the front line moves.

### Non-goals

Stated so they stop being open questions:

- No online multiplayer, accounts or servers. Hot-seat and one AI opponent.
- No campaign, story or progression meta-game.
- No build step. If a phase seems to need one, that is a signal to simplify.
- No more than two players. The rules get significantly harder at three, and
  none of the pillars above need it.

---

## Architecture direction — read before Phase 1

This is the most important section in this document. Everything after it is
cheap if this is right and expensive if it is wrong.

**Put the rules in a headless core with no DOM access.** A new directory,
`src/core/`, holding pure functions over plain data. `src/game/` renders that
state and sends it player intent; it must not decide anything.

The current `game.js` mixes rules and rendering — `isWalkable` and
`computeReachable` sit next to `document.createElement`. That is fine for one
pawn. It stops being fine the moment there is an AI that needs to ask "what
could I do here?" without a screen attached.

**Model every player action as a command.** One serialisable object per
action, applied by one function:

```js
// src/core/rules.js
applyCommand(state, command) -> nextState   // throws on an illegal command
legalCommands(state)         -> command[]   // every legal action right now
```

```js
{ type: "BUY_UNIT",  province: 2, tile: "8,11", tier: 1 }
{ type: "MOVE_UNIT", from: "8,11", to: "8,12" }
{ type: "BUILD",     tile: "9,11", building: "farm" }
{ type: "END_TURN" }
```

Five things fall out of that one decision, each of which is painful to retrofit:

| Falls out of the command model | Why it would otherwise hurt |
| --- | --- |
| **Undo** | Keep the previous state, or replay the turn's commands minus the last |
| **The AI** | It picks from `legalCommands` — it needs no separate rules copy |
| **Tests** | Rules are pure functions on plain data; no browser needed |
| **Save / resume** | Serialise the state, or the command log |
| **Rules bugs** | A bad state is reproducible from its command log |

**Keep terrain and game state separate.** `.mowamap` files stay terrain-only —
tiles, plus spawn points. Ownership, money and units are game state, never
written back into the map file. A map should be playable many times.

**Suggested state shape** (a sketch, not a specification):

```js
{
  turn: 3,
  currentPlayer: 0,
  players:   [{ id: 0, kind: "human" }, { id: 1, kind: "ai" }],
  map:       { rows, cols, tiles },       // terrain, never mutated in play
  owner:     Int8Array,                   // player per tile, -1 = unowned
  provinces: [{ id, player, tiles, treasury, capital }],
  units:     Map,                         // tileKey -> { tier, actedThisTurn }
  buildings: Map,                         // tileKey -> { type }
}
```

**Rules must be deterministic.** No `Math.random` in the core. If randomness is
ever wanted, pass a seeded generator in as state, so a replay reproduces
exactly.

---

## How to read the phases

Each phase is **playable on its own** — you can stop after any of them and have
something that works. Phases build strictly forward; do not start one before
the one above it.

Effort is a rough feel for a hobby pace: **S** an evening, **M** a weekend,
**L** several sessions.

---

## Phase 0 — Foundations · S

No player-visible change. This exists so every later phase is cheap.

- [ ] Add a test runner. `node --test` is built in and needs no dependency.
- [ ] Test `hex.js`: neighbour tables for odd and even columns, negative and
      out-of-range coordinates, `gridPixelSize` at 1×1 and 55×55.
- [ ] Test `map-format.js`: RLE round-trip, malformed runs, wrong tile counts,
      bad dimensions, gzip and plain-JSON reads, and that the two 21×21 files
      in `maps/` still load.
- [ ] Create `src/core/` with `state.js` and `rules.js`, exporting
      `applyCommand`, `legalCommands` and `createInitialState` as stubs.
- [ ] Create `src/core/balance.js` — every tunable number lives here and
      nowhere else (see the table near the end of this document).
- [ ] Add a GitHub Action running `npm run check` and `npm test`.

**Done when:** `npm test` passes and fails loudly if you break a neighbour
offset on purpose.

**Watch out for:** the temptation to skip this. The hex neighbour tables are
the single easiest thing in this project to get subtly wrong, and every capture
rule will sit on top of them.

---

## Phase 1 — Territory and provinces · M

Give the board an owner model. No economy, no units, no turns yet.

- [ ] Two players, each with a colour drawn from the design tokens.
- [ ] Per-tile ownership stored separately from terrain.
- [ ] **Provinces**: connected groups of same-owner tiles, computed by flood
      fill over `neighboursOf`. A province is the thing that will own money.
- [ ] Recompute provinces after any ownership change, splitting and merging as
      needed. This is the core algorithm of the whole game — test it directly.
- [ ] Render ownership as a tile tint, with a firm outline around each province
      so the boundary is unmistakable.
- [ ] Spawn points in the map format, and a **Spawn** tool in the editor
      (see *Map format evolution*).
- [ ] Seed starting territory from the spawn points.

**Done when:** a map with two spawns loads showing two outlined territories,
and a unit test proves that removing a tile from the middle of a bridge-shaped
province yields two provinces.

**Watch out for:** province identity. When a province splits, which half keeps
the original id, the capital and the money? Decide now and write it down —
Phase 4 depends on the answer. Suggestion: the larger half keeps everything;
ties broken by lowest tile index, so it is deterministic.

---

## Phase 2 — Turn loop and undo · M

- [ ] Turn state: current player, turn number, and an `END_TURN` command.
- [ ] An end-turn control, plus a clear indicator of whose turn it is.
- [ ] Per-turn hooks for income and upkeep, empty for now.
- [ ] Ignore input while it is not the human's turn.
- [ ] **Undo within the turn**, from the command model. Ending a turn commits.
- [ ] Redo, since undo is nearly free once the command log exists.

**Done when:** turns alternate, the turn counter advances, and undo walks back
through a turn's actions and stops at the turn boundary.

**Watch out for:** undo is listed here, not in a polish phase, on purpose. It is
almost free now and genuinely expensive to bolt on after units, money and
buildings all mutate state.

---

## Phase 3 — Units, movement and capture · L

The phase that makes it a game. Money is a fixed starting allowance so this can
land before the economy exists.

- [ ] Unit tiers 1–4, each with a strength, a cost and an upkeep figure.
- [ ] Give each province a flat starting treasury; no income yet.
- [ ] Buy a unit into a province you own.
- [ ] Merge two units of the same tier into one of the next tier. Tier 4 is the
      cap — merging two of them is illegal, not a no-op.
- [ ] Movement up to a fixed range per turn, through your own connected
      territory and onto adjacent enemy or neutral tiles.
- [ ] **Defence:** a tile's defence is the highest strength among the tile
      itself and its friendly neighbours.
- [ ] **Capture:** moving onto a tile requires strength strictly greater than
      that tile's defence.
- [ ] A unit that has moved, been bought, or merged cannot act again this turn.
- [ ] Capturing recomputes provinces, which may split the defender.
- [ ] **Win condition:** a player with no tiles left has lost. Detect it and
      say so — do not leave this to a later phase.

**Done when:** two people can play a whole game hot-seat, and it ends with a
declared winner.

**Watch out for:** the defence rule is where this genre's difficulty lives. A
strong unit protects its neighbours, so a front line is a wall, not a row of
individuals. Test it as a pure function over a hand-built board before wiring
any UI to it.

---

## Phase 4 — Economy · M

Now that units exist, upkeep has something to act on.

- [ ] Each province holds a treasury; income and upkeep resolve at turn start.
- [ ] Income: a flat amount per owned tile.
- [ ] Upkeep: each unit costs its tier's upkeep every turn.
- [ ] **Bankruptcy:** a province that cannot pay loses its units. This is the
      brake on unlimited armies and the main source of tension.
- [ ] Show the selected province's balance and net income, and warn before
      ending a turn that would bankrupt you.
- [ ] **Capitals:** one per province, holding the treasury. Capturing a capital
      splits the province and destroys its money.

**Done when:** a province visibly accumulates money, and overspending on units
wipes out the army two turns later.

**Watch out for:** tune income and upkeep against pillar 4 — a game should end
in ten to fifteen minutes. If games drag, income is too low relative to unit
cost, and the front line has stalled.

---

## Phase 5 — Buildings and terrain · M

- [ ] **Farm** — raises province income. Cost rises with each farm owned, so
      it is not an infinite lever.
- [ ] **Tower** — raises the defence of surrounding tiles without being a unit,
      so it costs no upkeep and cannot move.
- [ ] **Trees** — spread to adjacent empty tiles each turn and suppress a
      tile's income until cleared. The pressure that stops a passive player
      from simply turtling.
- [ ] **Graves** — a destroyed unit leaves a marker that becomes a tree after a
      turn, so losing a battle degrades the ground you were holding.

**Done when:** an unattended province visibly decays as trees spread, and a
tower changes which tiles the enemy can take.

**Watch out for:** tree spread rate is the most sensitive number in the game.
Too fast and the map turns into scrub; too slow and it is decoration.

---

## Phase 6 — Opponent · L

- [ ] A greedy AI as the baseline: draw from `legalCommands`, buy what it can
      afford, take the weakest reachable tile, defend its capital.
- [ ] A position-scoring function — tiles owned, income, army strength, capital
      safety — so difficulty levels are one shared evaluation at different
      search depths.
- [ ] Difficulty by lookahead depth, not by cheating with extra money.
- [ ] Run the AI off the main thread if a turn ever takes long enough to feel
      like a pause.

**Done when:** the greedy AI reliably beats a player who ends every turn
without doing anything, and loses to one who plays deliberately.

**Watch out for:** if the AI needs its own copy of any rule, the core is
leaking. Fix the core rather than duplicating the rule.

---

## Phase 7 — Game feel and shipping · M

- [ ] An end screen with the result and a rematch button.
- [ ] Save and resume in progress via `localStorage`.
- [ ] Movement, capture and income animations; they are what make a turn read.
- [ ] Sound, muted by default.
- [ ] Touch support. The board is pointer-driven already, but nothing is sized
      for fingers, and the palette needs thumb reach.
- [ ] A short in-game explanation of defence — it is the one rule nobody
      guesses correctly.

**Done when:** someone who has never seen the game can start it, understand
why a move was refused, and finish a match without being told the rules.

---

## Map format evolution

Terrain files stay terrain-only. Two changes are foreseen.

**Phase 1 — spawn points.** Add an optional top-level `spawns` array:

```json
"spawns": [{ "player": 0, "row": 4, "col": 6 },
           { "player": 1, "row": 18, "col": 16 }]
```

Per [ADR-0002](adr/0002-mowamap-file-format.md) this is a **non-breaking**
change: adding an optional top-level key needs no version bump, because a
reader that ignores it behaves exactly as before. Maps without spawns stay
loadable and simply are not playable in versus mode.

**Phase 5 — a fourth tile type,** if trees become terrain rather than game
state. That means tile code `3`, which older readers cannot understand, so it
**must** bump the format to version 2. Prefer keeping trees in game state to
avoid this entirely.

The editor will also want a validity check before saving a versus map: two
spawns present, on land, and in provinces of comparable size.

---

## Balance constants

Every number below lives in `src/core/balance.js` and nowhere else, so tuning
never means hunting through rules code. Starting values are guesses — expect to
change all of them once the game is playable.

| Constant | Start | Notes |
| --- | --- | --- |
| `INCOME_PER_TILE` | 1 | Income scales with territory, so leading compounds |
| `UNIT_COST` | 10 | Same for every tier; tiers come from merging |
| `UNIT_UPKEEP` | 2 / 6 / 18 / 54 | Tripling makes big armies genuinely risky |
| `UNIT_STRENGTH` | 1 / 2 / 3 / 4 | Also the tile's defence value |
| `MOVE_RANGE` | 4 | Tiles per turn |
| `TOWER_COST` | 15 | Defence 2, no upkeep |
| `FARM_COST` | 12 | Rising per farm owned |
| `TREE_SPREAD_CHANCE` | 0.25 | Per eligible tile per turn — tune early |
| `START_TREASURY` | 25 | Phase 3 only, before income exists |

---

## Engineering debt worth clearing

Not features, but they will hurt if left.

- [ ] **No tests.** Cleared by Phase 0, which is why Phase 0 exists.
- [ ] **Large maps rebuild the whole DOM.** A 55×55 map is 3,025 elements. Fine
      for terrain, which changes rarely. Per-turn ownership tints and unit
      sprites will make this the bottleneck — measure before optimising, then
      consider a canvas renderer for the board with the HUD left as DOM.
- [ ] **Editor keyboard accessibility.** Tiles are deliberately not focusable
      (3,025 tab stops is worse than none), so the canvas is pointer-only. A
      keyboard cursor mode — arrow keys move a highlighted tile, space paints —
      would fix this properly.
- [ ] **No CI.** Cleared by Phase 0.
- [ ] **Colour is currently the only ownership signal.** Two player tints must
      stay distinguishable for colour-blind players; add a pattern or an edge
      treatment as well, and check it before Phase 1 ships.

---

## Open design questions

Worth settling before the phase that needs them, not during.

- **Province split:** which half keeps the id, capital and treasury? (Phase 1)
- **Bought units:** can a unit act on the turn it is bought? Yes is faster; no
  is more tactical. (Phase 3)
- **Neutral tiles:** does the map start with unowned land between the players,
  or is everything claimed from turn one? Unowned land makes the opening about
  expansion rather than immediate conflict. (Phase 1)
- **Turn one advantage:** does player two get anything to compensate? (Phase 4)
- **Map sizes:** the editor offers up to 55×55. Which sizes are actually
  playable in fifteen minutes? Cut the presets that are not. (Phase 4)
