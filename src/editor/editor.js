/**
 * Mowa map editor.
 *
 * Paints .mowamap files that the game reads. The canvas is a scrollable
 * viewport containing an absolutely-positioned hex grid; zoom scales the grid
 * and compensates scroll so the point under the pointer stays put.
 */

import {
  gridPixelSize,
  hexToScreen,
  TILE_HEIGHT,
  TILE_WIDTH,
} from "../shared/hex.js";
import {
  FILE_EXTENSION,
  MAX_PLAYERS,
  SIZE_PRESETS,
  TILE,
  createBlankMap,
  decodeMapFromBuffer,
  describeSize,
  encodeMapToBlob,
  isPlayable,
  sanitizeFileName,
  tileIndex,
} from "../shared/map-format.js";

const MIN_ZOOM = 0.1;
const MAX_ZOOM = 1.6;
const WHEEL_ZOOM_STEP = 0.0018;
const ZOOM_BUTTON_STEP = 1.25;
/** Leaves a margin of canvas visible around a fitted map. */
const FIT_PADDING = 0.92;
/** Floor for the usable canvas, so overlapping panels cannot fit to nothing. */
const MIN_AVAILABLE_PX = 160;
/** Below this width the inspector starts collapsed - it would cover the canvas. */
const NARROW_BREAKPOINT = 736;
const HISTORY_LIMIT = 60;
const DEFAULT_SIZE = "medium";
const STATUS_VISIBLE_MS = 4000;

/* =========================
   DOM
========================= */
const mapEl = document.getElementById("map");
const mapSpaceEl = document.getElementById("map-space");
const viewportEl = document.getElementById("viewport");
const sizeSelect = document.getElementById("size-select");
const newMapButton = document.getElementById("new-map");
const saveMapButton = document.getElementById("save-map");
const loadMapButton = document.getElementById("load-map");
const chooseFolderButton = document.getElementById("choose-folder");
const undoButton = document.getElementById("undo");
const redoButton = document.getElementById("redo");
const fileInput = document.getElementById("file-input");
const cursorPreview = document.getElementById("cursor-preview");
const statusEl = document.getElementById("status");
const mapNameInput = document.getElementById("map-name");
const dirtyDot = document.getElementById("dirty-dot");
const saveTargetEl = document.getElementById("save-target");
const savedListEl = document.getElementById("saved-list");
const statSizeEl = document.getElementById("stat-size");
const statLandEl = document.getElementById("stat-land");
const statBlockedEl = document.getElementById("stat-blocked");
const statVoidEl = document.getElementById("stat-void");
const fillLandEl = document.getElementById("fill-land");
const fillBlockedEl = document.getElementById("fill-blocked");
const playableNoteEl = document.getElementById("playable-note");
const spawnLayerEl = document.getElementById("spawn-layer");
const versusNoteEl = document.getElementById("versus-note");
const spawnAtEls = [
  document.getElementById("spawn-0"),
  document.getElementById("spawn-1"),
];
const zoomValueEl = document.getElementById("zoom-value");
const zoomInButton = document.getElementById("zoom-in");
const zoomOutButton = document.getElementById("zoom-out");
const fitViewButton = document.getElementById("fit-view");
const inspectorEl = document.getElementById("inspector");
const inspectorToggle = document.getElementById("inspector-toggle");

/* =========================
   STATE
========================= */
const TOOL_TILE = {
  land: TILE.LAND,
  blocked: TILE.BLOCKED,
  remove: TILE.VOID,
};

let currentMap = blankFromPreset(DEFAULT_SIZE);
let tileElements = [];
let activeTool = "hand";
let toolBeforeSpacePan = null;

let undoStack = [];
let redoStack = [];
let isDirty = false;

let directoryHandle = null;
let statusTimer = null;

let zoom = 1;
let padX = 0;
let padY = 0;

let isPainting = false;
let strokeChangedAnything = false;
let isPanning = false;
let panStartX = 0;
let panStartY = 0;
let panStartScrollLeft = 0;
let panStartScrollTop = 0;
let panFrame = null;
let pendingPanX = 0;
let pendingPanY = 0;

/* =========================
   HELPERS
========================= */
function blankFromPreset(key) {
  const preset = SIZE_PRESETS.find((candidate) => candidate.key === key);
  return createBlankMap(preset.rows, preset.cols);
}

/** Older maps parsed before spawns existed arrive without the key. */
function ensureSpawns(map) {
  map.spawns ??= [];
  return map;
}

/**
 * Transient status. It confirms what just happened and then clears itself;
 * errors stay until the next action, because they need responding to.
 */
function setStatus(message, tone = "info") {
  window.clearTimeout(statusTimer);
  statusEl.textContent = message;
  statusEl.classList.toggle("error", tone === "error");
  statusEl.classList.toggle("success", tone === "success");
  statusEl.classList.toggle("show", Boolean(message));

  if (message && tone !== "error") {
    statusTimer = window.setTimeout(
      () => statusEl.classList.remove("show"),
      STATUS_VISIBLE_MS,
    );
  }
}

function setDirty(dirty) {
  isDirty = dirty;
  dirtyDot.hidden = !dirty;
}

/** Ask before throwing away work - but only if there is work to throw away. */
function confirmDiscard(action) {
  if (!isDirty) return true;
  return window.confirm(`${action} You have unsaved changes that will be lost.`);
}

/* =========================
   HISTORY
========================= */
/** A snapshot is terrain plus spawns: erasing land can move or drop a spawn. */
function snapshot() {
  return { tiles: currentMap.tiles.slice(), spawns: currentMap.spawns.map((s) => ({ ...s })) };
}

function pushHistory() {
  undoStack.push(snapshot());
  if (undoStack.length > HISTORY_LIMIT) undoStack.shift();
  redoStack = [];
  updateHistoryButtons();
}

function resetHistory() {
  undoStack = [];
  redoStack = [];
  updateHistoryButtons();
}

function updateHistoryButtons() {
  undoButton.disabled = undoStack.length === 0;
  redoButton.disabled = redoStack.length === 0;
}

function restore({ tiles, spawns }) {
  currentMap.tiles = tiles;
  currentMap.spawns = spawns;
  for (let index = 0; index < tiles.length; index++) {
    tileElements[index].className = `hex tile ${tiles[index]}`;
  }
  renderSpawns();
  updateStats();
  setDirty(true);
}

function undo() {
  if (undoStack.length === 0) return;
  redoStack.push(snapshot());
  restore(undoStack.pop());
  updateHistoryButtons();
  setStatus("Undid the last change.");
}

function redo() {
  if (redoStack.length === 0) return;
  undoStack.push(snapshot());
  restore(redoStack.pop());
  updateHistoryButtons();
  setStatus("Redid the last change.");
}

/* =========================
   RENDERING
========================= */

/**
 * Tiles are plain divs, not buttons. A "huge" map is 3025 tiles - making each
 * one focusable would bury the real controls under 3025 tab stops, which is a
 * worse experience than leaving the canvas pointer-driven.
 */
function renderMap() {
  const fragment = document.createDocumentFragment();
  tileElements = new Array(currentMap.rows * currentMap.cols);

  for (let row = 0; row < currentMap.rows; row++) {
    for (let col = 0; col < currentMap.cols; col++) {
      const index = tileIndex(currentMap, row, col);
      const tile = document.createElement("div");
      const { x, y } = hexToScreen(row, col);

      tile.className = `hex tile ${currentMap.tiles[index]}`;
      tile.dataset.index = String(index);
      tile.style.left = `${x}px`;
      tile.style.top = `${y}px`;

      fragment.appendChild(tile);
      tileElements[index] = tile;
    }
  }

  // replaceChildren would drop the marker layer, so put it back on top.
  mapEl.replaceChildren(fragment, spawnLayerEl);
  renderSpawns();
  mapNameInput.value = currentMap.name;
  applyZoom();
  updateStats();
}

function updateStats() {
  let land = 0;
  let blocked = 0;

  for (const tile of currentMap.tiles) {
    if (tile === TILE.LAND) land += 1;
    else if (tile === TILE.BLOCKED) blocked += 1;
  }

  const total = currentMap.tiles.length;
  statSizeEl.textContent = describeSize(currentMap);
  statLandEl.textContent = String(land);
  statBlockedEl.textContent = String(blocked);
  statVoidEl.textContent = String(total - land - blocked);
  fillLandEl.style.width = `${(land / total) * 100}%`;
  fillBlockedEl.style.width = `${(blocked / total) * 100}%`;

  // The one rule a map has to satisfy to be usable in the game.
  const playable = land > 0;
  playableNoteEl.hidden = playable;
  playableNoteEl.classList.toggle("warn", !playable);
}

/* =========================
   ZOOM + PAN
========================= */
function applyZoom() {
  const { width, height } = gridPixelSize(currentMap.rows, currentMap.cols);

  // Half a viewport of padding on each side lets the map be dragged clear of
  // the edges instead of being pinned to the top-left corner.
  padX = viewportEl.clientWidth / 2;
  padY = viewportEl.clientHeight / 2;

  // .map-grid uses `contain: paint`, so it must be given the grid's real size -
  // a zero-sized box would clip every tile out of existence.
  mapEl.style.width = `${width}px`;
  mapEl.style.height = `${height}px`;
  mapEl.style.transform = `scale(${zoom})`;
  mapEl.style.left = `${padX}px`;
  mapEl.style.top = `${padY}px`;
  mapSpaceEl.style.width = `${width * zoom + padX * 2}px`;
  mapSpaceEl.style.height = `${height * zoom + padY * 2}px`;

  cursorPreview.style.width = `${TILE_WIDTH * zoom}px`;
  cursorPreview.style.height = `${TILE_HEIGHT * zoom}px`;

  zoomValueEl.value = `${Math.round(zoom * 100)}%`;
}

/** Zoom about a viewport-relative point, keeping that point stationary. */
function setZoom(
  nextZoom,
  focusX = viewportEl.clientWidth / 2,
  focusY = viewportEl.clientHeight / 2,
) {
  const clamped = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, nextZoom));
  if (clamped === zoom) return;

  const contentX = (viewportEl.scrollLeft + focusX - padX) / zoom;
  const contentY = (viewportEl.scrollTop + focusY - padY) / zoom;

  zoom = clamped;
  applyZoom();

  viewportEl.scrollLeft = contentX * zoom + padX - focusX;
  viewportEl.scrollTop = contentY * zoom + padY - focusY;
}

/**
 * How much of each edge the floating panels cover. Centring on the raw viewport
 * would tuck the map under the inspector, which is nearly 300px of the right
 * hand side - so centre on the part of the canvas the user can actually see.
 */
function getVisibleInsets() {
  const inset = { left: 0, right: 0, top: 0, bottom: 0 };
  const { innerWidth: vw, innerHeight: vh } = window;

  for (const el of document.querySelectorAll(".hud, .palette, .inspector")) {
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) continue;

    // A panel taller than it is wide runs down a side; anything else belongs to
    // the top or bottom strip. This keeps the wide corner clusters from being
    // charged against the width, which would leave almost no usable canvas -
    // and it follows the palette when it moves to the bottom on narrow screens.
    if (rect.height > rect.width) {
      if (rect.left < vw / 2) inset.left = Math.max(inset.left, rect.right);
      else inset.right = Math.max(inset.right, vw - rect.left);
    } else if (rect.top < vh / 2) {
      inset.top = Math.max(inset.top, rect.bottom);
    } else {
      inset.bottom = Math.max(inset.bottom, vh - rect.top);
    }
  }

  return inset;
}

function centerViewport() {
  requestAnimationFrame(() => {
    const { left, right } = getVisibleInsets();
    // Shift content by half the difference between the two side insets.
    const offsetX = (left - right) / 2;

    viewportEl.scrollLeft = Math.max(
      0,
      (mapSpaceEl.offsetWidth - viewportEl.clientWidth) / 2 - offsetX,
    );
    viewportEl.scrollTop = Math.max(
      0,
      (mapSpaceEl.offsetHeight - viewportEl.clientHeight) / 2,
    );
  });
}

/**
 * Scale the map down until it fits the visible canvas, but never scale up past
 * 1:1 - editing is easier at true size, and a small map blown up to fill the
 * screen just looks broken.
 */
function fitToView() {
  const { width, height } = gridPixelSize(currentMap.rows, currentMap.cols);
  const inset = getVisibleInsets();
  const availableWidth = Math.max(
    MIN_AVAILABLE_PX,
    viewportEl.clientWidth - inset.left - inset.right,
  );
  const availableHeight = Math.max(
    MIN_AVAILABLE_PX,
    viewportEl.clientHeight - inset.top - inset.bottom,
  );

  const fit =
    Math.min(availableWidth / width, availableHeight / height) * FIT_PADDING;

  zoom = Math.max(MIN_ZOOM, Math.min(1, fit));
  applyZoom();
  centerViewport();
}

function commitPan() {
  panFrame = null;
  viewportEl.scrollLeft = panStartScrollLeft - pendingPanX;
  viewportEl.scrollTop = panStartScrollTop - pendingPanY;
}

function schedulePan(deltaX, deltaY) {
  pendingPanX = deltaX;
  pendingPanY = deltaY;
  if (panFrame === null) panFrame = requestAnimationFrame(commitPan);
}

function stopPanning() {
  if (panFrame !== null) {
    cancelAnimationFrame(panFrame);
    commitPan();
  }
  isPanning = false;
  viewportEl.classList.remove("dragging");
}

/* =========================
   TOOLS
========================= */
function setActiveTool(tool) {
  activeTool = tool;

  for (const button of document.querySelectorAll(".tool[data-tool]")) {
    const isActive = button.dataset.tool === tool;
    button.classList.toggle("active", isActive);
    button.setAttribute("aria-pressed", String(isActive));
  }

  viewportEl.classList.toggle("pan-mode", tool === "hand");
  cursorPreview.className = `cursor-preview ${tool}`;
  cursorPreview.textContent =
    spawnPlayerOf(tool) === null ? "" : String(spawnPlayerOf(tool) + 1);
}

function paintAt(tileElement) {
  const index = Number(tileElement.dataset.index);
  const nextType = TOOL_TILE[activeTool];

  if (nextType === undefined || currentMap.tiles[index] === nextType) return;

  // Snapshot lazily, on the first tile a stroke actually changes, so a stroke
  // that repaints tiles with the colour they already had costs no undo step.
  if (!strokeChangedAnything) {
    strokeChangedAnything = true;
    pushHistory();
  }

  currentMap.tiles[index] = nextType;
  tileElement.className = `hex tile ${nextType}`;

  // A spawn on ground that is no longer land would fail validation on save, so
  // painting over one removes it rather than leaving an unsaveable map.
  if (nextType !== TILE.LAND) dropSpawnAt(index);

  setDirty(true);
  updateStats();
}

/* =========================
   SPAWNS
========================= */
const spawnPlayerOf = (tool) =>
  tool.startsWith("spawn-") ? Number(tool.slice(6)) : null;

function spawnIndex(spawn) {
  return spawn.row * currentMap.cols + spawn.col;
}

function dropSpawnAt(index) {
  const before = currentMap.spawns.length;
  currentMap.spawns = currentMap.spawns.filter((s) => spawnIndex(s) !== index);

  if (currentMap.spawns.length !== before) {
    renderSpawns();
    setStatus("Removed a starting position from that tile.");
  }
}

/**
 * Place, move or clear a player's start. Clicking a player's existing spawn
 * clears it; clicking anywhere else moves it there, since a player may only
 * ever have one.
 */
function placeSpawn(player, index) {
  if (currentMap.tiles[index] !== TILE.LAND) {
    setStatus("A starting position has to sit on land.", "error");
    return;
  }

  const occupant = currentMap.spawns.find((s) => spawnIndex(s) === index);
  if (occupant && occupant.player !== player) {
    setStatus(`That tile is already player ${occupant.player + 1}'s start.`, "error");
    return;
  }

  pushHistory();
  const clearing = occupant?.player === player;
  currentMap.spawns = currentMap.spawns.filter((s) => s.player !== player);

  if (!clearing) {
    currentMap.spawns.push({
      player,
      row: Math.floor(index / currentMap.cols),
      col: index % currentMap.cols,
    });
    currentMap.spawns.sort((a, b) => a.player - b.player);
  }

  renderSpawns();
  setDirty(true);
  setStatus(
    clearing
      ? `Cleared player ${player + 1}'s start.`
      : `Player ${player + 1} starts here.`,
  );
}

function renderSpawns() {
  const markers = document.createDocumentFragment();

  for (const spawn of currentMap.spawns) {
    const { x, y } = hexToScreen(spawn.row, spawn.col);
    const marker = document.createElement("div");

    marker.className = `spawn-marker p${spawn.player}`;
    marker.textContent = String(spawn.player + 1);
    marker.style.left = `${x + TILE_WIDTH / 2}px`;
    marker.style.top = `${y + TILE_HEIGHT / 2}px`;
    markers.appendChild(marker);
  }

  spawnLayerEl.replaceChildren(markers);
  updateSpawnPanel();
}

function updateSpawnPanel() {
  for (let player = 0; player < MAX_PLAYERS; player++) {
    const spawn = currentMap.spawns.find((s) => s.player === player);
    spawnAtEls[player].textContent = spawn
      ? `row ${spawn.row + 1}, col ${spawn.col + 1}`
      : "not set";
    spawnAtEls[player].classList.toggle("set", Boolean(spawn));
  }

  const ready = isPlayable(currentMap);
  versusNoteEl.textContent = ready
    ? "Ready for a versus game."
    : "A versus map needs a start for both players. Pick a spawn tool, then click a land tile.";
  versusNoteEl.classList.toggle("ok", ready);
  versusNoteEl.classList.toggle("warn", !ready);
}

/* =========================
   FILES
========================= */
function currentFileName() {
  const safe = sanitizeFileName(mapNameInput.value || currentMap.name);
  return safe ? `${safe}${FILE_EXTENSION}` : "";
}

async function fileExistsInFolder(name) {
  try {
    await directoryHandle.getFileHandle(name);
    return true;
  } catch {
    return false;
  }
}

async function saveMap() {
  const name = mapNameInput.value.trim() || "Untitled Map";
  const fileName = currentFileName();

  if (!fileName) {
    setStatus("Give the map a name with at least one letter or number.", "error");
    mapNameInput.focus();
    return;
  }

  currentMap.name = name;
  const blob = await encodeMapToBlob(currentMap);

  if (directoryHandle) {
    if (await fileExistsInFolder(fileName)) {
      const overwrite = window.confirm(
        `"${fileName}" already exists in ${directoryHandle.name}. Overwrite it?`,
      );
      if (!overwrite) {
        setStatus("Save cancelled. Change the name to keep both maps.");
        return;
      }
    }

    const handle = await directoryHandle.getFileHandle(fileName, { create: true });
    const writable = await handle.createWritable();
    await writable.write(blob);
    await writable.close();

    setDirty(false);
    setStatus(`Saved to ${directoryHandle.name}/${fileName}`, "success");
    await refreshSavedList();
    return;
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);

  setDirty(false);
  setStatus(`Downloaded ${fileName} — move it into maps/ to play it`, "success");
}

async function chooseFolder() {
  if (!("showDirectoryPicker" in window)) {
    setStatus(
      "This browser cannot write to folders. Saving will download the file instead.",
    );
    return;
  }

  try {
    directoryHandle = await window.showDirectoryPicker({ mode: "readwrite" });
  } catch (error) {
    // Closing the picker throws AbortError; that is not worth reporting.
    if (error.name !== "AbortError") setStatus(error.message, "error");
    return;
  }

  saveTargetEl.textContent = `Saving straight into ${directoryHandle.name}/`;
  await refreshSavedList();
}

async function refreshSavedList() {
  savedListEl.replaceChildren();
  if (!directoryHandle) return;

  const names = [];
  for await (const [name, handle] of directoryHandle.entries()) {
    if (handle.kind === "file" && name.endsWith(FILE_EXTENSION)) names.push(name);
  }
  names.sort();

  for (const name of names) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "saved-map";
    button.textContent = name;
    button.addEventListener("click", async () => {
      if (!confirmDiscard(`Load ${name}?`)) return;
      const handle = await directoryHandle.getFileHandle(name);
      await loadMapFile(await handle.getFile());
    });
    savedListEl.appendChild(button);
  }
}

async function loadMapFile(file) {
  try {
    currentMap = ensureSpawns(await decodeMapFromBuffer(file));
    resetHistory();
    setDirty(false);
    renderMap();
    fitToView();
    setStatus(`Loaded ${currentMap.name}`, "success");
  } catch (error) {
    setStatus(error.message, "error");
  }
}

function newMap(sizeKey) {
  currentMap = blankFromPreset(sizeKey);
  resetHistory();
  setDirty(false);
  renderMap();
  fitToView();
  setStatus("New blank map ready.");
}

/* =========================
   EVENTS - TOOLS
========================= */
for (const button of document.querySelectorAll(".tool[data-tool]")) {
  button.addEventListener("click", () => setActiveTool(button.dataset.tool));
}

undoButton.addEventListener("click", undo);
redoButton.addEventListener("click", redo);

function setInspectorCollapsed(collapsed) {
  inspectorEl.classList.toggle("collapsed", collapsed);
  inspectorToggle.setAttribute("aria-expanded", String(!collapsed));
  inspectorToggle.dataset.tip = collapsed ? "Show panel" : "Hide panel";
}

inspectorToggle.addEventListener("click", () => {
  setInspectorCollapsed(!inspectorEl.classList.contains("collapsed"));
  fitToView();
});

/* =========================
   EVENTS - PAINTING + PANNING
========================= */
viewportEl.addEventListener("pointerdown", (event) => {
  if (event.button !== 0) return;

  if (activeTool === "hand") {
    isPanning = true;
    panStartX = event.clientX;
    panStartY = event.clientY;
    panStartScrollLeft = viewportEl.scrollLeft;
    panStartScrollTop = viewportEl.scrollTop;
    pendingPanX = 0;
    pendingPanY = 0;
    viewportEl.classList.add("dragging");
    return;
  }

  const tile = event.target.closest(".tile");
  if (!tile) return;

  // Spawn tools place a single marker: there is nothing to drag.
  const spawnPlayer = spawnPlayerOf(activeTool);
  if (spawnPlayer !== null) {
    placeSpawn(spawnPlayer, Number(tile.dataset.index));
    return;
  }

  // One history entry per stroke, so undo reverts a whole drag.
  isPainting = true;
  strokeChangedAnything = false;
  mapEl.classList.add("painting");
  paintAt(tile);
});

// pointerover fires once per tile entered, which is exactly the drag-paint hook.
mapEl.addEventListener("pointerover", (event) => {
  if (!isPainting) return;
  const tile = event.target.closest(".tile");
  if (tile) paintAt(tile);
});

viewportEl.addEventListener("pointermove", (event) => {
  if (isPanning) {
    schedulePan(event.clientX - panStartX, event.clientY - panStartY);
    return;
  }

  if (activeTool === "hand") {
    cursorPreview.classList.remove("active");
    return;
  }

  cursorPreview.classList.add("active");
  cursorPreview.style.left = `${event.clientX}px`;
  cursorPreview.style.top = `${event.clientY}px`;
});

viewportEl.addEventListener("pointerleave", () => {
  cursorPreview.classList.remove("active");
});

// Listening on window means releasing outside the canvas still ends the stroke.
window.addEventListener("pointerup", () => {
  if (isPanning) stopPanning();
  if (isPainting) {
    isPainting = false;
    mapEl.classList.remove("painting");
  }
});

window.addEventListener("pointercancel", () => {
  stopPanning();
  isPainting = false;
  mapEl.classList.remove("painting");
});

/* =========================
   EVENTS - ZOOM
========================= */
zoomInButton.addEventListener("click", () => setZoom(zoom * ZOOM_BUTTON_STEP));
zoomOutButton.addEventListener("click", () => setZoom(zoom / ZOOM_BUTTON_STEP));
fitViewButton.addEventListener("click", fitToView);

viewportEl.addEventListener(
  "wheel",
  (event) => {
    event.preventDefault();
    const rect = viewportEl.getBoundingClientRect();
    setZoom(
      zoom * Math.exp(-event.deltaY * WHEEL_ZOOM_STEP),
      event.clientX - rect.left,
      event.clientY - rect.top,
    );
  },
  { passive: false },
);

/* =========================
   EVENTS - FILES + KEYBOARD
========================= */
newMapButton.addEventListener("click", () => {
  if (!confirmDiscard("Start a new blank map?")) return;
  newMap(sizeSelect.value);
});

sizeSelect.addEventListener("change", () => {
  const preset = SIZE_PRESETS.find((item) => item.key === sizeSelect.value);
  if (!confirmDiscard(`Start a new ${preset.label} map?`)) return;
  newMap(sizeSelect.value);
});

saveMapButton.addEventListener("click", () => {
  saveMap().catch((error) => setStatus(error.message, "error"));
});

chooseFolderButton.addEventListener("click", () => {
  chooseFolder().catch((error) => setStatus(error.message, "error"));
});

loadMapButton.addEventListener("click", () => {
  if (!confirmDiscard("Load a different map?")) return;
  fileInput.click();
});

fileInput.addEventListener("change", () => {
  const [file] = fileInput.files;
  if (file) loadMapFile(file);
  fileInput.value = "";
});

mapNameInput.addEventListener("input", () => {
  currentMap.name = mapNameInput.value.trim() || "Untitled Map";
  setDirty(true);
});

const TOOL_KEYS = {
  h: "hand",
  1: "land",
  2: "blocked",
  e: "remove",
  3: "spawn-0",
  4: "spawn-1",
};

document.addEventListener("keydown", (event) => {
  if (event.target.matches("input, select, textarea")) return;

  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
    event.preventDefault();
    if (event.shiftKey) redo();
    else undo();
    return;
  }

  if (event.metaKey || event.ctrlKey || event.altKey) return;

  // Hold space for a temporary hand tool, the way most canvas apps behave.
  if (event.code === "Space" && toolBeforeSpacePan === null) {
    event.preventDefault();
    toolBeforeSpacePan = activeTool;
    setActiveTool("hand");
    return;
  }

  if (event.key === "f") {
    fitToView();
    return;
  }
  if (event.key === "+" || event.key === "=") {
    setZoom(zoom * ZOOM_BUTTON_STEP);
    return;
  }
  if (event.key === "-") {
    setZoom(zoom / ZOOM_BUTTON_STEP);
    return;
  }

  const tool = TOOL_KEYS[event.key.toLowerCase()];
  if (tool) setActiveTool(tool);
});

document.addEventListener("keyup", (event) => {
  if (event.code !== "Space" || toolBeforeSpacePan === null) return;
  stopPanning();
  setActiveTool(toolBeforeSpacePan);
  toolBeforeSpacePan = null;
});

window.addEventListener("beforeunload", (event) => {
  if (!isDirty) return;
  event.preventDefault();
  event.returnValue = "";
});

window.addEventListener("resize", () => {
  const centerX = viewportEl.scrollLeft + viewportEl.clientWidth / 2;
  const centerY = viewportEl.scrollTop + viewportEl.clientHeight / 2;

  applyZoom();
  viewportEl.scrollLeft = centerX - viewportEl.clientWidth / 2;
  viewportEl.scrollTop = centerY - viewportEl.clientHeight / 2;
});

/* =========================
   INIT
========================= */
for (const preset of SIZE_PRESETS) {
  const option = document.createElement("option");
  option.value = preset.key;
  option.textContent = `${preset.label} ${preset.rows}×${preset.cols}`;
  option.selected = preset.key === DEFAULT_SIZE;
  sizeSelect.appendChild(option);
}

// On a narrow window the inspector would cover most of the canvas, so it starts
// out of the way and the user opens it when they want it.
setInspectorCollapsed(window.innerWidth < NARROW_BREAKPOINT);

renderMap();
fitToView();
setActiveTool("hand");
updateHistoryButtons();
