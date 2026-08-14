import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

import {
  FILE_EXTENSION,
  FORMAT_ID,
  FORMAT_VERSION,
  SIZE_PRESETS,
  TILE,
  MAX_PLAYERS,
  buildPayload,
  createBlankMap,
  decodeMapFromBuffer,
  decodeRle,
  describeSize,
  encodeMapToBlob,
  encodeRle,
  isPlayable,
  parsePayload,
  sanitizeFileName,
  tileAt,
  tileIndex,
} from "../src/shared/map-format.js";

const MAPS_DIR = fileURLToPath(new URL("../maps/", import.meta.url));

/** Node's Buffer is a view into a shared pool; slice out a standalone copy. */
const toArrayBuffer = (buf) =>
  buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);

const jsonBuffer = (value) => toArrayBuffer(Buffer.from(JSON.stringify(value)));
const gzipBuffer = (value) => toArrayBuffer(gzipSync(JSON.stringify(value)));

const validPayload = (over = {}) => ({
  format: FORMAT_ID,
  version: FORMAT_VERSION,
  compression: "rle",
  name: "Test",
  rows: 2,
  cols: 2,
  tiles: [[0, 4]],
  ...over,
});

describe("run-length encoding", () => {
  it("round-trips an arbitrary grid", () => {
    const tiles = [];
    for (let i = 0; i < 500; i++) {
      tiles.push([TILE.VOID, TILE.LAND, TILE.BLOCKED][(i * 7 + (i % 5)) % 3]);
    }
    assert.deepEqual(decodeRle(encodeRle(tiles), tiles.length), tiles);
  });

  it("collapses long runs, which is the point of the format", () => {
    const tiles = new Array(1000).fill(TILE.VOID);
    assert.deepEqual(encodeRle(tiles), [[0, 1000]]);
  });

  it("handles an empty grid", () => {
    assert.deepEqual(encodeRle([]), []);
  });

  it("refuses to encode an unknown tile type", () => {
    assert.throws(() => encodeRle([TILE.LAND, "swamp"]), /unknown tile type/i);
  });

  it("rejects malformed run data", () => {
    assert.throws(() => decodeRle(null, 4), /missing its tile data/i);
    assert.throws(() => decodeRle("nope", 4), /missing its tile data/i);
    assert.throws(() => decodeRle([[1]], 4), /malformed tile run/i);
    assert.throws(() => decodeRle([[1, 2, 3]], 4), /malformed tile run/i);
    assert.throws(() => decodeRle([5], 4), /malformed tile run/i);
  });

  it("rejects an unknown tile code", () => {
    assert.throws(() => decodeRle([[9, 4]], 4), /unknown tile code 9/i);
  });

  it("rejects a nonsensical run length", () => {
    assert.throws(() => decodeRle([[0, -1]], 4), /malformed tile run length/i);
    assert.throws(() => decodeRle([[0, 1.5]], 4), /malformed tile run length/i);
    assert.throws(() => decodeRle([[0, "4"]], 4), /malformed tile run length/i);
  });

  it("rejects a tile count that disagrees with the dimensions", () => {
    assert.throws(() => decodeRle([[0, 9]], 4), /more tiles than/i);
    assert.throws(() => decodeRle([[0, 2]], 4), /does not match its dimensions/i);
  });

  it("decodes code 0 as void rather than treating it as falsy", () => {
    // The original guard was `if (!tile) throw`, which only worked by accident.
    assert.deepEqual(decodeRle([[0, 2]], 2), [TILE.VOID, TILE.VOID]);
  });
});

describe("payload validation", () => {
  it("round-trips a map", () => {
    const map = createBlankMap(4, 3, "Round Trip");
    map.tiles[0] = TILE.LAND;
    map.tiles[11] = TILE.BLOCKED;

    const back = parsePayload(buildPayload(map));
    assert.equal(back.name, "Round Trip");
    assert.equal(back.rows, 4);
    assert.equal(back.cols, 3);
    assert.deepEqual(back.tiles, map.tiles);
  });

  it("rejects anything that is not a Mowa map", () => {
    assert.throws(() => parsePayload(null), /not a Mowa map/i);
    assert.throws(() => parsePayload("hello"), /not a Mowa map/i);
    assert.throws(() => parsePayload(validPayload({ format: "other" })), /not a supported/i);
    assert.throws(() => parsePayload(validPayload({ version: 2 })), /not a supported/i);
  });

  it("rejects dimensions that are not whole numbers in range", () => {
    for (const bad of [0, -1, 1.5, 257, "12", null, undefined, NaN]) {
      assert.throws(
        () => parsePayload(validPayload({ rows: bad })),
        /dimensions must be whole numbers/i,
        `rows: ${String(bad)}`,
      );
      assert.throws(
        () => parsePayload(validPayload({ cols: bad })),
        /dimensions must be whole numbers/i,
        `cols: ${String(bad)}`,
      );
    }
  });

  it("accepts the dimension ceiling but not beyond it", () => {
    const ok = validPayload({ rows: 256, cols: 1, tiles: [[0, 256]] });
    assert.equal(parsePayload(ok).rows, 256);
    assert.throws(() => parsePayload(validPayload({ rows: 257 })), /whole numbers/i);
  });

  it("falls back to a default name when one is missing or blank", () => {
    assert.equal(parsePayload(validPayload({ name: undefined })).name, "Untitled Map");
    assert.equal(parsePayload(validPayload({ name: "   " })).name, "Untitled Map");
    assert.equal(parsePayload(validPayload({ name: 42 })).name, "Untitled Map");
    assert.equal(parsePayload(validPayload({ name: "  Isle  " })).name, "Isle");
  });

  it("ignores the legacy size key, which had already gone stale", () => {
    // v1 files exist claiming "medium" while being 21x21, because the medium
    // preset later became 23x23. rows/cols are the only source of truth.
    const legacy = validPayload({
      size: "medium",
      rows: 21,
      cols: 21,
      tiles: [[0, 441]],
    });
    const map = parsePayload(legacy);

    assert.equal(map.rows, 21);
    assert.equal(map.cols, 21);
    assert.equal(map.tiles.length, 441);
    assert.equal(describeSize(map), "Custom (21x21)", "an honest label, not a contradictory one");
    assert.ok(!("size" in map), "size must not survive parsing");
  });

  it("does not write a size key back out", () => {
    assert.ok(!("size" in buildPayload(createBlankMap(3, 3))));
  });
});

describe("describeSize", () => {
  it("names a map that matches a preset", () => {
    for (const preset of SIZE_PRESETS) {
      const map = createBlankMap(preset.rows, preset.cols);
      assert.equal(describeSize(map), `${preset.label} (${preset.rows}x${preset.cols})`);
    }
  });

  it("calls anything else Custom", () => {
    assert.equal(describeSize(createBlankMap(9, 4)), "Custom (9x4)");
  });
});

describe("tile access", () => {
  it("indexes row-major", () => {
    const map = createBlankMap(4, 3);
    assert.equal(tileIndex(map, 0, 0), 0);
    assert.equal(tileIndex(map, 1, 0), 3);
    assert.equal(tileIndex(map, 3, 2), 11);
  });

  it("treats everything outside the grid as void", () => {
    const map = createBlankMap(2, 2);
    map.tiles.fill(TILE.LAND);
    assert.equal(tileAt(map, 0, 0), TILE.LAND);
    assert.equal(tileAt(map, -1, 0), TILE.VOID);
    assert.equal(tileAt(map, 0, -1), TILE.VOID);
    assert.equal(tileAt(map, 2, 0), TILE.VOID);
    assert.equal(tileAt(map, 0, 2), TILE.VOID);
  });
});

describe("file reading", () => {
  it("reads a gzipped file", async () => {
    const map = await decodeMapFromBuffer(gzipBuffer(validPayload({ name: "Zipped" })));
    assert.equal(map.name, "Zipped");
    assert.equal(map.tiles.length, 4);
  });

  it("reads plain JSON identically, so a file stays inspectable by hand", async () => {
    const payload = validPayload({ name: "Plain" });
    const fromGzip = await decodeMapFromBuffer(gzipBuffer(payload));
    const fromJson = await decodeMapFromBuffer(jsonBuffer(payload));
    assert.deepEqual(fromJson, fromGzip);
  });

  it("round-trips through the writer", async () => {
    const map = createBlankMap(5, 5, "Written");
    map.tiles[7] = TILE.LAND;
    map.tiles[8] = TILE.BLOCKED;

    const blob = await encodeMapToBlob(map);
    const back = await decodeMapFromBuffer(await blob.arrayBuffer());

    assert.equal(back.name, "Written");
    assert.deepEqual(back.tiles, map.tiles);
  });

  it("reports corrupt content instead of throwing something opaque", async () => {
    await assert.rejects(
      () => decodeMapFromBuffer(toArrayBuffer(Buffer.from("{not json"))),
      /not readable|corrupt/i,
    );
  });
});

describe("the maps shipped in this repo", () => {
  const manifest = JSON.parse(readFileSync(new URL("index.json", `file://${MAPS_DIR}`), "utf8"));

  // Driven from the manifest rather than the directory listing: maps/ also
  // holds gitignored scratch-*.mowamap saves locally, which do not exist in a
  // fresh clone. The manifest is what the game actually reads.
  const onDisk = readdirSync(MAPS_DIR)
    .filter((f) => f.endsWith(FILE_EXTENSION))
    .filter((f) => !f.startsWith("scratch-"));

  it("ships at least one map, so the game has something to load on first run", () => {
    assert.ok(manifest.length > 0, "maps/index.json is empty");
  });

  for (const entry of manifest) {
    it(`loads ${entry.file} and finds land to walk on`, async () => {
      const buf = readFileSync(new URL(entry.file, `file://${MAPS_DIR}`));
      const map = await decodeMapFromBuffer(toArrayBuffer(buf));

      assert.equal(map.tiles.length, map.rows * map.cols);
      assert.ok(map.name.length > 0);
      assert.ok(
        map.tiles.some((t) => t === TILE.LAND),
        "a map with no land cannot be played",
      );
    });
  }

  it("does not list a map that is missing from disk", () => {
    for (const entry of manifest) {
      assert.ok(onDisk.includes(entry.file), `index.json lists ${entry.file}, which does not exist`);
    }
  });

  it("does not leave a bundled map out of the manifest", () => {
    const listed = new Set(manifest.map((entry) => entry.file));
    for (const file of onDisk) {
      assert.ok(listed.has(file), `${file} is in maps/ but missing from index.json`);
    }
  });
});

describe("sanitizeFileName", () => {
  it("slugifies a display name", () => {
    assert.equal(sanitizeFileName("Verdant Isle"), "verdant-isle");
    assert.equal(sanitizeFileName("  Twin  Shores  "), "twin-shores");
  });

  it("strips characters that have no business in a file name", () => {
    assert.equal(sanitizeFileName("a/b\\c:d*e?f"), "a-b-c-d-e-f");
    assert.equal(sanitizeFileName("../../etc/passwd"), "etc-passwd");
  });

  it("collapses and trims separators", () => {
    assert.equal(sanitizeFileName("--a---b--"), "a-b");
  });

  it("returns empty for a name with nothing usable, so callers can refuse it", () => {
    assert.equal(sanitizeFileName("***"), "");
    assert.equal(sanitizeFileName("   "), "");
  });
});

describe("spawn points", () => {
  /** An all-land map, so spawn placement is never rejected for terrain. */
  const landPayload = (rows, cols, spawns) => {
    const map = createBlankMap(rows, cols, "Spawns");
    map.tiles = new Array(rows * cols).fill(TILE.LAND);
    map.spawns = spawns;
    return buildPayload(map);
  };

  const valid = [
    { player: 0, row: 1, col: 1 },
    { player: 1, row: 3, col: 4 },
  ];

  it("round-trips through the payload", () => {
    const parsed = parsePayload(landPayload(5, 5, valid));
    assert.deepEqual(parsed.spawns, valid);
  });

  it("stays on format version 1, because an optional key breaks no reader", () => {
    const payload = landPayload(5, 5, valid);
    assert.equal(payload.version, FORMAT_VERSION);
    assert.equal(payload.format, FORMAT_ID);
  });

  it("is omitted entirely from a terrain-only map", () => {
    const map = createBlankMap(4, 4, "Bare");
    assert.equal("spawns" in buildPayload(map), false);
  });

  it("reads a file written before spawns existed", () => {
    // Exactly what the old writer produced: no spawns key at all.
    const legacy = {
      format: FORMAT_ID,
      version: FORMAT_VERSION,
      compression: "rle",
      name: "Legacy",
      rows: 2,
      cols: 2,
      tiles: [[1, 4]],
    };
    assert.deepEqual(parsePayload(legacy).spawns, []);
  });

  it("sorts spawns by player, so order in the file does not matter", () => {
    const reversed = [valid[1], valid[0]];
    assert.deepEqual(parsePayload(landPayload(5, 5, reversed)).spawns, valid);
  });

  it("rejects a spawn outside the map", () => {
    for (const bad of [
      { player: 0, row: -1, col: 0 },
      { player: 0, row: 0, col: 99 },
      { player: 0, row: 1.5, col: 0 },
    ]) {
      assert.throws(() => parsePayload(landPayload(5, 5, [bad])), /outside the map/);
    }
  });

  it("rejects a spawn on ground nobody can stand on", () => {
    const map = createBlankMap(3, 3, "Rocky");
    map.tiles = new Array(9).fill(TILE.LAND);
    map.tiles[4] = TILE.BLOCKED;
    map.spawns = [{ player: 0, row: 1, col: 1 }];

    assert.throws(() => parsePayload(buildPayload(map)), /not on land/);
  });

  it("rejects an unknown player", () => {
    for (const player of [-1, MAX_PLAYERS, 7, "0"]) {
      assert.throws(
        () => parsePayload(landPayload(5, 5, [{ player, row: 0, col: 0 }])),
        /unknown player/,
      );
    }
  });

  it("rejects two spawns for the same player", () => {
    assert.throws(
      () =>
        parsePayload(
          landPayload(5, 5, [
            { player: 0, row: 0, col: 0 },
            { player: 0, row: 2, col: 2 },
          ]),
        ),
      /more than one spawn for player 0/,
    );
  });

  it("rejects two players sharing a tile", () => {
    assert.throws(
      () =>
        parsePayload(
          landPayload(5, 5, [
            { player: 0, row: 1, col: 1 },
            { player: 1, row: 1, col: 1 },
          ]),
        ),
      /same tile/,
    );
  });

  it("rejects a malformed spawn list", () => {
    for (const spawns of ["nope", 42, [null], ["x"], [[]]]) {
      const payload = landPayload(5, 5, valid);
      payload.spawns = spawns;
      assert.throws(() => parsePayload(payload), /malformed spawn/);
    }
  });
});

describe("isPlayable", () => {
  it("needs one spawn per player", () => {
    assert.equal(isPlayable({ spawns: [] }), false);
    assert.equal(isPlayable({ spawns: [{ player: 0, row: 0, col: 0 }] }), false);
    assert.equal(
      isPlayable({
        spawns: [
          { player: 0, row: 0, col: 0 },
          { player: 1, row: 1, col: 1 },
        ],
      }),
      true,
    );
  });

  it("treats a terrain-only map as not playable rather than erroring", () => {
    assert.equal(isPlayable(createBlankMap(3, 3)), false);
  });
});
