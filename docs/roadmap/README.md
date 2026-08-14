# Roadmap

How Mowa becomes an actual turn-based strategy game.

**Today:** the editor paints maps and places starting positions; the game
loads them and shows two territories. Phases 2 onward are unbuilt.

Read [architecture.md](architecture.md) before starting Phase 1. It is the one
decision that makes every phase after it cheap or expensive.

---

## Phases

Each phase is playable on its own — stop after any of them and you have
something that works. They build strictly forward.

| # | Phase | Status | Effort | Adds |
| --- | --- | --- | --- | --- |
| 0 | [Foundations](phase-0-foundations.md) | **Done** | S | Tests, rules-core skeleton, CI |
| 1 | [Territory](phase-1-territory.md) | **Done** | M | Ownership, provinces, spawns |
| 2 | [Turn loop](phase-2-turn-loop.md) | **Next** | M | Turns, end-turn, undo/redo |
| 3 | [Units and capture](phase-3-units-and-capture.md) | — | L | A playable game with a winner |
| 4 | [Economy](phase-4-economy.md) | — | M | Income, upkeep, bankruptcy, capitals |
| 5 | [Buildings and terrain](phase-5-buildings-and-terrain.md) | — | M | Farms, towers, trees, graves |
| 6 | [Opponent](phase-6-opponent.md) | — | L | A single-player game |
| 7 | [Shipping](phase-7-shipping.md) | — | M | Save, animation, touch, onboarding |

Effort at a hobby pace: **S** an evening · **M** a weekend · **L** several
sessions.

```mermaid
graph LR
  P0[0 · Foundations] --> P1[1 · Territory]
  P1 --> P2[2 · Turn loop]
  P2 --> P3[3 · Units + capture]
  P3 --> P4[4 · Economy]
  P4 --> P5[5 · Buildings]
  P4 --> P6[6 · Opponent]
  P5 --> P7[7 · Shipping]
  P6 --> P7
```

Phase 3 is the milestone that matters: at the end of it two people can play a
real game and one of them wins. Everything before it is groundwork; everything
after it is depth.

---

## Design pillars

When a decision is unclear, the option that serves these wins.

1. **A turn is a decision, not admin.** Each turn should pose something small
   and readable: this province affords one unit, and there are three sensible
   places for it. If turns feel like paperwork, the economy is too fiddly or
   the map is too large.
2. **The board carries the information.** Territory, defence and money should
   be legible from the board. Needing a panel to understand the position is a
   design failure.
3. **Recoverable inside a turn, permanent after it.** Undo freely until you end
   the turn; then it counts.
4. **A game fits one sitting** — ten to fifteen minutes. This sets map sizes,
   income rates, and how fast the front line moves.

## Non-goals

Stated so they stop being open questions.

- No online multiplayer, accounts or servers. Hot-seat plus one AI opponent.
- No campaign, story or meta-progression.
- No build step. If a phase seems to need one, simplify the phase.
- No third player. The rules get materially harder and no pillar needs it.

---

## Glossary

Use these names in code, commits and UI. Consistency here prevents the slow
drift where `region`, `area` and `province` all mean the same thing.

| Term | Meaning |
| --- | --- |
| **Tile** | One hexagon. Terrain is `land`, `blocked` or `void`. |
| **Owner** | The player holding a tile, or none. |
| **Province** | A connected group of same-owner tiles. Owns money, not the player. |
| **Capital** | One building per province. Holds the treasury. |
| **Tier** | A unit's rank, 1–4. Determines strength and upkeep. |
| **Strength** | A unit's attack value, and what it contributes to defence. |
| **Defence** | The highest strength protecting a tile — itself or a friendly neighbour. |
| **Command** | One serialisable player action. See [architecture.md](architecture.md). |

---

## Phase file format

Every phase file follows the same shape, so they are skimmable:

- **Goal** — what this adds and why it belongs here
- **Scope** — what is in, and what is deliberately deferred
- **State** — the fields this phase adds to game state
- **Rules** — precise definitions, where the phase introduces any
- **Tasks** — the checklist
- **Acceptance** — testable conditions for "done"
- **Traps** — what specifically goes wrong here
- **Decisions to settle** — open questions this phase forces

Tunable numbers live in [balance.md](balance.md) and in
`src/core/balance.js` — never inline in rules code.
