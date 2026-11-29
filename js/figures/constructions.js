/**
 * constructions.js — Figure 0e (added background): general constructions of
 * barycentric coordinates in a convex polygon.
 *
 *   "formula"  the three-point formula for the selected vertex i,
 *                  w_i = (c_{i+1} A_{i−1} − c_i B_i + c_{i−1} A_i) / (A_{i−1} A_i),   c_i = r_i^p:
 *              the triangles A_{i−1}, A_i over the two edges at p_i, the triangle
 *              B_i = x p_{i−1} p_{i+1} over the diagonal, and the three spokes with their numbers c.
 *   "polygon"  a closed polygon around x whose edge i is perpendicular to the
 *              spoke x p_i, at the distance r_i^{p−1}. Its edge lengths L_i give
 *              w_i = L_i / r_i. This is the three-point formula with c_i = r_i^p:
 *              p = 0 Wachspress (the polar dual), p = 1 mean value (the polygon
 *              touches the unit circle), p = 2 discrete harmonic.
 *   "rays"     the average over all directions around x of the boundary data,
 *              with weight 1 / (distance to the boundary): mean value coordinates.
 *   "chords"   Gordon and Wixom: the average over all lines through x of the
 *              linear interpolation along the chord.
 */

import { Stage, seriesColor, withAlpha } from "../ui/stage.js";
import { el, fmt, sub, makeBars, choiceGroup, slider } from "../ui/widgets.js";
import { centroid, mod, triArea } from "../math/polygon.js";
import { spokePolygon, threePointWeights, normalise, meanValue, directionAverage, rayExit, combine } from "../math/barycentric.js";
import { defaultPolygon, attachPolygonHandles } from "./common.js";

const VIEW = { xmin: -1.75, xmax: 1.75, ymin: -1.5, ymax: 1.5 };
const RAYS = 60;      // rays drawn in the "rays" view (the numbers use an accurate integral)
const CHORDS = 24;    // chords drawn in the "chords" view

const rgbOf = (hex) => { const v = parseInt(hex.slice(1), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; };

export function initConstructions(root) {
  const state = { pts: defaultPolygon(5), x: [0.2, -0.1], view: "formula", p: 0, selected: 0 };
  const box = el("div", { class: "fig-main" }), side = el("div", { class: "fig-side" });
  const readout = el("div", { class: "readout", "aria-live": "polite" });
  const updateBars = makeBars(side);
  side.append(readout);

  /** Colour of a boundary point on edge e at parameter s: the colours of its two end points, mixed. */
  function boundaryColour(e, s) {
    const a = rgbOf(seriesColor(e)), b = rgbOf(seriesColor((e + 1) % state.pts.length));
    return `rgb(${[0, 1, 2].map((k) => Math.round((1 - s) * a[k] + s * b[k])).join(",")})`;
  }

  const stage = new Stage(box, {
    view: VIEW, aspect: 0.86, maxHeight: 440,
    label: "Convex polygon with a point x and the construction that defines its barycentric coordinates",
    draw(s) {
      const { pts, x, view, p } = state, n = pts.length;
      s.poly(pts, { fill: s.color("fill-soft") });
      if (view === "formula") {
        const i = state.selected, j = mod(i - 1, n), k = (i + 1) % n, col = seriesColor(i);
        // B_i: the triangle over the diagonal from p_{i−1} to p_{i+1}
        s.poly([x, pts[j], pts[k]], { fill: withAlpha(s.color("ink-2"), 0.16), stroke: s.color("ink"), width: 1.25, dash: [5, 4] });
        // A_{i−1} and A_i: the triangles over the two edges at p_i
        s.poly([x, pts[j], pts[i]], { fill: withAlpha(col, 0.28) });
        s.poly([x, pts[i], pts[k]], { fill: withAlpha(col, 0.28) });
        for (const e of [j, i, k]) s.line(x, pts[e], { stroke: seriesColor(e), width: 2.5 });
        // labels: the areas near the outer edges, B_i between x and the diagonal, c on the spokes
        const mid = (a, b, t) => [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
        s.text(mid(x, mid(pts[j], pts[i], 0.5), 0.72), sub("A", j), { size: 13 });
        s.text(mid(x, mid(pts[i], pts[k], 0.5), 0.72), sub("A", i), { size: 13 });
        s.text(mid(x, mid(pts[j], pts[k], 0.5), 0.6), sub("B", i), { size: 13 });
        for (const e of [j, i, k]) s.text(mid(x, pts[e], e === i ? 0.82 : 0.55), sub("c", e), { size: 12, color: s.color("ink-2") });
      } else if (view === "polygon") {
        const r = pts.map((q) => Math.hypot(q[0] - x[0], q[1] - x[1]));
        const sp = spokePolygon(pts, x, r.map((v) => v ** (p - 1)));
        // drawn around x, reduced so that it fits into the picture
        const scale = 0.6 / Math.max(...sp.v.map((q) => Math.hypot(q[0], q[1])));
        // reflected in x, as the dual polygon of Figures 5 and 0d: edge i lies beyond x as seen from p_i
        const at = (q) => [x[0] - scale * q[0], x[1] - scale * q[1]];
        pts.forEach((q) => s.line(x, q, { stroke: s.color("axis"), width: 1, dash: [4, 4] }));
        if (Math.abs(p - 1) < 1e-9) { // the unit circle around x, which the polygon touches
          const circle = [];
          for (let k = 0; k < 72; k++) circle.push([x[0] + scale * Math.cos((k * Math.PI) / 36), x[1] + scale * Math.sin((k * Math.PI) / 36)]);
          s.poly(circle, { stroke: s.color("ink-2"), width: 1 });
        }
        s.poly(sp.v.map(at), { fill: withAlpha(s.color("surface"), 0.8) });
        for (let i = 0; i < n; i++) {
          s.line(at(sp.v[mod(i - 1, n)]), at(sp.v[i]),
            { stroke: seriesColor(i), width: 3.5, dash: sp.lengths[i] < 0 ? [6, 5] : null });
        }
      } else if (view === "rays") {
        const hits = [];
        for (let k = 0; k < RAYS; k++) hits.push(rayExit(pts, x, ((k + 0.5) * 2 * Math.PI) / RAYS));
        const nearest = Math.min(...hits.map((h) => h.rho));
        hits.forEach((h, k) => {
          const t = ((k + 0.5) * 2 * Math.PI) / RAYS, q = [x[0] + h.rho * Math.cos(t), x[1] + h.rho * Math.sin(t)];
          // a ray to a nearer boundary point counts more: it is drawn thicker
          s.line(x, q, { stroke: boundaryColour(h.edge, h.s), width: 0.6 + 2.4 * (nearest / h.rho) });
        });
      } else {
        for (let k = 0; k < CHORDS; k++) {
          const t = ((k + 0.5) * Math.PI) / CHORDS;
          const f = rayExit(pts, x, t), b = rayExit(pts, x, t + Math.PI);
          const q = [x[0] + f.rho * Math.cos(t), x[1] + f.rho * Math.sin(t)];
          const q2 = [x[0] - b.rho * Math.cos(t), x[1] - b.rho * Math.sin(t)];
          // each half of the chord wears the colour of the boundary point at the OTHER end,
          // as on a segment (Figure 0a): the nearer end point has the larger weight
          s.line(x, q, { stroke: boundaryColour(b.edge, b.s), width: 2 });
          s.line(x, q2, { stroke: boundaryColour(f.edge, f.s), width: 2 });
        }
      }
      s.poly(pts, { stroke: s.color("ink"), width: 2 });
      const c = centroid(pts);
      pts.forEach((q, e) => {
        const chosen = view === "formula" && e === state.selected;
        s.knob(q, seriesColor(e), chosen ? 8 : 6);
        const d = [q[0] - c[0], q[1] - c[1]], l = Math.hypot(...d);
        s.text(q, sub("p", e), { dx: (19 * d[0]) / l, dy: (-19 * d[1]) / l, size: 14, weight: chosen ? 700 : 500 });
      });
      s.knob(x, s.color("ink"), 6);
      s.text(x, "x", { dx: 12, dy: -12, size: 14 });
    },
  });

  const pSlider = slider("Exponent p", { min: 0, max: 2, step: 0.05, value: state.p }, (v) => fmt(v, 2),
    (v) => { state.p = v; update(); });

  function update() {
    const { pts, x, view, p } = state;
    pSlider.node.style.display = view === "polygon" || view === "formula" ? "" : "none";
    const names = ["Wachspress", "mean value", "discrete harmonic"];
    let lam, html;
    if (view === "formula") {
      const n = pts.length, i = state.selected, j = mod(i - 1, n), k = (i + 1) % n;
      const c = pts.map((q) => Math.hypot(q[0] - x[0], q[1] - x[1]) ** p);
      const Aj = triArea(x, pts[j], pts[i]), Ai = triArea(x, pts[i], pts[k]), Bi = triArea(x, pts[j], pts[k]);
      const w = threePointWeights(pts, x, p), total = w.reduce((a, b) => a + b, 0);
      lam = normalise(w);
      const named = [0, 1, 2].find((v) => Math.abs(p - v) < 1e-9);
      html = `<p>Selected vertex p<sub>${i}</sub>, exponent p = ${fmt(p, 2)}` +
        (named === undefined ? `` : ` (${names[named]} coordinates)`) + `.</p>` +
        `<p>c<sub>k</sub> = r<sub>k</sub><sup>p</sup>: &nbsp; c<sub>${j}</sub> = ${fmt(c[j])}, &nbsp; c<sub>${i}</sub> = ${fmt(c[i])}, &nbsp; c<sub>${k}</sub> = ${fmt(c[k])}` +
        `<br>A<sub>${j}</sub> = ${fmt(Aj)}, &nbsp; A<sub>${i}</sub> = ${fmt(Ai)}, &nbsp; B<sub>${i}</sub> = ${fmt(Bi)}` +
        (Bi < 0 ? ` (negative: x lies beyond the diagonal, on the side of p<sub>${i}</sub>)` : ``) + `</p>` +
        `<p>w<sub>${i}</sub> = (c<sub>${k}</sub> A<sub>${j}</sub> − c<sub>${i}</sub> B<sub>${i}</sub> + c<sub>${j}</sub> A<sub>${i}</sub>) / (A<sub>${j}</sub> A<sub>${i}</sub>)` +
        `<br>= (${fmt(c[k] * Aj)} − ${fmt(c[i] * Bi)} + ${fmt(c[j] * Ai)}) / ${fmt(Aj * Ai)} = <b>${fmt(w[i])}</b>` +
        `<br>sum over all vertices: <b>${fmt(total)}</b>, &nbsp; λ<sub>${i}</sub> = <b>${fmt(w[i] / total)}</b></p>` +
        (Math.min(...w) < 0 ? `<p>A weight is negative here, so its coordinate is negative.</p>` : ``);
    } else if (view === "polygon") {
      const r = pts.map((q) => Math.hypot(q[0] - x[0], q[1] - x[1]));
      const sp = spokePolygon(pts, x, r.map((v) => v ** (p - 1)));
      lam = normalise(sp.weights);
      const family = normalise(threePointWeights(pts, x, p));
      const diff = Math.max(...lam.map((v, i) => Math.abs(v - family[i])));
      const name = Math.abs(p) < 1e-9 ? "Wachspress coordinates: the polygon is the polar dual of the polygon about x"
        : Math.abs(p - 1) < 1e-9 ? "mean value coordinates: the polygon touches the unit circle around x"
        : Math.abs(p - 2) < 1e-9 ? "discrete harmonic coordinates: the edges are the perpendicular bisectors of the spokes, up to scale"
        : "a member of the family between the named cases";
      html = `<p>Edge i of the inner polygon is perpendicular to the spoke from x to p<sub>i</sub>, at the distance ` +
        `r<sub>i</sub><sup>p−1</sup> from x, on the far side of x as in Figure 5 (the polygon is drawn reduced in size). Weight: w<sub>i</sub> = L<sub>i</sub> / r<sub>i</sub>.</p>` +
        `<p>p = ${fmt(p, 2)}: ${name}.</p>` +
        `<p>Largest difference from the three-point formula with c<sub>i</sub> = r<sub>i</sub><sup>p</sup>: <b>${fmt(diff)}</b></p>` +
        (Math.min(...sp.lengths) < 0 ? `<p>A dashed edge has negative length: its coordinate is negative.</p>` : ``);
    } else if (view === "rays") {
      lam = directionAverage(pts, x, "rays", 48);
      const mv = meanValue(pts, x);
      html = `<p>Each ray carries the data of the boundary point it reaches (colour) with the weight 1 / distance ` +
        `(thickness). The coordinates are the average over all directions.</p>` +
        `<p>Largest difference from the mean value formula: <b>${fmt(Math.max(...lam.map((v, i) => Math.abs(v - mv[i]))))}</b></p>`;
    } else {
      lam = directionAverage(pts, x, "chords", 48);
      const mv = meanValue(pts, x);
      html = `<p>On each chord through x the data of its two end points are interpolated linearly, as on a segment. ` +
        `The coordinates are the average over all chords (Gordon and Wixom).</p>` +
        `<p>These are not the mean value coordinates: the largest difference is <b>${fmt(Math.max(...lam.map((v, i) => Math.abs(v - mv[i]))))}</b>.</p>`;
    }
    const back = combine(lam, pts);
    updateBars(lam, view === "formula" ? state.selected : -1);
    readout.innerHTML = html +
      `<p>Σ λ<sub>k</sub> = <b>${fmt(lam.reduce((a, b) => a + b, 0))}</b>, &nbsp; Σ λ<sub>k</sub> p<sub>k</sub> = ` +
      `<b>(${fmt(back[0])}, ${fmt(back[1])})</b> &nbsp;vs.&nbsp; x = (${fmt(x[0])}, ${fmt(x[1])})</p>`;
    stage.redraw();
  }

  attachPolygonHandles(stage, state, { bounds: VIEW, onChange: update, margin: 0.06 });
  const views = choiceGroup("Construction", [
    { value: "formula", label: "Three-point formula" },
    { value: "polygon", label: "Polygon around x" },
    { value: "rays", label: "Rays" },
    { value: "chords", label: "Chords" }], state.view, (v) => { state.view = v; update(); });
  const sides = choiceGroup("Number of vertices", [3, 4, 5, 6, 7].map((v) => ({ value: v, label: String(v) })), 5,
    (v) => { state.pts = defaultPolygon(v); state.x = [0.2, -0.1]; state.selected = Math.min(state.selected, v - 1); update(); });
  root.append(el("div", { class: "controls" }, views.node, sides.node, pSlider.node),
    el("div", { class: "fig-split" }, box, side),
    el("p", { class: "hint" }, "Drag the vertices or the point x. In the first view, click a vertex to select it."));
  update();
}
