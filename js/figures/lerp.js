/**
 * lerp.js — Figure 0a (added background): linear interpolation on a segment
 * in its usual form,  f(x) = (1 − t) f(a) + t f(b),  t = (x − a)/(b − a).
 *
 * The plot shows the two data points, the straight graph between them and the
 * interpolated value at x. Under the axis the segment [a, b] is cut at x into
 * two pieces: the piece from x to b, drawn in the colour of a, has the length
 * λ_a (b − a), and the piece from a to x, in the colour of b, the length
 * λ_b (b − a). The weight of an end point is the share of the piece on the
 * OTHER side of x (the rule of the lever).
 */

import { Stage, seriesColor } from "../ui/stage.js";
import { el, fmt } from "../ui/widgets.js";

const X_RANGE = [0, 10];   // visible range of the abscissa
const F_RANGE = [-1.5, 5];   // visible range of the values (the strip below 0 holds the two pieces)
const GAP = 0.8;           // minimum b − a
const STRIP = -0.6;        // height at which the two pieces are drawn

export function initLerp(root) {
  const state = { a: 2, b: 8.5, fa: 1.2, fb: 4, x: 4.6 };
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const fixX = () => { state.x = clamp(state.x, state.a, state.b); };

  const box = el("div", { class: "fig-main" }), side = el("div", { class: "fig-side" });
  const readout = el("div", { class: "readout", "aria-live": "polite" });
  // two bars, labelled by the end points (the shared bar widget numbers its bars)
  const bar = (name, colour) => {
    const fill = el("div", { class: "bar-fill", style: `background:var(--series-${colour})` });
    const value = el("span", { class: "bar-value" });
    const row = el("div", { class: "bar-row", role: "row" },
      el("span", { class: "bar-label", html: `λ<sub>${name}</sub>` }), el("div", { class: "bar-track" }, fill), value);
    return { row, set(v) { fill.style.width = (100 * v).toFixed(2) + "%"; value.textContent = fmt(v); } };
  };
  const barA = bar("a", 1), barB = bar("b", 2);
  side.append(el("div", { class: "bars", role: "table", "aria-label": "The two weights" }, barA.row, barB.row), readout);
  root.append(el("div", { class: "fig-split" }, box, side),
    el("p", { class: "hint" }, "Drag the two data points and the point x."));

  const stage = new Stage(box, {
    view: { xmin: X_RANGE[0], xmax: X_RANGE[1], ymin: F_RANGE[0], ymax: F_RANGE[1] },
    equal: false, aspect: 0.55, maxHeight: 330, pad: { l: 34, r: 12, t: 22, b: 26 },
    label: "Linear interpolation between two draggable data points, with the segment cut at x into two pieces",
    draw(s) {
      const { a, b, fa, fb, x } = state;
      const t = (x - a) / (b - a), fx = (1 - t) * fa + t * fb;
      s.axes({ xticks: [0, 2, 4, 6, 8, 10].map((v) => [v, String(v)]),
        yticks: [0, 1, 2, 3, 4, 5].map((v) => [v, String(v)]), ylabel: "f" });
      s.line([X_RANGE[0], 0], [X_RANGE[1], 0], { stroke: s.color("axis"), width: 1 });
      // guides from the axis to the data points and to the interpolated value
      s.line([a, STRIP], [a, fa], { stroke: seriesColor(0), width: 1, dash: [4, 4] });
      s.line([b, STRIP], [b, fb], { stroke: seriesColor(1), width: 1, dash: [4, 4] });
      s.line([x, STRIP], [x, fx], { stroke: s.color("ink-2"), width: 1 });
      // the interpolant
      s.line([a, fa], [b, fb], { stroke: s.color("ink"), width: 2 });
      // the two pieces: [x, b] belongs to a, [a, x] belongs to b
      s.line([x, STRIP], [b, STRIP], { stroke: seriesColor(0), width: 7 });
      s.line([a, STRIP], [x, STRIP], { stroke: seriesColor(1), width: 7 });
      if (b - x > 1.3) s.text([(x + b) / 2, STRIP], "b − x", { dy: 15, size: 12 });
      if (x - a > 1.3) s.text([(a + x) / 2, STRIP], "x − a", { dy: 15, size: 12 });
      s.knob([a, fa], seriesColor(0));
      s.knob([b, fb], seriesColor(1));
      s.knob([x, fx], s.color("ink"), 5);
      s.knob([x, 0], s.color("ink"));
      s.text([a, fa], "f(a)", { dy: -18 });
      s.text([b, fb], "f(b)", { dy: -18 });
      s.text([x, fx], "f(x)", { dy: -16 });
      s.text([a, 0], "a", { dy: -11, dx: -11 });
      s.text([b, 0], "b", { dy: -11, dx: 11 });
      s.text([x, 0], "x", { dy: -13, dx: 12 });
    },
  });

  function update() {
    const { a, b, fa, fb, x } = state;
    const t = (x - a) / (b - a);
    barA.set(1 - t);
    barB.set(t);
    readout.innerHTML =
      `<p>t = (x − a)/(b − a) = <b>${fmt(t)}</b></p>` +
      `<p>λ<sub>a</sub> = 1 − t = (b − x)/(b − a) = <b>${fmt(1 - t)}</b>` +
      `<br>λ<sub>b</sub> = t = (x − a)/(b − a) = <b>${fmt(t)}</b></p>` +
      `<p>f(x) = λ<sub>a</sub> f(a) + λ<sub>b</sub> f(b) = ${fmt(1 - t)} · ${fmt(fa, 2)} + ${fmt(t)} · ${fmt(fb, 2)} = ` +
      `<b>${fmt((1 - t) * fa + t * fb)}</b></p>` +
      `<p>λ<sub>a</sub> a + λ<sub>b</sub> b = <b>${fmt((1 - t) * a + t * b)}</b> &nbsp;vs.&nbsp; x = ${fmt(x)}</p>`;
    stage.redraw();
  }

  stage.handles = () => [
    { pos: () => [state.a, state.fa],
      drag: (q) => {
        state.a = clamp(q[0], X_RANGE[0] + 0.4, state.b - GAP);
        state.fa = clamp(q[1], 0.2, F_RANGE[1] - 0.6);
        fixX(); update();
      } },
    { pos: () => [state.b, state.fb],
      drag: (q) => {
        state.b = clamp(q[0], state.a + GAP, X_RANGE[1] - 0.4);
        state.fb = clamp(q[1], 0.2, F_RANGE[1] - 0.6);
        fixX(); update();
      } },
    { pos: () => [state.x, 0], drag: (q) => { state.x = q[0]; fixX(); update(); } },
  ];
  update();
}
