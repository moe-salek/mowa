# Mowa

A small hex-grid strategy sandbox. Two pieces that fit together:

- **Map editor** — paint a hex map, mark where each player starts, and save it
  as a compressed `.mowamap` file.
- **Game** — load a `.mowamap` file, show both players' territory, and move a
  pawn across it.

No build step, no dependencies. Plain HTML, CSS and ES modules.

> **Scope, honestly:** the game has a board and territory, but it is not yet a
> game you can win. There is no economy, there are no units and no turns — see
> [the roadmap](docs/roadmap/) for how those are planned. The pawn is a
> placeholder that real units will replace.

![The game: a hex island with two hatched, outlined territories in blue and violet, the rest of the land unclaimed, and a heads-up display counting seven tiles each](docs/images/game.png)

*The game — each player starts with a province around their spawn; the rest of
the island is unclaimed. Ownership is drawn three ways (tint, hatch direction
and outline) so it survives being seen without colour.*

![The map editor: a vertical tool palette on the left including two numbered spawn tools, the hex canvas with two start markers, and a details panel reporting both starting positions and "Ready for a versus game"](docs/images/editor.png)

*The map editor — drag across the grid to paint, place a start for each player,
then save a `.mowamap` the game can load.*

## Run it

Nothing to install and nothing to build. The only requirement is that the files
are **served over HTTP** — browsers refuse to load ES modules from `file://`, so
double-clicking `index.html` will not work.

From the project folder:

```bash
python3 -m http.server 8000
```

Then open **<http://localhost:8000>** and choose **Play** or **Map Editor**.

Press <kbd>Ctrl</kbd>+<kbd>C</kbd> in the terminal to stop the server.

<details>
<summary><b>No Python?</b> Any static file server works.</summary>

```bash
npx serve -l 8000             # Node — downloads on first run
ruby -run -e httpd . -p 8000  # Ruby
```

`npm start` is also available; it just runs the Python command above.

</details>

## Controls

### Game

| Action | Control |
| --- | --- |
| Select the pawn | Click the red tile |
| Move | Click a highlighted neighbour |
| Cancel a move | Click elsewhere, or <kbd>Esc</kbd> |
| Pan | Drag the board |
| Zoom | Scroll wheel (zooms at the pointer), or <kbd>+</kbd> / <kbd>-</kbd> |
| Fit map to view | <kbd>F</kbd>, or the fit button |

### Map editor

| Action | Control |
| --- | --- |
| Pan | Hand tool, or hold <kbd>Space</kbd> and drag |
| Paint | Pick Land / Block, then **drag** across tiles |
| Erase | Erase tool, or <kbd>E</kbd> |
| Set a player's start | Spawn tool, then click a land tile |
| Move / clear a start | Click elsewhere to move it, or its own tile to clear |
| Switch tool | <kbd>H</kbd> hand, <kbd>1</kbd> land, <kbd>2</kbd> block, <kbd>E</kbd> erase, <kbd>3</kbd>/<kbd>4</kbd> starts |
| Undo / redo | <kbd>Cmd/Ctrl</kbd>+<kbd>Z</kbd> / <kbd>Shift</kbd>+<kbd>Cmd/Ctrl</kbd>+<kbd>Z</kbd> |
| Zoom | Scroll wheel, or <kbd>+</kbd> / <kbd>-</kbd> |
| Fit map to view | <kbd>F</kbd> |

One drag is one undo step. The dot beside the map name means unsaved changes.

Both apps put the canvas full-bleed and float the controls over it, so the map
is never squeezed by chrome. The editor's side panel collapses, and starts
collapsed on narrow screens.

### Getting a map into the game

**Save Map** downloads a `.mowamap` file. Two ways to play it:

1. Open the game and use **Open .mowamap** to load the file directly, or
2. Move the file into `maps/` and add an entry to `maps/index.json` so it shows
   up in the map dropdown.

In Chromium browsers, **Choose Folder** grants the editor write access to a
directory (pick `maps/`) so **Save Map** writes straight into it, and the
sidebar lists the maps already there. This uses the File System Access API and
is unavailable in Firefox and Safari, which fall back to downloading.

## Tile types

| Tile | Meaning |
| --- | --- |
| **Void** (grey) | Not part of the map. Not drawn in the game at all. |
| **Land** (green) | Walkable. |
| **Blocked** (dark) | Part of the map but impassable. |

A map needs at least one Land tile to be playable.

## Project layout

```
index.html              launcher page
maps/                   bundled .mowamap files + index.json manifest
src/
  shared/
    theme.css           design tokens + UI primitives (both apps)
    hex.js              hex geometry: layout, neighbours, pixel bounds
    hex.css             tile size, hexagon clip-path, tile skins
    map-format.js       .mowamap encode/decode, RLE, validation
  core/                 headless rules engine — no DOM, no UI imports
    rules.js            applyCommand, legalCommands
    state.js            game state, serialisation
    provinces.js        connected same-owner tile groups
    balance.js          every tunable number
  game/
    index.html
    game.js             board rendering, movement rules, map loading
    game.css
    camera.js           pan + cursor-anchored zoom + fit-to-view
  editor/
    index.html
    editor.js           tools, painting, undo, file IO
    editor.css
test/                   unit tests for the pure modules
docs/
  roadmap/              phased plan for the actual game mechanics
  adr/                  architecture decision records
  images/               README screenshots
```

## Development

```bash
npm test        # unit tests for hex geometry, the map format and the rules core
npm run check   # parse every module with node --check
```

`npm run check` is worth running after edits: a syntax error in an ES module
fails *silently* in the browser — the page just does nothing, with no console
output to go on.

The game itself has no Node dependency and no build step; it is plain static
files. Node is needed only for the tests and that check, and must be **18 or
newer** — `node --test` does not exist before it. There is an `.nvmrc`, so
`nvm use` picks a suitable version.

## The `.mowamap` format

A `.mowamap` file is **gzip-compressed JSON**. Uncompressed it looks like:

```json
{
  "format": "mowa-map",
  "version": 1,
  "compression": "rle",
  "name": "Verdant Isle",
  "rows": 23,
  "cols": 23,
  "tiles": [[0, 72], [1, 3], [0, 19], [2, 1]]
}
```

`tiles` is a run-length encoded list of `[code, count]` pairs read in row-major
order. The codes are the stable part of the format:

| Code | Tile |
| --- | --- |
| `0` | void |
| `1` | land |
| `2` | blocked |

The counts must sum to exactly `rows * cols`. A 23×23 map is typically under
250 bytes.

Files are also accepted uncompressed (plain JSON), which makes them easy to
inspect and hand-edit. To read one:

```bash
python3 -c "import gzip,json;print(json.load(gzip.open('maps/verdant-isle.mowamap')))"
```

Older files may contain a `"size"` key such as `"medium"`. It is ignored —
`rows` and `cols` are authoritative. See
[ADR-0002](docs/adr/0002-mowamap-file-format.md) for why.

## Hex layout

Flat-top hexagons in an **odd-q offset** grid: columns step by ¾ of a tile
width so they interlock, and odd-numbered columns sit half a tile lower. All of
this lives in `src/shared/hex.js` — both apps import it, so the geometry cannot
drift between them.

## Browser support

Needs ES modules, `CompressionStream`/`DecompressionStream` (Chrome 80+,
Firefox 113+, Safari 16.4+) and `ResizeObserver`. Direct-to-folder saving is
Chromium-only; everywhere else, saving downloads the file.

## License

MIT — see [LICENSE](LICENSE).
