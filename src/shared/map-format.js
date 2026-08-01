/**
 * The .mowamap file format, shared by the editor (writer) and game (reader).
 *
 * A file is gzip-compressed JSON. The tile array is run-length encoded as
 * [code, count] pairs, which collapses the large empty regions a hand-drawn map
 * usually has down to a few hundred bytes.
 *
 * Tile *codes* are the stable part of the format - the string names below are
 * an implementation detail and may be renamed freely. Codes must never change.
 */

export const FILE_EXTENSION = ".mowamap";
export const FORMAT_ID = "mowa-map";
export const FORMAT_VERSION = 1;

export const TILE = {
  VOID: "void", // not part of the playable map
  LAND: "land", // walkable
  BLOCKED: "blocked", // in the map, but impassable
};

const TILE_CODES = {
  [TILE.VOID]: 0,
  [TILE.LAND]: 1,
  [TILE.BLOCKED]: 2,
};

const CODE_TILES = Object.fromEntries(
  Object.entries(TILE_CODES).map(([tile, code]) => [code, tile]),
);

/** Sizes the editor offers. Purely a UI convenience - rows/cols are truth. */
export const SIZE_PRESETS = [
  { key: "small", label: "Small", rows: 13, cols: 13 },
  { key: "medium", label: "Medium", rows: 23, cols: 23 },
  { key: "big", label: "Big", rows: 37, cols: 37 },
  { key: "huge", label: "Huge", rows: 55, cols: 55 },
];

const MAX_DIMENSION = 256;

export function createBlankMap(rows, cols, name = "Untitled Map") {
  return {
    name,
    rows,
    cols,
    tiles: new Array(rows * cols).fill(TILE.VOID),
  };
}

export function tileIndex(map, row, col) {
  return row * map.cols + col;
}

export function tileAt(map, row, col) {
  if (row < 0 || row >= map.rows || col < 0 || col >= map.cols) return TILE.VOID;
  return map.tiles[tileIndex(map, row, col)];
}

/**
 * Human-readable size label. Derived from rows/cols rather than stored, because
 * a stored size key drifts the moment the presets change - v1 files exist that
 * claim size "medium" while actually being 21x21.
 */
export function describeSize(map) {
  const preset = SIZE_PRESETS.find(
    (candidate) => candidate.rows === map.rows && candidate.cols === map.cols,
  );
  const label = preset ? preset.label : "Custom";

  return `${label} (${map.rows}x${map.cols})`;
}

/* =========================
   RUN-LENGTH ENCODING
========================= */

export function encodeRle(tiles) {
  if (tiles.length === 0) return [];

  const runs = [];
  let currentCode = TILE_CODES[tiles[0]];
  let count = 0;

  for (const tile of tiles) {
    const code = TILE_CODES[tile];
    if (code === undefined) {
      throw new Error(`Cannot save unknown tile type "${tile}".`);
    }

    if (code === currentCode) {
      count += 1;
      continue;
    }

    runs.push([currentCode, count]);
    currentCode = code;
    count = 1;
  }

  runs.push([currentCode, count]);
  return runs;
}

export function decodeRle(runs, expectedLength) {
  if (!Array.isArray(runs)) {
    throw new Error("Map file is missing its tile data.");
  }

  const tiles = [];

  for (const run of runs) {
    if (!Array.isArray(run) || run.length !== 2) {
      throw new Error("Map file has a malformed tile run.");
    }

    const [code, count] = run;
    const tile = CODE_TILES[code];

    if (tile === undefined) {
      throw new Error(`Map file contains unknown tile code ${code}.`);
    }
    if (!Number.isInteger(count) || count < 0) {
      throw new Error("Map file has a malformed tile run length.");
    }
    if (tiles.length + count > expectedLength) {
      throw new Error("Map file has more tiles than its dimensions allow.");
    }

    tiles.length = tiles.length + count;
    tiles.fill(tile, tiles.length - count);
  }

  if (tiles.length !== expectedLength) {
    throw new Error("Map file tile count does not match its dimensions.");
  }

  return tiles;
}

/* =========================
   PAYLOAD
========================= */

export function buildPayload(map) {
  return {
    format: FORMAT_ID,
    version: FORMAT_VERSION,
    compression: "rle",
    name: map.name,
    rows: map.rows,
    cols: map.cols,
    tiles: encodeRle(map.tiles),
  };
}

function isValidDimension(value) {
  return Number.isInteger(value) && value > 0 && value <= MAX_DIMENSION;
}

export function parsePayload(payload) {
  if (!payload || typeof payload !== "object") {
    throw new Error("This is not a Mowa map file.");
  }
  if (payload.format !== FORMAT_ID || payload.version !== FORMAT_VERSION) {
    throw new Error("This is not a supported Mowa map file.");
  }
  if (!isValidDimension(payload.rows) || !isValidDimension(payload.cols)) {
    throw new Error(
      `Map dimensions must be whole numbers between 1 and ${MAX_DIMENSION}.`,
    );
  }

  // payload.size exists in older files and is deliberately ignored.
  return {
    name: typeof payload.name === "string" && payload.name.trim()
      ? payload.name.trim()
      : "Untitled Map",
    rows: payload.rows,
    cols: payload.cols,
    tiles: decodeRle(payload.tiles, payload.rows * payload.cols),
  };
}

/* =========================
   COMPRESSION + IO
========================= */

const GZIP_MAGIC = [0x1f, 0x8b];

export async function encodeMapToBlob(map) {
  const text = JSON.stringify(buildPayload(map));

  if (!("CompressionStream" in globalThis)) {
    return new Blob([text], { type: "application/json" });
  }

  const stream = new Blob([text])
    .stream()
    .pipeThrough(new CompressionStream("gzip"));
  const buffer = await new Response(stream).arrayBuffer();

  return new Blob([buffer], { type: "application/gzip" });
}

/** Accepts a File, Blob or ArrayBuffer; transparently handles gzip or plain JSON. */
export async function decodeMapFromBuffer(source) {
  const buffer =
    source instanceof ArrayBuffer ? source : await source.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const isGzip = bytes[0] === GZIP_MAGIC[0] && bytes[1] === GZIP_MAGIC[1];

  let text;
  if (isGzip) {
    if (!("DecompressionStream" in globalThis)) {
      throw new Error(
        "This browser cannot read gzip map files. Try a Chromium-based browser.",
      );
    }
    const stream = new Blob([buffer])
      .stream()
      .pipeThrough(new DecompressionStream("gzip"));
    text = await new Response(stream).text();
  } else {
    text = new TextDecoder().decode(buffer);
  }

  let payload;
  try {
    payload = JSON.parse(text);
  } catch {
    throw new Error("Map file is not readable - it may be corrupt.");
  }

  return parsePayload(payload);
}

export async function fetchMap(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Could not load map (${response.status}).`);
  }
  return decodeMapFromBuffer(await response.arrayBuffer());
}

export function sanitizeFileName(name) {
  return name
    .trim()
    .replace(/[^a-z0-9-_ ]/gi, "-")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
}
