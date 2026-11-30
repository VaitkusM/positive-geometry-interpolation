/**
 * wedgesum.js — Figure 5a (added illustration): why the wedge functions add up
 * to the canonical function of the polygon, although the wedges overlap.
 *
 * "segment"  the one-dimensional case: the half lines from a and to b overlap
 *            on [a, b]; their functions 1/(x − a) and 1/(b − x) add up to the
 *            function of the segment, and their poles at infinity cancel.
 * "polygon"  the wedges are added one vertex at a time. Left: the sum so far
 *            over the plane (blue positive, orange negative). Right: what each
 *            wedge function does far away, r² · w_i → c_i(θ), as a function of
 *            the direction θ, and the sum of these far fields. With all wedges
 *            the sum is zero in every direction.
 */

import { Stage, cssColor, seriesColor, withAlpha } from "../ui/stage.js";
import { el, fmt, sub, choiceGroup, slider } from "../ui/widgets.js";
import { edgeLines, clampIntoConvex, centroid, mod, det2 } from "../math/polygon.js";
import { vertexWedges, vertexFarFields } from "../math/canonical.js";
import { defaultPolygon } from "./common.js";

const BANDS = 9, LOG_MIN = -0.9, LOG_MAX = 1.9; // colour bands of log10 |value|, as in the opening figure
const rgb = (hex) => { const v = parseInt(hex.replace("#", ""), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; };
const signed = (v, digits = 3) => (Math.abs(v) < 5e-4 ? "0" : fmt(v, digits));

/** Draw y = f(x) on a plot stage, broken at the poles of f. */
function curve(s, f, o, steps = 700) {
  const v = s.view, limit = 3 * Math.max(Math.abs(v.ymin), Math.abs(v.ymax));
  let run = [], last = NaN;
  const flush = () => { if (run.length > 1) s.poly(run, { ...o, open: true }); run = []; };
  for (let k = 0; k <= steps; k++) {
    const x = v.xmin + ((v.xmax - v.xmin) * k) / steps, y = f(x);
    // a jump from one side of the plot to the other is a pole
    if (!Number.isFinite(y) || (Math.abs(y - last) > limit && y * last < 0)) flush();
    if (Number.isFinite(y)) run.push([x, Math.max(-limit, Math.min(limit, y))]);
    last = y;
  }
  flush();
}

/* ------------------------------------------------------------------ */
/*  The segment                                                        */
/* ------------------------------------------------------------------ */

function initSegmentView(panel) {
  const A = -1, B = 1, state = { x: 0.3 };
  const box = el("div", {});
  const readout = el("div", { class: "readout", "aria-live": "polite" });
  const fa = (x) => 1 / (x - A), fb = (x) => 1 / (B - x);
  const stage = new Stage(box, {
    view: { xmin: -5, xmax: 5, ymin: -4, ymax: 4 }, equal: false, aspect: 0.42, maxHeight: 340,
    pad: { l: 40, r: 14, t: 16, b: 34 },
    label: "The functions 1/(x − a) and 1/(b − x) of the two half lines and their sum, the canonical function of the segment",
    draw(s) {
      const v = s.view, ca = seriesColor(0), cb = seriesColor(1);
      s.axes({ xticks: [[-4, "−4"], [-2, "−2"], [A, "a"], [B, "b"], [2, "2"], [4, "4"]], yticks: [[-2, "−2"], [0, "0"], [2, "2"]] });
      s.clipped(() => {
        s.line([v.xmin, 0], [v.xmax, 0], { stroke: s.color("axis"), width: 1 });
        [A, B].forEach((p) => s.line([p, v.ymin], [p, v.ymax], { stroke: s.color("ink-2"), width: 1, dash: [4, 4] }));
        curve(s, fa, { stroke: ca, width: 2 });
        curve(s, fb, { stroke: cb, width: 2 });
        curve(s, (x) => fa(x) + fb(x), { stroke: s.color("ink"), width: 3 });
        // the two half lines and the segment, as bars below the curves
        s.line([A, -2.9], [v.xmax, -2.9], { stroke: ca, width: 5 });
        s.line([v.xmin, -3.4], [B, -3.4], { stroke: cb, width: 5 });
        s.line([state.x, v.ymin], [state.x, v.ymax], { stroke: s.color("ink-2"), width: 1 });
        [[fa, ca], [fb, cb], [(x) => fa(x) + fb(x), s.color("ink")]].forEach(([f, c]) => s.knob([state.x, f(state.x)], c, 4));
      });
      s.text([v.xmax, -2.9], "half line from a", { align: "right", dx: -6, dy: -11, size: 12, color: ca });
      s.text([v.xmin, -3.4], "half line to b", { align: "left", dx: 6, dy: -11, size: 12, color: cb });
      s.text([3.2, fa(3.2)], "1/(x − a)", { dy: -13, size: 12, color: ca });
      s.text([-3.2, fb(-3.2)], "1/(b − x)", { dy: -13, size: 12, color: cb });
      s.text([0, 2.6], "sum", { size: 12, dy: -10 });
      s.knob([state.x, 0], s.color("ink"), 6);
      s.text([state.x, 0], "x", { dx: 11, dy: 12, size: 13 });
    },
  });
  stage.handles = () => [{ pos: () => [state.x, 0], drag: (q) => { state.x = Math.max(A + 0.08, Math.min(B - 0.08, q[0])); update(); } }];
  function update() {
    const x = state.x, wa = fa(x), wb = fb(x), far = 1000;
    readout.innerHTML =
      `<p>The half line from a and the half line to b overlap on the segment and together cover the whole line. ` +
      `Their functions still add up to the function of the segment: 1/(x − a) + 1/(b − x) = (b − a)/((x − a)(b − x)).</p>` +
      `<p>At x = ${fmt(x, 2)}: ${fmt(wa)} + ${fmt(wb)} = <b>${fmt(wa + wb)}</b>, and the two weights are ` +
      `${fmt(wa / (wa + wb))} + ${fmt(wb / (wa + wb))} = <b>${fmt(wa / (wa + wb) + wb / (wa + wb))}</b>.</p>` +
      `<p>Far away each of the two functions falls off like 1/x, with opposite signs, and the sum like 1/x². ` +
      `At x = ${far}: x × 1/(x − a) = ${fmt(far * fa(far))}, x × 1/(b − x) = ${fmt(far * fb(far))}, ` +
      `x × sum = <b>${fmt(far * (fa(far) + fb(far)))}</b>. The two poles at infinity cancel.</p>`;
    stage.redraw();
  }
  panel.append(box, el("p", { class: "hint" }, "Drag the point x between a and b."), readout);
  update();
}

/* ------------------------------------------------------------------ */
/*  The polygon                                                        */
/* ------------------------------------------------------------------ */

const PLANE = { xmin: -2.7, xmax: 2.7, ymin: -2.1, ymax: 2.1 };
const PROBE = 1.75; // distance of the handle for the direction θ from the centre of the polygon

function initPolygonView(panel) {
  const state = { n: 5, k: 3, x: [0.15, -0.1], theta: 0.7, pts: null, lines: null, centre: null };
  const left = el("div", { class: "fig-main" }), right = el("div", { class: "fig-side wide" });
  const share = el("div", { style: "display:flex;height:16px;border-radius:8px;overflow:hidden;background:var(--grid);margin:0.2rem 0 0.5rem" });
  const readout = el("div", { class: "readout", "aria-live": "polite" });
  function rebuild() {
    state.pts = defaultPolygon(state.n);
    state.lines = edgeLines(state.pts);
    state.centre = centroid(state.pts);
    state.k = Math.min(state.k, state.n);
    state.x = clampIntoConvex(state.pts, state.x, 0.06);
  }
  rebuild();
  /** Sum of the wedge functions of the vertices 0 … k − 1 at the point (x, y). */
  function partial(x, y) {
    const { lines, n, k } = state;
    let s = 0;
    for (let i = 0; i < k; i++) {
      const a = lines[mod(i - 1, n)], b = lines[i];
      s += det2(a.n, b.n) / ((a.n[0] * (x - a.p[0]) + a.n[1] * (y - a.p[1])) * (b.n[0] * (x - b.p[0]) + b.n[1] * (y - b.p[1])));
    }
    return s;
  }
  /** Is edge line j one of the two lines of a wedge that has been added? */
  const used = (j) => state.k >= state.n || j < state.k || j === state.n - 1;

  // the coloured field changes only with n, k, the size and the theme: it is kept in a buffer
  const field = document.createElement("canvas");
  let fieldKey = "";
  function paintField(s) {
    const scale = Math.min(2, s.canvas.width / s.width);
    const w = Math.max(1, Math.round(s.width * scale)), ht = Math.max(1, Math.round(s.height * scale));
    const bg = cssColor("surface"), plus = cssColor("series-1"), minus = cssColor("series-2");
    const key = [w, ht, bg, plus, minus, state.n, state.k].join("|");
    if (key === fieldKey) return;
    fieldKey = key;
    field.width = w; field.height = ht;
    const ctx = field.getContext("2d"), img = ctx.createImageData(w, ht);
    const cBg = rgb(bg), cPlus = rgb(plus), cMinus = rgb(minus);
    const o = s.toWorld([0, 0]), e = s.toWorld([1, 1]), dx = (e[0] - o[0]) / scale, dy = (e[1] - o[1]) / scale;
    for (let py = 0; py < ht; py++) for (let px = 0; px < w; px++) {
      const c = partial(o[0] + (px + 0.5) * dx, o[1] + (py + 0.5) * dy);
      let t = (Math.log10(Math.abs(c)) - LOG_MIN) / (LOG_MAX - LOG_MIN);
      t = !(t > 0) ? 0 : t >= 1 ? 1 : Math.ceil(t * BANDS) / BANDS;
      const hue = c > 0 ? cPlus : cMinus, a = 0.9 * t, q = 4 * (py * w + px);
      img.data[q] = cBg[0] + a * (hue[0] - cBg[0]);
      img.data[q + 1] = cBg[1] + a * (hue[1] - cBg[1]);
      img.data[q + 2] = cBg[2] + a * (hue[2] - cBg[2]);
      img.data[q + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }
  const probe = () => [state.centre[0] + PROBE * Math.cos(state.theta), state.centre[1] + PROBE * Math.sin(state.theta)];

  const plane = new Stage(left, {
    view: PLANE, aspect: 0.78, maxHeight: 420,
    label: "The sum of the wedge functions added so far, over the plane: positive in blue, negative in orange, infinite on the edge lines in use",
    draw(s) {
      const { pts, lines, n, k, x } = state, ink = s.color("ink"), surface = s.color("surface");
      paintField(s);
      s.ctx.imageSmoothingEnabled = true;
      s.ctx.drawImage(field, 0, 0, s.width, s.height);
      lines.forEach((l, j) => s.fullLine(l, used(j) ? { stroke: ink, width: 1.25 } : { stroke: withAlpha(ink, 0.35), width: 1, dash: [3, 5] }));
      s.poly(pts, { stroke: surface, width: 5 });
      s.poly(pts, { stroke: ink, width: 2.25 });
      // the direction in which the far field is read off
      const e = [Math.cos(state.theta), Math.sin(state.theta)], c0 = state.centre;
      s.line([c0[0] - 6 * e[0], c0[1] - 6 * e[1]], [c0[0] + 6 * e[0], c0[1] + 6 * e[1]], { stroke: surface, width: 3 });
      s.line([c0[0] - 6 * e[0], c0[1] - 6 * e[1]], [c0[0] + 6 * e[0], c0[1] + 6 * e[1]], { stroke: ink, width: 1, dash: [6, 4] });
      pts.forEach((p, i) => {
        if (i < k) s.knob(p, seriesColor(i), i === k - 1 ? 7.5 : 5.5);
        else { s.dot(p, { r: 5.5, fill: surface, stroke: seriesColor(i), width: 2 }); }
        const d = [p[0] - c0[0], p[1] - c0[1]], len = Math.hypot(...d) || 1;
        s.text(p, sub("p", i), { dx: (-15 * d[0]) / len, dy: (15 * d[1]) / len, size: 12 });
      });
      s.knob(probe(), s.color("ink-2"), 5);
      s.text(probe(), "θ", { dx: 13, dy: -11, size: 13 });
      s.knob(x, ink, 6);
      s.text(x, "x", { dx: 11, dy: -11, size: 13 });
    },
  });
  plane.handles = () => [
    { pos: probe, drag: (q) => { state.theta = Math.atan2(q[1] - state.centre[1], q[0] - state.centre[0]); update(); } },
    { pos: () => state.x, drag: (q) => { state.x = clampIntoConvex(state.pts, q, 0.06); update(); } },
  ];

  const half = (t) => mod(t, Math.PI); // directions θ and θ + 180° are the same point at infinity
  const far = new Stage(right, {
    view: { xmin: 0, xmax: Math.PI, ymin: -6, ymax: 6 }, equal: false, aspect: 0.8, maxHeight: 420,
    pad: { l: 34, r: 12, t: 26, b: 40 },
    label: "The far fields of the wedge functions as functions of the direction, and their sum",
    draw(s) {
      const { pts, lines, n, k } = state, v = s.view;
      s.axes({
        xticks: [0, 45, 90, 135, 180].map((d) => [(d * Math.PI) / 180, d + "°"]), yticks: [[-4, "−4"], [0, "0"], [4, "4"]],
        xlabel: "direction θ", ylabel: "r² × function, far away",
      });
      s.clipped(() => {
        // a wedge function has a pole at infinity in the directions of its two lines
        lines.forEach((l, j) => {
          if (!used(j)) return;
          const t = half(Math.atan2(l.n[1], l.n[0]) + Math.PI / 2);
          s.line([t, v.ymin], [t, v.ymax], { stroke: withAlpha(s.color("ink-2"), 0.6), width: 1, dash: [3, 4] });
        });
        for (let i = 0; i < k; i++) curve(s, (t) => vertexFarFields(pts, t)[i], { stroke: seriesColor(i), width: i === k - 1 ? 2.25 : 1.4 });
        curve(s, (t) => vertexFarFields(pts, t).slice(0, k).reduce((a, b) => a + b, 0), { stroke: s.color("ink"), width: 3.25 });
        const t0 = half(state.theta);
        s.line([t0, v.ymin], [t0, v.ymax], { stroke: s.color("ink-2"), width: 1 });
      });
      lines.forEach((l, j) => {
        if (!used(j)) return;
        s.text([half(Math.atan2(l.n[1], l.n[0]) + Math.PI / 2), v.ymax], sub("l", j), { dy: 10, dx: 9, size: 11, color: s.color("ink-2") });
      });
      s.knob([half(state.theta), v.ymin], s.color("ink-2"), 5);
    },
  });
  far.handles = () => [{ pos: () => [half(state.theta), -6], drag: (q) => { state.theta = Math.max(0.001, Math.min(Math.PI - 0.001, q[0])); update(); } }];

  function update() {
    const { pts, n, k, x } = state, w = vertexWedges(pts, x), total = w.reduce((a, b) => a + b, 0);
    const c = vertexFarFields(pts, state.theta), sumC = c.slice(0, k).reduce((a, b) => a + b, 0), done = k === n;
    const soFar = w.slice(0, k).reduce((a, b) => a + b, 0);
    share.replaceChildren(...w.slice(0, k).map((v, i) => el("div", { style: `width:${(100 * v) / total}%;background:var(--series-${(i % 8) + 1})`, title: `λ${i}` })));
    const lineNames = [...Array(n).keys()].filter(used).map((j) => `l<sub>${j}</sub>`).join(", ");
    readout.innerHTML =
      `<p>${done ? `All ${n} wedges` : `${k} of ${n} wedges`} added (vertices p<sub>0</sub>${k > 1 ? ` to p<sub>${k - 1}</sub>` : ``}). ` +
      `At x the wedge functions are ${w.slice(0, k).map((v) => fmt(v, 2)).join(" + ")} = <b>${fmt(soFar, 2)}</b>` +
      (done ? `, the canonical function C<sub>P</sub>(x) of the polygon. The coordinates add up to <b>${fmt(soFar / total)}</b> (the bar is full).`
        : `; C<sub>P</sub>(x) = ${fmt(total, 2)}. The coordinates so far add up to <b>${fmt(soFar / total)}</b> (bar).`) + `</p>` +
      `<p>Left: the sum so far over the plane, positive in blue and negative in orange. It is infinite on the lines ${lineNames}` +
      (done ? `, and nowhere else: this is the canonical function of the polygon.` : `; the lines not used yet are dashed.`) + `</p>` +
      `<p>Right: far away in the direction θ = ${fmt((half(state.theta) * 180) / Math.PI, 0)}°, r² times each wedge function tends to ` +
      `${c.slice(0, k).map((v) => signed(v, 2)).join(", ")}; their sum is <b>${signed(sumC, 2)}</b>. ` +
      (done ? `The sum (thick line) is zero in every direction: the poles at infinity have cancelled, and the sum falls off faster than each wedge function.`
        : k > 1 ? `In the sum (thick line) the poles of the lines shared by two added wedges have cancelled; those of the first and the last line remain.`
          : `One wedge alone has a pole at infinity in the directions of its two lines.`) + `</p>`;
    plane.redraw();
    far.redraw();
  }

  const count = slider("Wedges added", { min: 1, max: state.n, step: 1, value: state.k }, (v) => `${v} of ${state.n}`, (v) => { state.k = v; update(); });
  const sides = choiceGroup("Sides", [3, 4, 5, 6].map((v) => ({ value: v, label: String(v) })), state.n, (v) => {
    state.n = v; rebuild();
    count.input.max = v; count.input.value = state.k;
    count.node.querySelector("output").textContent = `${state.k} of ${v}`;
    update();
  });
  panel.append(el("div", { class: "controls" }, sides.node, count.node),
    el("div", { class: "fig-split" }, left, right),
    el("p", { class: "hint" }, "Move the slider to add the wedges one at a time. Drag the point x, and the direction θ in either picture."),
    share, readout);
  update();
}

/* ------------------------------------------------------------------ */

const VIEWS = [
  { value: "polygon", label: "Polygon: wedges", init: initPolygonView },
  { value: "segment", label: "Segment: half lines", init: initSegmentView },
];

export function initWedgeSum(root) {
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
  // <figure data-figure="wedgesum" data-view="segment"> starts with the segment
  const first = root.closest("figure")?.dataset.view || "polygon";
  const views = choiceGroup("Case", VIEWS.map(({ value, label }) => ({ value, label })), first, show);
  root.append(el("div", { class: "controls" }, views.node), holder);
  show(first);
}
