/**
 * wpoles.js — Figure 2b (added illustration): the Wachspress weights of
 * Section 3 and their poles.
 *
 * The polygon is shaded by one of three functions of the position:
 *   "weight"  w_i = C_i / (A_{i−1} A_i) of the selected vertex: infinite on the
 *             two edges through p_i (drawn heavy), finite on the others;
 *   "sum"     Σ_k w_k: infinite on the whole boundary;
 *   "ratio"   λ_i = w_i / Σ_k w_k: between 0 and 1, equal to 1 at p_i.
 * Weight and sum are unbounded, so they are shaded on a compressed scale
 * v / (v + m), with m the value at the centroid of the polygon (half-way up
 * the scale there, the top of the scale at a pole).
 * The triangles with the areas A_{i−1}, A_i at the point x and the corner
 * triangle C_i are drawn as well, and the read-out evaluates the formula.
 */

import { Stage, seriesColor } from "../ui/stage.js";
import { sequentialRGB } from "../ui/ramp.js";
import { el, fmt, sub, makeBars, choiceGroup } from "../ui/widgets.js";
import { centroid, mod, triArea, pointInConvex } from "../math/polygon.js";
import { defaultPolygon, attachPolygonHandles } from "./common.js";

const VIEW = { xmin: -1.75, xmax: 1.75, ymin: -1.5, ymax: 1.5 };
const STEP = 3; // one sample per STEP css pixels

/** Area weights C_i / (A_{i−1} A_i) of all vertices at the point x. */
function areaWeights(pts, x) {
  const n = pts.length;
  const A = pts.map((p, i) => triArea(x, p, pts[(i + 1) % n]));
  return pts.map((p, i) => triArea(pts[mod(i - 1, n)], p, pts[(i + 1) % n]) / (A[mod(i - 1, n)] * A[i]));
}

export function initWPoles(root) {
  const state = { pts: defaultPolygon(5), x: [0.2, -0.1], selected: 0, show: "weight" };
  const box = el("div", { class: "fig-main" }), side = el("div", { class: "fig-side" });
  const readout = el("div", { class: "readout", "aria-live": "polite" });
  const updateBars = makeBars(side);
  side.append(readout);
  const buffer = document.createElement("canvas"); // off-screen

  function paint(s) {
    const { pts, selected: i, show } = state;
    const w = Math.ceil(s.width / STEP), h = Math.ceil(s.height / STEP);
    buffer.width = w;
    buffer.height = h;
    const bctx = buffer.getContext("2d"), img = bctx.createImageData(w, h);
    const total = (ws) => ws.reduce((a, b) => a + b, 0);
    const atCentre = areaWeights(pts, centroid(pts));
    const m = show === "weight" ? atCentre[i] : total(atCentre);
    for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
      const q = s.toWorld([(px + 0.5) * STEP, (py + 0.5) * STEP]);
      if (!pointInConvex(pts, q)) continue;
      const ws = areaWeights(pts, q);
      const v = show === "weight" ? ws[i] : total(ws);
      const t = show === "ratio" ? ws[i] / total(ws) : v / (v + m);
      const rgb = sequentialRGB(t), o = 4 * (py * w + px);
      img.data[o] = rgb[0]; img.data[o + 1] = rgb[1]; img.data[o + 2] = rgb[2]; img.data[o + 3] = 255;
    }
    bctx.putImageData(img, 0, 0);
    const c = s.ctx;
    c.save();
    c.beginPath();
    pts.forEach((p, k) => { const t = s.toScreen(p); if (k) c.lineTo(t[0], t[1]); else c.moveTo(t[0], t[1]); });
    c.closePath();
    c.clip();
    c.imageSmoothingEnabled = true;
    c.drawImage(buffer, 0, 0, w * STEP, h * STEP);
    c.restore();
  }

  const stage = new Stage(box, {
    view: VIEW, aspect: 0.86, maxHeight: 440,
    label: "Convex polygon shaded by a Wachspress weight, by the sum of the weights or by their ratio, with a draggable point x",
    draw(s) {
      const { pts, x, selected: i, show } = state, n = pts.length, j = mod(i - 1, n), k = (i + 1) % n;
      paint(s);
      s.poly(pts, { stroke: s.color("ink"), width: 2 });
      // where the shaded function is infinite: the two edges at p_i, or the whole boundary
      if (show === "weight") {
        s.line(pts[j], pts[i], { stroke: seriesColor(i), width: 5 });
        s.line(pts[i], pts[k], { stroke: seriesColor(i), width: 5 });
      } else if (show === "sum") s.poly(pts, { stroke: s.color("ink"), width: 5 });
      // the areas of the formula at the point x
      s.poly([pts[j], pts[i], pts[k]], { stroke: s.color("ink"), width: 1.25, dash: [5, 4] });
      s.poly([x, pts[j], pts[i]], { stroke: s.color("ink"), width: 1.25 });
      s.poly([x, pts[i], pts[k]], { stroke: s.color("ink"), width: 1.25 });
      s.text(centroid([x, pts[j], pts[i]]), sub("A", j), { size: 13 });
      s.text(centroid([x, pts[i], pts[k]]), sub("A", i), { size: 13 });
      const cc = centroid([pts[j], pts[i], pts[k]]);
      s.text([(2 * pts[i][0] + cc[0]) / 3, (2 * pts[i][1] + cc[1]) / 3], sub("C", i), { size: 13 });
      const c = centroid(pts);
      pts.forEach((p, e) => {
        s.knob(p, seriesColor(e), e === i ? 8 : 6);
        const d = [p[0] - c[0], p[1] - c[1]], l = Math.hypot(...d);
        s.text(p, sub("p", e), { dx: (19 * d[0]) / l, dy: (-19 * d[1]) / l, size: 14, weight: e === i ? 700 : 500 });
      });
      s.knob(x, s.color("ink"), 6);
      s.text(x, "x", { dx: 12, dy: -12, size: 14 });
    },
  });

  function update() {
    const { pts, x, selected: i, show } = state, n = pts.length, j = mod(i - 1, n), k = (i + 1) % n;
    const w = areaWeights(pts, x), total = w.reduce((a, b) => a + b, 0);
    const Aj = triArea(x, pts[j], pts[i]), Ai = triArea(x, pts[i], pts[k]), C = triArea(pts[j], pts[i], pts[k]);
    updateBars(w.map((v) => v / total), i);
    const what = show === "weight"
      ? `Shaded: the weight w<sub>${i}</sub>. It is infinite on the two edges through p<sub>${i}</sub> (heavy lines) and finite on the other edges.`
      : show === "sum"
        ? `Shaded: the sum of all weights. It is infinite on the whole boundary.`
        : `Shaded: the coordinate λ<sub>${i}</sub>, the ratio of the two. It stays between 0 and 1; it is 1 at p<sub>${i}</sub> and 0 on the edges that do not contain p<sub>${i}</sub>.`;
    readout.innerHTML = `<p>${what}</p>` +
      `<p>C<sub>${i}</sub> = ${fmt(C)}, &nbsp; A<sub>${j}</sub> = ${fmt(Aj)}, &nbsp; A<sub>${i}</sub> = ${fmt(Ai)}` +
      `<br>w<sub>${i}</sub> = C<sub>${i}</sub> / (A<sub>${j}</sub> A<sub>${i}</sub>) = <b>${fmt(w[i])}</b>` +
      `<br>Σ w<sub>k</sub> = <b>${fmt(total)}</b>` +
      `<br>λ<sub>${i}</sub> = w<sub>${i}</sub> / Σ w<sub>k</sub> = <b>${fmt(w[i] / total)}</b></p>`;
    stage.redraw();
  }

  attachPolygonHandles(stage, state, { bounds: VIEW, onChange: update });
  const shows = choiceGroup("Shade by", [
    { value: "weight", label: "Weight of the vertex" },
    { value: "sum", label: "Sum of the weights" },
    { value: "ratio", label: "Their ratio λ" }], state.show, (v) => { state.show = v; update(); });
  const sides = choiceGroup("Number of vertices", [3, 4, 5, 6, 7].map((v) => ({ value: v, label: String(v) })), 5,
    (v) => { state.pts = defaultPolygon(v); state.x = [0.2, -0.1]; state.selected = Math.min(state.selected, v - 1); update(); });
  root.append(el("div", { class: "controls" }, shows.node, sides.node),
    el("div", { class: "fig-split" }, box, side),
    el("div", { class: "legend" },
      el("span", { class: "key" }, el("i", { class: "ramp" }), "small to large; for the weight and the sum the top of the scale is infinity")),
    el("p", { class: "hint" }, "Drag the vertices or the point x. Click a vertex to select it."));
  update();
}
