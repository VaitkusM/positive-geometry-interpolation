/**
 * spatch.js — Figure 0i (added background): an S-patch (Loop and DeRose).
 *
 * Left: the domain, a regular polygon with the point x, shaded by the blending
 * function B_i(λ(x)) of the selected control point.
 * Right: the patch in space, seen from the side: the control points P_i (their
 * dots grow with the weight B_i at x), the control net, the images of the lines
 * drawn in the domain, the boundary curves and the point S(x). The domain lies
 * on the ground below the patch.
 * The control points start above the points Σ (i_k / d) p_k of the domain (their
 * footpoints, the counterpart of the Greville points of a Bézier curve), so
 * the patch is the graph of a function; dragging one changes its height.
 *
 * Options: the net of the footpoints in the domain, and, in place of the patch,
 * the graph of the blending function of the selected control point. This graph
 * is itself an S-patch: height 1 at the selected control point and 0 at the others.
 */

import { Stage, seriesColor, withAlpha } from "../ui/stage.js";
import { sequentialRGB } from "../ui/ramp.js";
import { isDark } from "../ui/theme.js";
import { el, fmt, sub, choiceGroup, checkbox } from "../ui/widgets.js";
import { regularPolygon, clampIntoConvex } from "../math/polygon.js";
import { wachspress, meanValue } from "../math/barycentric.js";
import { multiIndices, multinomial, bernstein, spatchPoint, deCasteljau, identityControl, controlCount } from "../math/spatch.js";

const STEP = 3;          // one sample of the shading per STEP css pixels
const TURN = 0.45;       // direction from which the patch is seen
const GROUND = -0.55;    // height at which the domain is drawn below the patch
const project = (v) => [v[0] * Math.cos(TURN) - v[1] * Math.sin(TURN), 0.45 * (v[0] * Math.sin(TURN) + v[1] * Math.cos(TURN)) + 0.9 * v[2]];
const RINGS = [0.25, 0.5, 0.75];

export function initSPatch(root) {
  const state = { n: 5, d: 2, kind: "wachspress", x: [0.25, 0.1], selected: 0, casteljau: false, net: true, show: "patch", pts: null, indices: null, base: null, z: null };
  const left = el("div", { class: "fig-main" }), right = el("div", { class: "fig-side wide" });
  const readout = el("div", { class: "readout", "aria-live": "polite" });
  const buffer = document.createElement("canvas");
  const coords = (x) => (state.kind === "wachspress" ? wachspress : meanValue)(state.pts, x);

  /** New polygon or depth: control points above Σ (i_k / d) p_k, at heights that form a dome. */
  function rebuild() {
    const { n, d } = state;
    state.pts = regularPolygon(n, 1, Math.PI / 2);
    state.indices = multiIndices(n, d);
    state.base = identityControl(state.indices, state.pts);
    state.z = state.indices.map((index) => {
      const f = index.map((v) => v / d);
      // a dome, with a small term that separates control points lying above the same point of the domain
      return 0.85 * (1 - f.reduce((a, v) => a + v * v, 0)) + 0.22 * f.reduce((a, v, k) => a + v * v * Math.sin(1.3 * k + 0.4), 0) + 0.12;
    });
    state.selected = Math.min(state.selected, state.indices.length - 1);
    state.x = clampIntoConvex(state.pts, state.x, 0.04);
  }
  const blending = () => state.show === "blending";
  // the control points that are drawn: those of the patch, or those of the graph of the selected
  // blending function, which stands on the ground (height 1 at the selected point, 0 at the others)
  const control = () => state.base.map((p, m) => [p[0], p[1], blending() ? GROUND + (m === state.selected ? 1 : 0) : state.z[m]]);
  /** The control net as lists of control point numbers: for every index j of sum d − 1, the n points j + e_k. */
  function netPanels() {
    const { n, d, indices } = state, key = new Map(indices.map((index, m) => [index.join(","), m]));
    return multiIndices(n, d - 1).map((j) => j.map((_, k) => { const up = [...j]; up[k] += 1; return key.get(up.join(",")); }));
  }
  /** Control points grouped by footpoint (several can lie above the same point of the domain). */
  function footGroups() {
    const groups = new Map();
    state.base.forEach((p, m) => {
      const k = Math.round(p[0] * 1e6) + "," + Math.round(p[1] * 1e6);
      if (!groups.has(k)) groups.set(k, { pos: p, members: [] });
      groups.get(k).members.push(m);
    });
    return [...groups.values()];
  }
  rebuild(); // before the stages are created: they draw at once

  /** The lines drawn in the domain: scaled copies of the polygon and the lines from its centre to the vertices. */
  function domainLines() {
    const lines = [], n = state.n;
    for (const t of RINGS) {
      const loop = [];
      for (let k = 0; k < n; k++) for (let s = 0; s < 12; s++) {
        const a = state.pts[k], b = state.pts[(k + 1) % n];
        loop.push([t * (a[0] + (s / 12) * (b[0] - a[0])), t * (a[1] + (s / 12) * (b[1] - a[1]))]);
      }
      loop.push(loop[0]);
      lines.push(loop);
    }
    for (let k = 0; k < n; k++) {
      const spoke = [];
      for (let s = 0; s <= 12; s++) spoke.push([(s / 12) * state.pts[k][0], (s / 12) * state.pts[k][1]]);
      lines.push(spoke);
    }
    return lines;
  }
  function boundaryCurves() {
    const out = [], n = state.n;
    for (let k = 0; k < n; k++) {
      const curve = [];
      for (let s = 0; s <= 24; s++) {
        const lam = new Array(n).fill(0);
        lam[k] = 1 - s / 24; lam[(k + 1) % n] = s / 24;
        curve.push(lam);
      }
      out.push(curve);
    }
    return out;
  }

  const domain = new Stage(left, {
    view: { xmin: -1.3, xmax: 1.3, ymin: -1.25, ymax: 1.35 }, aspect: 1, maxHeight: 360,
    label: "The domain polygon with the point x, shaded by the blending function of the selected control point",
    draw(s) {
      const { pts, indices } = state, one = [indices[state.selected]];
      const w = Math.ceil(s.width / STEP), h = Math.ceil(s.height / STEP);
      buffer.width = w; buffer.height = h;
      const bctx = buffer.getContext("2d"), img = bctx.createImageData(w, h);
      // the largest value of B_i is taken at the point with the coordinates i / d
      const peak = bernstein(one, one[0].map((v) => v / state.d))[0];
      for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
        const q = s.toWorld([(px + 0.5) * STEP, (py + 0.5) * STEP]);
        const lam = coords(q).map((v) => Math.max(0, Math.min(1, v)));
        const rgb = sequentialRGB(Math.min(1, bernstein(one, lam)[0] / peak));
        const o = 4 * (py * w + px);
        img.data[o] = rgb[0]; img.data[o + 1] = rgb[1]; img.data[o + 2] = rgb[2]; img.data[o + 3] = 255;
      }
      bctx.putImageData(img, 0, 0);
      const c = s.ctx;
      c.save();
      c.beginPath();
      pts.forEach((p, i) => { const t = s.toScreen(p); if (i) c.lineTo(t[0], t[1]); else c.moveTo(t[0], t[1]); });
      c.closePath();
      c.clip();
      c.imageSmoothingEnabled = true;
      c.drawImage(buffer, 0, 0, w * STEP, h * STEP);
      c.restore();
      domainLines().forEach((l) => s.poly(l, { stroke: withAlpha(s.color("ink-2"), state.net ? 0.2 : 0.45), width: 0.75, open: true }));
      if (state.net) netPanels().forEach((panel) => s.poly(panel.map((m) => state.base[m]), { stroke: s.color("ink"), width: 1.1 }));
      s.poly(pts, { stroke: s.color("ink"), width: 2 });
      pts.forEach((p, k) => {
        s.knob(p, seriesColor(k), 5.5);
        s.text(p, sub("p", k + 1), { dx: 17 * p[0], dy: -17 * p[1], size: 13 });
      });
      if (state.net) footGroups().forEach(({ pos, members }) => {
        s.dot(pos, { r: 4.5, fill: s.color("surface") });
        s.dot(pos, { r: 3.5, fill: seriesColor(3) });
        if (members.length > 1) s.text(pos, "×" + members.length, { dx: 13, dy: 11, size: 11, color: s.color("ink-2") });
      });
      // the point of the domain below the selected control point
      s.dot(state.base[state.selected], { r: 5, fill: s.color("surface"), stroke: s.color("ink"), width: 1.5 });
      s.knob(state.x, s.color("ink"), 6);
      s.text(state.x, "x", { dx: 12, dy: -12, size: 14 });
    },
  });
  domain.handles = () => [
    // a footpoint selects its control point; a footpoint shared by several steps through them
    ...(state.net ? footGroups().map(({ pos, members }) => ({
      pos: () => pos, drag: () => {},
      select: () => { state.selected = members[(members.indexOf(state.selected) + 1) % members.length]; update(); },
    })) : []),
    { pos: () => state.x, drag: (q) => { state.x = clampIntoConvex(state.pts, q, 0.04); update(); } },
  ];

  const patch = new Stage(right, {
    view: { xmin: -1.25, xmax: 1.25, ymin: -1.15, ymax: 1.3 }, aspect: 0.95, maxHeight: 400,
    label: "The S-patch in space with its control points and control net",
    draw(s) {
      const { n, d, indices, pts } = state, P = control(), lam = coords(state.x), B = bernstein(indices, lam);
      const at = (l) => project(spatchPoint(indices, P, l)), ground = (p) => project([p[0], p[1], GROUND]);
      // the domain on the ground, with x
      s.poly(pts.map(ground), { fill: s.color("fill-soft"), stroke: s.color("axis"), width: 1 });
      if (state.net) netPanels().forEach((panel) => s.poly(panel.map((m) => ground(state.base[m])), { stroke: withAlpha(s.color("ink-2"), 0.55), width: 0.75 }));
      pts.forEach((p, k) => s.dot(ground(p), { r: 3, fill: seriesColor(k) }));
      // the surface itself: small quadrilaterals, from back to front, lighter where they face the light
      const R = 8, M = 6 * n, grid = [];
      for (let j = 0; j <= R; j++) {
        const row = [];
        for (let a = 0; a < M; a++) {
          const k = Math.floor(a / 6), u = (a % 6) / 6, p = pts[k], q = pts[(k + 1) % n];
          let l;
          if (j === R) { l = new Array(n).fill(0); l[k] = 1 - u; l[(k + 1) % n] = u; } // on the boundary the coordinates are linear
          else l = coords([(j / R) * (p[0] + u * (q[0] - p[0])), (j / R) * (p[1] + u * (q[1] - p[1]))]);
          row.push(spatchPoint(indices, P, l));
        }
        grid.push(row);
      }
      const quads = [];
      for (let j = 0; j < R; j++) for (let a = 0; a < M; a++) {
        const c = [grid[j][a], grid[j][(a + 1) % M], grid[j + 1][(a + 1) % M], grid[j + 1][a]];
        const e = [0, 1, 2].map((t) => c[2][t] - c[0][t]), f = [0, 1, 2].map((t) => c[3][t] - c[1][t]);
        const nrm = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
        const facing = Math.abs(-0.35 * nrm[0] - 0.45 * nrm[1] + 0.82 * nrm[2]) / (Math.hypot(...nrm) || 1);
        quads.push({ c, facing, depth: c.reduce((s0, v) => s0 + v[0] * Math.sin(TURN) + v[1] * Math.cos(TURN), 0) });
      }
      quads.sort((a, b) => b.depth - a.depth);
      const one = [indices[state.selected]], peak = bernstein(one, one[0].map((v) => v / d))[0];
      for (const { c, facing } of quads) {
        // the graph of a blending function has the colours of the shading in the domain
        const value = blending() ? Math.min(1, Math.max(0, (c[0][2] + c[1][2] + c[2][2] + c[3][2]) / 4 - GROUND) / peak) : isDark() ? 0.25 : 0.12;
        const rgb = sequentialRGB(value, 0.8 + 0.2 * facing).join(",");
        s.poly(c.map(project), { fill: `rgba(${rgb},0.8)`, stroke: `rgba(${rgb},0.8)`, width: 0.6 });
      }
      // on it: images of the lines of the domain, and the boundary curves
      domainLines().forEach((l) => s.poly(l.map((q) => at(coords(q))), { stroke: withAlpha(seriesColor(0), 0.55), width: 1, open: true }));
      boundaryCurves().forEach((curve) => s.poly(curve.map(at), { stroke: seriesColor(0), width: 2.5, open: true }));
      // the control net: for every index j of sum d − 1, the polygon of the n points P_{j + e_k}
      const screen = P.map(project);
      netPanels().forEach((panel) => s.poly(panel.map((m) => screen[m]), { stroke: withAlpha(s.color("ink-2"), 0.6), width: 0.9 }));
      const point = spatchPoint(indices, P, lam), image = project(point);
      s.line(ground(state.x), image, { stroke: s.color("ink-2"), width: 1, dash: [3, 3] });
      s.dot(ground(state.x), { r: 3.5, fill: s.color("ink") });
      if (state.casteljau && d > 1) {
        // the last step: S(x) is the average, with the weights λ, of the n points of the level before
        const levels = deCasteljau(n, d, P, lam), last = levels[d - 1].points.map(project), col = seriesColor(1);
        for (let r = 1; r < d - 1; r++) levels[r].points.forEach((p) => s.dot(project(p), { r: 2.5, fill: withAlpha(col, 0.7) }));
        s.poly(last, { fill: withAlpha(col, 0.18), stroke: col, width: 1.75 });
        last.forEach((p) => s.line(p, image, { stroke: withAlpha(col, 0.8), width: 1 }));
        last.forEach((p, k) => s.dot(p, { r: 2 + 7 * Math.sqrt(lam[k]), fill: col }));
      }
      // control points: the area of a dot is proportional to its weight B_i(λ(x))
      screen.forEach((p, m) => {
        const chosen = m === state.selected;
        s.dot(p, { r: 2.5 + 9 * Math.sqrt(B[m]) + (chosen ? 2.5 : 1.5), fill: chosen ? s.color("ink") : s.color("surface") });
        s.dot(p, { r: 2.5 + 9 * Math.sqrt(B[m]), fill: seriesColor(3) });
      });
      s.knob(image, s.color("ink"), 5);
      s.text(image, blending() ? "B(x)" : "S(x)", { dx: 14, dy: -12, size: 13 });
    },
  });
  patch.handles = () => state.indices.map((_, m) => ({
    pos: () => project(control()[m]),
    select: () => { state.selected = m; update(); },
    drag: (q) => {
      if (blending()) return; // the heights of this graph are fixed: 1 and 0
      // only the height changes
      const p = state.base[m], zero = project([p[0], p[1], 0])[1];
      state.z[m] = Math.max(GROUND + 0.1, Math.min(1.35, (q[1] - zero) / 0.9));
      update();
    },
  }));

  function update() {
    const { n, d, indices } = state, lam = coords(state.x), B = bernstein(indices, lam), i = indices[state.selected];
    const point = spatchPoint(indices, control(), lam), feet = footGroups().length;
    const power = i.map((v, k) => (v === 0 ? "" : `λ<sub>${k + 1}</sub>` + (v > 1 ? `<sup>${v}</sup>` : ""))).filter(Boolean).join(" ");
    const special = n === 3 ? ` For a triangle this is a Bézier triangle of degree ${d}.`
      : n === 4 && state.kind === "wachspress" ? ` For a square with Wachspress coordinates this is a tensor product Bézier patch of degree (${d}, ${d}).` : ``;
    readout.innerHTML = `<p>${n} sides, depth ${d}: <b>${controlCount(n, d)}</b> control points, one for each way to write ${d} as a sum of ${n} whole numbers ≥ 0.${special}</p>` +
      `<p>Selected control point: i = (${i.join(", ")}), above the white point of the domain. Its blending function is ` +
      `B<sub>i</sub> = ${multinomial(i) > 1 ? multinomial(i) + " " : ""}${power} = <b>${fmt(B[state.selected])}</b> at x (shading on the left).</p>` +
      (state.net ? `<p>Footpoints (the net in the domain): the control point with index i lies above Σ (i<sub>k</sub> / ${d}) p<sub>k</sub>` +
        (feet < indices.length ? `; the ${indices.length} control points have <b>${feet}</b> different footpoints, and a shared one shows the number of its control points` : ``) + `.</p>` : ``) +
      (blending() ? `<p>On the right: the graph of B<sub>i</sub>. It is the S-patch with height 1 at the selected control point and 0 at the others.</p>` : ``) +
      `<p>Σ B<sub>i</sub> = <b>${fmt(B.reduce((a, b) => a + b, 0))}</b>, &nbsp; ` + (blending() ? `Σ B<sub>i</sub> × (footpoint of i) = <b>(${fmt(point[0], 2)}, ${fmt(point[1], 2)})</b> = x.</p>`
        : `S(x) = Σ B<sub>i</sub> P<sub>i</sub> = <b>(${fmt(point[0], 2)}, ${fmt(point[1], 2)}, ${fmt(point[2], 2)})</b> above x = (${fmt(state.x[0], 2)}, ${fmt(state.x[1], 2)}).</p>`);
    domain.redraw();
    patch.redraw();
  }

  const sides = choiceGroup("Sides n", [3, 4, 5, 6].map((v) => ({ value: v, label: String(v) })), state.n, (v) => { state.n = v; rebuild(); update(); });
  const depth = choiceGroup("Depth d", [1, 2, 3].map((v) => ({ value: v, label: String(v) })), state.d, (v) => { state.d = v; rebuild(); update(); });
  const kinds = choiceGroup("Coordinates", [{ value: "wachspress", label: "Wachspress" }, { value: "meanvalue", label: "Mean value" }],
    state.kind, (v) => { state.kind = v; update(); });
  const steps = checkbox("Show the last step of de Casteljau’s algorithm", state.casteljau, (v) => { state.casteljau = v; update(); });
  const shown = choiceGroup("In space", [{ value: "patch", label: "The patch" }, { value: "blending", label: "Blending function of the selected point" }],
    state.show, (v) => { state.show = v; update(); });
  const net = checkbox("Show the footpoints (“Greville” net) in the domain", state.net, (v) => { state.net = v; update(); });
  root.append(el("div", { class: "controls" }, sides.node, depth.node, kinds.node, shown.node, net.node, steps.node),
    el("div", { class: "fig-split" }, left, right),
    el("p", { class: "hint" }, "Drag the point x. Click a control point, or its footpoint in the domain, to select it; drag a control point of the patch up or down to change its height."), readout);
  update();
}
