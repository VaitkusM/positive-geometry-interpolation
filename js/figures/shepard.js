/**
 * shepard.js — Figure 1b (added background): Shepard's interpolation.
 *
 * "line"     data on a line: the interpolant for an exponent p, the weight of
 *            each data point, the piecewise linear interpolant and the mean of
 *            the data for comparison.
 * "plane"    scattered points in the plane, shaded by the interpolated value or
 *            by the weight of one point.
 * "polygon"  the vertices of a polygon as data points: the map x ↦ Σ λ_i(x) p_i
 *            moves the points of the polygon, because Shepard's weights do not
 *            have linear precision. With Wachspress coordinates nothing moves.
 */

import { Stage, seriesColor, withAlpha } from "../ui/stage.js";
import { sequentialRGB } from "../ui/ramp.js";
import { el, fmt, sub, choiceGroup, slider, makeBars } from "../ui/widgets.js";
import { pointInConvex } from "../math/polygon.js";
import { wachspress, combine } from "../math/barycentric.js";
import { shepardWeights, shepard } from "../math/shepard.js";
import { defaultPolygon, attachPolygonHandles } from "./common.js";

const exponent = (state, update) => slider("Exponent p", { min: 0.5, max: 8, step: 0.5, value: state.p }, (v) => fmt(v, 1), (v) => { state.p = v; update(); });

/* ------------------------------------------------------------------ */
/*  Data on a line                                                     */
/* ------------------------------------------------------------------ */

const LINE_SETS = {
  2: { xs: [-1.2, 1.4], fs: [0.5, 1.5] },
  3: { xs: [-1.8, 0.1, 1.7], fs: [0.6, 1.6, 0.9] },
  5: { xs: [-2.3, -1.1, 0.1, 1.2, 2.4], fs: [0.7, 1.6, 0.4, 1.3, 0.9] },
};

function initLine(panel) {
  const state = { p: 2, count: 5, xs: null, fs: null };
  const top = el("div", {}), bottom = el("div", {});
  const readout = el("div", { class: "readout", "aria-live": "polite" });
  const load = () => { state.xs = [...LINE_SETS[state.count].xs]; state.fs = [...LINE_SETS[state.count].fs]; };
  load();
  const VIEW = { xmin: -3.6, xmax: 3.6, ymin: -0.1, ymax: 2.1 };
  const sample = (f, s) => { const out = []; for (let k = 0; k <= 720; k++) { const x = VIEW.xmin + (k / 720) * (VIEW.xmax - VIEW.xmin); out.push([x, f(x)]); } return out; };

  const plot = new Stage(top, {
    view: VIEW, equal: false, aspect: 0.4, maxHeight: 320, pad: { l: 36, r: 12, t: 12, b: 10 },
    label: "Shepard's interpolant of data on a line, with the piecewise linear interpolant and the mean of the data",
    draw(s) {
      const { xs, fs, p } = state, mean = fs.reduce((a, b) => a + b, 0) / fs.length;
      s.axes({ yticks: [[0, "0"], [1, "1"], [2, "2"]] });
      s.clipped(() => {
        s.line([VIEW.xmin, mean], [VIEW.xmax, mean], { stroke: s.color("ink-2"), width: 1, dash: [2, 4] });
        s.poly(xs.map((x, i) => [x, fs[i]]), { stroke: s.color("ink-2"), width: 1.25, dash: [6, 4], open: true });
        s.poly(sample((x) => shepard(xs, fs, x, p)), { stroke: s.color("ink"), width: 2.75, open: true });
      });
      s.text([VIEW.xmax, mean], "mean of the data", { align: "right", dx: -6, dy: -9, size: 11, color: s.color("ink-2") });
      xs.forEach((x, i) => { s.knob([x, fs[i]], seriesColor(i), 6.5); s.text([x, fs[i]], sub("f", i), { dy: -16, size: 12 }); });
    },
  });
  plot.handles = () => state.xs.map((_, i) => ({
    pos: () => [state.xs[i], state.fs[i]],
    drag: (q) => {
      const lo = i > 0 ? state.xs[i - 1] + 0.25 : VIEW.xmin + 0.3, hi = i < state.xs.length - 1 ? state.xs[i + 1] - 0.25 : VIEW.xmax - 0.3;
      state.xs[i] = Math.max(lo, Math.min(hi, q[0]));
      state.fs[i] = Math.max(0.05, Math.min(1.95, q[1]));
      update();
    },
  }));
  const weights = new Stage(bottom, {
    view: { xmin: VIEW.xmin, xmax: VIEW.xmax, ymin: 0, ymax: 1 }, equal: false, aspect: 0.2, maxHeight: 170, pad: { l: 36, r: 12, t: 10, b: 26 },
    label: "The weight of each data point as a function of x",
    draw(s) {
      const { xs, p } = state;
      s.axes({ yticks: [[0, "0"], [1, "1"]], xticks: xs.map((x, i) => [x, sub("x", i)]) });
      s.clipped(() => xs.forEach((_, i) => s.poly(sample((x) => shepardWeights(xs, x, p)[i]), { stroke: seriesColor(i), width: 1.75, open: true })));
    },
  });

  function update() {
    const { xs, fs, p } = state, mean = fs.reduce((a, b) => a + b, 0) / fs.length;
    const atPoints = p > 1 ? `Because p &gt; 1, the curve is flat at every data point: its slope there is zero, whatever the data.`
      : p === 1 ? `With p = 1 the curve has a corner at every data point.`
        : `Because p &lt; 1, the curve has a cusp with a vertical tangent at every data point.`;
    const two = xs.length === 2 ? (p === 1 ? ` <b>Between two points, p = 1 gives the straight line</b>: this is the formula of Section 1.`
      : ` Between the two points only p = 1 gives the straight line (dashed).`) : ``;
    const far = shepard(xs, fs, 1e6, p);
    readout.innerHTML = `<p>Every data value is weighted with 1 / (distance)<sup>${fmt(p, 1)}</sup>, and the weights are divided by their sum (lower plot). ` +
      `The curve passes through the data and stays between the smallest and the largest value. ${atPoints}${two}</p>` +
      `<p>Far away all distances are nearly equal, so the weights tend to 1/${xs.length} and the curve to the mean of the data, ${fmt(mean)}; at x = 10<sup>6</sup> it is <b>${fmt(far)}</b>. ` +
      `A larger p makes the curve follow the nearest data point over a longer stretch.</p>`;
    plot.redraw();
    weights.redraw();
  }
  const count = choiceGroup("Data points", [2, 3, 5].map((v) => ({ value: v, label: String(v) })), state.count, (v) => { state.count = v; load(); update(); });
  panel.append(el("div", { class: "controls" }, count.node, exponent(state, update).node), top, bottom,
    el("p", { class: "hint" }, "Drag the data points. Dashed: straight lines between neighbouring data points."), readout);
  update();
}

/* ------------------------------------------------------------------ */
/*  Scattered points in the plane                                      */
/* ------------------------------------------------------------------ */

const PLANE = { xmin: -2.2, xmax: 2.2, ymin: -1.55, ymax: 1.55 };
const PLANE_STEP = 3; // one sample per PLANE_STEP css pixels

function initPlane(panel) {
  const state = {
    p: 2, shade: "value", selected: 0, x: [0.35, 0.1],
    pts: [[-1.5, 0.8], [-0.4, -0.9], [0.5, 0.95], [1.6, 0.3], [1.1, -1.0], [-1.4, -0.5], [-0.2, 0.2]],
    fs: [0.9, 0.2, 0.7, 0.1, 1.0, 0.5, 0.3],
  };
  const box = el("div", { class: "fig-main" }), side = el("div", { class: "fig-side" });
  const readout = el("div", { class: "readout", "aria-live": "polite" });
  const updateBars = makeBars(side);
  side.append(readout);
  const buffer = document.createElement("canvas");
  const stage = new Stage(box, {
    view: PLANE, aspect: 0.72, maxHeight: 430,
    label: "Scattered data points in the plane, shaded by Shepard's interpolant or by the weight of one point",
    draw(s) {
      const { pts, fs, p } = state, w = Math.ceil(s.width / PLANE_STEP), h = Math.ceil(s.height / PLANE_STEP);
      buffer.width = w; buffer.height = h;
      const bctx = buffer.getContext("2d"), img = bctx.createImageData(w, h);
      for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
        const q = s.toWorld([(px + 0.5) * PLANE_STEP, (py + 0.5) * PLANE_STEP]), lam = shepardWeights(pts, q, p);
        const t = state.shade === "value" ? lam.reduce((a, l, i) => a + l * fs[i], 0) : lam[state.selected];
        const rgb = sequentialRGB(t), o = 4 * (py * w + px);
        img.data[o] = rgb[0]; img.data[o + 1] = rgb[1]; img.data[o + 2] = rgb[2]; img.data[o + 3] = 255;
      }
      bctx.putImageData(img, 0, 0);
      s.ctx.imageSmoothingEnabled = true;
      s.ctx.drawImage(buffer, 0, 0, w * PLANE_STEP, h * PLANE_STEP);
      pts.forEach((q, i) => {
        if (i === state.selected && state.shade === "weight") s.dot(q, { r: 10.5, fill: s.color("ink") });
        s.knob(q, seriesColor(i), 6);
        s.text(q, fmt(fs[i], 1), { dy: -17, size: 12 });
      });
      s.knob(state.x, s.color("ink"), 5.5);
      s.text(state.x, "x", { dx: 12, dy: -11, size: 13 });
    },
  });
  const inside = (q) => [Math.max(PLANE.xmin + 0.12, Math.min(PLANE.xmax - 0.12, q[0])), Math.max(PLANE.ymin + 0.12, Math.min(PLANE.ymax - 0.25, q[1]))];
  stage.handles = () => [
    ...state.pts.map((_, i) => ({ pos: () => state.pts[i], select: () => { state.selected = i; update(); }, drag: (q) => { state.pts[i] = inside(q); update(); } })),
    { pos: () => state.x, drag: (q) => { state.x = inside(q); update(); } },
  ];
  function update() {
    const { pts, fs, p, x } = state, lam = shepardWeights(pts, x, p), value = lam.reduce((a, l, i) => a + l * fs[i], 0);
    const back = combine(lam, pts);
    updateBars(lam, state.selected);
    readout.innerHTML = `<p>${pts.length} data points with the values written next to them; no polygon or triangulation is needed. ` +
      `Interpolated value at x: <b>${fmt(value)}</b>, between ${fmt(Math.min(...fs), 1)} and ${fmt(Math.max(...fs), 1)}.</p>` +
      `<p>The weights sum to <b>${fmt(lam.reduce((a, b) => a + b, 0))}</b>, but the weighted average of the data points is ` +
      `(${fmt(back[0], 2)}, ${fmt(back[1], 2)}), not x = (${fmt(x[0], 2)}, ${fmt(x[1], 2)}): there is no linear precision.</p>` +
      (p > 1 ? `<p>Each data point sits on a flat spot of the interpolant.</p>` : ``);
    stage.redraw();
  }
  const shade = choiceGroup("Shade by", [{ value: "value", label: "Interpolated value" }, { value: "weight", label: "Weight of the selected point" }],
    state.shade, (v) => { state.shade = v; update(); });
  panel.append(el("div", { class: "controls" }, shade.node, exponent(state, update).node),
    el("div", { class: "fig-split" }, box, side),
    el("p", { class: "hint" }, "Drag the data points and the point x. Click a data point to select it."));
  update();
}

/* ------------------------------------------------------------------ */
/*  The vertices of a polygon as data points                           */
/* ------------------------------------------------------------------ */

const POLY_VIEW = { xmin: -1.6, xmax: 1.6, ymin: -1.3, ymax: 1.4 };

function initPolygon(panel) {
  const state = { p: 2, kind: "shepard", pts: defaultPolygon(5), x: [0.45, 0.3] };
  const box = el("div", { class: "fig-main" }), side = el("div", { class: "fig-side" });
  const readout = el("div", { class: "readout", "aria-live": "polite" });
  const updateBars = makeBars(side);
  side.append(readout);
  const coords = (x) => (state.kind === "shepard" ? shepardWeights(state.pts, x, state.p) : wachspress(state.pts, x));
  // on the boundary the Wachspress formula is 0/0; there the point is sent to itself
  const image = (x) => { const y = combine(coords(x), state.pts); return Number.isFinite(y[0]) && Number.isFinite(y[1]) ? y : x; };
  const stage = new Stage(box, {
    view: POLY_VIEW, aspect: 0.84, maxHeight: 430,
    label: "A grid in a polygon and its image under the map that sends x to the weighted average of the vertices",
    draw(s) {
      const { pts, x } = state;
      s.poly(pts, { fill: s.color("fill-soft") });
      // a grid in the polygon (faint) and its image under x ↦ Σ λ_i(x) p_i
      for (let g = -1.2; g <= 1.2001; g += 0.2) for (const vertical of [false, true]) {
        let run = [];
        const flush = () => {
          if (run.length > 1) {
            s.poly(run, { stroke: withAlpha(s.color("ink-2"), 0.25), width: 0.75, open: true });
            s.poly(run.map(image), { stroke: seriesColor(0), width: 1.1, open: true });
          }
          run = [];
        };
        for (let t = -1.4; t <= 1.4001; t += 0.025) {
          const q = vertical ? [g, t] : [t, g];
          if (pointInConvex(pts, q, 0.004)) run.push(q); else flush();
        }
        flush();
      }
      // the image of the boundary
      const rim = [];
      pts.forEach((a, k) => { const b = pts[(k + 1) % pts.length]; for (let t = 0.02; t < 0.99; t += 0.02) rim.push(image([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])])); rim.push(b); });
      s.poly(rim, { stroke: seriesColor(0), width: 2 });
      s.poly(pts, { stroke: s.color("ink"), width: 2 });
      pts.forEach((q, i) => {
        s.knob(q, seriesColor(i), 6);
        s.text(q, sub("p", i), { dx: 17 * q[0], dy: -17 * q[1], size: 13 });
      });
      const y = image(x);
      s.line(x, y, { stroke: seriesColor(1), width: 2.5 });
      s.knob(y, seriesColor(1), 4.5);
      s.knob(x, s.color("ink"), 6);
      s.text(x, "x", { dx: 12, dy: -12, size: 14 });
    },
  });
  attachPolygonHandles(stage, state, { bounds: POLY_VIEW, onChange: () => update(), margin: 0.04 });
  function update() {
    const { x } = state, lam = coords(x), y = combine(lam, state.pts), shift = Math.hypot(y[0] - x[0], y[1] - x[1]);
    updateBars(lam);
    readout.innerHTML = `<p>The vertices of the polygon are used as data points, with their own positions as data: every point x is sent to Σ λ<sub>i</sub>(x) p<sub>i</sub>. ` +
      `The faint grid is the polygon, the blue grid its image.</p>` +
      `<p>Σ λ<sub>i</sub> = <b>${fmt(lam.reduce((a, b) => a + b, 0))}</b>, and x = (${fmt(x[0], 2)}, ${fmt(x[1], 2)}) is sent to (${fmt(y[0], 2)}, ${fmt(y[1], 2)}), ` +
      `a distance of <b>${fmt(shift)}</b> away (orange).</p>` +
      (state.kind === "shepard" ? `<p>Shepard’s weights are positive, sum to one and are 1 at their own vertex, but they do not have linear precision: the grid is distorted, ` +
        `and the edges are sent to curves inside the polygon.</p>`
        : `<p>With Wachspress coordinates every point is sent to itself: the two grids coincide. This is linear precision.</p>`);
    stage.redraw();
  }
  const kinds = choiceGroup("Weights", [{ value: "shepard", label: "Shepard" }, { value: "wachspress", label: "Wachspress" }], state.kind, (v) => { state.kind = v; update(); });
  panel.append(el("div", { class: "controls" }, kinds.node, exponent(state, update).node),
    el("div", { class: "fig-split" }, box, side),
    el("p", { class: "hint" }, "Drag the point x and the vertices of the polygon."));
  update();
}

/* ------------------------------------------------------------------ */

const VIEWS = [
  { value: "line", label: "Data on a line", init: initLine },
  { value: "plane", label: "Scattered points in the plane", init: initPlane },
  { value: "polygon", label: "Vertices of a polygon", init: initPolygon },
];

export function initShepard(root) {
  const panels = new Map(), holder = el("div", {});
  function show(value) {
    if (!panels.has(value)) {
      const panel = el("div", {});
      holder.append(panel);
      panels.set(value, panel);
      VIEWS.find((v) => v.value === value).init(panel);
    }
    panels.forEach((panel, key) => { panel.style.display = key === value ? "" : "none"; });
  }
  // <figure data-figure="shepard" data-view="plane"> starts with another view
  const first = root.closest("figure")?.dataset.view || "line";
  const views = choiceGroup("Example", VIEWS.map(({ value, label }) => ({ value, label })), first, show);
  root.append(el("div", { class: "controls" }, views.node), holder);
  show(first);
}
