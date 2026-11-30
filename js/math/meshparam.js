/**
 * meshparam.js — flattening a triangle mesh with a disc-like shape into the
 * plane by convex combinations (Tutte; Floater): the boundary vertices are
 * placed on a convex curve, and every inner vertex is required to be a
 * weighted average of its neighbours,
 *
 *     u_i = Σ_j λ_ij u_j ,     λ_ij = w_ij / Σ_k w_ik .
 *
 * The weights are computed on the surface in space:
 *   "uniform"    w_ij = 1                                   (Tutte)
 *   "meanvalue"  w_ij = (tan(α/2) + tan(α'/2)) / |v_j − v_i|, α, α' the angles at v_i
 *                in the two triangles at the edge ij        (Floater)
 *   "cotangent"  w_ij = cot β + cot β', the angles opposite the edge ij
 *                (Pinkall and Polthier; Eck and co-authors); can be negative
 */

const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], (a[2] || 0) - (b[2] || 0)];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len3 = (a) => Math.sqrt(dot3(a, a));
const angle = (a, b) => Math.acos(Math.max(-1, Math.min(1, dot3(a, b) / (len3(a) * len3(b)))));

/**
 * A mesh on a disc: a centre vertex and `rings` rings of `sectors` vertices.
 * `radius(r, s)` and `turn(r, s)` place vertex s of ring r (r = 1 … rings) in
 * the plane, and `height(x, y)` lifts it. The last ring is the boundary.
 * Returns { vertices (3D), triangles, boundary (indices in order), inner }.
 */
export function discMesh(rings, sectors, { radius, turn, height }) {
  const vertices = [[0, 0, height(0, 0)]], id = (r, s) => 1 + (r - 1) * sectors + (((s % sectors) + sectors) % sectors);
  for (let r = 1; r <= rings; r++) {
    for (let s = 0; s < sectors; s++) {
      const rad = radius(r, s), t = (2 * Math.PI * s) / sectors + turn(r, s);
      const x = rad * Math.cos(t), y = rad * Math.sin(t);
      vertices.push([x, y, height(x, y)]);
    }
  }
  const triangles = [];
  for (let s = 0; s < sectors; s++) triangles.push([0, id(1, s), id(1, s + 1)]);
  for (let r = 1; r < rings; r++) {
    for (let s = 0; s < sectors; s++) {
      triangles.push([id(r, s), id(r + 1, s), id(r + 1, s + 1)]);
      triangles.push([id(r, s), id(r + 1, s + 1), id(r, s + 1)]);
    }
  }
  const boundary = [];
  for (let s = 0; s < sectors; s++) boundary.push(id(rings, s));
  const onBoundary = new Set(boundary), inner = [];
  for (let i = 0; i < vertices.length; i++) if (!onBoundary.has(i)) inner.push(i);
  return { vertices, triangles, boundary, inner };
}

/**
 * The weights w_ij of all directed edges, as a Map per vertex: weights[i].get(j).
 */
export function edgeWeights(mesh, kind) {
  const weights = mesh.vertices.map(() => new Map());
  const addTo = (i, j, w) => weights[i].set(j, (weights[i].get(j) || 0) + w);
  for (const tri of mesh.triangles) {
    for (let c = 0; c < 3; c++) {
      const i = tri[c], j = tri[(c + 1) % 3], k = tri[(c + 2) % 3];
      const vi = mesh.vertices[i], vj = mesh.vertices[j], vk = mesh.vertices[k];
      if (kind === "uniform") {
        // every edge is seen from each of its (one or two) triangles; set, do not add
        weights[i].set(j, 1); weights[j].set(i, 1);
      } else if (kind === "meanvalue") {
        // the angle at v_i in this triangle belongs to the edges ij and ik
        const t = Math.tan(angle(sub3(vj, vi), sub3(vk, vi)) / 2);
        addTo(i, j, t / len3(sub3(vj, vi)));
        addTo(i, k, t / len3(sub3(vk, vi)));
      } else {
        // the angle at v_k is opposite the edge ij
        const a = sub3(vi, vk), b = sub3(vj, vk), cot = dot3(a, b) / Math.sqrt(Math.max(1e-300, dot3(a, a) * dot3(b, b) - dot3(a, b) ** 2));
        addTo(i, j, cot); addTo(j, i, cot);
      }
    }
  }
  return weights;
}

/** Boundary vertices on the unit circle, at angles proportional to the length along the boundary in space. */
export function circleBoundary(mesh) {
  const b = mesh.boundary, n = b.length, lengths = b.map((v, k) => len3(sub3(mesh.vertices[b[(k + 1) % n]], mesh.vertices[v])));
  const total = lengths.reduce((a, c) => a + c, 0), out = new Map();
  let run = 0;
  b.forEach((v, k) => { const t = (2 * Math.PI * run) / total; out.set(v, [Math.cos(t), Math.sin(t)]); run += lengths[k]; });
  return out;
}

/**
 * Solve u_i = Σ_j λ_ij u_j for the inner vertices by Gauss–Seidel sweeps, with
 * the boundary positions given as a Map index → [x, y].
 * Returns { positions, lambda (normalised weights, a Map per vertex), sweeps, residual }.
 */
export function flatten(mesh, kind, fixed, { tol = 1e-12, maxSweeps = 20000 } = {}) {
  const w = edgeWeights(mesh, kind);
  const lambda = w.map((row) => {
    let sum = 0;
    row.forEach((v) => { sum += v; });
    return new Map([...row].map(([j, v]) => [j, v / sum]));
  });
  const positions = mesh.vertices.map((_, i) => (fixed.has(i) ? [...fixed.get(i)] : [0, 0]));
  let sweeps = 0, residual = Infinity;
  while (sweeps < maxSweeps && residual > tol) {
    residual = 0;
    for (const i of mesh.inner) {
      let x = 0, y = 0;
      lambda[i].forEach((l, j) => { x += l * positions[j][0]; y += l * positions[j][1]; });
      residual = Math.max(residual, Math.abs(x - positions[i][0]), Math.abs(y - positions[i][1]));
      positions[i] = [x, y];
    }
    sweeps++;
  }
  return { positions, lambda, sweeps, residual };
}

/** Number of triangles of the flattened mesh whose orientation is reversed (or zero). */
export function flippedTriangles(mesh, positions) {
  let count = 0;
  for (const [a, b, c] of mesh.triangles) {
    const p = positions[a], q = positions[b], r = positions[c];
    if ((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]) <= 0) count++;
  }
  return count;
}
