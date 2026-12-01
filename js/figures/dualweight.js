/**
 * dualweight.js — Figure 12a (added illustration): two ways of writing the
 * dual volume of a polygon.
 *
 *   moving dual, counted uniformly:   C(x) = 2 Area(P*_x)
 *   fixed dual, counted with weight:  C(x) = 2 ∫_{P*} dy / (1 + x·y)³
 *
 * P* is the polar dual about the origin, P*_x the polar dual about x. The map
 * y ↦ y / (1 + x·y) carries the first onto the second, straight lines to
 * straight lines, and enlarges areas by the factor 1 / (1 + x·y)³. So the
 * weight in the second formula is the factor by which each piece of the fixed
 * dual is enlarged.
 *
 * Left: the polygon, the origin and the point x. Middle: the fixed dual with a
 * square grid, shaded by the weight. Right: the moving dual with the image of
 * the grid. Click a cell of the grid to follow it.
 */

import { Stage, seriesColor } from "../ui/stage.js";
import { sequentialRGB, sequential } from "../ui/ramp.js";
import { el, fmt, sub, choiceGroup } from "../ui/widgets.js";
import { pointInConvex, clampIntoConvex, signedArea } from "../math/polygon.js";
import { polygonCanonical, dualIntegral } from "../math/canonical.js";
import { polarDual } from "../math/barycentric.js";
import { dualMove, dualMagnification, clipLineToConvex } from "../math/laplace.js";
import { defaultPolygon } from "./common.js";

const VIEW = { xmin: -2, xmax: 2, ymin: -2, ymax: 2 };
const CELL = 0.25, STEP = 2;
/** Tone for a magnification m: 1 is the middle of the ramp, a factor 30 either way its ends. */
const tone = (m) => 0.5 + Math.log10(m) / 3;

export function initDualWeight(root) {
  const state = { n: 5, pts: defaultPolygon(5), x: [0.3, 0.2], cell: [1, 1] };
  const boxes = [el("div"), el("div"), el("div")];
  const readout = el("div", { class: "readout", "aria-live": "polite" });
  const buffer = document.createElement("canvas");
  const fixedDual = () => polarDual(state.pts, [0, 0]);
  const cellCorners = ([i, j]) => [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => [a * CELL, b * CELL]);
  const cellInside = (dual, c) => cellCorners(c).every((p) => pointInConvex(dual, p));

  /** The grid lines of the fixed dual, each clipped to it. */
  function gridSegments(dual) {
    const segs = [];
    for (let k = Math.ceil(VIEW.xmin / CELL); k * CELL <= VIEW.xmax; k++) {
      for (const [p, d] of [[[k * CELL, 0], [0, 1]], [[0, k * CELL], [1, 0]]]) {
        const seg = clipLineToConvex(dual, p, d);
        if (seg) segs.push(seg);
      }
    }
    return segs;
  }

  const primal = new Stage(boxes[0], {
    view: { xmin: -1.45, xmax: 1.45, ymin: -1.45, ymax: 1.45 }, aspect: 1, maxHeight: 300,
    label: "The polygon, the origin and the evaluation point x",
    draw(s) {
      const { pts, n, x } = state;
      s.poly(pts, { fill: s.color("fill-soft") });
      pts.forEach((p, i) => s.line(p, pts[(i + 1) % n], { stroke: seriesColor(i), width: 3 }));
      s.dot([0, 0], { r: 3.5, fill: s.color("ink") });
      s.text([0, 0], "0", { dx: -10, dy: 11, size: 12 });
      s.knob(x, s.color("ink"), 6);
      s.text(x, "x", { dx: 12, dy: -12, size: 14 });
    },
  });
  primal.handles = () => [{ pos: () => state.x, drag: (q) => { state.x = clampIntoConvex(state.pts, q, 0.06); update(); } }];

  const fixed = new Stage(boxes[1], {
    view: VIEW, aspect: 1, maxHeight: 300,
    label: "The dual polygon about the origin with a square grid, shaded by the weight 1 over (1 + x·y) cubed",
    draw(s) {
      const dual = fixedDual(), { x } = state;
      const w = Math.ceil(s.width / STEP), h = Math.ceil(s.height / STEP);
      buffer.width = w; buffer.height = h;
      const bctx = buffer.getContext("2d"), img = bctx.createImageData(w, h);
      for (let py = 0; py < h; py++) {
        for (let px = 0; px < w; px++) {
          const y = s.toWorld([(px + 0.5) * STEP, (py + 0.5) * STEP]);
          if (!pointInConvex(dual, y)) continue;
          const rgb = sequentialRGB(tone(dualMagnification(x, y))), o = 4 * (py * w + px);
          img.data[o] = rgb[0]; img.data[o + 1] = rgb[1]; img.data[o + 2] = rgb[2]; img.data[o + 3] = 255;
        }
      }
      bctx.putImageData(img, 0, 0);
      s.ctx.imageSmoothingEnabled = false;
      s.ctx.drawImage(buffer, 0, 0, w * STEP, h * STEP);
      gridSegments(dual).forEach(([p, q]) => s.line(p, q, { stroke: s.color("surface"), width: 1 }));
      if (cellInside(dual, state.cell)) s.poly(cellCorners(state.cell), { fill: seriesColor(1), stroke: s.color("ink"), width: 1 });
      s.poly(dual, { stroke: s.color("ink"), width: 2 });
      dual.forEach((d, i) => { s.knob(d, seriesColor(i), 5); });
      s.dot([0, 0], { r: 3.5, fill: s.color("ink") });
    },
  });
  fixed.onClick = (q) => {
    const c = [Math.floor(q[0] / CELL), Math.floor(q[1] / CELL)];
    if (cellInside(fixedDual(), c)) { state.cell = c; update(); }
  };

  const moving = new Stage(boxes[2], {
    view: VIEW, aspect: 1, maxHeight: 300,
    label: "The dual polygon about the point x, with the image of the grid: every cell enlarged by its weight",
    draw(s) {
      const dual = fixedDual(), { x } = state, image = dual.map((d) => dualMove(x, d));
      s.poly(image, { fill: sequential(tone(1)) });
      gridSegments(dual).forEach(([p, q]) => s.line(dualMove(x, p), dualMove(x, q), { stroke: s.color("surface"), width: 1 }));
      if (cellInside(dual, state.cell)) s.poly(cellCorners(state.cell).map((p) => dualMove(x, p)), { fill: seriesColor(1), stroke: s.color("ink"), width: 1 });
      s.poly(image, { stroke: s.color("ink"), width: 2 });
      image.forEach((d, i) => { s.knob(d, seriesColor(i), 5); });
      s.dot([0, 0], { r: 3.5, fill: s.color("ink") });
    },
  });

  function update() {
    const { pts, x } = state, dual = fixedDual(), image = dual.map((d) => dualMove(x, d));
    if (!cellInside(dual, state.cell)) state.cell = [0, 0];
    const C = polygonCanonical(pts, x), areaFixed = signedArea(dual), areaMoving = signedArea(image);
    const box = { xmin: Math.min(...dual.map((p) => p[0])), xmax: Math.max(...dual.map((p) => p[0])),
      ymin: Math.min(...dual.map((p) => p[1])), ymax: Math.max(...dual.map((p) => p[1])) };
    const numeric = dualIntegral((y) => pointInConvex(dual, y), () => 1, x, box, 500);
    const corners = cellCorners(state.cell), centre = [(state.cell[0] + 0.5) * CELL, (state.cell[1] + 0.5) * CELL];
    const cellArea = signedArea(corners.map((p) => dualMove(x, p)));
    const mags = dual.map((d) => dualMagnification(x, d)), big = mags.indexOf(Math.max(...mags));
    readout.innerHTML =
      `<p>Canonical function at x: C(x) = <b>${fmt(C)}</b>. Right: the moving dual has area ${fmt(areaMoving)}, and twice that is <b>${fmt(2 * areaMoving)}</b>. ` +
      `Middle: the fixed dual has area ${fmt(areaFixed)} whatever x is; the numerical integral of 2/(1 + x·y)³ over it ≈ <b>${fmt(numeric)}</b>.</p>` +
      `<p>The orange cell has area ${fmt(CELL * CELL, 4)} in the middle and ${fmt(cellArea, 4)} on the right, a factor <b>${fmt(cellArea / (CELL * CELL), 2)}</b>. ` +
      `The weight 1/(1 + x·y)³ at its centre is ${fmt(dualMagnification(x, centre), 2)}.</p>` +
      `<p>The weight is largest (${fmt(mags[big], 1)}) at the dual corner ${sub("d", big)}: its edge line (same colour) is the one that x has come closest to, measured against the distance of that line from 0. ` +
      `When x reaches that edge the weight is infinite there, and on the right the corner has moved off to infinity.</p>`;
    primal.redraw(); fixed.redraw(); moving.redraw();
  }

  const sides = choiceGroup("Sides", [3, 4, 5, 6].map((v) => ({ value: v, label: String(v) })), state.n, (v) => {
    state.n = v; state.pts = defaultPolygon(v); state.x = clampIntoConvex(state.pts, state.x, 0.06); update();
  });
  const titled = (title, box) => el("div", {}, el("div", { class: "plot-title" }, title), box);
  root.append(el("div", { class: "controls" }, sides.node),
    el("div", { class: "fig-triple" },
      titled("Polygon and point x", boxes[0]),
      titled("Fixed dual P*, shaded by the weight", boxes[1]),
      titled("Moving dual, counted uniformly", boxes[2])),
    el("div", { class: "legend" },
      el("span", { class: "key" }, el("i", { class: "ramp" }), "weight 1/(1 + x·y)³, from 1/30 to 30 (logarithmic)"),
      el("span", { class: "key" }, el("i", { style: `background:${seriesColor(1)};height:10px;width:10px` }), "one cell of the grid and its image")),
    el("p", { class: "hint" }, "Drag the point x. Click a cell of the grid in the middle picture to follow it. Dual corners have the colours of their edges."),
    readout);
  update();
}
