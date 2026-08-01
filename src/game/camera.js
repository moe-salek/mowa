/**
 * Pan and zoom for the game board.
 *
 * The board is positioned with `translate(pan) scale(zoom)` and a top-left
 * transform origin. Zooming therefore has to compensate the pan itself,
 * otherwise the map slides away from the pointer as it scales.
 */

/* Low enough that the largest map (55x55) can still be fitted into a short
   window - a higher floor silently defeats fit-to-view on big maps. */
const MIN_ZOOM = 0.12;
const MAX_ZOOM = 2.5;
const WHEEL_ZOOM_STEP = 0.0015;
const DRAG_THRESHOLD_PX = 4;
/** Leaves a margin of board visible around a fitted map. */
const FIT_PADDING = 0.9;

export function createCamera(boardEl, surfaceEl, onZoomChange = () => {}) {
  let zoom = 1;
  let panX = 0;
  let panY = 0;

  let pointerId = null;
  let dragStartX = 0;
  let dragStartY = 0;
  let dragStartPanX = 0;
  let dragStartPanY = 0;
  let hasDragged = false;
  let commitFrame = null;

  // Content size of the current map, and whether the player has taken control
  // of the view. Until they do, the camera keeps the map centred by itself.
  let contentWidth = 0;
  let contentHeight = 0;
  let userAdjusted = true;

  function commit() {
    commitFrame = null;
    boardEl.style.transform = `translate(${panX}px, ${panY}px) scale(${zoom})`;
  }

  function scheduleCommit() {
    if (commitFrame !== null) return;
    commitFrame = requestAnimationFrame(commit);
  }

  /** Zoom about a point given in surface-relative pixels. */
  function zoomAt(nextZoom, focusX, focusY) {
    const clamped = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, nextZoom));
    if (clamped === zoom) return;

    // Keep the world point under the focus fixed on screen.
    const worldX = (focusX - panX) / zoom;
    const worldY = (focusY - panY) / zoom;

    zoom = clamped;
    panX = focusX - worldX * zoom;
    panY = focusY - worldY * zoom;
    userAdjusted = true;
    onZoomChange(zoom);
    scheduleCommit();
  }

  /**
   * Scale the map to fit and centre it. Never scales up past 1:1 - a tiny map
   * blown up to fill the screen looks broken.
   */
  function frame() {
    if (contentWidth === 0 || contentHeight === 0) return;

    const rect = surfaceEl.getBoundingClientRect();
    const fit =
      Math.min(rect.width / contentWidth, rect.height / contentHeight) *
      FIT_PADDING;

    zoom = Math.max(MIN_ZOOM, Math.min(1, fit));
    panX = (rect.width - contentWidth * zoom) / 2;
    panY = (rect.height - contentHeight * zoom) / 2;
    onZoomChange(zoom);
    commit();
  }

  /**
   * The surface settles late - the HUD rewraps as fonts load, and the window
   * can be resized. Framing once against a single measurement leaves the map
   * off-centre and the fit zoom stale, so re-frame on every resize until the
   * player pans or zooms and takes over the view themselves.
   */
  new ResizeObserver(() => {
    if (!userAdjusted) frame();
  }).observe(surfaceEl);

  function endDrag() {
    pointerId = null;
    surfaceEl.classList.remove("dragging");
  }

  surfaceEl.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;

    pointerId = event.pointerId;
    hasDragged = false;
    dragStartX = event.clientX;
    dragStartY = event.clientY;
    dragStartPanX = panX;
    dragStartPanY = panY;
    surfaceEl.classList.add("dragging");
  });

  // Deliberately no setPointerCapture: capturing on the surface retargets the
  // follow-up `click` to the surface, so tile clicks would never land. Tracking
  // on window instead still ends the drag when the pointer leaves the element.
  window.addEventListener("pointermove", (event) => {
    if (event.pointerId !== pointerId) return;

    const deltaX = event.clientX - dragStartX;
    const deltaY = event.clientY - dragStartY;

    if (!hasDragged && Math.hypot(deltaX, deltaY) <= DRAG_THRESHOLD_PX) return;

    hasDragged = true;
    userAdjusted = true;
    panX = dragStartPanX + deltaX;
    panY = dragStartPanY + deltaY;
    scheduleCommit();
  });

  window.addEventListener("pointerup", endDrag);
  window.addEventListener("pointercancel", endDrag);
  // A drag can also be abandoned by the window losing focus mid-gesture.
  window.addEventListener("blur", endDrag);

  surfaceEl.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      const rect = surfaceEl.getBoundingClientRect();
      // Exponential so each notch feels the same at any zoom level.
      const factor = Math.exp(-event.deltaY * WHEEL_ZOOM_STEP);
      zoomAt(zoom * factor, event.clientX - rect.left, event.clientY - rect.top);
    },
    { passive: false },
  );

  return {
    /** True if the last pointer interaction was a drag, not a click. */
    get consumedAsDrag() {
      return hasDragged;
    },
    get zoom() {
      return zoom;
    },
    /** Step the zoom about the centre of the view - for the on-screen buttons. */
    zoomBy(factor) {
      const rect = surfaceEl.getBoundingClientRect();
      zoomAt(zoom * factor, rect.width / 2, rect.height / 2);
    },
    /** Frame the given content, and keep it framed until the player intervenes. */
    reset(width, height) {
      contentWidth = width;
      contentHeight = height;
      userAdjusted = false;
      frame();
    },
  };
}
