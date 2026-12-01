/**
 * bezierlimit.js — Figure 12r (added remark): a rational Bézier curve whose
 * weights tend to infinity.
 *
 * A cubic curve with control points b_0 … b_3 gets the weights s^{λ_a}. As
 * s → ∞ it tends to a curve that is read off from the lifted points
 * (a, λ_a): every upper edge of their convex hull contributes one piece, built
 * from the control points on that edge only (math/tropical.js). If all four
 * lifted points are corners of the hull, the limit is the control polygon;
 * three points on one edge give a conic arc; a point below the hull drops out.
 * This is the case of curves of the theorem of García-Puente, Sottile and Zhu.
 *
 * Left:  control polygon, the curve for the present s, and the limit.
 * Right: the lifted points and the upper edges of their hull.
 */

import { Stage, seriesColor } from "../ui/stage.js";
import { el, fmt, sub, slider, choiceGroup } from "../ui/widgets.js";
import { upperHullFaces, liftedBezier, faceCurve, bezierSamples, distanceToPolyline } from "../math/tropical.js";

const VIEW = { xmin: -0.4, xmax: 4.4, ymin: -0.5, ymax: 3.1 };
const PRESETS = [
  { key: "polygon", label: "(0, 1, 1, 0)", lambda: [0, 1, 1, 0] },
  { key: "conic", label: "(0, 1, 2, 0)", lambda: [0, 1, 2, 0] },
  { key: "conic2", label: "(0, 2, 1, 0)", lambda: [0, 2, 1, 0] },
  { key: "skip", label: "(0, −1, 1, 0)", lambda: [0, -1, 1, 0] },
  { key: "flat", label: "(0, 0, 0, 0)", lambda: [0, 0, 0, 0] },
];

export function initBezierLimit(root) {
  const state = { ctrl: [[0.2, 0.2], [0.9, 2.6], [3.0, 2.7], [3.9, 0.3]], lambda: PRESETS[0].lambda, logS: 1 };
  const left = el("div"), right = el("div");
  const readout = el("div", { class: "readout", "aria-live": "polite" });
  const faces = () => upperHullFaces(state.lambda);
  const limitPoints = (face, n = 120) => Array.from({ length: n + 1 }, (_, k) => faceCurve(state.ctrl, face, k / n));
  const curvePoints = (n = 600) => {
    const s = Math.pow(10, state.logS);
    return bezierSamples(state.lambda, s, n).map((x) => liftedBezier(state.ctrl, state.lambda, s, x));
  };

  const plane = new Stage(left, {
    view: VIEW, aspect: 0.75, maxHeight: 400,
    label: "Control polygon, the rational Bézier curve for the present weights, and its limit",
    draw(s) {
      const { ctrl } = state, F = faces(), used = new Set(F.flat());
      s.poly(ctrl, { stroke: s.color("axis"), width: 1.25, dash: [5, 4], open: true });
      // the curve first, so that the thinner limit stays visible on top of it
      s.poly(curvePoints(), { stroke: s.color("ink"), width: 5, open: true });
      F.forEach((f, k) => s.poly(limitPoints(f), { stroke: seriesColor(k + 1), width: 2, open: true }));
      ctrl.forEach((p, a) => {
        if (used.has(a)) s.knob(p, s.color("ink"), 6);
        else { s.dot(p, { r: 7, fill: s.color("surface"), stroke: s.color("ink"), width: 2 }); }
        s.text(p, sub("b", a), { dx: a < 2 ? -14 : 14, dy: p[1] > 1.5 ? -14 : 14, size: 14 });
      });
    },
  });
  plane.handles = () => state.ctrl.map((_, a) => ({
    pos: () => state.ctrl[a],
    drag: (q) => {
      state.ctrl[a] = [Math.max(VIEW.xmin + 0.2, Math.min(VIEW.xmax - 0.2, q[0])), Math.max(VIEW.ymin + 0.2, Math.min(VIEW.ymax - 0.2, q[1]))];
      update();
    },
  }));

  const lift = new Stage(right, {
    view: { xmin: -0.5, xmax: 3.5, ymin: -1.5, ymax: 2.6 }, equal: false, aspect: 0.75, maxHeight: 400,
    pad: { l: 34, r: 12, t: 30, b: 40 },
    label: "The lifted points (a, λ_a) and the upper edges of their convex hull",
    draw(s) {
      const { lambda } = state, F = faces(), used = new Set(F.flat());
      s.axes({ xticks: [0, 1, 2, 3].map((v) => [v, String(v)]), yticks: [-1, 0, 1, 2].map((v) => [v, String(v).replace("-", "−")]),
        xlabel: "index a of the control point", ylabel: "exponent λ" });
      F.forEach((f, k) => s.line([f[0], lambda[f[0]]], [f[f.length - 1], lambda[f[f.length - 1]]], { stroke: seriesColor(k + 1), width: 3.5 }));
      lambda.forEach((l, a) => {
        if (used.has(a)) s.knob([a, l], s.color("ink"), 6);
        else s.dot([a, l], { r: 7, fill: s.color("surface"), stroke: s.color("ink"), width: 2 });
        s.text([a, l], sub("b", a), { dy: -16, size: 13 });
      });
    },
  });

  function update() {
    const F = faces(), limit = F.flatMap((f) => limitPoints(f, 200));   // consecutive pieces share their end points
    let far = 0;
    for (const p of curvePoints(600)) far = Math.max(far, distanceToPolyline(p, limit));
    const piece = (f) => `${f.map((a) => `b<sub>${a}</sub>`).join(", ")}: ${f.length === 2 ? "a straight segment" : f.length === 3 ? "a conic arc" : "the cubic curve itself"}`;
    const dropped = [0, 1, 2, 3].filter((a) => !F.flat().includes(a));
    readout.innerHTML =
      `<p>Weights: ${state.lambda.map((l, a) => `w<sub>${a}</sub> = s<sup>${String(l).replace("-", "−")}</sup>`).join(", &nbsp;")}, with s = 10<sup>${fmt(state.logS, 1)}</sup>.</p>` +
      `<p>Pieces of the limit, one for each upper edge: ${F.map(piece).join("; &nbsp;")}.` +
      (dropped.length ? ` The control point ${dropped.map((a) => `b<sub>${a}</sub>`).join(", ")} lies below the hull and has no influence on the limit.` : "") + `</p>` +
      `<p>Largest distance from the curve to the limit: <b>${fmt(far)}</b>.</p>`;
    plane.redraw();
    lift.redraw();
  }

  const presets = choiceGroup("Exponents λ", PRESETS.map((p) => ({ value: p.key, label: p.label })), PRESETS[0].key,
    (k) => { state.lambda = PRESETS.find((p) => p.key === k).lambda; update(); });
  const scale = slider("Parameter s", { min: 0, max: 6, step: 0.1, value: state.logS },
    (v) => `10^${fmt(v, 1)}`, (v) => { state.logS = v; update(); });

  root.append(el("div", { class: "controls" }, presets.node, scale.node),
    el("div", { class: "fig-pair" },
      el("div", {}, el("div", { class: "plot-title" }, "The curve (thick) and its limit (coloured)"), left),
      el("div", {}, el("div", { class: "plot-title" }, "Lifted points and their upper hull"), right)),
    el("p", { class: "hint" }, "Increase s, choose other exponents, and drag the control points. A hollow point does not lie on the upper hull."),
    readout);
  update();
}
