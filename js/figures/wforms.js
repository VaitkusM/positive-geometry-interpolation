/**
 * wforms.js — Figure 0d (added background): the Wachspress weight of one
 * vertex, drawn in each of the forms listed in Section 0.
 *
 *   areas      C_i / (A_{i−1} A_i)                    three triangles
 *   angles     (cot γ_{i−1} + cot β_i) / r_i²         two angles at p_i and the distance r_i
 *   distances  det(n_{i−1}, n_i) / (h_{i−1} h_i)      distances to the two edge lines through p_i
 *   dual       twice the area of a triangle of the polar dual polygon about x
 *   adjoint    k_i Π_{j≠i−1,i} l_j / q                the edge lines not through p_i and the adjoint curve
 *
 * The read-out evaluates the chosen form and shows that the coordinate λ_i
 * is the same in all of them.
 */

import { Stage, seriesColor, withAlpha } from "../ui/stage.js";
import { el, fmt, sub, choiceGroup } from "../ui/widgets.js";
import { centroid, mod, triArea, edgeLines, lineDist, lineIntersection, det2 } from "../math/polygon.js";
import { polygonAdjoint } from "../math/canonical.js";
import { wachspress, wachspressCotWeights, polarDual } from "../math/barycentric.js";
import { zeroSet, strokeSegments } from "../ui/contour.js";
import { defaultPolygon, attachPolygonHandles } from "./common.js";

const VIEW = { xmin: -1.75, xmax: 1.75, ymin: -1.5, ymax: 1.5 };
const WIDE = { xmin: -3.5, xmax: 3.5, ymin: -3, ymax: 3 };   // the adjoint view shows the crossing points of the edge lines

const FORMS = [
  { id: "areas", name: "Areas" },
  { id: "angles", name: "Angles" },
  { id: "distances", name: "Distances" },
  { id: "dual", name: "Polar dual" },
  { id: "adjoint", name: "Adjoint" },
];

export function initWForms(root) {
  const state = { pts: defaultPolygon(5), x: [0.2, -0.1], selected: 0, form: "areas" };
  const box = el("div", { class: "fig-main" }), side = el("div", { class: "fig-side" });
  const readout = el("div", { class: "readout", "aria-live": "polite" });
  side.append(readout);

  /** Arc of the angle at `apex` from the direction to a to the direction to b (the short way), with a label. */
  function angleMark(s, apex, a, b, label) {
    const ta = Math.atan2(a[1] - apex[1], a[0] - apex[0]), tb = Math.atan2(b[1] - apex[1], b[0] - apex[0]);
    let d = tb - ta;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    const r = 26 * s.pixel, arc = [];
    for (let k = 0; k <= 16; k++) arc.push([apex[0] + r * Math.cos(ta + (d * k) / 16), apex[1] + r * Math.sin(ta + (d * k) / 16)]);
    s.poly(arc, { stroke: s.color("ink"), width: 1.25, open: true });
    const tm = ta + d / 2, rl = 42 * s.pixel;
    s.text([apex[0] + rl * Math.cos(tm), apex[1] + rl * Math.sin(tm)], label, { size: 12 });
  }

  const stage = new Stage(box, {
    view: VIEW, aspect: 0.86, maxHeight: 440,
    label: "Convex polygon with a point x and the quantities that enter the Wachspress weight of the selected vertex",
    draw(s) {
      const { pts, x, selected: i, form } = state, n = pts.length;
      const j = mod(i - 1, n), k = (i + 1) % n, col = seriesColor(i), lines = edgeLines(pts);
      s.setView(form === "adjoint" ? WIDE : VIEW);
      s.poly(pts, { fill: s.color("fill-soft") });

      if (form === "areas") {
        s.poly([pts[j], pts[i], pts[k]], { stroke: s.color("ink"), width: 1.25, dash: [5, 4] });
        s.poly([x, pts[j], pts[i]], { fill: withAlpha(col, 0.3), stroke: col, width: 1.25 });
        s.poly([x, pts[i], pts[k]], { fill: withAlpha(col, 0.3), stroke: col, width: 1.25 });
        s.text(centroid([x, pts[j], pts[i]]), sub("A", j), { size: 13 });
        s.text(centroid([x, pts[i], pts[k]]), sub("A", i), { size: 13 });
        // the label of C_i sits near p_i, inside the corner triangle
        const c = centroid([pts[j], pts[i], pts[k]]);
        s.text([(2 * pts[i][0] + c[0]) / 3, (2 * pts[i][1] + c[1]) / 3], sub("C", i), { size: 13 });
      } else if (form === "angles") {
        s.line(x, pts[i], { stroke: col, width: 2 });
        s.text([(x[0] + pts[i][0]) / 2, (x[1] + pts[i][1]) / 2], sub("r", i), { size: 13 });
        angleMark(s, pts[i], x, pts[j], sub("γ", j));
        angleMark(s, pts[i], pts[k], x, sub("β", i));
      } else if (form === "distances") {
        for (const e of [j, i]) {
          s.fullLine(lines[e], { stroke: col, width: 1.25 });
          const h = lineDist(lines[e], x), foot = [x[0] - h * lines[e].n[0], x[1] - h * lines[e].n[1]];
          s.line(x, foot, { stroke: s.color("ink"), width: 1.5, dash: [4, 3] });
          s.text([(x[0] + foot[0]) / 2, (x[1] + foot[1]) / 2], sub("h", e), { size: 13 });
          // the unit normal, drawn at the middle of the edge
          const a = pts[e], b = pts[(e + 1) % n], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
          const tip = [m[0] + 0.3 * lines[e].n[0], m[1] + 0.3 * lines[e].n[1]];
          s.line(m, tip, { stroke: s.color("ink"), width: 2 });
          s.dot(tip, { r: 3 });
          s.text(tip, sub("n", e), { dx: 12 * lines[e].n[0] + 6, dy: -12 * lines[e].n[1] - 6, size: 12 });
        }
      } else if (form === "dual") {
        // the polar dual about x, drawn around x and scaled to fit into the picture
        const d = polarDual(pts, x), scale = 0.62 / Math.max(...d.map((q) => Math.hypot(q[0], q[1])));
        const at = (q) => [x[0] + scale * q[0], x[1] + scale * q[1]];
        s.poly(d.map(at), { fill: withAlpha(s.color("surface"), 0.85), stroke: s.color("ink"), width: 1.5 });
        s.poly([x, at(d[j]), at(d[i])], { fill: withAlpha(col, 0.55), stroke: col, width: 1.5 });
        d.forEach((q, e) => s.text(at(q), sub("d", e), { dx: (13 * q[0]) / Math.hypot(q[0], q[1]), dy: (-13 * q[1]) / Math.hypot(q[0], q[1]), size: 11, color: s.color("ink-2") }));
      } else {
        // edge lines: the n − 2 lines that do not pass through p_i in the colour of the vertex
        lines.forEach((l, e) => s.fullLine(l, e === i || e === j ? { stroke: s.color("axis"), width: 1 } : { stroke: col, width: 2 }));
        strokeSegments(s, zeroSet((u, v) => polygonAdjoint(pts, [u, v]), WIDE, 110), s.color("ink"), 1.75);
        for (let a = 0; a < n; a++) for (let b = a + 2; b < n; b++) {
          if (a === 0 && b === n - 1) continue; // adjacent edges
          const q = lineIntersection(lines[a], lines[b]);
          if (q) s.dot(q, { r: 3.5 });
        }
      }

      s.poly(pts, { stroke: s.color("ink"), width: 2 });
      const c = centroid(pts);
      pts.forEach((p, e) => {
        s.knob(p, seriesColor(e), e === i ? 8 : 6);
        const dd = [p[0] - c[0], p[1] - c[1]], l = Math.hypot(...dd);
        s.text(p, sub("p", e), { dx: (19 * dd[0]) / l, dy: (-19 * dd[1]) / l, size: 14, weight: e === i ? 700 : 500 });
      });
      s.knob(x, s.color("ink"), 6);
      s.text(x, "x", { dx: 12, dy: -12, size: 14 });
    },
  });

  function update() {
    const { pts, x, selected: i, form } = state, n = pts.length, j = mod(i - 1, n), k = (i + 1) % n;
    const lines = edgeLines(pts), h = lines.map((l) => lineDist(l, x));
    const A = pts.map((p, e) => triArea(x, p, pts[(e + 1) % n]));
    const area = pts.map((p, e) => triArea(pts[mod(e - 1, n)], p, pts[(e + 1) % n]) / (A[mod(e - 1, n)] * A[e]));
    const dist = pts.map((_, e) => det2(lines[mod(e - 1, n)].n, lines[e].n) / (h[mod(e - 1, n)] * h[e]));
    const cot = wachspressCotWeights(pts, x);
    const lam = wachspress(pts, x);
    const total = (w) => w.reduce((a, b) => a + b, 0);
    const line = (text, w) => `<p>${text} = <b>${fmt(w[i])}</b><br>sum over all vertices: <b>${fmt(total(w))}</b>` +
      `<br>λ<sub>${i}</sub> = ${fmt(w[i])} / ${fmt(total(w))} = <b>${fmt(w[i] / total(w))}</b></p>`;
    let html;
    if (form === "areas") {
      html = `<p>C<sub>${i}</sub> = ${fmt(triArea(pts[j], pts[i], pts[k]))}, &nbsp; A<sub>${j}</sub> = ${fmt(A[j])}, &nbsp; A<sub>${i}</sub> = ${fmt(A[i])}</p>` +
        line(`w<sub>${i}</sub> = C<sub>${i}</sub> / (A<sub>${j}</sub> A<sub>${i}</sub>)`, area);
    } else if (form === "angles") {
      const r = Math.hypot(pts[i][0] - x[0], pts[i][1] - x[1]);
      html = `<p>r<sub>${i}</sub> = ${fmt(r)}; the two angles at p<sub>${i}</sub> add up to the angle of the polygon there</p>` +
        line(`w<sub>${i}</sub> = (cot γ<sub>${j}</sub> + cot β<sub>${i}</sub>) / r<sub>${i}</sub>²`, cot) +
        `<p>Half the area weight: ${fmt(area[i])} / 2 = ${fmt(area[i] / 2)}</p>`;
    } else if (form === "distances") {
      html = `<p>h<sub>${j}</sub> = ${fmt(h[j])}, &nbsp; h<sub>${i}</sub> = ${fmt(h[i])}, &nbsp; ` +
        `det(n<sub>${j}</sub>, n<sub>${i}</sub>) = ${fmt(det2(lines[j].n, lines[i].n))}</p>` +
        line(`w<sub>${i}</sub> = det(n<sub>${j}</sub>, n<sub>${i}</sub>) / (h<sub>${j}</sub> h<sub>${i}</sub>)`, dist) +
        `<p>Half the area weight: ${fmt(area[i])} / 2 = ${fmt(area[i] / 2)}</p>`;
    } else if (form === "dual") {
      const d = polarDual(pts, x), tri = pts.map((_, e) => det2(d[mod(e - 1, n)], d[e]));
      html = `<p>d<sub>k</sub> = n<sub>k</sub> / h<sub>k</sub> are the corners of the polar dual polygon about x ` +
        `(drawn around x, reduced in size). The shaded triangle x d<sub>${j}</sub> d<sub>${i}</sub> belongs to p<sub>${i}</sub>.</p>` +
        line(`w<sub>${i}</sub> = 2 × area of the shaded triangle`, tri) +
        `<p>The sum is twice the area of the dual polygon; the number is that of the distance form.</p>`;
    } else {
      const prodAt = (y) => lines.reduce((p, l, e) => (e === i || e === j ? p : p * lineDist(l, y)), 1);
      const ki = polygonAdjoint(pts, pts[i]) / prodAt(pts[i]);
      const value = ki * prodAt(x) / polygonAdjoint(pts, x);
      html = `<p>Coloured: the ${n - 2} edge lines that do not pass through p<sub>${i}</sub>; the numerator is the product of ` +
        `the distances to them, ${fmt(prodAt(x))}. Black curve: the adjoint curve q = 0 through the crossing points of ` +
        `non-adjacent edge lines (dots); q(x) = ${fmt(polygonAdjoint(pts, x))}. Constant k<sub>${i}</sub> = ${fmt(ki)}.</p>` +
        `<p>λ<sub>${i}</sub> = k<sub>${i}</sub> · ${fmt(prodAt(x))} / ${fmt(polygonAdjoint(pts, x))} = <b>${fmt(value)}</b> ` +
        `(no division by a sum is needed)</p>` +
        (n === 3 ? `<p>For a triangle q is a constant and there is no curve.</p>` : n === 4 ? `<p>For a quadrilateral the adjoint curve is a line.</p>` : ``);
    }
    readout.innerHTML = html + `<p>All forms give λ<sub>${i}</sub> = <b>${fmt(lam[i])}</b>.</p>`;
    stage.redraw();
  }

  attachPolygonHandles(stage, state, { bounds: VIEW, onChange: update });
  const forms = choiceGroup("Form", FORMS.map((f) => ({ value: f.id, label: f.name })), state.form,
    (v) => { state.form = v; update(); });
  const sides = choiceGroup("Number of vertices", [3, 4, 5, 6].map((v) => ({ value: v, label: String(v) })), 5,
    (v) => { state.pts = defaultPolygon(v); state.x = [0.2, -0.1]; state.selected = Math.min(state.selected, v - 1); update(); });
  root.append(el("div", { class: "controls" }, forms.node, sides.node),
    el("div", { class: "fig-split" }, box, side),
    el("p", { class: "hint" }, "Drag the vertices or the point x. Click a vertex to select it."));
  update();
}
