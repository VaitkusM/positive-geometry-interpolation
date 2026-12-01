/**
 * tropsegment.js — Figure 12o (added remark): the tropical limit in one variable.
 *
 * For the segment [a, b] = [0, 1] and a point x in it, the tropical function is
 *     T(t) = max((x − a)·t, (x − b)·t),
 * a "V" with the slopes x − a > 0 and x − b < 0. The area under exp(−T) is
 * 1/(x − a) on the right and 1/(b − x) on the left: the two pole weights of
 * Figure 1. Their sum is the canonical function of the segment, and their
 * shares are the weights of linear interpolation.
 *
 * The slider rounds the V off to F_ε(t) = ε·log(e^{(x−a)t/ε} + e^{(x−b)t/ε}).
 * The area becomes (ε/(b−a))·B(εu, ε(1−u)), a Beta function, and each point t
 * is divided between the two end points by the weights σ_a, σ_b. The two
 * shares do not change: with two nodes barycentric coordinates are unique.
 */

import { Stage, seriesColor, withAlpha } from "../ui/stage.js";
import { el, fmt, slider } from "../ui/widgets.js";
import { segmentSoft, segmentStringy } from "../math/tropical.js";

const A = 0, B = 1;          // the segment
const T_MAX = 12;            // visible range of t
const EPS_MIN = 0.02, EPS_MAX = 4;
const epsOf = (u) => (u <= 0 ? 0 : EPS_MIN * Math.pow(EPS_MAX / EPS_MIN, u));

/** The areas ∫ σ_a e^{−F} dt and ∫ σ_b e^{−F} dt (Simpson's rule on a long interval). */
function areas(x, eps) {
  if (!(eps > 0)) return [1 / (x - A), 1 / (B - x)];
  const lo = -45 / (B - x), hi = 45 / (x - A), N = 6000, h = (hi - lo) / N;
  let sa = 0, sb = 0;
  for (let k = 0; k <= N; k++) {
    const f = segmentSoft(A, B, x, lo + k * h, eps), w = (k === 0 || k === N ? 1 : k % 2 ? 4 : 2) * Math.exp(-f.value);
    sa += w * f.sigma[0]; sb += w * f.sigma[1];
  }
  return [(sa * h) / 3, (sb * h) / 3];
}

export function initTropSegment(root) {
  const state = { x: 0.3, eps: 0 };
  const topBox = el("div"), botBox = el("div");
  const readout = el("div", { class: "readout", "aria-live": "polite" });
  const pad = { l: 34, r: 12, t: 14, b: 40 };
  const xticks = [-12, -8, -4, 0, 4, 8, 12].map((v) => [v, String(v).replace("-", "−")]);
  const sample = (f, n = 480) => Array.from({ length: n + 1 }, (_, k) => {
    const t = -T_MAX + (2 * T_MAX * k) / n;
    return [t, f(t)];
  });

  const top = new Stage(topBox, {
    view: { xmin: -T_MAX, xmax: T_MAX, ymin: 0, ymax: 4 }, equal: false, aspect: 0.3, maxHeight: 210, pad,
    label: "The tropical function T, a V with two slopes, and its smooth version",
    draw(s) {
      const { x, eps } = state;
      s.axes({ xticks, yticks: [0, 1, 2, 3, 4].map((v) => [v, String(v)]), xlabel: "t" });
      s.clipped(() => {
        // the two linear pieces, continued as thin lines, and their maximum
        s.line([-T_MAX, (x - A) * -T_MAX], [T_MAX, (x - A) * T_MAX], { stroke: withAlpha(seriesColor(0), 0.6), width: 1 });
        s.line([-T_MAX, (x - B) * -T_MAX], [T_MAX, (x - B) * T_MAX], { stroke: withAlpha(seriesColor(1), 0.6), width: 1 });
        s.poly([[0, 0], [T_MAX, (x - A) * T_MAX]], { stroke: seriesColor(0), width: eps > 0 ? 1.5 : 3, open: true });
        s.poly([[0, 0], [-T_MAX, (x - B) * -T_MAX]], { stroke: seriesColor(1), width: eps > 0 ? 1.5 : 3, open: true });
        if (eps > 0) s.poly(sample((t) => segmentSoft(A, B, x, t, eps).value), { stroke: s.color("ink"), width: 2.5, open: true });
      });
      // labels on the two lines, at height 3 or at three quarters of the visible range
      const ta = Math.min(0.75 * T_MAX, 3 / (x - A)), tb = Math.min(0.75 * T_MAX, 3 / (B - x));
      s.text([ta, (x - A) * ta], "(x − a)·t", { dx: -34, dy: -8, size: 12 });
      s.text([-tb, (B - x) * tb], "(x − b)·t", { dx: 36, dy: -8, size: 12 });
    },
  });

  const bottom = new Stage(botBox, {
    view: { xmin: -T_MAX, xmax: T_MAX, ymin: 0, ymax: 1.05 }, equal: false, aspect: 0.3, maxHeight: 210, pad,
    label: "The function exp(−F), with the area under it divided between the two end points",
    draw(s) {
      const { x, eps } = state;
      s.axes({ xticks, yticks: [0, 0.5, 1].map((v) => [v, String(v)]), xlabel: "t" });
      s.clipped(() => {
        // two stacked bands: σ_a·exp(−F) below, σ_b·exp(−F) above it
        const pts = sample((t) => t).map(([t]) => {
          const f = segmentSoft(A, B, x, t, eps), e = Math.exp(-f.value);
          return [t, f.sigma[0] * e, e];
        });
        const lower = pts.map((p) => [p[0], p[1]]), upper = pts.map((p) => [p[0], p[2]]);
        s.poly([[-T_MAX, 0], ...lower, [T_MAX, 0]], { fill: withAlpha(seriesColor(0), 0.55) });
        s.poly([...lower, ...upper.slice().reverse()], { fill: withAlpha(seriesColor(1), 0.55) });
        s.poly(upper, { stroke: s.color("ink"), width: 2, open: true });
      });
      s.text([T_MAX * 0.45, 0.5], "for a", { size: 12, color: s.color("ink") });
      s.text([-T_MAX * 0.45, 0.5], "for b", { size: 12, color: s.color("ink") });
    },
  });

  function update() {
    const { x, eps } = state;
    const [sa, sb] = areas(x, eps), total = sa + sb;
    const closed = segmentStringy(A, B, x, eps);
    readout.innerHTML =
      `<table><thead><tr><th></th><th>area for a</th><th>area for b</th><th>total</th></tr></thead><tbody>` +
      `<tr><td>ε = ${eps > 0 ? fmt(eps, 2) : "0"}</td><td><b>${fmt(sa)}</b></td><td><b>${fmt(sb)}</b></td><td><b>${fmt(total)}</b></td></tr>` +
      `<tr><td>ε = 0: the pole weights</td><td>1/(x − a) = ${fmt(1 / (x - A))}</td><td>1/(b − x) = ${fmt(1 / (B - x))}</td><td>${fmt(1 / (x - A) + 1 / (B - x))}</td></tr>` +
      `</tbody></table>` +
      `<p>Shares of the area: <b>${fmt(sa / total)}</b> for a and <b>${fmt(sb / total)}</b> for b. ` +
      `Linear interpolation at x = ${fmt(x, 2)}: ${fmt((B - x) / (B - A))} and ${fmt((x - A) / (B - A))}.` +
      (eps > 0 ? ` &nbsp; Total area from the Beta function: ${fmt(closed)}.` : "") + `</p>`;
    top.redraw();
    bottom.redraw();
  }

  const point = slider("Point x in [a, b] = [0, 1]", { min: 0.08, max: 0.92, step: 0.01, value: state.x },
    (v) => fmt(v, 2), (v) => { state.x = v; update(); });
  const smooth = slider("Smoothing ε", { min: 0, max: 1, step: 0.01, value: 0 },
    (u) => (u <= 0 ? "0 (tropical)" : fmt(epsOf(u), 2)), (u) => { state.eps = epsOf(u); update(); });

  root.append(el("div", { class: "controls" }, point.node, smooth.node),
    el("div", { class: "plot-title" }, "The function T(t): the larger of two linear functions"), topBox,
    el("div", { class: "plot-title" }, "exp(−T), and the area under it"),
    el("div", { class: "legend" },
      el("span", { class: "key" }, el("i", { style: "background:var(--series-1); height:8px" }), "part of the area that belongs to a"),
      el("span", { class: "key" }, el("i", { style: "background:var(--series-2); height:8px" }), "part that belongs to b")),
    botBox, readout);
  update();
}
