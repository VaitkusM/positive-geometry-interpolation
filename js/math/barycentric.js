/**
 * barycentric.js — barycentric coordinates as ratios of canonical forms.
 *
 * The central construction of the paper (eqs. 4.11–4.13):
 *
 *     λ_i(x) = Ω( wedge at vertex i ) / Ω( whole shape )
 *
 * For a triangle this is ordinary barycentric interpolation, for a convex
 * polygon it gives Wachspress coordinates. The "classic" area formulas are
 * implemented as well so that the tests (and the applet) can show that both
 * routes give identical numbers.
 */

import { mod, triArea, edgeLines, lineDist } from "./polygon.js";
import { vertexWedges } from "./canonical.js";

/** Linear interpolation weights on [a, b]: returns [λ_a, λ_b]. */
export function segmentCoords(a, b, x) {
  // Shepard-like form (2.2): weights 1/(x−a) and 1/(b−x), then normalise.
  const wa = 1 / (x - a), wb = 1 / (b - x);
  return [wa / (wa + wb), wb / (wa + wb)];
}

/**
 * Wachspress coordinates of x in a convex CCW polygon, computed as ratios of
 * canonical functions: λ_i = w_i / Σ_k w_k with w_i the wedge function of
 * vertex i (see canonical.js). Valid for x strictly inside the polygon.
 */
export function wachspress(pts, x) {
  const w = vertexWedges(pts, x);
  let sum = 0;
  for (const v of w) sum += v;
  return w.map((v) => v / sum);
}

/**
 * Wachspress coordinates by the classic area formula (2.5):
 *     w_i = C_i / (A_{i−1} · A_i),
 * where C_i = area(p_{i−1}, p_i, p_{i+1}) and A_i = area(x, p_i, p_{i+1}).
 * Used only as an independent cross-check.
 */
export function wachspressClassic(pts, x) {
  const n = pts.length;
  const A = pts.map((p, i) => triArea(x, p, pts[(i + 1) % n]));
  const w = pts.map((p, i) =>
    triArea(pts[mod(i - 1, n)], p, pts[(i + 1) % n]) / (A[mod(i - 1, n)] * A[i]));
  let sum = 0;
  for (const v of w) sum += v;
  return w.map((v) => v / sum);
}

/**
 * Sub-triangle areas of a triangle: A_i is the area of the triangle formed by
 * x and the side OPPOSITE to vertex i (so λ_i = A_i / A). Returns {A, Ai:[…]}.
 */
export function triangleAreas(p0, p1, p2, x) {
  return {
    A: triArea(p0, p1, p2),
    Ai: [triArea(x, p1, p2), triArea(x, p2, p0), triArea(x, p0, p1)],
  };
}

/**
 * Polar dual polygon of P with respect to the point x (x plays the role of the
 * origin): each edge line h_i = 0 becomes the dual vertex
 *     d_i = n_i / h_i(x).
 * The dual vertices are in CCW order. The triangle (0, d_{i−1}, d_i) is dual
 * to the primal vertex i and has area w_i / 2, hence
 *     λ_i = area(0, d_{i−1}, d_i) / area(dual)      (Ju, Schaefer, Warren, Desbrun).
 */
export function polarDual(pts, x) {
  return edgeLines(pts).map((l) => {
    const h = lineDist(l, x);
    return [l.n[0] / h, l.n[1] / h];
  });
}

/**
 * All non-negative coordinates of x at once. The numbers λ_i ≥ 0 with Σ λ_i = 1
 * and Σ λ_i p_i = x form a convex polytope of dimension n − 3 (the part of the
 * simplex with n corners that lies above x under the map e_i ↦ p_i). Its
 * corners have at most three coordinates different from zero: they are the
 * barycentric coordinates of x in the triangles p_i p_j p_k that contain x.
 *
 * For values f_i at the vertices, this returns the smallest and the largest
 * interpolated value Σ λ_i f_i over that polytope, with the triangles and the
 * coordinates at which they are taken. Both are taken at corners, because the
 * interpolated value is linear in λ.
 */
export function coordinateRange(pts, x, values) {
  const n = pts.length, eps = 1e-12;
  let lo = null, hi = null;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) for (let k = j + 1; k < n; k++) {
    const area = triArea(pts[i], pts[j], pts[k]);
    if (Math.abs(area) < eps) continue;
    const b = [triArea(x, pts[j], pts[k]) / area, triArea(pts[i], x, pts[k]) / area, triArea(pts[i], pts[j], x) / area];
    if (Math.min(...b) < -1e-9) continue;
    const value = b[0] * values[i] + b[1] * values[j] + b[2] * values[k];
    const lambda = new Array(n).fill(0);
    lambda[i] = b[0]; lambda[j] = b[1]; lambda[k] = b[2];
    const hit = { value, triangle: [i, j, k], lambda };
    if (!lo || value < lo.value) lo = hit;
    if (!hi || value > hi.value) hi = hit;
  }
  return { min: lo, max: hi };
}

/** Weighted combination Σ λ_i v_i of points (or any equal-length arrays). */
export function combine(lambda, values) {
  const out = new Array(values[0].length).fill(0);
  lambda.forEach((l, i) => values[i].forEach((v, k) => (out[k] += l * v)));
  return out;
}

/* ------------------------------------------------------------------ */
/*  Mean value coordinates (for the comparison in Section 8.3)         */
/* ------------------------------------------------------------------ */

/**
 * Unnormalised mean value weights (Floater 2003) of x in a convex CCW polygon:
 *     w_i = ( tan(α_{i−1}/2) + tan(α_i/2) ) / |p_i − x|,
 * where α_i is the angle at x between p_i and p_{i+1}.
 *
 * Their sum equals the PERIMETER of the polar dual polygon about x, whereas
 * the Wachspress weights of canonical.js sum to twice its AREA. Reason: with
 * ρ(θ) the distance from x to the boundary in direction θ, the mean value sum
 * is ∫ dθ / ρ(θ); 1/ρ is the support function of the dual, and the integral of
 * a support function over all directions is the perimeter (Cauchy's formula).
 */
export function meanValueWeights(pts, x) {
  const n = pts.length;
  const d = pts.map((p) => [p[0] - x[0], p[1] - x[1]]);
  const r = d.map((v) => Math.hypot(v[0], v[1]));
  const t = d.map((v, i) => {
    const u = d[(i + 1) % n];
    const alpha = Math.atan2(v[0] * u[1] - v[1] * u[0], v[0] * u[0] + v[1] * u[1]);
    return Math.tan(alpha / 2);
  });
  return d.map((_, i) => (t[mod(i - 1, n)] + t[i]) / r[i]);
}

/** Mean value coordinates λ_i (normalised weights). */
export function meanValue(pts, x) {
  const w = meanValueWeights(pts, x);
  const sum = w.reduce((a, b) => a + b, 0);
  return w.map((v) => v / sum);
}

/* ------------------------------------------------------------------ */
/*  The wheel: force polygons of barycentric coordinates (Section 5)   */
/* ------------------------------------------------------------------ */

/**
 * Force polygon at the hub x for three kinds of barycentric coordinates.
 *
 * Join x to every vertex by a spoke pulling with the force w_i (p_i − x).
 * Turned by a right angle, these forces are the edges of a closed polygon
 * (that it closes is linear precision). With r_i = |p_i − x| and u_i the unit
 * vector from x to p_i, edge i lies on the line  y · u_i = −ρ_i  (beyond x as
 * seen from p_i; the same orientation as polarDual above, which uses inward
 * normals), where
 *
 *     kind "wachspress":  ρ_i = 1 / r_i   (the polar dual of the polygon)
 *     kind "meanvalue":   ρ_i = 1         (circumscribed about the unit circle)
 *     kind "harmonic":    ρ_i = r_i / 2   (perpendicular bisectors of the spokes)
 *
 * and  w_i = (signed length of edge i) / r_i.
 *
 * The polygon is the force diagram of the whole wheel (rim bars included)
 * exactly when the lines through its vertices v_i perpendicular to the rim
 * bars i pass through one point O; then |O − v_i| is the force in rim bar i.
 * The force triangle of vertex i has its third corner at
 *     apex_i = (line through v_{i−1} along n_{i−1}) ∩ (line through v_i along n_i),
 * so the test is whether all apexes coincide. This happens for the Wachspress
 * weights (O = x), and for any weights on a triangle.
 *
 * @returns {{ v:number[][], weights:number[], apex:number[][], spread:number }}
 *   v[i]     vertex between edge i and edge i+1 (coordinates relative to x)
 *   weights  the unnormalised weights w_i
 *   apex[i]  third corner of the force triangle of vertex i
 *   spread   largest distance between two apexes, relative to the polygon's size
 */
export function forcePolygon(pts, x, kind = "wachspress") {
  const n = pts.length;
  const r = pts.map((p) => Math.hypot(p[0] - x[0], p[1] - x[1]));
  const u = pts.map((p, i) => [(p[0] - x[0]) / r[i], (p[1] - x[1]) / r[i]]);
  const rho = r.map((ri) => (kind === "wachspress" ? 1 / ri : kind === "meanvalue" ? 1 : ri / 2));
  // v_i: intersection of the edge lines i and i+1 (Cramer's rule)
  // (computed first for the lines y · u_i = +ρ_i, where the signed edge lengths are simplest)
  const v = u.map((a, i) => {
    const j = (i + 1) % n, b = u[j], d = a[0] * b[1] - a[1] * b[0];
    return [(rho[i] * b[1] - rho[j] * a[1]) / d, (a[0] * rho[j] - b[0] * rho[i]) / d];
  });
  const weights = u.map((a, i) => {
    const prev = v[mod(i - 1, n)];
    return ((v[i][0] - prev[0]) * -a[1] + (v[i][1] - prev[1]) * a[0]) / r[i];
  });
  // reflect in x, so that for Wachspress weights v_i is polarDual's d_i = n_i / h_i
  v.forEach((q) => { q[0] = -q[0]; q[1] = -q[1]; });
  const normals = edgeLines(pts).map((l) => l.n);
  const apex = v.map((q, i) => {
    const j = mod(i - 1, n), p = v[j], a = normals[j], b = normals[i];
    const d = a[0] * b[1] - a[1] * b[0];
    const s = ((q[0] - p[0]) * b[1] - (q[1] - p[1]) * b[0]) / d;   // p + s a = q + t b
    return [p[0] + s * a[0], p[1] + s * a[1]];
  });
  const size = Math.max(...v.map((q) => Math.hypot(q[0], q[1])));
  let spread = 0;
  for (let i = 0; i < n; i++) for (let k = i + 1; k < n; k++) {
    spread = Math.max(spread, Math.hypot(apex[i][0] - apex[k][0], apex[i][1] - apex[k][1]) / size);
  }
  return { v, weights, apex, spread };
}

/* ------------------------------------------------------------------ */
/*  The common coordinates in their usual forms (Section 0)            */
/* ------------------------------------------------------------------ */

/** Normalise weights to coordinates: λ_i = w_i / Σ_k w_k. */
export function normalise(w) {
  let sum = 0;
  for (const v of w) sum += v;
  return w.map((v) => v / sum);
}

/** Cotangent of the angle at `apex` from the direction to a to the direction to b (counter-clockwise). */
function cotAt(apex, a, b) {
  const u = [a[0] - apex[0], a[1] - apex[1]], v = [b[0] - apex[0], b[1] - apex[1]];
  return (u[0] * v[0] + u[1] * v[1]) / (u[0] * v[1] - u[1] * v[0]);
}

/**
 * Wachspress weights in the local form of Meyer, Barr, Lee and Desbrun (2002):
 *     w_i = ( cot γ_{i−1} + cot β_i ) / |p_i − x|²,
 * with γ_{i−1} and β_i the two angles AT THE VERTEX p_i between the spoke
 * p_i x and the edges to p_{i−1} and to p_{i+1}.
 * Equal to half the weight C_i / (A_{i−1} A_i) of the area formula.
 */
export function wachspressCotWeights(pts, x) {
  const n = pts.length;
  return pts.map((p, i) => {
    const r2 = (p[0] - x[0]) ** 2 + (p[1] - x[1]) ** 2;
    return (cotAt(p, x, pts[mod(i - 1, n)]) + cotAt(p, pts[(i + 1) % n], x)) / r2;
  });
}

/**
 * Discrete harmonic weights (the "cotangent weights" of Pinkall and Polthier):
 *     w_i = cot β_{i−1} + cot γ_i,
 * with β_{i−1} the angle at p_{i−1} and γ_i the angle at p_{i+1}, both
 * OPPOSITE the spoke x p_i in the two triangles that share it.
 * Unlike the other weights they can be negative inside a convex polygon.
 */
export function discreteHarmonicWeights(pts, x) {
  const n = pts.length;
  return pts.map((p, i) =>
    cotAt(pts[mod(i - 1, n)], p, x) + cotAt(pts[(i + 1) % n], x, p));
}

/**
 * The three-point family of Floater, Hormann and Kós (2006):
 *     w_i = ( r_{i+1}^p A_{i−1} − r_i^p B_i + r_{i−1}^p A_i ) / ( A_{i−1} A_i ),
 * r_i = |p_i − x|,  A_i = area(x, p_i, p_{i+1}),  B_i = area(x, p_{i−1}, p_{i+1}).
 * p = 0: Wachspress, p = 1: mean value, p = 2: discrete harmonic coordinates
 * (the weights are C_i / (A_{i−1} A_i), twice the mean value weights and twice
 * the cotangent weights, respectively).
 */
export function threePointWeights(pts, x, p) {
  const n = pts.length;
  const c = pts.map((q) => Math.hypot(q[0] - x[0], q[1] - x[1]) ** p);
  const A = pts.map((q, i) => triArea(x, q, pts[(i + 1) % n]));
  return pts.map((_, i) => {
    const j = mod(i - 1, n), k = (i + 1) % n;
    return (c[k] * A[j] - c[i] * triArea(x, pts[j], pts[k]) + c[j] * A[i]) / (A[j] * A[i]);
  });
}

/**
 * Wachspress weights in the "global" polynomial form
 *     ŵ_i = C_i · Π_{j ≠ i−1, i} A_j(x),
 * the area weights C_i / (A_{i−1} A_i) multiplied by the product of all A_j.
 * No division: the form is valid on the boundary of the polygon as well, and
 * it shows that the coordinates are rational of degree n − 2 over n − 3 (the
 * sum Σ ŵ_i is, up to a constant factor, the adjoint polynomial of Section 6).
 */
export function wachspressGlobalWeights(pts, x) {
  const n = pts.length;
  const A = pts.map((p, i) => triArea(x, p, pts[(i + 1) % n]));
  return pts.map((p, i) => {
    let w = triArea(pts[mod(i - 1, n)], p, pts[(i + 1) % n]);
    for (let j = 0; j < n; j++) if (j !== i && j !== mod(i - 1, n)) w *= A[j];
    return w;
  });
}

/* ------------------------------------------------------------------ */
/*  General constructions (Section 0)                                  */
/* ------------------------------------------------------------------ */

/**
 * The closed polygon around x whose edge i lies on the line
 *     y · u_i = ρ_i,      u_i = (p_i − x) / r_i,
 * perpendicular to the spoke from x to p_i, for any distances ρ_i.
 * Its signed edge lengths L_i give weights w_i = L_i / r_i with linear
 * precision, because the edge vectors of a closed polygon sum to zero.
 * With ρ_i = c_i / r_i these are half the weights of the three-point formula
 * (threePointWeights with general c_i); ρ_i = r_i^{p−1} is its one-parameter family.
 *
 * @returns {{ v:number[][], lengths:number[], weights:number[] }}
 *   v[i] is the corner between edge i and edge i+1, relative to x.
 */
export function spokePolygon(pts, x, rho) {
  const n = pts.length;
  const r = pts.map((p) => Math.hypot(p[0] - x[0], p[1] - x[1]));
  const u = pts.map((p, i) => [(p[0] - x[0]) / r[i], (p[1] - x[1]) / r[i]]);
  const v = u.map((a, i) => {
    const j = (i + 1) % n, b = u[j], d = a[0] * b[1] - a[1] * b[0];
    return [(rho[i] * b[1] - rho[j] * a[1]) / d, (a[0] * rho[j] - b[0] * rho[i]) / d];
  });
  const lengths = u.map((a, i) => {
    const prev = v[mod(i - 1, n)];
    return (v[i][0] - prev[0]) * -a[1] + (v[i][1] - prev[1]) * a[0];
  });
  return { v, lengths, weights: lengths.map((l, i) => l / r[i]) };
}

/** The three-point formula with arbitrary numbers c_i (see threePointWeights for c_i = r_i^p). */
export function threePointGeneral(pts, x, c) {
  const n = pts.length;
  const A = pts.map((q, i) => triArea(x, q, pts[(i + 1) % n]));
  return pts.map((_, i) => {
    const j = mod(i - 1, n), k = (i + 1) % n;
    return (c[k] * A[j] - c[i] * triArea(x, pts[j], pts[k]) + c[j] * A[i]) / (A[j] * A[i]);
  });
}

/**
 * Where the ray from x in direction θ leaves a convex polygon:
 * { rho, edge, s } with the point x + ρ (cos θ, sin θ) = p_edge + s (p_edge+1 − p_edge).
 */
export function rayExit(pts, x, theta) {
  const d = [Math.cos(theta), Math.sin(theta)], n = pts.length;
  let best = null;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n], e = [b[0] - a[0], b[1] - a[1]];
    const den = d[0] * e[1] - d[1] * e[0];
    if (Math.abs(den) < 1e-14) continue;
    const rho = ((a[0] - x[0]) * e[1] - (a[1] - x[1]) * e[0]) / den;
    const s = ((a[0] - x[0]) * d[1] - (a[1] - x[1]) * d[0]) / den;
    if (rho > 0 && s >= -1e-9 && s <= 1 + 1e-9 && (!best || rho < best.rho)) best = { rho, edge: i, s: Math.max(0, Math.min(1, s)) };
  }
  return best;
}

/**
 * Coordinates of x in a convex polygon obtained by averaging over directions.
 * The data on the boundary are the piecewise linear "hats" of the vertices.
 *
 *   kind "rays"    every direction θ in [0, 2π) sees one boundary point at the
 *                  distance ρ(θ); its data are averaged with the weight 1/ρ(θ).
 *                  The result is the mean value coordinates.
 *   kind "chords"  (Gordon and Wixom) every line through x, θ in [0, π), meets
 *                  the boundary in two points at the distances ρ and ρ̃; the
 *                  data are interpolated linearly along the chord,
 *                  (ρ̃ f(p) + ρ f(p̃)) / (ρ + ρ̃), and averaged over θ.
 *
 * The integrals are computed by Simpson's rule on each interval of directions
 * between two consecutive vertex directions (for chords: vertex directions
 * modulo π), where the integrand is smooth.
 */
export function directionAverage(pts, x, kind = "rays", steps = 24) {
  const n = pts.length, period = kind === "rays" ? 2 * Math.PI : Math.PI;
  const breaks = pts.map((p) => {
    const t = Math.atan2(p[1] - x[1], p[0] - x[0]);
    return ((t % period) + period) % period;
  }).sort((a, b) => a - b);
  const sum = new Array(n).fill(0);
  let total = 0;
  const add = (theta, weight) => {
    const hit = rayExit(pts, x, theta);
    if (kind === "rays") {
      const w = weight / hit.rho;
      sum[hit.edge] += w * (1 - hit.s);
      sum[(hit.edge + 1) % n] += w * hit.s;
      total += w;
    } else {
      const back = rayExit(pts, x, theta + Math.PI), len = hit.rho + back.rho;
      sum[hit.edge] += weight * (back.rho / len) * (1 - hit.s);
      sum[(hit.edge + 1) % n] += weight * (back.rho / len) * hit.s;
      sum[back.edge] += weight * (hit.rho / len) * (1 - back.s);
      sum[(back.edge + 1) % n] += weight * (hit.rho / len) * back.s;
      total += weight;
    }
  };
  for (let k = 0; k < breaks.length; k++) {
    const a = breaks[k], b = k + 1 < breaks.length ? breaks[k + 1] : breaks[0] + period;
    if (b - a < 1e-12) continue;
    // Simpson's rule; the end points are moved a hair inwards so that each ray hits the intended edge
    const eps = 1e-9 * (b - a), lo = a + eps, h = (b - a - 2 * eps) / steps;
    for (let m = 0; m <= steps; m++) add(lo + m * h, (m === 0 || m === steps ? 1 : m % 2 ? 4 : 2) * h / 3);
  }
  return sum.map((v) => v / total);
}

/**
 * The projection onto a circle around x that Floater used to derive the mean
 * value coordinates. With e_k = (p_k − x) / r_k the unit vector towards p_k
 * and α_k the angle at x between p_k and p_{k+1}:
 *
 *   arc[k] = ∫ (cos θ, sin θ) dθ over the directions between p_k and p_{k+1}
 *          = tan(α_k / 2) (e_k + e_{k+1}),
 *
 * and the arcs of the whole circle sum to zero. Collecting the terms with e_i
 * gives  Σ_i (tan(α_{i−1}/2) + tan(α_i/2)) / r_i · (p_i − x) = 0,
 * which is the linear precision of the mean value weights.
 * Returns { e, r, alpha, tan, arc, weights }.
 */
export function circleProjection(pts, x) {
  const n = pts.length;
  const d = pts.map((p) => [p[0] - x[0], p[1] - x[1]]);
  const r = d.map((v) => Math.hypot(v[0], v[1]));
  const e = d.map((v, i) => [v[0] / r[i], v[1] / r[i]]);
  const alpha = e.map((v, i) => {
    const u = e[(i + 1) % n];
    return Math.atan2(v[0] * u[1] - v[1] * u[0], v[0] * u[0] + v[1] * u[1]);
  });
  const tan = alpha.map((a) => Math.tan(a / 2));
  const arc = e.map((v, i) => {
    const u = e[(i + 1) % n];
    return [tan[i] * (v[0] + u[0]), tan[i] * (v[1] + u[1])];
  });
  const weights = e.map((_, i) => (tan[mod(i - 1, n)] + tan[i]) / r[i]);
  return { e, r, alpha, tan, arc, weights };
}
