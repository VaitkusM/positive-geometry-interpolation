/**
 * simplexmap.js — Figure 0d (added background): generalised barycentric
 * coordinates as a map of the polygon into a simplex.
 *
 * The n coordinates of x are a point λ(x) of the simplex with corners
 * e_0 … e_{n−1}. In the picture the corner e_i is drawn above the vertex p_i,
 * at a height z_i, so that the map e_i ↦ p_i of the simplex onto the polygon
 * is the vertical projection. Linear precision then says that λ(x) lies above
 * x, at the height Σ λ_i z_i: the image of the polygon is a surface inside the
 * simplex that is seen as the polygon from above.
 *
 * For n = 3 the simplex is a triangle and the surface is all of it; for n = 4
 * it is a tetrahedron; for n ≥ 5 the simplex has more than three dimensions
 * and the picture is its projection to space.
 *
 * The vertical segment through x inside the simplex consists of (the images
 * of) all non-negative coordinates of x; see coordinateRange in barycentric.js.
 */

import { Stage, seriesColor, withAlpha } from "../ui/stage.js";
import { sequentialRGB } from "../ui/ramp.js";
import { isDark } from "../ui/theme.js";
import { el, fmt, sub, choiceGroup, slider } from "../ui/widgets.js";
import { centroid, triArea, mod } from "../math/polygon.js";
import { wachspress, meanValue, combine, coordinateRange } from "../math/barycentric.js";
import { defaultPolygon, attachPolygonHandles } from "./common.js";

const HEIGHTS = { 3: [1.0, 0.3, 0.65], 4: [1.0, 0.15, 1.0, 0.15], 5: [1.0, 0.15, 0.8, 0.1, 0.6], 6: [1.0, 0.1, 0.9, 0.2, 1.0, 0.15] };
const GROUND = -0.75;   // height at which the polygon is drawn below the simplex
const RINGS = [0.25, 0.5, 0.75];
const DOMAIN = { xmin: -1.45, xmax: 1.45, ymin: -1.4, ymax: 1.5 };

export function initSimplexMap(root) {
  const figure = root.closest("figure");
  const state = { n: Number(figure?.dataset.sides) || 4, kind: "wachspress", x: [0.2, 0.1], turn: (250 * Math.PI) / 180, pts: null, z: null };
  const left = el("div", { class: "fig-main" }), right = el("div", { class: "fig-side wide" });
  const readout = el("div", { class: "readout", "aria-live": "polite" });
  const coords = (x) => (state.kind === "wachspress" ? wachspress : meanValue)(state.pts, x);
  const project = (v) => {
    const c = Math.cos(state.turn), s = Math.sin(state.turn);
    return [v[0] * c - v[1] * s, 0.42 * (v[0] * s + v[1] * c) + 0.85 * v[2]];
  };
  const depth = (v) => v[0] * Math.sin(state.turn) + v[1] * Math.cos(state.turn); // larger = farther from the viewer
  function rebuild() {
    state.pts = defaultPolygon(state.n);
    state.z = HEIGHTS[state.n];
    state.x = [0.2, 0.1];
  }
  rebuild(); // before the stages are created: they draw at once

  /** The point of the simplex that belongs to the coordinates λ, as drawn: above Σ λ_i p_i at the height Σ λ_i z_i. */
  const lift = (lam) => { const q = combine(lam, state.pts); return [q[0], q[1], lam.reduce((a, l, i) => a + l * state.z[i], 0)]; };
  /** Coordinates of the point at the fraction t between the centre and the boundary point (edge k, parameter u). */
  function at(t, k, u) {
    const { pts, n } = state;
    if (t >= 1) { const l = new Array(n).fill(0); l[k] = 1 - u; l[(k + 1) % n] = u; return l; } // linear on the edges
    const c = centroid(pts), a = pts[k], b = pts[(k + 1) % n];
    return coords([c[0] + t * (a[0] + u * (b[0] - a[0]) - c[0]), c[1] + t * (a[1] + u * (b[1] - a[1]) - c[1])]);
  }
  /** The lines drawn in the polygon and on the surface, as lists of coordinates. */
  function gridLines() {
    const { n } = state, lines = [];
    for (const t of RINGS) {
      const loop = [];
      for (let k = 0; k < n; k++) for (let s = 0; s < 10; s++) loop.push(at(t, k, s / 10));
      loop.push(loop[0]);
      lines.push(loop);
    }
    for (let k = 0; k < n; k++) { const spoke = []; for (let s = 0; s <= 10; s++) spoke.push(at(s / 10, k, 0)); lines.push(spoke); }
    return lines;
  }

  const domain = new Stage(left, {
    view: DOMAIN, aspect: 1, maxHeight: 360,
    label: "The polygon with the point x",
    draw(s) {
      const { pts, x } = state, c = centroid(pts);
      s.poly(pts, { fill: s.color("fill-soft") });
      gridLines().forEach((l) => s.poly(l.map((lam) => combine(lam, pts)), { stroke: withAlpha(s.color("ink-2"), 0.4), width: 0.75, open: true }));
      s.poly(pts, { stroke: s.color("ink"), width: 2 });
      pts.forEach((p, i) => {
        s.knob(p, seriesColor(i), 6);
        const d = [p[0] - c[0], p[1] - c[1]], len = Math.hypot(...d) || 1;
        s.text(p, sub("p", i), { dx: (17 * d[0]) / len, dy: (-17 * d[1]) / len, size: 13 });
      });
      s.knob(x, s.color("ink"), 6);
      s.text(x, "x", { dx: 12, dy: -12, size: 14 });
    },
  });
  attachPolygonHandles(domain, state, { bounds: DOMAIN, onChange: () => update(), margin: 0.05 });

  const space = new Stage(right, {
    view: { xmin: -1.6, xmax: 1.6, ymin: -1.5, ymax: 1.6 }, aspect: 0.95, maxHeight: 420,
    label: "The simplex in space above the polygon, with the image of the polygon under the coordinates",
    draw(s) {
      const { pts, n, z, x } = state, ink = s.color("ink"), ink2 = s.color("ink-2");
      const E = pts.map((p, i) => [p[0], p[1], z[i]]), ground = (p) => project([p[0], p[1], GROUND]);
      // the polygon on the ground
      s.poly(pts.map(ground), { fill: s.color("fill-soft"), stroke: s.color("axis"), width: 1 });
      pts.forEach((p, i) => s.dot(ground(p), { r: 3, fill: seriesColor(i) }));
      pts.forEach((p, i) => s.line(ground(p), project(E[i]), { stroke: withAlpha(ink2, 0.35), width: 1, dash: [2, 4] }));
      // the simplex: its faces (lightly, for a tetrahedron), then the edges that lie behind the surface
      if (n === 4) for (let i = 0; i < 4; i++) s.poly(E.filter((_, k) => k !== i).map(project), { fill: withAlpha(ink2, 0.05) });
      const edges = [];
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) edges.push({ i, j, rim: j === i + 1 || (i === 0 && j === n - 1) });
      // seen from above, a diagonal of the simplex that passes above the surface is in front of it, one below is behind
      const diagonal = (e) => s.line(project(E[e.i]), project(E[e.j]), { stroke: withAlpha(ink2, 0.8), width: 1 });
      const above = (e) => {
        const m = [(E[e.i][0] + E[e.j][0]) / 2, (E[e.i][1] + E[e.j][1]) / 2];
        return (z[e.i] + z[e.j]) / 2 >= coords(m).reduce((a, l, i) => a + l * z[i], 0);
      };
      edges.filter((e) => !e.rim && !above(e)).forEach(diagonal);
      // the image of the polygon: small quadrilaterals, from back to front, lighter where they face the light
      const R = 8, M = 6 * n, grid = [];
      for (let j = 0; j <= R; j++) { const row = []; for (let a = 0; a < M; a++) row.push(lift(at(j / R, Math.floor(a / 6), (a % 6) / 6))); grid.push(row); }
      const quads = [];
      for (let j = 0; j < R; j++) for (let a = 0; a < M; a++) {
        const c = [grid[j][a], grid[j][(a + 1) % M], grid[j + 1][(a + 1) % M], grid[j + 1][a]];
        const e = [0, 1, 2].map((t) => c[2][t] - c[0][t]), f = [0, 1, 2].map((t) => c[3][t] - c[1][t]);
        const nrm = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
        const facing = Math.abs(-0.35 * nrm[0] - 0.45 * nrm[1] + 0.82 * nrm[2]) / (Math.hypot(...nrm) || 1);
        quads.push({ c, facing, depth: c.reduce((sum, v) => sum + depth(v), 0) });
      }
      quads.sort((a, b) => b.depth - a.depth);
      for (const { c, facing } of quads) {
        const rgb = sequentialRGB(isDark() ? 0.25 : 0.12, 0.8 + 0.2 * facing).join(",");
        s.poly(c.map(project), { fill: `rgba(${rgb},0.82)`, stroke: `rgba(${rgb},0.82)`, width: 0.6 });
      }
      gridLines().forEach((l) => s.poly(l.map((lam) => project(lift(lam))), { stroke: withAlpha(seriesColor(0), 0.6), width: 1, open: true }));
      edges.filter((e) => !e.rim && above(e)).forEach(diagonal);
      // the edges of the polygon go to edges of the simplex
      edges.filter((e) => e.rim).forEach((e) => s.line(project(E[e.i]), project(E[e.j]), { stroke: ink, width: 2.25 }));
      // all non-negative coordinates of x: the vertical segment through x inside the simplex
      const lam = coords(x), range = coordinateRange(pts, x, z), image = lift(lam), col = seriesColor(1);
      s.line(ground(x), project([x[0], x[1], range.min.value]), { stroke: ink2, width: 1, dash: [3, 3] });
      s.dot(ground(x), { r: 3.5, fill: ink });
      if (n > 3) {
        s.line(project([x[0], x[1], range.min.value]), project([x[0], x[1], range.max.value]), { stroke: col, width: 3 });
        [range.min.value, range.max.value].forEach((h) => s.dot(project([x[0], x[1], h]), { r: 4, fill: col }));
      }
      E.forEach((p, i) => {
        s.knob(project(p), seriesColor(i), 5.5);
        s.text(project(p), sub("e", i), { dy: -15, size: 13 });
      });
      s.knob(project(image), ink, 5);
      s.text(project(image), "λ(x)", { dx: 22, dy: -3, size: 13 });
    },
  });

  function update() {
    const { pts, n, z, x } = state, lam = coords(x), back = combine(lam, pts), range = coordinateRange(pts, x, z);
    const height = lam.reduce((a, l, i) => a + l * z[i], 0);
    const where = n === 3 ? `The simplex with 3 corners is a triangle, and the coordinates map the polygon onto all of it: for a triangle there is nothing to choose.`
      : n === 4 ? `The simplex with 4 corners is a tetrahedron, and the coordinates map the quadrilateral to a surface inside it.`
        : `The simplex with ${n} corners has ${n - 1} dimensions; the picture shows its projection to space, with the image of the polygon.`;
    const tri = (t) => t.map((i) => `p<sub>${i}</sub>`).join("");
    const fibre = n === 3 ? ``
      : `<p>All non-negative coordinates of x: ` + (n === 4 ? `the orange segment through λ(x). ` : `a polytope of dimension ${n - 3} inside the simplex, seen in this projection as the orange segment through λ(x). `) +
        `Its two ends are the barycentric coordinates of x in the triangles ${tri(range.min.triangle)} (below) and ${tri(range.max.triangle)} (above). ` +
        `The chosen coordinates lie <b>${fmt((100 * (height - range.min.value)) / Math.max(1e-12, range.max.value - range.min.value), 0)}%</b> of the way up.</p>`;
    let quadric = ``;
    if (n === 4 && state.kind === "wachspress") {
      const C = pts.map((p, i) => triArea(pts[mod(i - 1, 4)], p, pts[(i + 1) % 4]));
      quadric = `<p>For a quadrilateral with Wachspress coordinates, λ<sub>0</sub>λ<sub>2</sub> / (λ<sub>1</sub>λ<sub>3</sub>) = <b>${fmt((lam[0] * lam[2]) / (lam[1] * lam[3]))}</b> ` +
        `at every point x (it equals C<sub>0</sub>C<sub>2</sub> / (C<sub>1</sub>C<sub>3</sub>) = ${fmt((C[0] * C[2]) / (C[1] * C[3]))}): the surface is part of a quadric through four edges of the tetrahedron.</p>`;
    }
    readout.innerHTML = `<p>${where}</p>` +
      `<p>λ(x) = (${lam.map((l) => fmt(l)).join(", ")}), with sum <b>${fmt(lam.reduce((a, b) => a + b, 0))}</b>. ` +
      `The corner e<sub>i</sub> is drawn above p<sub>i</sub>, so linear precision puts λ(x) above x: Σ λ<sub>i</sub> p<sub>i</sub> = <b>(${fmt(back[0], 2)}, ${fmt(back[1], 2)})</b> = x.</p>` +
      fibre + quadric;
    domain.redraw();
    space.redraw();
  }

  const sides = choiceGroup("Sides", [3, 4, 5, 6].map((v) => ({ value: v, label: String(v) })), state.n, (v) => { state.n = v; rebuild(); update(); });
  const kinds = choiceGroup("Coordinates", [{ value: "wachspress", label: "Wachspress" }, { value: "meanvalue", label: "Mean value" }],
    state.kind, (v) => { state.kind = v; update(); });
  const turn = slider("Turn the view", { min: 0, max: 360, step: 1, value: Math.round((state.turn * 180) / Math.PI) }, (v) => v + "°",
    (v) => { state.turn = (v * Math.PI) / 180; update(); });
  root.append(el("div", { class: "controls" }, sides.node, kinds.node, turn.node),
    el("div", { class: "fig-split" }, left, right),
    el("p", { class: "hint" }, "Drag the point x and the vertices of the polygon. Turn the view with the slider."), readout);
  update();
}
