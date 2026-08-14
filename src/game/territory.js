/**
 * Drawing territory: ownership tints and province outlines.
 *
 * Ownership is signalled three ways, because colour alone is not accessible:
 * a tint, a per-player hatch pattern, and a firm outline around each province.
 * The outline is what makes the border of a territory readable at a glance,
 * which is pillar 2 — the board should carry the information.
 */

import {
  EDGE_BY_DIRECTION,
  gridPixelSize,
  hexToScreen,
  neighboursOf,
} from "../shared/hex.js";
import { UNOWNED } from "../core/provinces.js";

const SVG_NS = "http://www.w3.org/2000/svg";

/**
 * Trace the outline of every province.
 *
 * An edge is on the border when the tile across it belongs to a different
 * province — including off the map, and including unowned or blocked ground.
 * Drawing per-edge rather than per-province means a province with a hole in it
 * gets both outlines for free.
 *
 * @returns {SVGElement} an overlay sized to the whole grid
 */
export function buildProvinceOutlines(state) {
  const { map, provinces } = state;
  const { width, height } = gridPixelSize(map.rows, map.cols);

  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", "province-outlines");
  svg.setAttribute("width", String(width));
  svg.setAttribute("height", String(height));
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("aria-hidden", "true");

  // Which province each tile belongs to, so an edge between two provinces of
  // the same player is still drawn.
  const provinceOfTile = new Int16Array(map.rows * map.cols).fill(-1);
  for (const province of provinces) {
    for (const index of province.indices) provinceOfTile[index] = province.id;
  }

  const pathsByPlayer = new Map();

  for (const province of provinces) {
    for (const index of province.indices) {
      const row = Math.floor(index / map.cols);
      const col = index % map.cols;
      const origin = hexToScreen(row, col);

      for (const n of neighboursOf(row, col)) {
        const outside =
          n.row < 0 || n.row >= map.rows || n.col < 0 || n.col >= map.cols;
        const nIndex = outside ? -1 : n.row * map.cols + n.col;

        // Same province on the other side? Then this edge is interior.
        if (!outside && provinceOfTile[nIndex] === province.id) continue;

        const [a, b] = EDGE_BY_DIRECTION[n.direction];
        const segment =
          `M${(origin.x + a[0]).toFixed(2)} ${(origin.y + a[1]).toFixed(2)}` +
          `L${(origin.x + b[0]).toFixed(2)} ${(origin.y + b[1]).toFixed(2)}`;

        if (!pathsByPlayer.has(province.player)) pathsByPlayer.set(province.player, []);
        pathsByPlayer.get(province.player).push(segment);
      }
    }
  }

  for (const [player, segments] of pathsByPlayer) {
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("class", `province-outline owner-${player}`);
    path.setAttribute("d", segments.join(""));
    svg.appendChild(path);
  }

  return svg;
}

/** Apply ownership classes to already-built tile elements. */
export function paintOwnership(state, tileElements, tileKeyOf) {
  const { map, owner } = state;

  for (let index = 0; index < owner.length; index++) {
    const row = Math.floor(index / map.cols);
    const col = index % map.cols;
    const element = tileElements.get(tileKeyOf(row, col));
    if (!element) continue;

    element.classList.remove("owner-0", "owner-1");
    if (owner[index] !== UNOWNED) element.classList.add(`owner-${owner[index]}`);
  }
}
