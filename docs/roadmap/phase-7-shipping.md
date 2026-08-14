# Phase 7 — Shipping

**Effort:** M (a weekend) · **Depends on:** Phases 5 and 6

---

## Goal

Turn a working game into one someone else can pick up. Everything here is about
the gap between "the rules are implemented" and "a stranger can play it without
being told anything".

---

## Scope

**In:** persistence, result screen, animation, sound, touch, onboarding,
accessibility.

**Out:** new rules. If a rule needs changing to make the game teachable, that
is a signal to fix the rule in its own phase, not to paper over it here.

---

## Tasks

### Persistence and results

- [ ] End screen with the result and a rematch button.
- [ ] Save and resume via `localStorage`, using the `serialise`/`deserialise`
      pair from [architecture.md](architecture.md).
- [ ] Handle a saved game whose format has since changed — discard it with a
      clear message rather than loading a broken board.

### Game feel

- [ ] Animate movement, capture and income. These are what make a turn
      readable; without them state changes appear instantly and unexplained.
- [ ] Respect `prefers-reduced-motion`, as the existing CSS already does.
- [ ] Sound, muted by default, with a visible toggle.

### Reach

- [ ] Touch support. The board is pointer-driven already, but nothing is sized
      for fingers and the controls need thumb reach.
- [ ] Keyboard cursor mode for the board: arrow keys move a highlighted tile,
      space acts. This also fixes the editor's long-standing gap, where tiles
      are deliberately not focusable because 3,025 tab stops would be worse
      than none.
- [ ] Verify the whole game is playable at 200% browser zoom.

### Onboarding

- [ ] A short explanation of **defence** — it is the one rule nobody guesses
      correctly, and not knowing it makes the game feel arbitrary.
- [ ] When a move is refused, say why: "defended at strength 3" beats silence.
- [ ] A first-run hint pointing at the end-turn control.

---

## Acceptance

- [ ] Someone who has never seen the game can start it, understand why a move
      was refused, and finish a match without being told the rules.
- [ ] A game survives a page reload mid-turn.
- [ ] The whole game is playable by keyboard alone.
- [ ] The whole game is playable on a phone.
- [ ] No text or control fails contrast at 200% zoom.

---

## Traps

**Animation hiding state.** If a capture animates for 400ms and the player
clicks during it, the board and the state disagree. Either block input while
animating or make animation purely decorative over already-committed state.
The second is simpler and more robust.

**Saving derived data.** Provinces are derived from ownership. Save ownership
and recompute; a save file containing a stale province list is a bug waiting
for a format change.

**Treating onboarding as text.** A rules panel nobody reads is not onboarding.
The refusal message on an illegal move is worth more than a page of
explanation, because it arrives exactly when the player is asking the question.
