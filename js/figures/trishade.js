/**
 * trishade.js — Figure 0b (added background): barycentric interpolation on a
 * triangle in its usual form.
 *
 * Three views of the same weights λ_i(x) = A_i(x)/A:
 *   "Areas"                   the point x cuts the triangle into three pieces;
 *       the piece opposite the corner p_i wears the colour of p_i, and its
 *       share A_i/A of the whole area is the coordinate λ_i (the rule of the
 *       segment, Figure 0a, one dimension up);
 *   "Blend of three colours"  every point of the triangle is painted with the
 *       average of the three corner colours, weighted by its coordinates
 *       (this is how colours given at the corners are spread over a triangle);
 *   "One coordinate"          the triangle is shaded by λ of the selected
 *       corner, with its level lines λ = 1/4, 1/2, 3/4. They are parallel to
 *       the opposite side, because λ_i is a linear function.
 */

import { Stage, seriesColor, withAlpha } from "../ui/stage.js";
import { sequentialRGB } from "../ui/ramp.js";
import { el, fmt, sub, makeBars, choiceGroup } from "../ui/widgets.js";
import { centroid, lerp, triArea } from "../math/polygon.js";
import { triangleAreas, combine } from "../math/barycentric.js";
import { attachPolygonHandles } from "./common.js";

const VIEW = { xmin: -1.7, xmax: 1.7, ymin: -1.25, ymax: 1.35 };
const STEP = 3; // one sample per STEP css pixels

const rgbOf = (hex) => { const v = parseInt(hex.slice(1), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; };

export function initTriShade(root) {
  const state = { pts: [[-1.2, -0.55], [1.25, -0.9], [0.35, 1.05]], x: [0.15, -0.15], selected: 0, mode: "areas" };
  const box = el("div", { class: "fig-main" }), side = el("div", { class: "fig-side" });
  const readout = el("div", { class: "readout", "aria-live": "polite" });
  const swatch = el("span", { style: "display:inline-block;width:1.6em;height:1em;vertical-align:-0.15em;border:1px solid var(--border);border-radius:3px" });
  const updateBars = makeBars(side);
  side.append(readout);
  const buffer = document.createElement("canvas"); // off-screen

  /** Paint the triangle pixel by pixel from the coordinates of each pixel. */
  function paint(s) {
    const w = Math.ceil(s.width / STEP), h = Math.ceil(s.height / STEP);
    buffer.width = w;
    buffer.height = h;
    const bctx = buffer.getContext("2d"), img = bctx.createImageData(w, h);
    const [p0, p1, p2] = state.pts, A = triArea(p0, p1, p2);
    const cols = [0, 1, 2].map((i) => rgbOf(seriesColor(i)));
    for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
      const q = s.toWorld([(px + 0.5) * STEP, (py + 0.5) * STEP]);
      // (clamped: the picture is clipped to the triangle below, the rim pixels lie just outside)
      const l = [triArea(q, p1, p2) / A, triArea(q, p2, p0) / A, triArea(q, p0, p1) / A].map((v) => Math.max(0, Math.min(1, v)));
      const rgb = state.mode === "blend"
        ? [0, 1, 2].map((k) => Math.round(l[0] * cols[0][k] + l[1] * cols[1][k] + l[2] * cols[2][k]))
        : sequentialRGB(l[state.selected]);
      const o = 4 * (py * w + px);
      img.data[o] = rgb[0]; img.data[o + 1] = rgb[1]; img.data[o + 2] = rgb[2]; img.data[o + 3] = 255;
    }
    bctx.putImageData(img, 0, 0);
    const c = s.ctx;
    c.save();
    c.beginPath();
    state.pts.forEach((p, i) => { const t = s.toScreen(p); if (i) c.lineTo(t[0], t[1]); else c.moveTo(t[0], t[1]); });
    c.closePath();
    c.clip();
    c.imageSmoothingEnabled = true;
    c.drawImage(buffer, 0, 0, w * STEP, h * STEP);
    c.restore();
  }

  const stage = new Stage(box, {
    view: VIEW, aspect: 0.78,
    label: "Triangle with draggable corners and a draggable point x, painted by barycentric interpolation",
    draw(s) {
      const { pts, x, selected: i, mode } = state;
      if (mode === "areas") {
        s.poly(pts, { fill: s.color("surface") });
        for (let n = 0; n < 3; n++) {
          // the piece opposite p_n, in the colour of p_n
          const piece = [x, pts[(n + 1) % 3], pts[(n + 2) % 3]];
          s.poly(piece, { fill: withAlpha(seriesColor(n), 0.45), stroke: s.color("surface"), width: 2 });
          if (Math.abs(triArea(...piece)) > 0.07) s.text(centroid(piece), sub("A", n), { size: 14 });
        }
        pts.forEach((p, n) => s.line(x, p, { stroke: seriesColor(n), width: 1.25, dash: [4, 3] }));
      } else paint(s);
      if (mode === "one") {
        const j = (i + 1) % 3, k = (i + 2) % 3;
        for (const v of [0.25, 0.5, 0.75]) {
          const a = lerp(pts[j], pts[i], v), b = lerp(pts[k], pts[i], v);
          s.line(a, b, { stroke: s.color("ink"), width: 1, dash: [4, 3] });
          s.text(lerp(a, b, 0.22), fmt(v, 2), { size: 11 });
        }
      }
      s.poly(pts, { stroke: s.color("ink"), width: 2 });
      const c = centroid(pts);
      pts.forEach((p, n) => {
        s.knob(p, seriesColor(n), mode === "one" && n === i ? 8 : 6);
        const d = [p[0] - c[0], p[1] - c[1]], l = Math.hypot(...d);
        s.text(p, sub("p", n), { dx: (18 * d[0]) / l, dy: (-18 * d[1]) / l, size: 14, weight: mode === "one" && n === i ? 700 : 500 });
      });
      s.knob(x, s.color("ink"), 6);
      s.text(x, "x", { dx: 12, dy: -12, size: 14 });
    },
  });

  function update() {
    const { pts, x, selected, mode } = state;
    const { A, Ai } = triangleAreas(...pts, x);
    const lam = Ai.map((a) => a / A), back = combine(lam, pts);
    updateBars(lam, mode === "one" ? selected : -1);
    const cols = [0, 1, 2].map((i) => rgbOf(seriesColor(i)));
    const mix = [0, 1, 2].map((k) => Math.round(lam[0] * cols[0][k] + lam[1] * cols[1][k] + lam[2] * cols[2][k]));
    swatch.style.background = `rgb(${mix.join(",")})`;
    readout.innerHTML =
      `<p>λ<sub>i</sub> = A<sub>i</sub> / A: &nbsp; ${lam.map((v, i) => `${fmt(Ai[i])} / ${fmt(A)} = <b>${fmt(v)}</b>`).join(", &nbsp; ")}</p>` +
      `<p>Σ λ<sub>i</sub> = <b>${fmt(lam[0] + lam[1] + lam[2])}</b>, &nbsp; Σ λ<sub>i</sub> p<sub>i</sub> = ` +
      `<b>(${fmt(back[0])}, ${fmt(back[1])})</b> &nbsp;vs.&nbsp; x = (${fmt(x[0])}, ${fmt(x[1])})</p>` +
      (mode === "blend" ? `<p>Colour at x: the corner colours mixed in these proportions &nbsp;</p>` : "");
    if (mode === "blend") readout.lastElementChild.append(swatch);
    stage.redraw();
  }

  attachPolygonHandles(stage, state, { bounds: VIEW, onChange: update, margin: 0.02 });
  const modes = choiceGroup("Show",
    [{ value: "areas", label: "Areas" }, { value: "blend", label: "Blend of three colours" },
      { value: "one", label: "One coordinate" }], state.mode,
    (v) => { state.mode = v; update(); });
  root.append(el("div", { class: "controls" }, modes.node),
    el("div", { class: "fig-split" }, box, side),
    el("p", { class: "hint" }, "Drag the corners or the point x. In the last view, click a corner to select its coordinate."));
  update();
}
