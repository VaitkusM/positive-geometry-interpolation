/**
 * laplacesegment.js — Figure 12b (added illustration): the Laplace transform
 * for a segment, where the cone is a wedge in the plane and everything can be
 * drawn.
 *
 * The distances of a segment [a, b] are h₀ = x − a = ⟨a₀, (1, x)⟩ and
 * h₁ = b − x = ⟨a₁, (1, x)⟩ with a₀ = (−a, 1), a₁ = (b, −1). The two vectors
 * span a cone K in the plane, and
 *
 *     C(x) = ∫_K exp(−⟨(1, x), v⟩) dv = (b − a) / ((x − a)(b − x)).
 *
 * Left:  the cone, shaded by the exponential, and the line ⟨(1, x), v⟩ = 1 that
 *        cuts a triangle off it. The slice v₀ = 1 is the dual segment.
 * Right: the same integral added up in two ways.
 *   "levels"  along the lines ⟨(1, x), v⟩ = s: the area below the level s is
 *             s² times the area of the triangle, and ∫ e^{−s} d(s²) = 2, so
 *             the integral is twice the area of the triangle.
 *   "rays"    along the rays from the apex: the ray through (1, y) gives
 *             1 / (1 + x y)², a weight on the dual segment that does not move.
 */

import { Stage, seriesColor, withAlpha } from "../ui/stage.js";
import { sequentialRGB } from "../ui/ramp.js";
import { el, fmt, choiceGroup, slider } from "../ui/widgets.js";
import { segmentCanonical } from "../math/canonical.js";
import { segmentRays, segmentDual, segmentCut, segmentLevelArea, segmentDualIntegral, coneLaplace2 } from "../math/laplace.js";

const A = -1, B = 2;
const [R0, R1] = segmentRays(A, B), [Y0, Y1] = segmentDual(A, B);
const PLANE = { xmin: -0.3, xmax: 3.3, ymin: -1.75, ymax: 2.15 };
const STEP = 2, BAND = 0.5, REACH = 12;
const det = (u, v) => u[0] * v[1] - u[1] * v[0];
const inCone = (v) => det(R1, v) >= 0 && det(v, R0) >= 0;

export function initLaplaceSegment(root) {
  const state = { x: 0.5, mode: root.closest("figure")?.dataset.view || "levels" };
  const left = el("div"), right = el("div");
  const titleLeft = el("div", { class: "plot-title" }), titleRight = el("div", { class: "plot-title" });
  const readout = el("div", { class: "readout", "aria-live": "polite" });
  const buffer = document.createElement("canvas");

  const plane = new Stage(left, {
    view: PLANE, aspect: 0.98, maxHeight: 430,
    label: "The cone spanned by the two vectors of the segment, shaded by the exponential, with the line that cuts a triangle off it",
    draw(s) {
      const u = [1, state.x], ink = s.color("ink"), hot = seriesColor(1);
      // the exponential on the cone, in bands between the level lines
      const w = Math.ceil(s.width / STEP), h = Math.ceil(s.height / STEP);
      buffer.width = w; buffer.height = h;
      const bctx = buffer.getContext("2d"), img = bctx.createImageData(w, h);
      for (let py = 0; py < h; py++) {
        for (let px = 0; px < w; px++) {
          const v = s.toWorld([(px + 0.5) * STEP, (py + 0.5) * STEP]);
          if (!inCone(v)) continue;
          const level = u[0] * v[0] + u[1] * v[1];
          const rgb = sequentialRGB(0.05 + 0.95 * Math.exp(-(Math.floor(level / BAND) + 0.5) * BAND));
          const o = 4 * (py * w + px);
          img.data[o] = rgb[0]; img.data[o + 1] = rgb[1]; img.data[o + 2] = rgb[2]; img.data[o + 3] = 255;
        }
      }
      bctx.putImageData(img, 0, 0);
      s.ctx.imageSmoothingEnabled = false;
      s.ctx.drawImage(buffer, 0, 0, w * STEP, h * STEP);

      const [c0, c1] = segmentCut(A, B, state.x);
      if (state.mode === "levels") {
        for (const level of [2, 3, 4, 5]) {
          const [p, q] = segmentCut(A, B, state.x, level);
          s.line(p, q, { stroke: s.color("ink-2"), width: 1 });
          const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
          if (m[0] < PLANE.xmax - 0.3) s.text(m, `s = ${level}`, { size: 11, color: s.color("ink-2") });
        }
      } else {
        for (let k = 1; k < 8; k++) {
          const y = Y0 + ((Y1 - Y0) * k) / 8;
          s.line([0, 0], [REACH, REACH * y], { stroke: s.color("ink-2"), width: 1 });
        }
      }
      // the slice v₀ = 1 and the dual segment on it
      s.line([1, PLANE.ymin], [1, PLANE.ymax], { stroke: s.color("ink-2"), width: 1, dash: [4, 4] });
      s.line([1, Y0], [1, Y1], { stroke: ink, width: 4 });
      // the two rays
      s.line([0, 0], [REACH * R0[0], REACH * R0[1]], { stroke: ink, width: 2 });
      s.line([0, 0], [REACH * R1[0], REACH * R1[1]], { stroke: ink, width: 2 });
      // the cutting line and the triangle
      const d = [c1[0] - c0[0], c1[1] - c0[1]];
      s.line([c0[0] - REACH * d[0], c0[1] - REACH * d[1]], [c1[0] + REACH * d[0], c1[1] + REACH * d[1]],
        { stroke: hot, width: 1.25, dash: [6, 5] });
      s.poly([[0, 0], c0, c1], { stroke: hot, width: 3 });
      s.dot(c0, { r: 4.5, fill: hot }); s.dot(c1, { r: 4.5, fill: hot });
      s.dot([0, 0], { r: 4, fill: ink });
      s.text([0, 0], "0", { dx: -10, dy: 12, size: 12 });
      s.text([1.7 * R0[0], 1.7 * R0[1]], "a₀", { dx: -14, dy: -10, size: 14, weight: 600 });
      s.text([1.2 * R1[0], 1.2 * R1[1]], "a₁", { dx: -6, dy: 18, size: 14, weight: 600 });
      s.text([1, PLANE.ymax], "v₀ = 1", { dx: 26, dy: 12, size: 12, color: s.color("ink-2") });
      s.text([1, Y1], "−1/a", { dx: 22, dy: 2, size: 12 });
      s.text([1, Y0], "−1/b", { dx: 22, dy: -2, size: 12 });
      if (c0[1] < PLANE.ymax - 0.25) s.text(c0, "a₀/h₀", { dx: -24, dy: -10, size: 12 });
      if (c1[0] < PLANE.xmax - 0.4) s.text(c1, "a₁/h₁", { dx: -22, dy: 16, size: 12 });
    },
  });

  const plot = new Stage(right, {
    view: { xmin: 0, xmax: 8, ymin: 0, ymax: 1.3 }, equal: false, aspect: 0.86, maxHeight: 380,
    pad: { l: 34, r: 14, t: 14, b: 42 },
    label: "The integrand of the same integral, added up by levels or along rays; the area under the curve is the canonical function",
    draw(s) {
      const x = state.x, accent = s.color("accent"), hot = seriesColor(1), v = s.view;
      const N = 300, pts = [];
      if (state.mode === "levels") {
        const area = segmentLevelArea(A, B, x);
        s.axes({ xticks: [0, 2, 4, 6, 8].map((t) => [t, String(t)]), yticks: [[0, "0"], [0.5, "0.5"], [1, "1"]], xlabel: "level s" });
        for (let k = 0; k <= N; k++) { const t = (8 * k) / N; pts.push([t, 2 * area * t * Math.exp(-t)]); }
        s.clipped(() => {
          s.poly([[0, 0], ...pts, [8, 0]], { fill: withAlpha(accent, 0.25) });
          s.poly(pts, { stroke: accent, width: 2.5, open: true });
          s.line([1, v.ymin], [1, v.ymax], { stroke: hot, width: 1.5, dash: [6, 5] });
        });
        s.text([1, v.ymax], "the cut, s = 1", { dx: 46, dy: 8, size: 12 });
      } else {
        s.axes({ xticks: [[Y0, "−1/b"], [0, "0"], [Y1, "−1/a"]], yticks: [0, 2, 4, 6].map((t) => [t, String(t)]), xlabel: "point y of the dual segment" });
        for (let k = 0; k <= N; k++) { const y = Y0 + ((Y1 - Y0) * k) / N; pts.push([y, 1 / (1 + x * y) ** 2]); }
        s.clipped(() => {
          s.poly([[Y0, 0], ...pts, [Y1, 0]], { fill: withAlpha(accent, 0.25) });
          s.poly(pts, { stroke: accent, width: 2.5, open: true });
          s.line([v.xmin, 1], [v.xmax, 1], { stroke: s.color("ink-2"), width: 1, dash: [4, 4] });
          s.line([Y0, 0], [Y1, 0], { stroke: s.color("ink"), width: 4 });
        });
      }
    },
  });

  function update() {
    const x = state.x, h0 = x - A, h1 = B - x, C = segmentCanonical(A, B, x), area = segmentLevelArea(A, B, x);
    const levels = state.mode === "levels";
    plot.setView(levels ? { xmin: 0, xmax: 8, ymin: 0, ymax: 1.3 } : { xmin: Y0 - 0.2, xmax: Y1 + 0.2, ymin: 0, ymax: 6 });
    titleLeft.textContent = levels ? "The cone, shaded by exp(−s); level lines of s = ⟨(1, x), v⟩" : "The cone, shaded by exp(−s); rays through the dual segment";
    titleRight.textContent = levels ? "By levels: exp(−s) × 2s × area of the triangle" : "Along rays: the weight 1/(1 + x y)² on the dual segment";
    readout.innerHTML =
      `<p>Segment [a, b] = [${fmt(A, 0)}, ${fmt(B, 0)}], point x = ${fmt(x, 2)}: distances h<sub>0</sub> = x − a = ${fmt(h0, 2)} and ` +
      `h<sub>1</sub> = b − x = ${fmt(h1, 2)}. Canonical function (b − a)/(h<sub>0</sub>h<sub>1</sub>) = <b>${fmt(C)}</b>. ` +
      `Numerical integral of e<sup>−s</sup> over the cone ≈ <b>${fmt(coneLaplace2(R0, R1, [1, x]))}</b>.</p>` +
      (levels
        ? `<p>The orange line s = 1 meets the rays at a<sub>0</sub>/h<sub>0</sub> and a<sub>1</sub>/h<sub>1</sub> and cuts off a triangle of area ${fmt(area)}. ` +
          `The part of the cone below the level s is this triangle enlarged by the factor s, so its area is s² times as large. ` +
          `Adding up e<sup>−s</sup> over the levels gives 2 × area = <b>${fmt(2 * area)}</b> (the area under the curve on the right).</p>`
        : `<p>Every ray from the apex passes through one point (1, y) of the dual segment [−1/b, −1/a] = [${fmt(Y0, 2)}, ${fmt(Y1, 2)}]. ` +
          `Adding up e<sup>−s</sup> along the ray gives 1/(1 + x y)². The dual segment does not move with x; only this weight changes. ` +
          `Its integral over the dual segment ≈ <b>${fmt(segmentDualIntegral(A, B, x))}</b> (the area under the curve on the right; the dashed line is the weight for x = 0).</p>`) +
      `<p>${h0 < 0.4 ? `x is close to a: the cutting line is almost parallel to the ray a<sub>0</sub>, and the triangle is long. At x = a it is infinite: the pole.`
        : h1 < 0.4 ? `x is close to b: the cutting line is almost parallel to the ray a<sub>1</sub>, and the triangle is long. At x = b it is infinite: the pole.`
          : `Move x towards a or b: the cutting line turns about the point (1, 0) until it is parallel to one of the rays.`}</p>`;
    plane.redraw();
    plot.redraw();
  }

  const xs = slider("Point x", { min: A + 0.15, max: B - 0.15, step: 0.01, value: state.x }, (v) => `x = ${fmt(v, 2)}`, (v) => { state.x = v; update(); });
  const mode = choiceGroup("Add up", [{ value: "levels", label: "By levels" }, { value: "rays", label: "Along rays" }], state.mode,
    (v) => { state.mode = v; update(); });
  root.append(el("div", { class: "controls" }, mode.node, xs.node),
    el("div", { class: "fig-split" }, el("div", {}, titleLeft, left), el("div", {}, titleRight, right)),
    el("div", { class: "legend" },
      el("span", { class: "key" }, el("i", { class: "ramp" }), "exp(−s) from 0 to 1"),
      el("span", { class: "key" }, el("i", { style: `background:${seriesColor(1)}` }), "the cut s = 1 and the triangle it cuts off"),
      el("span", { class: "key" }, el("i", { style: "background:var(--ink);height:4px" }), "dual segment, the slice v₀ = 1")),
    readout);
  update();
}
