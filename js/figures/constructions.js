/**
 * constructions.js — Figure 0f (added background): general constructions of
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
 *              With the option "circle" the boundary is projected onto a circle
 *              around x (Floater's derivation): the unit vectors over the arc
 *              between p_k and p_{k+1} add up to m_k = tan(α_k/2) (e_k + e_{k+1}),
 *              all m_k sum to zero, and collecting the terms with e_i gives the
 *              mean value weight of the selected vertex i.
 *   "chords"   Gordon and Wixom: the average over all lines through x of the
 *              linear interpolation along the chord.
 */

import { Stage, seriesColor, withAlpha } from "../ui/stage.js";
import { el, fmt, sub, makeBars, choiceGroup, slider, checkbox } from "../ui/widgets.js";
import { centroid, mod, triArea } from "../math/polygon.js";
import { spokePolygon, threePointWeights, normalise, meanValue, directionAverage, rayExit, combine, circleProjection } from "../math/barycentric.js";
import { defaultPolygon, attachPolygonHandles } from "./common.js";

const VIEW = { xmin: -1.75, xmax: 1.75, ymin: -1.5, ymax: 1.5 };
const RAYS = 60;      // rays drawn in the "rays" view (the numbers use an accurate integral)
const CIRCLE = 0.5;   // radius at which the circle around x is drawn (its size does not enter the coordinates)
const CHORDS = 24;    // chords drawn in the "chords" view

const rgbOf = (hex) => { const v = parseInt(hex.slice(1), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; };

export function initConstructions(root) {
  const state = { pts: defaultPolygon(5), x: [0.2, -0.1], view: "formula", p: 0, selected: 0, circle: true };
  const box = el("div", { class: "fig-main" }), side = el("div", { class: "fig-side" });
  const readout = el("div", { class: "readout", "aria-live": "polite" });
  const updateBars = makeBars(side);
  side.append(readout);

  /** Colour of a boundary point on edge e at parameter s: the colours of its two end points, mixed. */
  function boundaryColour(e, s, alpha = 1) {
    const a = rgbOf(seriesColor(e)), b = rgbOf(seriesColor((e + 1) % state.pts.length));
    return `rgba(${[0, 1, 2].map((k) => Math.round((1 - s) * a[k] + s * b[k])).join(",")},${alpha})`;
  }

  /** Arrow from the world point `from` along the world vector `vec`. */
  function arrow(s, from, vec, color, width) {
    const len = Math.hypot(vec[0], vec[1]);
    if (len < 1e-9) return;
    const to = [from[0] + vec[0], from[1] + vec[1]];
    const d = [vec[0] / len, vec[1] / len], h = Math.min((6 + 2 * width) * s.pixel, 0.6 * len), w = 0.45 * h;
    const base = [to[0] - h * d[0], to[1] - h * d[1]];
    s.line(from, base, { stroke: s.color("surface"), width: width + 2.5 });
    s.line(from, base, { stroke: color, width });
    s.poly([to, [base[0] - w * d[1], base[1] + w * d[0]], [base[0] + w * d[1], base[1] - w * d[0]]],
      { fill: color, stroke: s.color("surface"), width: 1 });
  }

  /** The "rays" view with the boundary projected onto a circle around x. */
  function drawCircle(s) {
    const { pts, x } = state, n = pts.length, i = state.selected, j = mod(i - 1, n);
    const cp = circleProjection(pts, x);
    const on = (u, k = 1) => [x[0] + CIRCLE * k * u[0], x[1] + CIRCLE * k * u[1]];
    // each boundary point is joined to its image on the circle
    for (let k = 0; k < RAYS; k++) {
      const t = ((k + 0.5) * 2 * Math.PI) / RAYS, h = rayExit(pts, x, t), u = [Math.cos(t), Math.sin(t)];
      s.line(on(u), [x[0] + h.rho * u[0], x[1] + h.rho * u[1]], { stroke: boundaryColour(h.edge, h.s, 0.45), width: 1 });
    }
    pts.forEach((q) => s.line(x, q, { stroke: s.color("axis"), width: 1, dash: [4, 4] }));
    // the circle, with the colours of the boundary points that are projected onto it
    const N = 180, step = (2 * Math.PI) / N;
    for (let k = 0; k < N; k++) {
      const h = rayExit(pts, x, (k + 0.5) * step);
      s.line(on([Math.cos(k * step), Math.sin(k * step)]), on([Math.cos((k + 1.15) * step), Math.sin((k + 1.15) * step)]),
        { stroke: boundaryColour(h.edge, h.s), width: 5 });
    }
    // m_k: the sum of the unit vectors over the arc between p_k and p_{k+1}
    cp.arc.forEach((m, k) => {
      if (k !== i && k !== j) arrow(s, x, [CIRCLE * m[0], CIRCLE * m[1]], s.color("ink-2"), 1.5);
    });
    // the two arcs at the selected vertex: m_k = tan(α_k/2) (e_k + e_{k+1}), drawn as a parallelogram
    for (const k of n > 2 ? [j, i] : []) {
      const a = on(cp.e[k], cp.tan[k]), b = on(cp.e[(k + 1) % n], cp.tan[k]), tip = on(cp.arc[k]);
      s.poly([a, tip, b], { stroke: s.color("ink"), width: 1.25, dash: [4, 3], open: true });
    }
    // the two parts of the selected direction e_i, one from each of the two arcs
    const far = Math.max(cp.tan[j], cp.tan[i]);
    s.line(x, on(cp.e[i], far), { stroke: seriesColor(i), width: 4 });
    for (const k of [j, i]) {
      const m = cp.arc[k];
      arrow(s, x, [CIRCLE * m[0], CIRCLE * m[1]], s.color("ink"), 2.5);
      s.text(on(m, 1.16), sub("m", k), { size: 13, halo: true });
    }
    for (const k of [j, i]) s.knob(on(cp.e[i], cp.tan[k]), seriesColor(i), 3.5);
    cp.e.forEach((u, k) => s.knob(on(u), seriesColor(k), k === i ? 5.5 : 4));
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
        // reflected in x, as the dual polygon of Figures 5 and 0e: edge i lies beyond x as seen from p_i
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
      } else if (view === "rays" && state.circle) {
        drawCircle(s);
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
        const chosen = (view === "formula" || (view === "rays" && state.circle)) && e === state.selected;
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
    circleBox.node.style.display = view === "rays" ? "" : "none";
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
    } else if (view === "rays" && state.circle) {
      const n = pts.length, i = state.selected, j = mod(i - 1, n);
      const cp = circleProjection(pts, x), deg = (a) => fmt((a * 180) / Math.PI, 1) + "°";
      lam = normalise(cp.weights);
      const total = cp.arc.reduce((a, m) => [a[0] + m[0], a[1] + m[1]], [0, 0]);
      const mv = meanValue(pts, x), rays = directionAverage(pts, x, "rays", 48);
      const zero = (v) => fmt(Math.abs(v) < 5e-7 ? 0 : v); // rounding errors are shown as 0.000
      html = `<p><b>1.</b> Each boundary point is moved along its ray onto a circle around x. ` +
        `e<sub>k</sub> is the unit vector from x towards p<sub>k</sub>.</p>` +
        `<p><b>2.</b> Each arrow m<sub>k</sub> is the sum of the unit vectors over the arc between p<sub>k</sub> and p<sub>k+1</sub>: ` +
        `m<sub>k</sub> = tan(α<sub>k</sub>/2) (e<sub>k</sub> + e<sub>k+1</sub>).</p>` +
        `<p><b>3.</b> The arcs make up the whole circle, so the arrows sum to zero: ` +
        `Σ m<sub>k</sub> = <b>(${zero(total[0])}, ${zero(total[1])})</b>. ` +
        `In this sum e<sub>${i}</sub>, for the selected vertex, occurs in m<sub>${j}</sub> and in m<sub>${i}</sub> (dashed parallelograms), with the factors` +
        `<br>tan(α<sub>${j}</sub>/2) = ${fmt(cp.tan[j])} &nbsp;(α<sub>${j}</sub> = ${deg(cp.alpha[j])}) and ` +
        `tan(α<sub>${i}</sub>/2) = ${fmt(cp.tan[i])} &nbsp;(α<sub>${i}</sub> = ${deg(cp.alpha[i])}).` +
        `<br>Since e<sub>${i}</sub> = (p<sub>${i}</sub> − x) / r<sub>${i}</sub> with r<sub>${i}</sub> = ${fmt(cp.r[i])}, the weight of p<sub>${i}</sub> is` +
        `<br>w<sub>${i}</sub> = (${fmt(cp.tan[j])} + ${fmt(cp.tan[i])}) / ${fmt(cp.r[i])} = <b>${fmt(cp.weights[i])}</b>, &nbsp; ` +
        `λ<sub>${i}</sub> = <b>${fmt(lam[i])}</b></p>` +
        `<p>Largest difference from the mean value formula: <b>${zero(Math.max(...lam.map((v, k) => Math.abs(v - mv[k]))))}</b>; ` +
        `from the average over the rays: <b>${zero(Math.max(...lam.map((v, k) => Math.abs(v - rays[k]))))}</b></p>`;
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
    updateBars(lam, view === "formula" || (view === "rays" && state.circle) ? state.selected : -1);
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
  const circleBox = checkbox("Project the boundary onto a circle around x", state.circle,
    (v) => { state.circle = v; update(); });
  const sides = choiceGroup("Number of vertices", [3, 4, 5, 6, 7].map((v) => ({ value: v, label: String(v) })), 5,
    (v) => { state.pts = defaultPolygon(v); state.x = [0.2, -0.1]; state.selected = Math.min(state.selected, v - 1); update(); });
  root.append(el("div", { class: "controls" }, views.node, sides.node, pSlider.node, circleBox.node),
    el("div", { class: "fig-split" }, box, side),
    el("p", { class: "hint" }, "Drag the vertices or the point x. In the first view and in the view with the circle, click a vertex to select it."));
  update();
}
