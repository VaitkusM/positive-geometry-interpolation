/**
 * tropical.js — Figure 12p (added remark): the dual volume as a tropical limit.
 *
 * Right panel: the plane of the variable t. The tropical function
 *     T_x(t) = max_i ⟨x − p_i, t⟩
 * is linear on one cone for every vertex (the cones of the normal fan, bounded
 * by the rays through the dual vertices d_k), and { T_x ≤ 1 } is the dual
 * polygon. The picture is shaded more strongly where exp(−T_x) is larger; the
 * integral of exp(−T_x) is the canonical
 * function, and the share of the cone of p_i in it is the Wachspress coordinate λ_i.
 *
 * The slider replaces the maximum by the smooth function
 *     F_ε(t) = ε · log Σ_i exp(⟨x − p_i, t⟩ / ε),
 * the cones blend into each other, and the shares become the coordinates
 * λ^ε of math/tropical.js. They are barycentric coordinates for every ε and
 * run from the Wachspress coordinates (ε → 0) to the maximum entropy
 * coordinates (ε → ∞).
 *
 * Left panel: the polygon, the point x, and spokes whose widths are λ^ε.
 */

import { Stage, seriesColor, withAlpha } from "../ui/stage.js";
import { zeroSet, strokeSegments } from "../ui/contour.js";
import { el, fmt, sub, slider, choiceGroup } from "../ui/widgets.js";
import { centroid, clampIntoConvex } from "../math/polygon.js";
import { polygonCanonical } from "../math/canonical.js";
import { polarDual, wachspress } from "../math/barycentric.js";
import { soft, softCoordinates, maxEntropy } from "../math/tropical.js";
import { defaultPolygon, attachPolygonHandles } from "./common.js";

const VIEW = { xmin: -1.6, xmax: 1.6, ymin: -1.4, ymax: 1.4 };
const STEP = 3;                       // size of one shaded cell, in CSS pixels
const EPS_MIN = 0.02, EPS_MAX = 8;    // range of the slider (logarithmic); its left end is ε = 0

/** Slider position u ∈ [0, 1] → ε. */
const epsOf = (u) => (u <= 0 ? 0 : EPS_MIN * Math.pow(EPS_MAX / EPS_MIN, u));

function rgb(hex) {
  const v = parseInt(hex.replace("#", ""), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

export function initTropical(root) {
  const state = { pts: defaultPolygon(5), x: [0.42, -0.18], eps: 0 };
  const left = el("div"), right = el("div");
  const readout = el("div", { class: "readout", "aria-live": "polite" });
  const buffer = document.createElement("canvas");
  /** The coordinates, the integral and the minimum of F_ε for the present state. */
  function compute() {
    const { pts, x, eps } = state, M = maxEntropy(pts, x), r = softCoordinates(pts, x, eps);
    // the minimum of F_ε is ε·min G, attained at t = ε·s with s from the maximum entropy problem
    return { lambda: r.lambda, Z: r.Z, entropy: M.lambda,
      floor: eps > 0 ? eps * soft(pts, x, M.s, 1).value : 0,
      lowest: eps > 0 ? [eps * M.s[0], eps * M.s[1]] : [0, 0] };
  }
  let current = compute();   // the stages draw as soon as they are created

  const primal = new Stage(left, {
    view: VIEW, aspect: 0.86, maxHeight: 420,
    label: "The polygon, the point x and spokes whose widths are the coordinates",
    draw(s) {
      const { pts, x } = state, c = centroid(pts);
      s.poly(pts, { fill: withAlpha(s.color("ink"), 0.05), stroke: s.color("ink"), width: 2 });
      pts.forEach((p, k) => s.line(x, p, { stroke: seriesColor(k), width: 1.5 + 22 * current.lambda[k] }));
      pts.forEach((p, k) => {
        s.knob(p, seriesColor(k), 6);
        const d = [p[0] - c[0], p[1] - c[1]], l = Math.hypot(...d);
        s.text(p, sub("p", k), { dx: (18 * d[0]) / l, dy: (-18 * d[1]) / l, size: 14 });
      });
      s.knob(x, s.color("ink"), 6);
      s.text(x, "x", { dx: 13, dy: -13, size: 14 });
    },
  });

  const dual = new Stage(right, {
    view: { xmin: -1, xmax: 1, ymin: -1, ymax: 1 }, aspect: 0.86, maxHeight: 420,
    label: "The plane of the variable t, coloured more strongly where exp(−F) is larger, with the cones of the vertices and the dual polygon",
    draw(s) {
      const { pts, x, eps } = state, n = pts.length;
      const d = polarDual(pts, x);
      // the view: a square around the dual polygon and the level curve { F = minimum + 1 }.
      // F is convex, so the level curve is found along rays from the lowest point by bisection.
      const box = { xmin: Infinity, xmax: -Infinity, ymin: Infinity, ymax: -Infinity };
      const include = (q) => {
        box.xmin = Math.min(box.xmin, q[0]); box.xmax = Math.max(box.xmax, q[0]);
        box.ymin = Math.min(box.ymin, q[1]); box.ymax = Math.max(box.ymax, q[1]);
      };
      d.forEach(include);
      if (eps > 0) {
        for (let k = 0; k < 24; k++) {
          const u = [Math.cos((k * Math.PI) / 12), Math.sin((k * Math.PI) / 12)], at = (r) => [current.lowest[0] + r * u[0], current.lowest[1] + r * u[1]];
          let lo = 0, hi = 1;
          while (soft(pts, x, at(hi), eps).value < current.floor + 1) hi *= 2;
          for (let it = 0; it < 30; it++) {
            const mid = (lo + hi) / 2;
            if (soft(pts, x, at(mid), eps).value < current.floor + 1) lo = mid; else hi = mid;
          }
          include(at(hi));
        }
      }
      const R = 0.85 * Math.max(box.xmax - box.xmin, box.ymax - box.ymin);
      const cx = (box.xmin + box.xmax) / 2, cy = (box.ymin + box.ymax) / 2;
      s.setView({ xmin: cx - R, xmax: cx + R, ymin: cy - R, ymax: cy + R });
      const view = s.view;

      // shading: the colours of the vertices, mixed with the weights σ_i, fading like exp(−F/2)
      const w = Math.ceil(s.width / STEP), h = Math.ceil(s.height / STEP);
      buffer.width = w; buffer.height = h;
      const bctx = buffer.getContext("2d"), img = bctx.createImageData(w, h);
      const bg = rgb(s.color("surface")), cols = pts.map((_, k) => rgb(seriesColor(k)));
      for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
        const t = s.toWorld([(px + 0.5) * STEP, (py + 0.5) * STEP]);
        const f = soft(pts, x, t, eps), a = 0.95 * Math.exp((current.floor - f.value) / 2), o = 4 * (py * w + px);
        for (let c = 0; c < 3; c++) {
          let v = 0;
          for (let k = 0; k < n; k++) v += f.sigma[k] * cols[k][c];
          img.data[o + c] = bg[c] + a * (v - bg[c]);
        }
        img.data[o + 3] = 255;
      }
      bctx.putImageData(img, 0, 0);
      s.ctx.imageSmoothingEnabled = true;
      s.ctx.drawImage(buffer, 0, 0, w * STEP, h * STEP);

      // the rays of the fan (the corner locus of the tropical function), and the dual polygon
      d.forEach((q) => {
        const l = Math.hypot(q[0], q[1]);
        const far = 4 * R + Math.hypot(cx, cy);
        s.line([0, 0], [(far * q[0]) / l, (far * q[1]) / l], { stroke: withAlpha(s.color("ink"), 0.45), width: 1 });
      });
      s.poly(d, { stroke: s.color("ink"), width: eps > 0 ? 1 : 2.25 });
      if (eps > 0) {
        const level = zeroSet((u, v) => soft(pts, x, [u, v], eps).value - current.floor - 1, view, 110);
        strokeSegments(s, level, s.color("surface"), 4.5);
        strokeSegments(s, level, s.color("ink"), 2.25);
      }
      s.dot([0, 0], { r: 3.5, fill: s.color("ink") });
      s.text([0, 0], "0", { dx: 10, dy: -10, size: 13 });
    },
  });

  function update() {
    const { pts, x, eps } = state;
    const W = wachspress(pts, x), C = polygonCanonical(pts, x);
    current = compute();
    const r = current, M = { lambda: current.entropy };
    const err = [0, 1].map((c) => r.lambda.reduce((a, l, i) => a + l * (pts[i][c] - x[c]), 0));
    const zero = (v) => (Math.abs(v) < 5e-5 ? "0.0000" : fmt(v, 4));
    readout.innerHTML =
      `<table><thead><tr><th></th><th>Wachspress (ε → 0)</th><th>share of the integral, ε = ${eps > 0 ? fmt(eps, 2) : "0"}</th><th>maximum entropy (ε → ∞)</th></tr></thead><tbody>` +
      W.map((_, i) => `<tr><td>λ<sub>${i}</sub></td><td>${fmt(W[i], 4)}</td><td><b>${fmt(r.lambda[i], 4)}</b></td><td>${fmt(M.lambda[i], 4)}</td></tr>`).join("") +
      `</tbody></table>` +
      `<p>Integral of exp(−F) over the plane: <b>${fmt(r.Z, 4)}</b>; for ε = 0 it is C<sub>P</sub>(x) = <b>${fmt(C, 4)}</b>. ` +
      `Linear precision: Σ λ<sub>i</sub> (p<sub>i</sub> − x) = (${zero(err[0])}, ${zero(err[1])}).</p>`;
    primal.redraw();
    dual.redraw();
  }

  attachPolygonHandles(primal, state, { bounds: VIEW, onChange: update, margin: 0.08 });
  const sides = choiceGroup("Sides", [3, 4, 5, 6].map((n) => ({ value: n, label: String(n) })), 5, (n) => {
    state.pts = defaultPolygon(n);
    state.x = clampIntoConvex(state.pts, [0.42, -0.18], 0.08);
    update();
  });
  const smooth = slider("Smoothing ε", { min: 0, max: 1, step: 0.01, value: 0 },
    (u) => (u <= 0 ? "0 (tropical)" : fmt(epsOf(u), 2)),
    (u) => { state.eps = epsOf(u); update(); });

  root.append(el("div", { class: "controls" }, sides.node, smooth.node),
    el("div", { class: "fig-pair" },
      el("div", {}, el("div", { class: "plot-title" }, "The polygon; spoke widths are the coordinates"), left),
      el("div", {}, el("div", { class: "plot-title" }, "The plane of t: stronger colour where exp(−F) is larger"), right)),
    el("div", { class: "legend" },
      el("span", { class: "key" }, el("i", { style: "background:var(--ink); height:3px" }), "level curve F = minimum + 1 (for ε = 0 the dual polygon)"),
      el("span", { class: "key" }, el("i", { style: "background:var(--ink); height:1px" }), "rays where two vertices tie")),
    el("p", { class: "hint" }, "Move the slider, and drag the point x or the corners of the polygon. Each colour on the right belongs to the vertex of the same colour."),
    readout);
  update();
}
