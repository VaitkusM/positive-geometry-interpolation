/**
 * tropcuts.js — Figure 12p (added remark): the cuts of the octahedron of line
 * space, trees with four leaves, and the tropical Plücker relation.
 *
 * Heights P_ij are given to the six vertices of the octahedron Δ(2,4); here
 * they are the distances between the leaves i and j of a tree with four
 * leaves. Lifting the vertices to these heights and looking from above
 * subdivides the octahedron (math/tropical.js computes the subdivision).
 *
 *  - Tree with the leaves 1,2 on one side and 3,4 on the other: the octahedron
 *    is cut along the square 13, 14, 24, 23, which separates 12 from 34.
 *  - Tree with 1,4 | 2,3: cut along the square 12, 13, 34, 24.
 *  - Both trees can be drawn in the plane with the leaves in the order 1,2,3,4,
 *    and both satisfy P13 + P24 = max(P12 + P34, P14 + P23).
 *  - The third tree, 1,3 | 2,4, cannot, and does not; its cut separates 13 from 24.
 *
 * The planar trees are dual to the two triangulations of a quadrilateral.
 */

import { el, fmt, slider, checkbox } from "../ui/widgets.js";
import { treeDistances, tropicalPlucker, octahedronSubdivision, PLUCKER_KEYS } from "../math/tropical.js";

const SVG_NS = "http://www.w3.org/2000/svg";
function svg(tag, attrs = {}, text) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text != null) node.textContent = text;
  return node;
}

/** Octahedron: opposite vertices are complementary pairs; 13 on top, 24 at the bottom. */
const OCT_3D = { 12: [1, 0, 0], 34: [-1, 0, 0], 14: [0, 1, 0], 23: [0, -1, 0], 13: [0, 0, 1], 24: [0, 0, -1] };
const octPoint = (k) => {
  const [x, y, z] = OCT_3D[k];
  return [130 + 84 * (x - 0.5 * y), 110 - 84 * (z + 0.22 * x + 0.3 * y)];
};
const OCT_LABEL = { 12: [15, 4], 34: [-15, 0], 14: [-14, -8], 23: [15, 10], 13: [0, -11], 24: [0, 15] };
const opposite = (k) => [1, 2, 3, 4].filter((i) => !k.includes(String(i))).join("");

/** Tree panel: the leaves end on the sides of a quadrilateral (a diamond). */
const CORNER = { top: [130, 14], right: [246, 110], bottom: [130, 206], left: [14, 110] };
const LEAF = { 1: [72, 62], 2: [188, 62], 3: [188, 158], 4: [72, 158] };
const LEAF_LABEL = { 1: [-12, -12], 2: [12, -12], 3: [12, 12], 4: [-12, 12] };

export function initTropCuts(root) {
  const state = { d: -0.7, third: false };
  const oct = svg("svg", { viewBox: "0 0 260 220", role: "img", class: "diagram",
    "aria-label": "Octahedron with the vertices 12, 13, 14, 23, 24, 34 and the square along which it is cut" });
  const tree = svg("svg", { viewBox: "0 0 260 220", role: "img", class: "diagram",
    "aria-label": "Tree with four leaves inside a quadrilateral, and the diagonal that it is dual to" });
  const readout = el("div", { class: "readout", "aria-live": "polite" });

  // --- octahedron: cut square, edges, vertices ---
  const cut = svg("polygon", { class: "hl-fill", points: "" });
  oct.append(cut);
  for (let a = 0; a < 6; a++) for (let b = a + 1; b < 6; b++) {
    const ka = PLUCKER_KEYS[a], kb = PLUCKER_KEYS[b];
    if (opposite(ka) === kb) continue;
    const p = octPoint(ka), q = octPoint(kb);
    oct.append(svg("line", { x1: p[0], y1: p[1], x2: q[0], y2: q[1], class: "edge" }));
  }
  const cutEdge = svg("polygon", { points: "", fill: "none", stroke: "var(--series-1)", "stroke-width": 3, "stroke-linejoin": "round" });
  oct.append(cutEdge);
  const dots = {};
  for (const k of PLUCKER_KEYS) {
    const p = octPoint(k);
    dots[k] = svg("circle", { cx: p[0], cy: p[1], r: 4.5, class: "node" });
    oct.append(dots[k], svg("text", { x: p[0] + OCT_LABEL[k][0], y: p[1] + OCT_LABEL[k][1], class: "lbl" }, k));
  }

  // --- tree inside the quadrilateral ---
  const quad = svg("polygon", { points: Object.values(CORNER).map((p) => p.join(",")).join(" "),
    fill: "none", stroke: "var(--axis)", "stroke-width": 1.5 });
  const diagonal = svg("line", { stroke: "var(--series-1)", "stroke-width": 3, "stroke-linecap": "round" });
  const branches = svg("g", { stroke: "var(--ink)", "stroke-width": 2.25, "stroke-linecap": "round", fill: "none" });
  tree.append(quad, diagonal, branches);
  for (const i of [1, 2, 3, 4]) {
    tree.append(svg("text", { x: LEAF[i][0] + LEAF_LABEL[i][0], y: LEAF[i][1] + LEAF_LABEL[i][1], class: "lbl" }, String(i)));
  }

  function update() {
    const inner = Math.abs(state.d);
    const split = state.third ? "13|24" : state.d < 0 ? "12|34" : "14|23";
    const P = treeDistances(split, inner), cells = octahedronSubdivision(P);

    // the square shared by the two cells (none when the octahedron is not cut)
    const shared = cells.length === 2 ? cells[0].filter((k) => cells[1].includes(k)) : [];
    let ring = "";
    if (shared.length === 4) {
      const a = shared[0], b = shared.find((k) => k !== a && k !== opposite(a));
      ring = [a, b, opposite(a), opposite(b)].map((k) => octPoint(k).join(",")).join(" ");
    }
    cut.setAttribute("points", ring);
    cutEdge.setAttribute("points", ring);
    const bad = state.third && inner > 0;
    cut.style.fill = bad ? "var(--series-2)" : "";
    cutEdge.setAttribute("stroke", bad ? "var(--series-2)" : "var(--series-1)");
    for (const k of PLUCKER_KEYS) dots[k].classList.toggle("hl", shared.length === 4 && !shared.includes(k) && !bad);

    // the tree: two inner nodes at distance proportional to the inner edge
    const g = 46 * inner, c = [130, 110];
    const [u, v, pairs] = split === "12|34" ? [[c[0], c[1] - g], [c[0], c[1] + g], [[1, 2], [3, 4]]]
      : split === "14|23" ? [[c[0] - g, c[1]], [c[0] + g, c[1]], [[1, 4], [2, 3]]]
      : [[c[0], c[1] - g], [c[0], c[1] + g], [[1, 3], [2, 4]]];
    branches.replaceChildren(
      ...pairs[0].map((i) => svg("line", { x1: u[0], y1: u[1], x2: LEAF[i][0], y2: LEAF[i][1] })),
      ...pairs[1].map((i) => svg("line", { x1: v[0], y1: v[1], x2: LEAF[i][0], y2: LEAF[i][1] })),
      svg("line", { x1: u[0], y1: u[1], x2: v[0], y2: v[1], stroke: bad ? "var(--series-2)" : "var(--ink)", "stroke-width": 4 }));
    const ends = inner === 0 || state.third ? null : split === "12|34" ? [CORNER.left, CORNER.right] : [CORNER.top, CORNER.bottom];
    diagonal.setAttribute("visibility", ends ? "visible" : "hidden");
    if (ends) { diagonal.setAttribute("x1", ends[0][0]); diagonal.setAttribute("y1", ends[0][1]); diagonal.setAttribute("x2", ends[1][0]); diagonal.setAttribute("y2", ends[1][1]); }

    const sums = [["P₁₂ + P₃₄", P[12] + P[34]], ["P₁₄ + P₂₃", P[14] + P[23]], ["P₁₃ + P₂₄", P[13] + P[24]]];
    const top = Math.max(...sums.map((s) => s[1])), holds = Math.abs(tropicalPlucker(P)) < 1e-9;
    const what = inner === 0
      ? "All three sums are equal: the octahedron is not cut, and the tree is a star."
      : bad
        ? "The largest sum is not P₁₃ + P₂₄, so the relation fails. No line with positive Plücker coordinates gives these heights: the cut along the square 12, 14, 34, 23 separates 13 from 24, and the tree cannot be drawn without a crossing."
        : split === "12|34"
          ? "The octahedron is cut along the square 13, 14, 24, 23, which separates the vertex 12 from 34. In the tree the leaves 1, 2 are separated from 3, 4, and the diagonal of the quadrilateral does the same with its sides."
          : "The octahedron is cut along the square 12, 13, 34, 24, which separates the vertex 14 from 23. In the tree the leaves 1, 4 are separated from 2, 3, and the diagonal of the quadrilateral does the same with its sides.";
    readout.innerHTML =
      `<table><thead><tr>${sums.map((s) => `<th>${s[0]}</th>`).join("")}<th>P₁₃ + P₂₄ = max(P₁₂ + P₃₄, P₁₄ + P₂₃)</th></tr></thead><tbody><tr>` +
      sums.map((s) => `<td>${s[1] === top ? "<b>" + fmt(s[1], 2) + "</b>" : fmt(s[1], 2)}</td>`).join("") +
      `<td><b>${holds ? "holds" : "fails"}</b></td></tr></tbody></table><p>${what}</p>`;
  }

  const edge = slider("Inner edge of the tree", { min: -1, max: 1, step: 0.05, value: state.d },
    (v) => (v === 0 ? "0 (star)" : `${fmt(Math.abs(v), 2)}, ${v < 0 ? "1,2 | 3,4" : "1,4 | 2,3"}`),
    (v) => { state.d = v; update(); });
  const third = checkbox("Show the tree 1,3 | 2,4, which cannot occur", false, (on) => { state.third = on; update(); });

  root.append(el("div", { class: "controls" }, edge.node, third.node),
    el("div", { class: "fig-pair" },
      el("div", {}, el("div", { class: "plot-title" }, "The octahedron and the square along which it is cut"), oct),
      el("div", {}, el("div", { class: "plot-title" }, "The tree, in a quadrilateral with sides 1 to 4"), tree)),
    el("p", { class: "hint" }, "Move the slider through zero to pass from one cut to the other. The height of the vertex ij is the distance between the leaves i and j, each leaf edge having length one."),
    readout);
  update();
}
