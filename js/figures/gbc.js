/**
 * gbc.js — Figure 0 (added background): four generalised barycentric
 * coordinates of the same polygon, side by side.
 *
 *   Wachspress         w_i = C_i / (A_{i−1} A_i)                        rational
 *   mean value         w_i = (tan(α_{i−1}/2) + tan(α_i/2)) / r_i        angles and distances
 *   discrete harmonic  w_i = cot β_{i−1} + cot γ_i                      rational, can be negative
 *   harmonic           Δλ_i = 0 with piecewise linear boundary values   no formula; solved on a grid
 *
 * The stage shades the polygon by the coordinate λ of the selected vertex for
 * the chosen kind; negative values are drawn in orange. The table lists all
 * four kinds at the point x. A non-convex polygon can be chosen to see which
 * of the four survive there. On request the stage also marks the distance and
 * the angles that the formulas of Section 0 use for the selected vertex i:
 * r_i, the angles α_{i−1}, α_i at x, and β_{i−1}, γ_i opposite the spoke x p_i.
 */

import { Stage, seriesColor, cssColor } from "../ui/stage.js";
import { sequentialRGB } from "../ui/ramp.js";
import { el, fmt, sub, choiceGroup, checkbox } from "../ui/widgets.js";
import { centroid, mod } from "../math/polygon.js";
import { wachspressClassic, meanValue, discreteHarmonicWeights, normalise, combine } from "../math/barycentric.js";
import { solveHarmonic, pointInPolygon, distanceToBoundary } from "../math/harmonic.js";
import { defaultPolygon, attachPolygonHandles } from "./common.js";

const VIEW = { xmin: -1.75, xmax: 1.75, ymin: -1.5, ymax: 1.5 };
const HEAT_STEP = 3;   // heat map resolution: one sample per HEAT_STEP css pixels
const CELLS = 48;      // grid steps across the polygon for the harmonic coordinates
const MARGIN = 0.05;   // x stays this far from the boundary of the non-convex polygon

/** The fixed non-convex example: a hexagon with one reflex corner (p3). */
export const NONCONVEX = [[-1.3, -1.05], [1.3, -1.05], [1.3, -0.2], [-0.4, -0.2], [-0.3, 1.1], [-1.3, 1.1]];

const KINDS = [
  { id: "wachspress", name: "Wachspress", at: (pts, x) => wachspressClassic(pts, x) },
  { id: "meanvalue", name: "Mean value", at: (pts, x) => meanValue(pts, x) },
  { id: "discrete", name: "Discrete harmonic", at: (pts, x) => normalise(discreteHarmonicWeights(pts, x)) },
  { id: "harmonic", name: "Harmonic", at: null }, // from the grid solution
];

const rgbOf = (hex) => { const v = parseInt(hex.slice(1), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; };

export function initGbc(root) {
  const state = { shape: "convex", pts: defaultPolygon(5), x: [0.2, -0.1], selected: 0, kind: "wachspress", notation: true };
  let grid = null;       // harmonic coordinates on a grid through x
  let lam = {};          // kind id → coordinates of x

  const stageBox = el("div", { class: "fig-main" });
  const side = el("div", { class: "fig-side wide" });
  const readout = el("div", { class: "readout", "aria-live": "polite" });
  const heatCanvas = document.createElement("canvas"); // off-screen buffer

  /** Boundary value of the hat of vertex v at the boundary point nearest to q. */
  function hatNear(q, v) {
    const { pts } = state, n = pts.length;
    let best = Infinity, value = 0;
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n], e = [b[0] - a[0], b[1] - a[1]];
      const t = Math.max(0, Math.min(1, ((q[0] - a[0]) * e[0] + (q[1] - a[1]) * e[1]) / (e[0] * e[0] + e[1] * e[1])));
      const d = Math.hypot(q[0] - a[0] - t * e[0], q[1] - a[1] - t * e[1]);
      if (d < best) { best = d; value = i === v ? 1 - t : (i + 1) % n === v ? t : 0; }
    }
    return value;
  }

  /**
   * λ of the selected vertex as a function on the plane, for the chosen kind.
   * Harmonic: bilinear interpolation of the grid solution; grid points outside
   * the polygon take the boundary value at the nearest boundary point.
   */
  function fieldOfSelected() {
    const { pts, selected: v, kind } = state;
    if (kind !== "harmonic") {
      const at = KINDS.find((k) => k.id === kind).at;
      return (p) => at(pts, p)[v];
    }
    const g = grid, ext = new Float64Array(g.nx * g.ny);
    for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) {
      const k = g.index[j * g.nx + i];
      ext[j * g.nx + i] = k >= 0 ? g.values[v][k] : hatNear([g.x0 + i * g.h, g.y0 + j * g.h], v);
    }
    return (p) => {
      const fx = (p[0] - g.x0) / g.h, fy = (p[1] - g.y0) / g.h;
      const i = Math.max(0, Math.min(g.nx - 2, Math.floor(fx))), j = Math.max(0, Math.min(g.ny - 2, Math.floor(fy)));
      const u = fx - i, w = fy - j, o = j * g.nx + i;
      return (1 - u) * (1 - w) * ext[o] + u * (1 - w) * ext[o + 1] + (1 - u) * w * ext[o + g.nx] + u * w * ext[o + g.nx + 1];
    };
  }

  /** Paint λ_selected over the polygon into the off-screen buffer and blit it, clipped to the polygon. */
  function drawHeat(s) {
    const w = Math.ceil(s.width / HEAT_STEP), h = Math.ceil(s.height / HEAT_STEP);
    heatCanvas.width = w;
    heatCanvas.height = h;
    const hctx = heatCanvas.getContext("2d");
    const img = hctx.createImageData(w, h);
    const f = fieldOfSelected();
    const neg = rgbOf(cssColor("series-2")), base = rgbOf(cssColor("surface"));
    for (let py = 0; py < h; py++) {
      for (let px = 0; px < w; px++) {
        const p = s.toWorld([(px + 0.5) * HEAT_STEP, (py + 0.5) * HEAT_STEP]);
        if (!pointInPolygon(state.pts, p)) continue;
        const val = f(p);
        if (!Number.isFinite(val)) continue;
        let rgb;
        if (val >= 0) rgb = sequentialRGB(val);
        else { // negative: orange, stronger for larger |λ| (full strength from −0.05 on)
          const t = 0.45 + 0.55 * Math.min(1, -val / 0.05);
          rgb = [0, 1, 2].map((k) => Math.round(base[k] + t * (neg[k] - base[k])));
        }
        const o = 4 * (py * w + px);
        img.data[o] = rgb[0]; img.data[o + 1] = rgb[1]; img.data[o + 2] = rgb[2]; img.data[o + 3] = 255;
      }
    }
    hctx.putImageData(img, 0, 0);
    const c = s.ctx;
    c.save();
    c.beginPath();
    state.pts.forEach((p, i) => { const q = s.toScreen(p); if (i) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]); });
    c.closePath();
    c.clip();
    c.imageSmoothingEnabled = true;
    c.drawImage(heatCanvas, 0, 0, w * HEAT_STEP, h * HEAT_STEP);
    c.restore();
  }

  /** Arc of the angle at `apex` from the direction to a to the direction to b (the short way), with a label. */
  function angleMark(s, apex, a, b, label) {
    const ta = Math.atan2(a[1] - apex[1], a[0] - apex[0]), tb = Math.atan2(b[1] - apex[1], b[0] - apex[0]);
    let d = tb - ta;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    const r = 24 * s.pixel, arc = [];
    for (let k = 0; k <= 16; k++) {
      const t = ta + (d * k) / 16;
      arc.push([apex[0] + r * Math.cos(t), apex[1] + r * Math.sin(t)]);
    }
    s.poly(arc, { stroke: s.color("ink"), width: 1.25, open: true });
    const tm = ta + d / 2, rl = 40 * s.pixel;
    s.text([apex[0] + rl * Math.cos(tm), apex[1] + rl * Math.sin(tm)], label, { size: 12 });
  }

  /** The quantities in the formulas for the selected vertex i. */
  function drawNotation(s) {
    const { pts, x, selected: i } = state, n = pts.length;
    const j = mod(i - 1, n), k = (i + 1) % n;
    const dash = { stroke: s.color("ink"), width: 1.25, dash: [4, 3] };
    s.line(x, pts[j], dash);
    s.line(x, pts[k], dash);
    s.line(x, pts[i], { stroke: s.color("ink"), width: 1.75 });
    s.text([(x[0] + pts[i][0]) / 2, (x[1] + pts[i][1]) / 2], sub("r", i), { size: 12 });
    angleMark(s, x, pts[j], pts[i], sub("α", j));
    angleMark(s, x, pts[i], pts[k], sub("α", i));
    angleMark(s, pts[j], pts[i], x, sub("β", j));
    angleMark(s, pts[k], x, pts[i], sub("γ", i));
  }

  const stage = new Stage(stageBox, {
    view: VIEW, aspect: 0.86, maxHeight: 440,
    label: "Polygon shaded by the barycentric coordinate of the selected vertex, with a draggable point x",
    draw(s) {
      const { pts, x, selected } = state;
      drawHeat(s);
      s.poly(pts, { stroke: s.color("ink"), width: 2 });
      if (state.notation) drawNotation(s);
      const c = centroid(pts);
      pts.forEach((p, k) => {
        s.knob(p, seriesColor(k), k === selected ? 8 : 6);
        const d = [p[0] - c[0], p[1] - c[1]], l = Math.hypot(...d);
        s.text(p, sub("p", k), { dx: (19 * d[0]) / l, dy: (-19 * d[1]) / l, size: 14, weight: k === selected ? 700 : 500 });
      });
      s.knob(x, s.color("ink"), 6);
      s.text(x, "x", { dx: 12, dy: -12, size: 14 });
    },
  });

  /** Handles of the fixed non-convex polygon: vertices can be selected, only x moves. */
  function fixedHandles() {
    stage.handles = () => [
      ...state.pts.map((_, i) => ({ pos: () => state.pts[i], select: () => { state.selected = i; update(); }, drag: () => {} })),
      { pos: () => state.x,
        drag: (q) => {
          if (pointInPolygon(state.pts, q) && distanceToBoundary(state.pts, q) > MARGIN) { state.x = q; update(); }
        } },
    ];
  }

  function update() {
    const { pts, x, selected, kind } = state, n = pts.length;
    grid = solveHarmonic(pts, { cells: CELLS, through: x, tol: 1e-9 });
    for (const k of KINDS) {
      lam[k.id] = k.at ? k.at(pts, x)
        : grid.at(Math.round((x[0] - grid.x0) / grid.h), Math.round((x[1] - grid.y0) / grid.h)) || pts.map(() => NaN);
    }
    // (the grid values are shown with two decimals only, never in exponent form)
    const show = (v, digits) => (digits === 2 && Number.isFinite(v) ? v.toFixed(2).replace("-", "−") : fmt(v, digits));
    const cell = (v, digits) => v < -0.0005
      ? `<td style="color:var(--series-2);font-weight:700">${show(v, digits)}</td>` : `<td>${show(v, digits)}</td>`;
    // (the table scrolls sideways inside its own box on narrow screens)
    let html = `<div style="overflow-x:auto"><table style="font-size:0.9em"><thead><tr><th>at x</th>`;
    for (let i = 0; i < n; i++) {
      html += `<th style="border-bottom:3px solid var(--series-${(i % 8) + 1})${i === selected ? ";color:var(--ink)" : ""}">λ<sub>${i}</sub></th>`;
    }
    html += `</tr></thead><tbody>`;
    for (const k of KINDS) {
      const digits = k.at ? 3 : 2;
      html += `<tr><td>${k.id === kind ? `<b>${k.name}</b>` : k.name}${k.at ? "" : " ≈"}</td>` +
        lam[k.id].map((v) => cell(v, digits)).join("") + `</tr>`;
    }
    html += `</tbody></table></div>`;
    const cur = lam[kind], back = combine(cur, pts), name = KINDS.find((k) => k.id === kind).name;
    html += `<p>${name}: &nbsp; Σ λ<sub>k</sub> = <b>${fmt(cur.reduce((a, b) => a + b, 0))}</b>, &nbsp; ` +
      `Σ λ<sub>k</sub> p<sub>k</sub> = <b>(${fmt(back[0])}, ${fmt(back[1])})</b> &nbsp;vs.&nbsp; x = (${fmt(x[0])}, ${fmt(x[1])})</p>`;
    html += `<p>The harmonic coordinates are computed on a grid and are accurate to about two decimals.` +
      (state.shape === "nonconvex"
        ? ` On this polygon the Wachspress and discrete harmonic rows only show what the formulas return: both have poles inside the polygon, on the lines that extend the two edges at the reflex corner p<sub>3</sub>.`
        : ``) + `</p>`;
    readout.innerHTML = html;
    stage.redraw();
  }

  function setShape(shape) {
    state.shape = shape;
    if (shape === "convex") {
      state.pts = defaultPolygon(5);
      state.x = [0.2, -0.1];
      attachPolygonHandles(stage, state, { bounds: VIEW, onChange: update });
    } else {
      state.pts = NONCONVEX.map((p) => [...p]);
      // start where the mean value coordinate of p2 is negative
      state.x = [-0.58, 0.38];
      state.selected = 2;
      fixedHandles();
    }
    state.selected = Math.min(state.selected, state.pts.length - 1);
    update();
  }

  const kinds = choiceGroup("Coordinates", KINDS.map((k) => ({ value: k.id, label: k.name })), state.kind,
    (v) => { state.kind = v; update(); });
  const shapes = choiceGroup("Polygon",
    [{ value: "convex", label: "Convex" }, { value: "nonconvex", label: "Non-convex" }], state.shape, setShape);

  const notation = checkbox("Mark the distance and the angles in the formulas", state.notation,
    (on) => { state.notation = on; stage.redraw(); });

  side.append(readout);
  root.append(el("div", { class: "controls" }, kinds.node, shapes.node, notation.node),
    el("div", { class: "fig-split" }, stageBox, side),
    el("div", { class: "legend" },
      el("span", { class: "key" }, el("i", { class: "ramp" }), "λ of the selected vertex, from 0 to 1"),
      el("span", { class: "key" }, el("i", { style: "background:var(--series-2);height:10px" }), "negative values")),
    el("p", { class: "hint" },
      "Drag the point x; on the convex polygon also the vertices. Click a vertex to select it."));
  setShape("convex");
}
