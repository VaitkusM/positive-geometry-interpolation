/**
 * uses.js — Figure 0h (added background): three applications of barycentric
 * coordinates, each in a small interactive picture.
 *
 *   "cage"   deforming a shape with a cage: every point of the shape keeps its
 *            coordinates with respect to the cage in its rest position.
 *   "mesh"   flattening a triangle mesh: every inner vertex is a weighted
 *            average of its neighbours (uniform, mean value, cotangent weights).
 *   "clone"  pasting a piece of one image into another: the colour differences
 *            on the boundary of the piece are spread into its interior with
 *            mean value coordinates.
 */

import { Stage, seriesColor, withAlpha } from "../ui/stage.js";
import { el, fmt, sub, makeBars, choiceGroup, checkbox } from "../ui/widgets.js";
import { meanValue, wachspress, combine } from "../math/barycentric.js";
import { pointInPolygon } from "../math/harmonic.js";
import { discMesh, circleBoundary, flatten, flippedTriangles } from "../math/meshparam.js";
import { sequential } from "../ui/ramp.js";

/* ------------------------------------------------------------------ */
/*  1. Cage deformation                                                */
/* ------------------------------------------------------------------ */

const CAGE_VIEW = { xmin: -1.9, xmax: 1.9, ymin: -1.45, ymax: 1.45 };
const CAGE_REST = [[-1.05, -0.75], [0.1, -1.0], [1.1, -0.6], [1.15, 0.45], [0.35, 1.0], [-0.7, 0.9], [-1.2, 0.1]];
const MARK = [0.45, 0.25]; // a point of the shape whose coordinates are listed
// a moved cage shown at the start, so that the deformation is visible before anything is dragged
const CAGE_MOVED = [[-1.05, -0.75], [0.1, -1.0], [1.1, -0.6], [1.6, 0.8], [0.45, 1.25], [-0.7, 0.9], [-1.5, -0.1]];

function initCage(panel) {
  const state = { pts: CAGE_MOVED.map((p) => [...p]), kind: "meanvalue" };
  const box = el("div", { class: "fig-main" }), side = el("div", { class: "fig-side" });
  const readout = el("div", { class: "readout", "aria-live": "polite" });
  const updateBars = makeBars(side);
  side.append(readout);
  const coordsOf = (x) => (state.kind === "meanvalue" ? meanValue : wachspress)(CAGE_REST, x);

  // the shape in its rest position: a closed curve and a grid of lines, all as polylines
  const lines = [];
  const outline = [];
  for (let k = 0; k <= 120; k++) {
    const t = (2 * Math.PI * k) / 120, r = 0.5 + 0.13 * Math.cos(5 * t);
    outline.push([0.02 + r * Math.cos(t), 0.02 + r * Math.sin(t)]);
  }
  for (let g = -1.2; g <= 1.2001; g += 0.2) {
    for (const vertical of [false, true]) {
      let run = [];
      for (let s = -1.3; s <= 1.3001; s += 0.02) {
        const q = vertical ? [g, s] : [s, g];
        if (pointInPolygon(CAGE_REST, q)) run.push(q);
        else { if (run.length > 1) lines.push(run); run = []; }
      }
      if (run.length > 1) lines.push(run);
    }
  }
  let cache = null; // coordinates of all sample points for the current kind
  function coordinates() {
    if (!cache || cache.kind !== state.kind) {
      cache = { kind: state.kind, lines: lines.map((l) => l.map(coordsOf)), outline: outline.map(coordsOf), mark: coordsOf(MARK) };
    }
    return cache;
  }

  const stage = new Stage(box, {
    view: CAGE_VIEW, aspect: 0.76, maxHeight: 430,
    label: "A shape inside a cage polygon; moving the cage vertices deforms the shape",
    draw(s) {
      const c = coordinates(), move = (lam) => combine(lam, state.pts);
      s.poly(state.pts, { fill: s.color("fill-soft") });
      s.poly(CAGE_REST, { stroke: s.color("ink-2"), width: 1, dash: [4, 4] });
      c.lines.forEach((l) => s.poly(l.map(move), { stroke: s.color("grid"), width: 1, open: true }));
      s.poly(outline, { stroke: withAlpha(seriesColor(0), 0.55), width: 1, dash: [4, 4] }); // the shape at rest
      s.poly(c.outline.map(move), { fill: withAlpha(seriesColor(0), 0.3), stroke: seriesColor(0), width: 2 });
      s.poly(state.pts, { stroke: s.color("ink"), width: 2 });
      state.pts.forEach((p, i) => { s.knob(p, seriesColor(i), 6); });
      state.pts.forEach((p, i) => {
        const d = [p[0], p[1]], l = Math.hypot(...d) || 1;
        s.text(p, sub("p", i), { dx: (17 * d[0]) / l, dy: (-17 * d[1]) / l, size: 13 });
      });
      s.dot(MARK, { r: 4, fill: s.color("surface"), stroke: s.color("ink-2"), width: 1.5 });
      const image = move(c.mark);
      s.line(MARK, image, { stroke: s.color("ink-2"), width: 1, dash: [3, 3] });
      s.knob(image, s.color("ink"), 4.5);
      s.text(image, "x′", { dx: 11, dy: -11, size: 13 });
    },
  });
  stage.handles = () => state.pts.map((_, i) => ({
    pos: () => state.pts[i],
    drag: (q) => {
      state.pts[i] = [Math.max(CAGE_VIEW.xmin + 0.1, Math.min(CAGE_VIEW.xmax - 0.1, q[0])),
        Math.max(CAGE_VIEW.ymin + 0.1, Math.min(CAGE_VIEW.ymax - 0.1, q[1]))];
      update();
    },
  }));

  function update() {
    const lam = coordinates().mark, image = combine(lam, state.pts);
    updateBars(lam);
    readout.innerHTML = `<p>The coordinates λ<sub>i</sub> of every point of the shape are computed once, for the cage ` +
      `in its rest position (dashed, with the shape at rest). When the cage vertices move to p<sub>i</sub>′, the point moves to Σ λ<sub>i</sub> p<sub>i</sub>′.</p>` +
      `<p>Marked point: x = (${fmt(MARK[0], 2)}, ${fmt(MARK[1], 2)}) with the coordinates listed above; ` +
      `x′ = <b>(${fmt(image[0], 2)}, ${fmt(image[1], 2)})</b>.</p>`;
    stage.redraw();
  }
  const kinds = choiceGroup("Coordinates", [{ value: "meanvalue", label: "Mean value" }, { value: "wachspress", label: "Wachspress" }],
    state.kind, (v) => { state.kind = v; update(); });
  const pose = (pts, label) => el("button", { type: "button", class: "choice", onclick: () => { state.pts = pts.map((p) => [...p]); update(); } }, label);
  panel.append(el("div", { class: "controls" }, kinds.node, el("div", { class: "control" }, pose(CAGE_REST, "Rest position"), pose(CAGE_MOVED, "Moved cage"))),
    el("div", { class: "fig-split" }, box, side),
    el("p", { class: "hint" }, "Drag the vertices of the cage."));
  update();
}

/* ------------------------------------------------------------------ */
/*  2. Flattening a mesh                                               */
/* ------------------------------------------------------------------ */

const TURN = 0.55; // direction from which the surface is seen
const project = (v) => [v[0] * Math.cos(TURN) - v[1] * Math.sin(TURN), 0.5 * (v[0] * Math.sin(TURN) + v[1] * Math.cos(TURN)) + 0.85 * v[2]];

function initMesh(panel) {
  const mesh = discMesh(4, 12, {
    radius: (r, s) => 0.27 * r * (1 + 0.12 * Math.sin(1.7 * s + r)),
    turn: (r, s) => 0.08 * Math.sin(2.1 * r + 0.9 * s),
    height: (x, y) => 0.9 * Math.exp(-((x - 0.3) ** 2 + (y + 0.15) ** 2) / 0.2),
  });
  const fixed = circleBoundary(mesh);
  const edges = [];
  {
    const seen = new Set();
    for (const t of mesh.triangles) for (let c = 0; c < 3; c++) {
      const a = Math.min(t[c], t[(c + 1) % 3]), b = Math.max(t[c], t[(c + 1) % 3]);
      if (!seen.has(a + "," + b)) { seen.add(a + "," + b); edges.push([a, b]); }
    }
  }
  // neighbours of a vertex in order around it (the vertex is an inner one)
  function ring(i) {
    const next = new Map();
    for (const t of mesh.triangles) { const c = t.indexOf(i); if (c >= 0) next.set(t[(c + 1) % 3], t[(c + 2) % 3]); }
    const out = [next.keys().next().value];
    while (out.length < next.size) out.push(next.get(out[out.length - 1]));
    return out;
  }
  const state = { kind: "meanvalue", selected: mesh.inner[8] };
  const left = el("div", { class: "fig-main" }), right = el("div", { class: "fig-side wide" });
  const readout = el("div", { class: "readout", "aria-live": "polite" });
  let result = flatten(mesh, state.kind, fixed);
  const space = mesh.vertices.map(project);

  // every triangle has the same colour in both pictures: its mean height on the surface.
  // In space it is also darkened a little where it faces away from the light.
  const top = Math.max(...mesh.vertices.map((v) => v[2]));
  const LIGHT = [-0.35, -0.45, 0.82];
  const look = new Map(mesh.triangles.map((t) => {
    const [a, b, c] = t.map((i) => mesh.vertices[i]);
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const facing = Math.abs(n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]) / (Math.hypot(...n) || 1);
    return [t, { height: 0.05 + 0.6 * (a[2] + b[2] + c[2]) / (3 * top), shade: 0.78 + 0.22 * facing }];
  }));
  const reversed = (t, pos) => {
    const [p, q, r] = t.map((i) => pos[i]);
    return (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]) <= 0;
  };
  const viewDepth = (i) => mesh.vertices[i][0] * Math.sin(TURN) + mesh.vertices[i][1] * Math.cos(TURN);

  function drawMesh(s, pos, order, inSpace) {
    const rim = mesh.boundary, edge = withAlpha(s.color("ink"), 0.45);
    // in space the far part of the boundary lies behind the hill: it is drawn first and covered by the triangles
    if (inSpace) s.poly(rim.map((i) => pos[i]), { stroke: s.color("ink"), width: 2 });
    for (const t of order) {
      const { height, shade } = look.get(t);
      s.poly(t.map((i) => pos[i]), { fill: sequential(height, inSpace ? shade : 1), stroke: edge, width: 0.75 });
    }
    if (!inSpace) for (const t of order) if (reversed(t, pos)) s.poly(t.map((i) => pos[i]), { fill: withAlpha(seriesColor(7), 0.55), stroke: seriesColor(7), width: 1.5 });
    const nb = ring(state.selected), col = seriesColor(1);
    s.poly(nb.map((j) => pos[j]), { fill: withAlpha(col, 0.3), stroke: col, width: 2 });
    nb.forEach((j) => s.line(pos[state.selected], pos[j], { stroke: col, width: 1.5 }));
    if (!inSpace) s.poly(rim.map((i) => pos[i]), { stroke: s.color("ink"), width: 2 });
    // the near part of the boundary in space lies in front of everything
    else rim.forEach((i, k) => { const j = rim[(k + 1) % rim.length]; if (viewDepth(i) < 0 && viewDepth(j) < 0) s.line(pos[i], pos[j], { stroke: s.color("ink"), width: 2 }); });
    nb.forEach((j) => s.dot(pos[j], { r: 3.5, fill: col }));
    s.knob(pos[state.selected], s.color("ink"), 4.5);
  }
  // triangles of the surface from back to front
  const depth = (t) => t.reduce((a, i) => a + mesh.vertices[i][0] * Math.sin(TURN) + mesh.vertices[i][1] * Math.cos(TURN), 0);
  const backToFront = [...mesh.triangles].sort((a, b) => depth(b) - depth(a));

  const surface = new Stage(left, {
    view: { xmin: -1.3, xmax: 1.3, ymin: -0.75, ymax: 1.15 }, aspect: 0.74, maxHeight: 360,
    label: "A triangle mesh on a surface with a hill, seen from the side",
    draw(s) { drawMesh(s, space, backToFront, true); s.text([-1.25, 1.05], "the mesh in space", { align: "left", size: 12, color: s.color("ink-2") }); },
  });
  const flat = new Stage(right, {
    view: { xmin: -1.12, xmax: 1.12, ymin: -1.12, ymax: 1.22 }, aspect: 0.95, maxHeight: 360,
    label: "The same mesh flattened into a disc",
    draw(s) { drawMesh(s, result.positions, mesh.triangles, false); s.text([-1.08, 1.15], "flattened", { align: "left", size: 12, color: s.color("ink-2") }); },
  });
  const pick = (stage, pos) => { stage.handles = () => mesh.inner.map((i) => ({ pos: () => pos()[i], select: () => { state.selected = i; update(); }, drag: () => {} })); };
  pick(surface, () => space);
  pick(flat, () => result.positions);

  function update() {
    result = flatten(mesh, state.kind, fixed);
    const i = state.selected, nb = ring(i), lam = nb.map((j) => result.lambda[i].get(j));
    const avg = nb.reduce((a, j, k) => [a[0] + lam[k] * result.positions[j][0], a[1] + lam[k] * result.positions[j][1]], [0, 0]);
    const flipped = flippedTriangles(mesh, result.positions);
    let least = Infinity;
    for (const v of mesh.inner) result.lambda[v].forEach((l) => { least = Math.min(least, l); });
    readout.innerHTML = `<p>The boundary is placed on a circle. Every inner vertex is then the weighted average of its neighbours, ` +
      `with weights computed on the surface in space; this is a system of linear equations for the positions.</p>` +
      `<p>Selected vertex (large dot), ${nb.length} neighbours (orange), weights λ = ${lam.map((l) => fmt(l, 2)).join(", ")}. ` +
      `Their weighted average is <b>(${fmt(avg[0])}, ${fmt(avg[1])})</b>, the vertex is at ` +
      `(${fmt(result.positions[i][0])}, ${fmt(result.positions[i][1])}).</p>` +
      `<p>Smallest weight in the mesh: <b>${fmt(least)}</b>` + (least < 0 ? ` (negative: the flattened mesh is not guaranteed to be free of folds)` : ``) +
      `. Triangles that are reversed in the plane: <b>${flipped}</b>` + (flipped ? ` (drawn in a different colour)` : ``) + `.</p>` +
      `<p>The colour of a triangle is its height on the surface, the same in both pictures, so the hill can be found in the flattened mesh.</p>`;
    surface.redraw();
    flat.redraw();
  }
  const kinds = choiceGroup("Weights", [{ value: "uniform", label: "Uniform" }, { value: "meanvalue", label: "Mean value" },
    { value: "cotangent", label: "Cotangent" }], state.kind, (v) => { state.kind = v; update(); });
  panel.append(el("div", { class: "controls" }, kinds.node),
    el("div", { class: "fig-split" }, left, right),
    el("p", { class: "hint" }, "Click an inner vertex, in either picture, to select it."), readout);
  update();
}

/* ------------------------------------------------------------------ */
/*  3. Pasting a piece of an image                                     */
/* ------------------------------------------------------------------ */

const CLONE_VIEW = { xmin: -2, xmax: 2, ymin: -1.4, ymax: 1.4 };
const CLONE_STEP = 2; // one sample per CLONE_STEP css pixels
const PATCH = [];
for (let k = 0; k < 20; k++) {
  const t = (2 * Math.PI * k) / 20, r = 0.62 * (1 + 0.14 * Math.cos(3 * t + 0.5));
  PATCH.push([r * Math.cos(t), r * Math.sin(t)]);
}
/** The picture that receives the piece: a sky that changes from left to right and from top to bottom. */
function targetColour(x, y) {
  const u = (x - CLONE_VIEW.xmin) / (CLONE_VIEW.xmax - CLONE_VIEW.xmin), v = (y - CLONE_VIEW.ymin) / (CLONE_VIEW.ymax - CLONE_VIEW.ymin);
  return [70 + 150 * u + 25 * (1 - v), 120 + 60 * (1 - v) + 30 * u, 200 - 90 * u * (1 - v) - 20 * v];
}
/** The piece that is pasted, in its own coordinates: a striped ball on a plain grey ground. */
function sourceColour(x, y) {
  const r = Math.hypot(x, y), SOFT = 0.012; // the edges of the stripes and of the ball are blended over this width
  if (r >= 0.34 + SOFT) return [150, 150, 150];
  const phase = (x + y + 2) / 0.17, across = Math.abs((phase % 2) - 1);         // 0 in the middle of a red stripe … 1 in the middle of a white one
  const red = Math.max(0, Math.min(1, 0.5 - ((across - 0.5) * 0.17) / (1.4 * SOFT)));
  const shade = 1 - 0.35 * Math.min(1, r / 0.34) ** 2;
  const ball = [0, 1, 2].map((c) => shade * (red * [225, 70, 60][c] + (1 - red) * [245, 235, 215][c]));
  const inside = Math.max(0, Math.min(1, 0.5 - (r - 0.34) / (2 * SOFT)));
  return ball.map((v) => inside * v + (1 - inside) * 150);
}

function initClone(panel) {
  const state = { centre: [-0.6, 0.1], mode: "corrected", outline: true };
  const box = el("div", { class: "fig-main" });
  const readout = el("div", { class: "readout", "aria-live": "polite" });
  const buffer = document.createElement("canvas");
  const boundary = () => PATCH.map((p) => [p[0] + state.centre[0], p[1] + state.centre[1]]);
  /** Colour differences target − source at the vertices of the boundary. */
  const differences = () => PATCH.map((p) => {
    const t = targetColour(p[0] + state.centre[0], p[1] + state.centre[1]), s = sourceColour(p[0], p[1]);
    return [t[0] - s[0], t[1] - s[1], t[2] - s[2]];
  });

  const stage = new Stage(box, {
    view: CLONE_VIEW, aspect: 0.7, maxHeight: 440,
    label: "A piece of one picture pasted into another, with or without the correction by mean value coordinates",
    draw(s) {
      const w = Math.ceil(s.width / CLONE_STEP), h = Math.ceil(s.height / CLONE_STEP);
      buffer.width = w; buffer.height = h;
      const bctx = buffer.getContext("2d"), img = bctx.createImageData(w, h), diff = differences(), c0 = state.centre;
      for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
        const q = s.toWorld([(px + 0.5) * CLONE_STEP, (py + 0.5) * CLONE_STEP]), local = [q[0] - c0[0], q[1] - c0[1]];
        let rgb = targetColour(q[0], q[1]);
        if (Math.hypot(local[0], local[1]) < 0.75 && pointInPolygon(PATCH, local)) {
          rgb = sourceColour(local[0], local[1]);
          if (state.mode !== "direct") {
            const lam = meanValue(PATCH, local), corr = [0, 0, 0];
            lam.forEach((l, k) => { corr[0] += l * diff[k][0]; corr[1] += l * diff[k][1]; corr[2] += l * diff[k][2]; });
            rgb = state.mode === "corrected" ? [rgb[0] + corr[0], rgb[1] + corr[1], rgb[2] + corr[2]] : [128 + corr[0], 128 + corr[1], 128 + corr[2]];
          }
        }
        const o = 4 * (py * w + px);
        img.data[o] = rgb[0]; img.data[o + 1] = rgb[1]; img.data[o + 2] = rgb[2]; img.data[o + 3] = 255;
      }
      bctx.putImageData(img, 0, 0);
      s.ctx.imageSmoothingEnabled = true;
      s.ctx.drawImage(buffer, 0, 0, w * CLONE_STEP, h * CLONE_STEP);
      if (state.outline) {
        const b = boundary();
        s.poly(b, { stroke: "rgba(255,255,255,0.9)", width: 1.5, dash: [5, 4] });
        b.forEach((p) => s.dot(p, { r: 2.2, fill: "rgba(255,255,255,0.95)" }));
      }
      s.dot(state.centre, { r: 7, fill: "rgba(255,255,255,0.9)" });
      s.dot(state.centre, { r: 4.5, fill: "#111" });
    },
  });
  stage.handles = () => [{
    pos: () => state.centre,
    drag: (q) => {
      state.centre = [Math.max(CLONE_VIEW.xmin + 0.75, Math.min(CLONE_VIEW.xmax - 0.75, q[0])),
        Math.max(CLONE_VIEW.ymin + 0.72, Math.min(CLONE_VIEW.ymax - 0.72, q[1]))];
      update();
    },
  }];

  function update() {
    const d = differences(), size = d.map((v) => Math.hypot(...v));
    readout.innerHTML = `<p>The piece (a ball on a grey ground) is cut out along a polygon with ${PATCH.length} vertices. ` +
      (state.mode === "direct" ? `Pasted as it is, its ground does not match the picture behind it.`
        : state.mode === "corrected" ? `At each vertex of the polygon the difference between the two pictures is taken, and the ` +
          `differences are interpolated into the interior with mean value coordinates and added to the piece. The seam disappears and the ball keeps its pattern.`
        : `This is the interpolated difference alone, drawn around a middle grey: a smooth function, equal to the difference of the two pictures on the boundary.`) + `</p>` +
      `<p>Colour difference at the vertices: between <b>${fmt(Math.min(...size), 0)}</b> and <b>${fmt(Math.max(...size), 0)}</b> (of 255).</p>`;
    stage.redraw();
  }
  const modes = choiceGroup("Piece", [{ value: "direct", label: "Pasted as it is" }, { value: "corrected", label: "Differences interpolated" },
    { value: "difference", label: "The correction alone" }], state.mode, (v) => { state.mode = v; update(); });
  const outline = checkbox("Show the cutting polygon", state.outline, (v) => { state.outline = v; update(); });
  panel.append(el("div", { class: "controls" }, modes.node, outline.node), box,
    el("p", { class: "hint" }, "Drag the black dot to move the piece."), readout);
  update();
}

/* ------------------------------------------------------------------ */

const VIEWS = [
  { value: "cage", label: "Deforming with a cage", init: initCage },
  { value: "mesh", label: "Flattening a mesh", init: initMesh },
  { value: "clone", label: "Pasting into an image", init: initClone },
];

export function initUses(root) {
  const panels = new Map();
  const holder = el("div", {});
  function show(value) {
    if (!panels.has(value)) {
      const panel = el("div", {});
      holder.append(panel);
      panels.set(value, panel);
      VIEWS.find((v) => v.value === value).init(panel);
    }
    panels.forEach((panel, key) => { panel.style.display = key === value ? "" : "none"; });
  }
  // <figure data-figure="uses" data-view="mesh"> starts with another view
  const first = root.closest("figure")?.dataset.view || "cage";
  const views = choiceGroup("Application", VIEWS.map(({ value, label }) => ({ value, label })), first, show);
  root.append(el("div", { class: "controls" }, views.node), holder);
  show(first);
}
