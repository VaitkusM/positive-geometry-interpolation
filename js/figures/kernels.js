/**
 * kernels.js — Figure 0f (added background): kernels of barycentric
 * interpolation on a domain with a curved boundary.
 *
 * Left: an ellipse with the point x. The band along the boundary shows the
 * weight per unit angle of each boundary point, measured along the ray from x
 * (outwards where the weight is positive, inwards where it is negative).
 * Optionally the closed curve around x that replaces the polygon of recipe 2,
 * and an inscribed polygon.
 * Right: the same weight as a function of the direction θ, and the coordinates
 * of the inscribed polygon rescaled to a weight per unit angle.
 */

import { Stage, seriesColor, withAlpha } from "../ui/stage.js";
import { el, fmt, choiceGroup, slider, checkbox } from "../ui/widgets.js";
import { clampIntoConvex } from "../math/polygon.js";
import { threePointWeights, normalise, directionAverage } from "../math/barycentric.js";
import { sampleKernel, kernelWeight, supportCurve, inscribedPolygon, coordinateDensity, ellipseRho, FAMILY_EXPONENT }
  from "../math/transfinite.js";

const TWO_PI = 2 * Math.PI;
const VIEW = { xmin: -2.15, xmax: 2.15, ymin: -1.6, ymax: 1.6 };
const N_VALUES = [0, 4, 6, 8, 12, 16, 24, 32, 48];
const BAND = 0.5;     // world height of the band where the weight is largest
const INNER = 0.42;   // world radius within which the curve of recipe 2 is drawn
const KINDS = [
  { value: "wachspress", label: "Wachspress", formula: "κ ρ² / h³ = (g + g″) / ρ with g = 1/ρ" },
  { value: "meanvalue", label: "Mean value", formula: "1 / ρ" },
  { value: "discreteharmonic", label: "Discrete harmonic", formula: "(ρ + ρ″) / ρ" },
  { value: "chords", label: "Gordon–Wixom", formula: "ρ̃ / (ρ + ρ̃)" },
];

export function initKernels(root) {
  const state = { kind: "wachspress", a: 1.4, x: [0.55, -0.25], idx: 0, curve: false };
  const left = el("div", { class: "fig-main" }), right = el("div", { class: "fig-side wide" });
  const readout = el("div", { class: "readout", "aria-live": "polite" });
  let data = null;

  const circle = () => Math.abs(state.a - 1) < 1e-9;
  const polygon = () => (N_VALUES[state.idx] ? inscribedPolygon(state.a, 1, N_VALUES[state.idx]) : null);

  /** Keep x inside the ellipse, and inside the inscribed polygon if there is one. */
  function clampX(q) {
    const r = Math.hypot(q[0] / state.a, q[1]), lim = 0.9;
    const p = r > lim ? [(q[0] * lim) / r, (q[1] * lim) / r] : q;
    const pts = polygon();
    return pts ? clampIntoConvex(pts, p, 0.05) : p;
  }

  function compute() {
    const { kind, a, x } = state;
    const K = sampleKernel(a, 1, x, kind, 720);
    const pts = polygon();
    let dots = null, worst = null;
    if (pts) {
      const lam = kind === "chords" ? directionAverage(pts, x, "chords", 24)
        : normalise(threePointWeights(pts, x, FAMILY_EXPONENT[kind]));
      dots = coordinateDensity(pts, x, lam);
      worst = Math.max(...dots.map(([t, v]) => Math.abs(v - kernelWeight(a, 1, x, kind, t) / K.total)));
    }
    const poisson = circle() ? sampleKernel(a, 1, x, "harmonic", 720) : null;
    data = { K, pts, dots, worst, poisson, kmin: Math.min(...K.k), kmax: Math.max(...K.k) };
  }

  compute(); // the stages draw once as soon as they are created

  const domain = new Stage(left, {
    view: VIEW, aspect: 0.75, maxHeight: 400,
    label: "Ellipse with a point x; a band along the boundary shows the weight of each boundary point",
    draw(s) {
      const { a, x } = state, { K, pts } = data, n = K.theta.length;
      const outline = [];
      for (let k = 0; k < 180; k++) outline.push([a * Math.cos((TWO_PI * k) / 180), Math.sin((TWO_PI * k) / 180)]);
      s.poly(outline, { fill: s.color("fill-soft") });
      // the band: at each boundary point the weight per unit angle, along the ray from x
      const scale = BAND / Math.max(data.kmax, -data.kmin), col = seriesColor(1);
      const at = (k, h) => {
        const t = K.theta[k], r = K.rho[k] + h;
        return [x[0] + r * Math.cos(t), x[1] + r * Math.sin(t)];
      };
      for (let k = 0; k < n; k++) {
        const m = (k + 1) % n, neg = K.k[k] < 0;
        s.poly([at(k, 0), at(m, 0), at(m, scale * K.k[m]), at(k, scale * K.k[k])],
          { fill: withAlpha(col, neg ? 0.85 : 0.45), stroke: withAlpha(col, neg ? 0.85 : 0.45), width: 0.5 });
      }
      // the four directions marked on the axis of the plot
      [["0", 0], ["π/2", 0.5], ["π", 1], ["3π/2", 1.5]].forEach(([label, m]) => {
        const t = m * Math.PI, r = ellipseRho(a, 1, x, t), q = [x[0] + r * Math.cos(t), x[1] + r * Math.sin(t)];
        s.line(x, q, { stroke: s.color("axis"), width: 1, dash: [4, 4] });
        s.text([x[0] + 0.55 * r * Math.cos(t), x[1] + 0.55 * r * Math.sin(t)], label, { size: 11, color: s.color("ink-2") });
      });
      if (state.curve && state.kind !== "chords") {
        // reflected in x, as the polygon around x in Figures 5, 0d and 0e, and reduced to fit
        const c = supportCurve(a, 1, x, state.kind, 360);
        const k = INNER / Math.max(...c.map((p) => Math.hypot(p[0], p[1])));
        s.poly(c.map((p) => [x[0] - k * p[0], x[1] - k * p[1]]),
          { fill: withAlpha(s.color("surface"), 0.8), stroke: s.color("ink"), width: 1.75 });
      }
      s.poly(outline, { stroke: s.color("ink"), width: 2 });
      if (pts) {
        s.poly(pts, { stroke: seriesColor(0), width: 1.5 });
        pts.forEach((p) => s.dot(p, { r: pts.length > 30 ? 2.5 : 3.5, fill: seriesColor(0) }));
      }
      s.knob(x, s.color("ink"), 6);
      s.text(x, "x", { dx: 12, dy: -12, size: 14 });
    },
  });
  domain.handles = () => [{ pos: () => state.x, drag: (q) => { state.x = clampX(q); update(); } }];

  const plot = new Stage(right, {
    view: { xmin: 0, xmax: TWO_PI, ymin: 0, ymax: 1 }, equal: false, aspect: 0.7, maxHeight: 380,
    pad: { l: 44, r: 12, t: 24, b: 40 },
    label: "The weight per unit angle as a function of the direction, with the rescaled coordinates of the inscribed polygon",
    draw(s) {
      const { K, dots, poisson } = data;
      const values = [...K.k, ...(dots ? dots.map((p) => p[1]) : [])];
      const top = 1.15 * Math.max(...values), low = Math.min(0, 1.15 * Math.min(...values));
      s.setView({ xmin: 0, xmax: TWO_PI, ymin: low, ymax: top });
      const range = top - low, step = range > 8 ? 2 : range > 4 ? 1 : range > 2 ? 0.5 : range > 0.8 ? 0.25 : 0.1;
      const yticks = [];
      for (let v = Math.ceil(low / step) * step; v <= top; v += step) yticks.push([v, fmt(Math.abs(v) < 1e-9 ? 0 : v, step < 0.25 ? 1 : 2)]);
      s.axes({
        xticks: [0, 0.5, 1, 1.5, 2].map((k) => [k * Math.PI, k === 0 ? "0" : k === 1 ? "π" : k === 2 ? "2π" : k === 0.5 ? "π/2" : "3π/2"]),
        yticks, xlabel: "direction θ from x", ylabel: "weight per unit angle",
      });
      s.clipped(() => {
        if (low < 0) s.line([0, 0], [TWO_PI, 0], { stroke: s.color("axis"), width: 1 });
        s.poly(K.theta.map((t, k) => [t, K.k[k]]), { stroke: seriesColor(1), width: 2.5, open: true });
        if (poisson) s.poly(poisson.theta.map((t, k) => [t, poisson.k[k]]), { stroke: s.color("ink"), width: 1.5, dash: [5, 4], open: true });
        if (dots) {
          dots.forEach((p) => s.line([p[0], 0], p, { stroke: seriesColor(0), width: 1 }));
          dots.forEach((p) => s.dot(p, { r: dots.length > 30 ? 2.5 : 4, fill: seriesColor(0) }));
        }
      });
    },
  });

  const poissonKey = el("span", { class: "key" }, el("i", { style: "background:var(--ink)" }), "Poisson kernel of the circle (dashed)");
  const dotsKey = el("span", { class: "key" }, el("i", { style: "background:var(--series-1)" }), "inscribed polygon: λᵢ / Δθᵢ at its vertices");

  function update() {
    state.x = clampX(state.x);
    compute();
    const { K, worst, poisson, kmin } = data, kind = KINDS.find((k) => k.value === state.kind);
    curveBox.node.style.display = state.kind === "chords" ? "none" : "";
    poissonKey.style.display = poisson ? "" : "none";
    dotsKey.style.display = data.dots ? "" : "none";
    const zero = (v) => fmt(Math.abs(v) < 5e-7 ? 0 : v);
    const totalNote = state.kind === "wachspress" ? ", twice the area of the polar dual of the domain about x"
      : state.kind === "meanvalue" ? ", the perimeter of the polar dual of the domain about x"
      : state.kind === "chords" ? " = π" : "";
    let html = `<p>${kind.label} kernel, weight per unit angle: w = ${kind.formula}.</p>` +
      `<p>Total weight ∫ w dθ = <b>${fmt(K.total)}</b>${totalNote}. The band and the plot show w divided by this number.</p>` +
      `<p>Linear precision: the average of the boundary points with this weight is ` +
      `<b>(${zero(K.moment[0])}, ${zero(K.moment[1])})</b> &nbsp;vs.&nbsp; x = (${fmt(state.x[0])}, ${fmt(state.x[1])}).</p>`;
    if (kmin < 0) html += `<p>The weight is negative in some directions (smallest value <b>${fmt(kmin)}</b>): there the band is drawn inside the boundary` +
      (state.curve ? `, and the curve around x runs backwards between two cusps` : ``) + `.</p>`;
    if (worst !== null) html += `<p>Inscribed polygon with ${N_VALUES[state.idx]} vertices: largest distance of its dots from the curve <b>${zero(worst)}</b>.</p>`;
    if (poisson) {
      const diff = Math.max(...K.k.map((v, i) => Math.abs(v - poisson.k[i])));
      html += `<p>Circle: largest difference from the Poisson kernel, the kernel of the harmonic interpolant: <b>${zero(diff)}</b>.</p>`;
    }
    readout.innerHTML = html;
    domain.redraw();
    plot.redraw();
  }

  const kinds = choiceGroup("Kernel", KINDS.map(({ value, label }) => ({ value, label })), state.kind,
    (v) => { state.kind = v; update(); });
  const shape = slider("Shape: ratio of the axes", { min: 1, max: 1.6, step: 0.05, value: state.a },
    (v) => (Math.abs(v - 1) < 1e-9 ? "1 (circle)" : fmt(v, 2)), (v) => { state.a = v; update(); });
  const nSlider = slider("Inscribed polygon", { min: 0, max: N_VALUES.length - 1, step: 1, value: state.idx },
    (i) => (N_VALUES[i] ? `${N_VALUES[i]} vertices` : "none"), (i) => { state.idx = i; update(); });
  const curveBox = checkbox("Show the closed curve around x (recipe 2)", state.curve, (v) => { state.curve = v; update(); });

  root.append(el("div", { class: "controls" }, kinds.node, shape.node, nSlider.node, curveBox.node),
    el("div", { class: "legend" },
      el("span", { class: "key" }, el("i", { style: "background:var(--series-2)" }), "kernel: weight per unit angle, divided by the total weight"),
      dotsKey, poissonKey),
    el("div", { class: "fig-split" }, left, right),
    el("p", { class: "hint" }, "Drag the point x."), readout);
  update();
}
