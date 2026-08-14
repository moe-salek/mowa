/**
 * Mowa - a small hex-grid movement prototype.
 *
 * The board is built from a .mowamap file produced by the map editor. Click the
 * pawn to light up the tiles it can step to, then click one to move.
 */

import {
  gridPixelSize,
  hexToScreen,
  neighboursOf,
  tileKey,
} from "../shared/hex.js";
import {
  TILE,
  decodeMapFromBuffer,
  fetchMap,
  isPlayable,
  tileAt,
} from "../shared/map-format.js";
import { createInitialState } from "../core/state.js";
import { UNOWNED } from "../core/provinces.js";
import { createCamera } from "./camera.js";
import { buildProvinceOutlines, paintOwnership } from "./territory.js";

const MAPS_URL = "../../maps/";
const MANIFEST_URL = `${MAPS_URL}index.json`;

const STATUS_VISIBLE_MS = 4000;
const ZOOM_BUTTON_STEP = 1.25;

const boardEl = document.getElementById("board");
const surfaceEl = document.getElementById("surface");
const mapSelect = document.getElementById("map-select");
const fileInput = document.getElementById("file-input");
const loadFileButton = document.getElementById("load-file");
const recenterButton = document.getElementById("recenter");
const restartButton = document.getElementById("restart");
const zoomInButton = document.getElementById("zoom-in");
const zoomOutButton = document.getElementById("zoom-out");
const zoomValueEl = document.getElementById("zoom-value");
const moveCountEl = document.getElementById("move-count");
const mapNameEl = document.getElementById("map-name");
const statusEl = document.getElementById("status");
const emptyStateEl = document.getElementById("empty-state");
const territoryEl = document.getElementById("territory");
const territoryCountEls = [
  document.getElementById("tiles-0"),
  document.getElementById("tiles-1"),
];
const emptyTitleEl = document.getElementById("empty-title");
const emptyBodyEl = document.getElementById("empty-body");

const camera = createCamera(boardEl, surfaceEl, (zoom) => {
  zoomValueEl.value = `${Math.round(zoom * 100)}%`;
});

const PLAYERS = [
  { id: 0, kind: "human" },
  { id: 1, kind: "human" },
];

let currentMap = null;
/** Phase 1 state, when the map has spawns. Null for a terrain-only map. */
let gameState = null;
let tileElements = new Map();
let player = null;
let reachable = new Set();
let moveCount = 0;
let statusTimer = null;

/* =========================
   STATUS
========================= */

/**
 * The status line is transient - it announces the result of an action and then
 * gets out of the way, rather than sitting on screen as permanent furniture.
 * Errors stay put, because they need acting on.
 */
function setStatus(message, isError = false) {
  window.clearTimeout(statusTimer);
  statusEl.textContent = message;
  statusEl.classList.toggle("error", isError);
  statusEl.classList.toggle("show", Boolean(message));

  if (message && !isError) {
    statusTimer = window.setTimeout(
      () => statusEl.classList.remove("show"),
      STATUS_VISIBLE_MS,
    );
  }
}

function showEmptyState(title, body) {
  emptyTitleEl.textContent = title;
  emptyBodyEl.innerHTML = body;
  emptyStateEl.hidden = false;
}

/* =========================
   RENDERING
========================= */

/**
 * Builds the board once per map. Every later interaction only toggles classes
 * on the elements cached in `tileElements`, so moving the pawn never rebuilds
 * the DOM.
 */
function buildBoard(map) {
  const fragment = document.createDocumentFragment();
  tileElements = new Map();

  for (let row = 0; row < map.rows; row++) {
    for (let col = 0; col < map.cols; col++) {
      const type = tileAt(map, row, col);
      // Void tiles are holes in the map, not scenery - skip them entirely.
      if (type === TILE.VOID) continue;

      const tile = document.createElement("div");
      const { x, y } = hexToScreen(row, col);

      tile.className = `hex tile ${type}`;
      tile.dataset.row = String(row);
      tile.dataset.col = String(col);
      tile.style.left = `${x}px`;
      tile.style.top = `${y}px`;

      fragment.appendChild(tile);
      tileElements.set(tileKey(row, col), tile);
    }
  }

  const { width, height } = gridPixelSize(map.rows, map.cols);
  boardEl.replaceChildren(fragment);
  boardEl.style.width = `${width}px`;
  boardEl.style.height = `${height}px`;

  if (gameState) {
    paintOwnership(gameState, tileElements, tileKey);
    // The outline overlay sits above the tiles and takes no pointer events, so
    // clicks still reach the hex underneath.
    boardEl.appendChild(buildProvinceOutlines(gameState));
  }

  return { width, height };
}

function paintPlayer(previous) {
  if (previous) {
    tileElements.get(tileKey(previous.row, previous.col))?.classList.remove("player");
  }
  tileElements.get(tileKey(player.row, player.col))?.classList.add("player");
}

function paintReachable(nextReachable) {
  for (const key of reachable) {
    tileElements.get(key)?.classList.remove("reachable");
  }
  for (const key of nextReachable) {
    tileElements.get(key)?.classList.add("reachable");
  }
  reachable = nextReachable;
}

/* =========================
   RULES
========================= */
function isWalkable(row, col) {
  return currentMap !== null && tileAt(currentMap, row, col) === TILE.LAND;
}

function computeReachable() {
  const next = new Set();

  for (const { row, col } of neighboursOf(player.row, player.col)) {
    if (isWalkable(row, col)) next.add(tileKey(row, col));
  }

  return next;
}

/**
 * Spawn on the walkable tile nearest the middle of the map, so the pawn starts
 * somewhere sensible whatever shape the map is.
 */
function findSpawn(map) {
  // With territory, the pawn belongs on its owner's ground. Without it, fall
  // back to the middle of the map.
  const home = gameState?.map.spawns?.find((s) => s.player === PLAYERS[0].id);
  if (home) return { row: home.row, col: home.col };

  const centerRow = (map.rows - 1) / 2;
  const centerCol = (map.cols - 1) / 2;
  let best = null;
  let bestDistance = Infinity;

  for (let row = 0; row < map.rows; row++) {
    for (let col = 0; col < map.cols; col++) {
      if (tileAt(map, row, col) !== TILE.LAND) continue;

      const distance = Math.hypot(row - centerRow, col - centerCol);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = { row, col };
      }
    }
  }

  return best;
}

function selectPawn() {
  paintReachable(computeReachable());

  setStatus(
    reachable.size === 0
      ? "That tile is walled in - there is nowhere to move."
      : `${reachable.size} tile${reachable.size === 1 ? "" : "s"} in reach. Click one to move, or click away to cancel.`,
  );
}

function moveTo(row, col) {
  const previous = player;
  player = { row, col };
  moveCount += 1;

  paintReachable(new Set());
  paintPlayer(previous);
  moveCountEl.textContent = String(moveCount);
  setStatus("");
}

/* =========================
   MAP LOADING
========================= */
function applyMap(map) {
  // A map with a start for every player gets territory. One without still
  // loads — it is just not a versus map yet, which the editor is where you fix.
  gameState = null;
  if (isPlayable(map)) {
    try {
      gameState = createInitialState(map, PLAYERS);
    } catch (error) {
      setStatus(error.message, true);
    }
  }

  const spawn = findSpawn(map);

  if (!spawn) {
    currentMap = null;
    boardEl.replaceChildren();
    tileElements = new Map();
    mapNameEl.textContent = map.name;
    showEmptyState(
      "Nothing to walk on",
      `<strong>${map.name}</strong> has no land tiles. Open it in the editor and paint some.`,
    );
    setStatus("");
    return;
  }

  emptyStateEl.hidden = true;
  currentMap = map;
  player = spawn;
  reachable = new Set();
  moveCount = 0;
  moveCountEl.textContent = "0";
  mapNameEl.textContent = map.name;

  const { width, height } = buildBoard(map);
  paintPlayer(null);
  camera.reset(width, height);
  updateTerritoryReadout();
  setStatus(
    gameState
      ? `Two territories on the board. ${unownedCount()} tiles are still unclaimed.`
      : "No starting positions on this map — open it in the editor to add them.",
  );
}

function unownedCount() {
  if (!gameState) return 0;
  let count = 0;
  for (let i = 0; i < gameState.owner.length; i++) {
    if (gameState.owner[i] === UNOWNED && gameState.map.tiles[i] === TILE.LAND) {
      count += 1;
    }
  }
  return count;
}

/** Tiles held by each player, shown in the HUD. */
function updateTerritoryReadout() {
  if (!gameState) {
    territoryEl.hidden = true;
    return;
  }

  territoryEl.hidden = false;
  for (const player of PLAYERS) {
    const province = gameState.provinces.filter((p) => p.player === player.id);
    const tiles = province.reduce((n, p) => n + p.indices.length, 0);
    territoryCountEls[player.id].textContent = String(tiles);
  }
}

async function loadMapFromUrl(url) {
  try {
    applyMap(await fetchMap(url));
  } catch (error) {
    showEmptyState("Could not load that map", error.message);
    setStatus(error.message, true);
  }
}

async function loadMapFromFile(file) {
  try {
    const map = await decodeMapFromBuffer(file);
    mapSelect.value = "";
    applyMap(map);
  } catch (error) {
    setStatus(error.message, true);
  }
}

async function loadManifest() {
  try {
    const response = await fetch(MANIFEST_URL);
    if (!response.ok) throw new Error(String(response.status));

    const entries = await response.json();
    for (const entry of entries) {
      const option = document.createElement("option");
      option.value = `${MAPS_URL}${entry.file}`;
      option.textContent = entry.label ?? entry.file;
      mapSelect.appendChild(option);
    }

    return entries.length > 0;
  } catch {
    return false;
  }
}

/* =========================
   EVENTS
========================= */
boardEl.addEventListener("click", (event) => {
  // A click that ended a pan should not also move the pawn.
  if (camera.consumedAsDrag) return;

  const tile = event.target.closest(".tile");
  if (!tile) return;

  const row = Number(tile.dataset.row);
  const col = Number(tile.dataset.col);
  const key = tileKey(row, col);

  if (reachable.has(key)) {
    moveTo(row, col);
    return;
  }

  if (reachable.size > 0) {
    paintReachable(new Set());
    setStatus("Move cancelled.");
    return;
  }

  if (row === player?.row && col === player?.col) {
    selectPawn();
  }
});

surfaceEl.addEventListener("click", (event) => {
  // Clicking empty space outside the board clears the selection.
  if (camera.consumedAsDrag || event.target.closest(".tile")) return;
  if (reachable.size === 0) return;

  paintReachable(new Set());
  setStatus("Move cancelled.");
});

mapSelect.addEventListener("change", () => {
  if (mapSelect.value) loadMapFromUrl(mapSelect.value);
});

loadFileButton.addEventListener("click", () => fileInput.click());

fileInput.addEventListener("change", () => {
  const [file] = fileInput.files;
  if (file) loadMapFromFile(file);
  fileInput.value = "";
});

function fitToView() {
  if (!currentMap) return;
  const { width, height } = gridPixelSize(currentMap.rows, currentMap.cols);
  camera.reset(width, height);
}

recenterButton.addEventListener("click", fitToView);
zoomInButton.addEventListener("click", () => camera.zoomBy(ZOOM_BUTTON_STEP));
zoomOutButton.addEventListener("click", () => camera.zoomBy(1 / ZOOM_BUTTON_STEP));

restartButton.addEventListener("click", () => {
  if (currentMap) applyMap(currentMap);
});

document.addEventListener("keydown", (event) => {
  if (event.target.matches("input, select, textarea")) return;

  if (event.key === "Escape" && reachable.size > 0) {
    paintReachable(new Set());
    setStatus("Move cancelled.");
    return;
  }

  if (event.key === "f") fitToView();
  if (event.key === "+" || event.key === "=") camera.zoomBy(ZOOM_BUTTON_STEP);
  if (event.key === "-") camera.zoomBy(1 / ZOOM_BUTTON_STEP);
});

/* =========================
   INIT
========================= */
const hasBundledMaps = await loadManifest();

if (hasBundledMaps) {
  await loadMapFromUrl(mapSelect.value);
} else {
  showEmptyState(
    "No maps found",
    "Add a <code>.mowamap</code> file to <code>maps/</code>, or open one you made in the editor.",
  );
}
