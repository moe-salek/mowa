# Phase 4 — Economy

**Effort:** M (a weekend) · **Depends on:** Phase 3 · **Unlocks:** Phases 5, 6

---

## Goal

Turn the fixed allowance from Phase 3 into a running economy. Income rewards
holding territory; upkeep punishes overextending. Bankruptcy is the brake that
stops unlimited armies, and it is where the game's tension actually comes from.

---

## Scope

**In:** per-province treasury, income, upkeep, bankruptcy, capitals.

**Out:** buildings that modify income (Phase 5). Income is a flat rate per tile
for now.

---

## State added

```js
provinces: [{ id, player, tiles, treasury, capital }],   // capital added here
buildings: Map,   // tileKey -> { type: "capital" }
```

---

## Rules

**Income.** At turn start, each province of the incoming player gains
`INCOME_PER_TILE × (number of tiles it owns)`.

**Upkeep.** Immediately after income, each province pays
`sum of UNIT_UPKEEP[tier]` over the units standing on its tiles.

**Bankruptcy.** If a province cannot pay its full upkeep, its treasury is set
to 0 and **all its units are destroyed**. Not some — all. A partial penalty
invites arithmetic that players cannot do in their heads, which violates pillar
1.

**Capital.** Each province has exactly one capital, holding its treasury.
On a split, the half keeping the capital keeps the money; other halves start at
0 and place a new capital. Use the same tie-break as Phase 1's province
identity rule.

**Capturing a capital.** Ownership transfers, the province splits, and the
captured treasury is **destroyed** rather than transferred. Transferring makes
a single lucky capture snowball the game.

---

## Tasks

- [ ] Treasury per province, initialised at game start.
- [ ] Income and upkeep resolved on the Phase 2 `onTurnStart` hook, in that
      order.
- [ ] Bankruptcy: zero the treasury and destroy that province's units.
- [ ] Capital placement on province creation, and re-placement on split.
- [ ] Capital capture: split, then destroy the treasury.
- [ ] Show the selected province's balance and net income per turn.
- [ ] Warn before ending a turn that would bankrupt a province — this is a
      board-legibility requirement, not a nicety.
- [ ] Remove the Phase 3 `START_TREASURY` shortcut once income works.

---

## Acceptance

- [ ] A province visibly accumulates money across turns.
- [ ] Deliberately overspending on units wipes out that province's army within
      two turns.
- [ ] Unit test: income then upkeep, in that order, on a province that can
      afford exactly its upkeep — it survives with 0.
- [ ] Unit test: capturing a capital splits the province and leaves the
      captured treasury at 0.
- [ ] The end-turn warning fires exactly when a province will go bankrupt.

---

## Traps

**Order of income and upkeep.** Income first means a province can pay for what
its territory earned this turn. Upkeep first means it cannot. Pick income
first, and pin it with the test above.

**Snowballing.** Income scales with territory, so a player who is ahead earns
more and pulls further ahead. That is intended in this genre, but if games end
by turn six the rate is too steep. Watch it during tuning.

**Tuning against pillar 4.** A game should finish in ten to fifteen minutes. If
games drag, income is too low relative to `UNIT_COST` and the front line has
stalled; if they end instantly, upkeep is too forgiving.

---

## Decisions to settle

- **Turn-one advantage:** now measurable. If player one wins materially more
  often, compensate — a small starting treasury for player two is the least
  intrusive fix.
- **Map sizes:** the editor offers up to 55×55. Which sizes actually finish in
  fifteen minutes? Retire the presets that do not.
