# Phase 6 — Opponent

**Effort:** L (several sessions) · **Depends on:** Phase 4 · **Unlocks:** Phase 7

---

## Goal

Make it a single-player game. The AI is where the
[command model](architecture.md) pays for itself: it plays by drawing from
`legalCommands` and needs no second copy of the rules.

This phase depends on Phase 4, not Phase 5. An AI that understands territory,
units and money is a complete opponent; buildings can be added to its
evaluation afterwards.

---

## Scope

**In:** a greedy baseline AI, a position evaluation function, difficulty levels.

**Out:** anything that requires the AI to know rules the core does not expose.
If the AI needs its own copy of a rule, the core is leaking — fix the core.

---

## Rules

**The AI is a player like any other.** It receives a state and issues commands.
It gets no private information and no extra money. Difficulty comes from
searching further, never from cheating — a cheating AI is immediately obvious
and stops being satisfying to beat.

**Evaluation.** One scoring function, used at every difficulty:

```
score(state, player) =
    W_TILES    × tiles owned
  + W_INCOME   × net income per turn
  + W_ARMY     × total unit strength
  + W_CAPITAL  × capital safety (defence around each capital)
  - W_THREAT   × own tiles capturable by the enemy next turn
```

Weights live in `balance.js` with everything else.

---

## Tasks

- [ ] Greedy baseline: buy what it can afford, take the weakest reachable tile,
      keep its capital defended.
- [ ] `evaluate(state, player)` as a pure, tested function.
- [ ] Difficulty by search depth over `legalCommands`, sharing one evaluation.
- [ ] Cap the AI's thinking time; a turn should never feel like a hang.
- [ ] Move the search off the main thread if it ever exceeds that cap.
- [ ] A short, visible "thinking" state so an AI turn reads as deliberate
      rather than broken.
- [ ] Extend the evaluation to buildings once Phase 5 exists.

---

## Acceptance

- [ ] The greedy AI reliably beats a player who ends every turn doing nothing.
- [ ] The greedy AI reliably loses to a player who plays deliberately.
- [ ] Harder levels beat easier ones over a run of automated games — AI versus
      AI is the cheapest balance test available, and worth building.
- [ ] No AI turn exceeds the time cap on the largest playable map.

---

## Traps

**Duplicating rules in the AI.** The moment the AI computes "can I take that
tile?" itself, two implementations exist and they will diverge. Everything it
needs must come from `legalCommands` and `applyCommand`.

**Search cost on large maps.** `legalCommands` on a 55×55 map with many units
is a large set, and depth multiplies it. Prune to plausible moves — near the
front line, near capitals — before increasing depth.

**Difficulty by handicap.** Giving the AI extra income is the easy shortcut and
it makes winning feel unearned. Depth only.

---

## Decisions to settle

- **How many difficulty levels?** Three is usually right: one that teaches, one
  that plays fair, one that punishes mistakes.
- **Should the AI's move be animated step by step**, or resolved at once?
  Step by step is slower but teaches the player what happened.
