# ADR-0001: Share hex and map-format code as ES modules

**Status:** Accepted
**Date:** 2026-08-01
**Deciders:** Project owner

## Context

The project started as two independent pages, each a single classic `<script>`:

- `game.js` — a hex board with a movable pawn.
- `maps/editor.js` — a hex map editor that saves `.mowamap` files.

Both files independently implemented the same hex geometry: `hexToScreen`,
`getTileKey`, the tile width/height constants, and the odd-q neighbour offset
tables. The hexagon `clip-path` was also duplicated across both stylesheets.

The two halves had **already drifted**, in ways that mattered:

1. **Different tile vocabularies.** The editor wrote `void` / `normal` /
   `blocked`; the game only understood `empty` / `blocked`, where `empty` meant
   *walkable* — the opposite of the editor's `void`.
2. **The game could not open a map at all.** It built a hardcoded 21×21 grid in
   a `for` loop and never read a `.mowamap` file. The editor's entire output was
   unreachable, which meant the two features had no product connecting them.

Constraints: a hobby project, no build tooling, and it should stay
double-click-simple to work on.

## Decision

Extract the shared logic into `src/shared/` and load everything as **native ES
modules** (`<script type="module">`). Unify the tile vocabulary on
`void` / `land` / `blocked`, and make the game read `.mowamap` files.

## Options Considered

### Option A: Native ES modules (chosen)

| Dimension | Assessment |
| --- | --- |
| Complexity | Low — no tooling, just `import` |
| Cost | Requires an HTTP server for local dev |
| Scalability | Good — real module boundaries |
| Team familiarity | Standard modern JS |

**Pros:** One definition of hex geometry and the file format. Real dependency
boundaries. No build step, no `node_modules`.
**Cons:** `file://` no longer works; contributors must run a static server.

### Option B: Keep plain scripts, share via a global namespace

| Dimension | Assessment |
| --- | --- |
| Complexity | Low, but implicit |
| Cost | Free |
| Scalability | Poor — load order becomes load-bearing |
| Team familiarity | Dated but obvious |

**Pros:** Double-clicking `index.html` keeps working.
**Cons:** Shared code becomes `window.Mowa.*`, with load order as an invisible
dependency graph. No way to tell what a file actually needs.

### Option C: Add a bundler (Vite/esbuild)

| Dimension | Assessment |
| --- | --- |
| Complexity | Medium |
| Cost | `node_modules`, lockfile, config |
| Scalability | Very good |
| Team familiarity | Common, but heavy here |

**Pros:** Best long-term ergonomics; dev server included.
**Cons:** Enormous overhead for ~1,300 lines of vanilla JS with zero
dependencies. Turns a "read the source" project into a "install the toolchain"
project.

## Trade-off Analysis

The only real cost of Option A is losing `file://`. That cost is close to zero
in practice, because **the editor's "Choose Folder" feature already required a
secure context** — the File System Access API does not work from `file://`. The
zero-build promise was already half-broken; modules make the requirement
explicit and uniform instead of a surprise in one feature.

Option C solves a problem this project does not have. Option B keeps the sharp
edge that caused the original drift: nothing forces the two apps to agree, so
they will diverge again.

## Consequences

- Both apps import one hex implementation, so tile geometry cannot drift.
- The file format has a single reader/writer, so the editor and game cannot
  disagree about what a `.mowamap` means.
- Renaming tile types is now safe, because the persisted representation is
  numeric codes rather than the names used in code (see ADR-0002).
- Contributors must run `python3 -m http.server 8000`. This is documented in the
  README and in the launcher page itself.
- Anything added later that must be shared (pathfinding, province logic) has an
  obvious home in `src/shared/`.

## Action Items

1. [x] Create `src/shared/hex.js` and `src/shared/map-format.js`.
2. [x] Move the apps to `src/game/` and `src/editor/`.
3. [x] Unify tile names on `void` / `land` / `blocked`.
4. [x] Make the game load `.mowamap` files (bundled manifest + file picker).
5. [x] Document the server requirement in the README and launcher.
