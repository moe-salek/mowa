# ADR-0002: Keep `.mowamap` v1, but make `rows`/`cols` authoritative

**Status:** Accepted
**Date:** 2026-08-01
**Deciders:** Project owner

## Context

`.mowamap` files are gzip-compressed JSON with a run-length encoded tile array.
The v1 payload written by the original editor was:

```json
{ "format": "mowa-map", "version": 1, "compression": "rle",
  "name": "new-map", "size": "medium", "rows": 21, "cols": 21,
  "tiles": [[0, 8], [1, 3], [0, 19]] }
```

Two problems surfaced when auditing the existing saved maps.

**1. `size` duplicates `rows`/`cols` and had already gone stale.** `size` was a
preset key (`small`/`medium`/`big`/`huge`) that the editor also used to look up
dimensions for display. Both files in the repo claim `"size": "medium"` while
being **21×21**, because the `medium` preset was later changed to 23×23. The
editor rendered the label from the preset, so it displayed "Medium (21x21)" —
the label and the dimensions contradicting each other in the same string. Two
sources of truth for one fact, and the redundant one had already lost.

**2. Loading did almost no validation.** `rows` and `cols` were trusted
verbatim. A corrupt or hand-edited file could supply a fraction, a string, or
`1e9` and produce `NaN` dimensions, a silently blank canvas, or an enormous
allocation. The RLE decoder's guard was `if (!tile) throw`, which only worked by
accident — it relied on no tile name being falsy.

## Decision

Stay on **format version 1** and keep tile codes `0/1/2` unchanged, so every
existing file still loads. Change how the payload is *interpreted*:

- `rows` and `cols` are the only source of truth for dimensions.
- `size` is no longer written and is **ignored** on read.
- Size labels are derived by matching dimensions against the presets, falling
  back to `Custom (RxC)`.
- Validate the payload on read: format id, version, integer dimensions within
  1..256, well-formed runs, known tile codes, and a run-length total that
  matches `rows * cols` exactly.

## Options Considered

### Option A: Version 1, ignore `size`, add validation (chosen)

| Dimension | Assessment |
| --- | --- |
| Complexity | Low |
| Cost | None |
| Compatibility | Full, both directions |
| Correctness | Fixes the drift permanently |

**Pros:** Existing files keep working. New files are readable by any v1 reader,
since `size` was never required to interpret the tiles. No migration.
**Cons:** A field lingers in old files that means nothing.

### Option B: Bump to version 2 and drop `size` from the schema

| Dimension | Assessment |
| --- | --- |
| Complexity | Medium |
| Cost | Migration path required |
| Compatibility | Breaks old readers |
| Correctness | Same as A |

**Pros:** Clean schema, no vestigial field.
**Cons:** Buys nothing. The v1 and v2 payloads would be mutually readable
anyway, so the version bump would signal a breaking change that is not
breaking — and would strand the owner's existing saved maps behind a migration
for no benefit.

### Option C: Keep `size` and reconcile it with `rows`/`cols` on load

| Dimension | Assessment |
| --- | --- |
| Complexity | Medium |
| Cost | Ongoing |
| Compatibility | Full |
| Correctness | Fragile |

**Pros:** Preserves the original intent.
**Cons:** Keeps two sources of truth and adds reconciliation code to paper over
the conflict. The conflict should not exist.

## Trade-off Analysis

The deciding factor is that `size` is *derivable*. Anything derivable should be
computed, not stored, precisely because stored copies drift — which is not
hypothetical here, it has already happened in both committed map files.

Option B's version bump is ceremony without benefit: the format is not changing
in any way that a reader can observe, because a v1 reader that ignores an absent
optional field behaves identically. Reserve version bumps for changes that
actually break readers, such as a new tile code.

Validation is worth adding at the same time because the format is a **file
format** — files get hand-edited, truncated, and copied between machines, so the
reader is a trust boundary, not an internal function call.

## Consequences

- Old maps load, and now report an honest `Custom (21x21)` instead of a label
  that contradicts itself.
- Malformed files fail with specific, actionable messages ("Map file has more
  tiles than its dimensions allow") rather than rendering a blank canvas.
- The 256 dimension ceiling caps a hostile file's allocation. It is well above
  the largest preset (55×55).
- Adding a tile type later means adding code `3` — which *is* a breaking change
  for older readers, and should bump the version.
- Tile names in code (`land` vs the old `normal`) can be renamed freely, because
  only the numeric codes are persisted.

## Action Items

1. [x] Stop writing `size`; ignore it on read.
2. [x] Derive size labels from `rows`/`cols`.
3. [x] Validate format, version, dimensions, runs and total length on read.
4. [x] Replace the falsy `if (!tile)` guard with an explicit `undefined` check.
5. [x] Confirm the existing 21×21 files still load.
6. [ ] Bump to version 2 if a fourth tile type is ever introduced.
