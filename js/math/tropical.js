/**
 * tropical.js — the tropical reading of the dual-volume formula (Section 8.2).
 *
 * Tropical arithmetic replaces (+, ×) by (max, +). A polynomial with exponent
 * vectors p_0 … p_{n−1} and positive coefficients becomes the piecewise linear
 * function  t ↦ max_i ⟨p_i, t⟩,  the support function of its Newton polygon P.
 * Shifted to the evaluation point x, this is
 *
 *        T_x(t) = max_i ⟨x − p_i, t⟩ .
 *
 * 1. { T_x ≤ 1 } is the polar dual polygon P*_x of barycentric.js, and
 *        C_P(x) = ∫_{R²} exp(−T_x(t)) dt        (= 2 · Area(P*_x)).
 *    T_x is linear on the cone N_i where the vertex i attains the maximum (the
 *    cone over the dual edge of p_i), and the integral over N_i alone is the
 *    wedge weight w_i. So the Wachspress coordinate λ_i is the share of the
 *    integral that comes from the linear piece of the vertex i.
 *
 * 2. Before the limit. For ε > 0 replace the maximum by the smooth function
 *        F_ε(t) = ε · log Σ_i exp(⟨x − p_i, t⟩ / ε)   ≥ T_x(t),   → T_x as ε → 0.
 *    Z_ε(x) = ∫ exp(−F_ε) dt is the "stringy canonical form" of Arkani-Hamed,
 *    He and Lam for the polynomial Σ_i y^{p_i} with α' = ε (substitute
 *    t = ε·log y). With the weights σ_i = exp(⟨x − p_i, t⟩/ε) / Σ_k exp(…) put
 *        λ_i^ε(x) = (1 / Z_ε) ∫ σ_i(t) exp(−F_ε(t)) dt .
 *    These are positive and sum to one, and Σ_i λ_i^ε (x − p_i) = 0 because
 *    Σ_i σ_i (x − p_i) = ∇F_ε and ∫ ∇(exp(−F_ε)) dt = 0: they are barycentric
 *    coordinates for every ε. For ε → 0 they tend to the Wachspress
 *    coordinates; for ε → ∞ the integral concentrates at the minimum of F_ε
 *    and they tend to the maximum entropy coordinates (uniform prior).
 *
 * 3. One variable. For the segment [a, b] the tropical function is
 *    max((x − a)t, (x − b)t); the integral of exp(−T) over t > 0 is 1/(x − a),
 *    over t < 0 it is 1/(b − x), and the smoothed integral is a Beta function.
 *
 * 4. The octahedron of line space. Lifting the vertex ij of the hypersimplex
 *    Δ(2,4) to the height P_ij and looking at the lifted points from above
 *    gives a regular subdivision; for a positive tropical Plücker vector it is
 *    a cut into two square pyramids (Łukowski, Parisi, Williams).
 *
 * 5. Bézier curves. With the weights s^{λ_a}, a rational Bézier curve tends for
 *    s → ∞ to the union of the curves that belong to the upper edges of the
 *    lifted points (a, λ_a) (García-Puente, Sottile, Zhu).
 */

import { dot, sub } from "./polygon.js";
import { polygonCanonical } from "./canonical.js";
import { polarDual, wachspress } from "./barycentric.js";

/** The tropical function T_x(t) = max_i ⟨x − p_i, t⟩ and the index of the vertex that attains it. */
export function tropical(pts, x, t) {
  let value = -Infinity, index = -1;
  pts.forEach((p, i) => {
    const v = dot(sub(x, p), t);
    if (v > value) { value = v; index = i; }
  });
  return { value, index };
}

/**
 * The smooth function F_ε(t) and its weights σ_i(t) (a "softmax").
 * For eps = 0 this is the tropical function, with weight one on the maximiser.
 * Returns {value, sigma}.
 */
export function soft(pts, x, t, eps) {
  const a = pts.map((p) => dot(sub(x, p), t)), m = Math.max(...a);
  if (!(eps > 0)) return { value: m, sigma: a.map((v) => (v === m ? 1 : 0)) };
  const e = a.map((v) => Math.exp((v - m) / eps)), S = e.reduce((u, v) => u + v, 0);
  return { value: m + eps * Math.log(S), sigma: e.map((v) => v / S) };
}

// 8-point Gauss–Legendre rule on [−1, 1]
const GL_X = [0.1834346424956498, 0.5255324099163290, 0.7966664774136267, 0.9602898564975363];
const GL_W = [0.3626837833783620, 0.3137066458778873, 0.2223810344533745, 0.1012285362903763];
// break points of one cone, as fractions of its opening angle: finer near the
// two rays, where for small ε the weights σ change quickly
const PANELS = [0, 0.005, 0.02, 0.06, 0.15, 0.32, 0.5, 0.68, 0.85, 0.94, 0.98, 0.995, 1];

/**
 * Z_ε(x) and the coordinates λ^ε(x), by quadrature in polar coordinates.
 * With t = (ρ / h(θ)) · u(θ), where h(θ) = T_x(u(θ)), one has F_ε = ρ + (a
 * bounded term), so the radial integrand decays like ρ·e^{−ρ} in every
 * direction. The angular integral is split at the rays of the normal fan.
 * Returns {Z, lambda}. For eps = 0 the closed formulas are returned.
 */
export function softCoordinates(pts, x, eps, radialSteps = 120) {
  const n = pts.length;
  if (!(eps > 0)) return { Z: polygonCanonical(pts, x), lambda: wachspress(pts, x) };
  const d = polarDual(pts, x), a = pts.map((p) => sub(x, p));
  // radial variable ρ = r², so that the nodes are dense near ρ = 0, where for
  // small ε the weights σ change quickly along the ray
  const rMax = Math.sqrt(36 + eps * Math.log(n)), dr = rMax / radialSteps;
  let Z = 0;
  const num = new Array(n).fill(0), b = new Array(n), e = new Array(n);

  function ray(theta, weight) {
    const u = [Math.cos(theta), Math.sin(theta)];
    let h = -Infinity;
    for (let j = 0; j < n; j++) { b[j] = dot(a[j], u); if (b[j] > h) h = b[j]; }
    for (let j = 0; j < n; j++) b[j] = (b[j] / h - 1) / eps;      // ≤ 0
    const f = weight / (h * h);
    for (let k = 1; k <= radialSteps; k++) {                       // Simpson; the integrand vanishes at ρ = 0
      const r = k * dr, rho = r * r, simpson = k === radialSteps ? 1 : k % 2 ? 4 : 2;
      let S = 0;
      for (let j = 0; j < n; j++) { e[j] = Math.exp(rho * b[j]); S += e[j]; }
      const g = f * (simpson * dr / 3) * 2 * r * rho * Math.exp(-rho - eps * Math.log(S));
      Z += g;
      for (let j = 0; j < n; j++) num[j] += g * e[j] / S;
    }
  }

  for (let i = 0; i < n; i++) {
    const p = d[(i + n - 1) % n], q = d[i];
    const t0 = Math.atan2(p[1], p[0]);
    let t1 = Math.atan2(q[1], q[0]);
    while (t1 <= t0) t1 += 2 * Math.PI;
    for (let k = 0; k + 1 < PANELS.length; k++) {
      const lo = t0 + PANELS[k] * (t1 - t0), hi = t0 + PANELS[k + 1] * (t1 - t0);
      const mid = (lo + hi) / 2, half = (hi - lo) / 2;
      for (let g = 0; g < 4; g++) {
        ray(mid - half * GL_X[g], half * GL_W[g]);
        ray(mid + half * GL_X[g], half * GL_W[g]);
      }
    }
  }
  return { Z, lambda: num.map((v) => v / Z) };
}

/**
 * Maximum entropy coordinates with uniform prior (Sukumar 2004):
 *     λ_i = exp(⟨x − p_i, s⟩) / Σ_k exp(⟨x − p_k, s⟩),
 * where s minimises log Σ_k exp(⟨x − p_k, s⟩), i.e. Σ_i λ_i (x − p_i) = 0.
 * Damped Newton iteration; the function is strictly convex for x inside P.
 */
export function maxEntropy(pts, x) {
  const a = pts.map((p) => sub(x, p));
  const G = (s) => soft(pts, x, s, 1);
  let s = [0, 0], cur = G(s);
  for (let it = 0; it < 100; it++) {
    let gx = 0, gy = 0, hxx = 0, hxy = 0, hyy = 0;
    cur.sigma.forEach((w, i) => {
      gx += w * a[i][0]; gy += w * a[i][1];
      hxx += w * a[i][0] * a[i][0]; hxy += w * a[i][0] * a[i][1]; hyy += w * a[i][1] * a[i][1];
    });
    if (Math.hypot(gx, gy) < 1e-13) break;
    hxx -= gx * gx; hxy -= gx * gy; hyy -= gy * gy;
    const D = hxx * hyy - hxy * hxy;
    const step = [-(hyy * gx - hxy * gy) / D, -(hxx * gy - hxy * gx) / D];
    let k = 1, next, trial;
    for (;;) {
      trial = [s[0] + k * step[0], s[1] + k * step[1]];
      next = G(trial);
      if (next.value <= cur.value || k < 1e-8) break;
      k /= 2;
    }
    s = trial; cur = next;
  }
  return { lambda: cur.sigma, s };
}

/* ------------------------------------------------------------------ */
/*  One variable: the segment                                           */
/* ------------------------------------------------------------------ */

/** log Γ(z) for z > 0 (Lanczos approximation, relative error below 1e-9). */
export function lgamma(z) {
  const g = [76.18009172947146, -86.50532032941677, 24.01409824083091,
    -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
  let y = z, t = z + 5.5, ser = 1.000000000190015;
  t -= (z + 0.5) * Math.log(t);
  for (const c of g) ser += c / ++y;
  return -t + Math.log((2.5066282746310005 * ser) / z);
}

/** F_ε(t) and the two weights (σ_a, σ_b) for the segment [a, b] and the point x. */
export const segmentSoft = (a, b, x, t, eps) => soft([[a, 0], [b, 0]], [x, 0], [t, 0], eps);

/**
 * ∫ exp(−F_ε(t)) dt for the segment: (ε / (b − a)) · B(εu, ε(1 − u)), u = (x − a)/(b − a).
 * For ε → 0 this tends to 1/(x − a) + 1/(b − x), the canonical function of the segment.
 */
export function segmentStringy(a, b, x, eps) {
  if (!(eps > 0)) return 1 / (x - a) + 1 / (b - x);
  const u = (x - a) / (b - a);
  return (eps / (b - a)) * Math.exp(lgamma(eps * u) + lgamma(eps * (1 - u)) - lgamma(eps));
}

/* ------------------------------------------------------------------ */
/*  The octahedron Δ(2,4) and its regular subdivisions                  */
/* ------------------------------------------------------------------ */

export const PLUCKER_KEYS = ["12", "13", "14", "23", "24", "34"];

/**
 * The heights P_ij = distance between the leaves i and j of a tree with four
 * leaves, all four leaf edges of length one.
 *   split "12|34" or "14|23": an inner edge of length `inner` separates the two pairs;
 *   split "13|24": the same (this tree cannot be drawn in the plane with its leaves in cyclic order);
 *   inner = 0: the star.
 */
export function treeDistances(split, inner) {
  const together = split.split("|");
  const P = {};
  for (const k of PLUCKER_KEYS) P[k] = 2 + (together.includes(k) ? 0 : inner);
  return P;
}

/** max(P12 + P34, P14 + P23) − (P13 + P24): zero exactly for positive tropical Plücker vectors. */
export const tropicalPlucker = (P) => Math.max(P[12] + P[34], P[14] + P[23]) - (P[13] + P[24]);

/** Solve the n×n system M c = r by Gaussian elimination; null if singular. */
function solve(M, r) {
  const n = r.length, A = M.map((row, i) => [...row, r[i]]);
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let i = c + 1; i < n; i++) if (Math.abs(A[i][c]) > Math.abs(A[piv][c])) piv = i;
    if (Math.abs(A[piv][c]) < 1e-12) return null;
    [A[c], A[piv]] = [A[piv], A[c]];
    for (let i = 0; i < n; i++) {
      if (i === c) continue;
      const f = A[i][c] / A[c][c];
      for (let k = c; k <= n; k++) A[i][k] -= f * A[c][k];
    }
  }
  return A.map((row, i) => row[n] / A[i][i]);
}

/**
 * Regular subdivision of the octahedron Δ(2,4) (vertices e_i + e_j) induced by
 * the heights P_ij: the projections of the upper faces of the convex hull of
 * the lifted points. A cell is the set of vertices on which a linear function
 * c_i + c_j agrees with P while lying above it everywhere else.
 * Returns the three-dimensional cells as sorted lists of keys, e.g.
 * [["12","13","14","23","24"], ["13","14","23","24","34"]].
 */
export function octahedronSubdivision(P, tol = 1e-9) {
  const vec = (k) => [1, 2, 3, 4].map((i) => (k.includes(String(i)) ? 1 : 0));
  const cells = new Map();
  const K = PLUCKER_KEYS;
  for (let a = 0; a < 6; a++) for (let b = a + 1; b < 6; b++) for (let c = b + 1; c < 6; c++) for (let d = c + 1; d < 6; d++) {
    const pick = [K[a], K[b], K[c], K[d]];
    const coef = solve(pick.map(vec), pick.map((k) => P[k]));
    if (!coef) continue;
    const gap = K.map((k) => vec(k).reduce((u, v, i) => u + v * coef[i], 0) - P[k]);
    if (gap.some((g) => g < -tol)) continue;                 // some lifted point lies above: not an upper face
    const cell = K.filter((_, i) => Math.abs(gap[i]) <= tol);
    cells.set(cell.join(" "), cell);
  }
  return [...cells.values()];
}

/* ------------------------------------------------------------------ */
/*  Rational Bézier curves whose weights tend to infinity               */
/* ------------------------------------------------------------------ */

const binomial = (n, k) => { let r = 1; for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i; return r; };

/**
 * The upper edges of the convex hull of the lifted points (a, λ_a), a = 0 … n.
 * Returns a list of faces; each face is the list of all indices on one edge
 * (its two ends and every point in between that lies exactly on it).
 */
export function upperHullFaces(lambda, tol = 1e-9) {
  const n = lambda.length - 1, faces = [];
  let i = 0;
  while (i < n) {
    // the next hull vertex: the largest slope from i, and among ties the farthest point
    let best = i + 1;
    for (let j = i + 2; j <= n; j++) {
      if ((lambda[j] - lambda[i]) / (j - i) >= (lambda[best] - lambda[i]) / (best - i) - tol) best = j;
    }
    const slope = (lambda[best] - lambda[i]) / (best - i), face = [];
    for (let j = i; j <= best; j++) if (Math.abs(lambda[j] - lambda[i] - slope * (j - i)) <= tol) face.push(j);
    faces.push(face);
    i = best;
  }
  return faces;
}

/**
 * Point of the rational Bézier curve with control points b_a and weights
 * s^{λ_a}, at the parameter x ∈ [0, 1]. Computed with logarithms, so that
 * very large s cause no overflow.
 */
export function liftedBezier(ctrl, lambda, s, x) {
  const n = ctrl.length - 1, L = Math.log(s);
  if (x <= 0) return ctrl[0].slice();
  if (x >= 1) return ctrl[n].slice();
  const e = ctrl.map((_, a) => lambda[a] * L + Math.log(binomial(n, a)) + a * Math.log(x) + (n - a) * Math.log(1 - x));
  const m = Math.max(...e), w = e.map((v) => Math.exp(v - m)), W = w.reduce((u, v) => u + v, 0);
  return [0, 1].map((c) => ctrl.reduce((u, b, a) => u + w[a] * b[c], 0) / W);
}

/**
 * Parameter values x ∈ [0, 1] at which to sample the curve with the weights
 * s^{λ_a}. For large s the curve runs through most of its length while
 * u = x/(1 − x) is extremely small or large, so the samples are spaced evenly
 * in log u, over a range that covers every piece of the limit.
 */
export function bezierSamples(lambda, s, n = 600) {
  let steep = 0;
  for (let a = 0; a < lambda.length; a++) for (let b = a + 1; b < lambda.length; b++) {
    steep = Math.max(steep, Math.abs(lambda[b] - lambda[a]) / (b - a));
  }
  const L = 14 + steep * Math.abs(Math.log(s));
  return Array.from({ length: n + 1 }, (_, k) => {
    const u = Math.exp(-L + (2 * L * k) / n);
    return k === 0 ? 0 : k === n ? 1 : u / (1 + u);
  });
}

/**
 * Point of the limit curve that belongs to one face of upperHullFaces, at the
 * parameter v ∈ [0, 1]: the rational curve Σ_{a ∈ face} C(n, a) u^a b_a / Σ C(n, a) u^a
 * with u = v / (1 − v). For a face with two indices this is a straight segment.
 */
export function faceCurve(ctrl, face, v) {
  const n = ctrl.length - 1, first = face[0], last = face[face.length - 1];
  if (v <= 0) return ctrl[first].slice();
  if (v >= 1) return ctrl[last].slice();
  const e = face.map((a) => Math.log(binomial(n, a)) + (a - first) * Math.log(v) + (last - a) * Math.log(1 - v));
  const m = Math.max(...e), w = e.map((x) => Math.exp(x - m)), W = w.reduce((u, x) => u + x, 0);
  return [0, 1].map((c) => face.reduce((u, a, k) => u + w[k] * ctrl[a][c], 0) / W);
}

/** Distance from the point p to the polyline through the points `line`. */
export function distanceToPolyline(p, line) {
  let best = Infinity;
  for (let k = 0; k + 1 < line.length; k++) {
    const a = line[k], b = line[k + 1], d = [b[0] - a[0], b[1] - a[1]], l2 = d[0] * d[0] + d[1] * d[1];
    const t = l2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / l2)) : 0;
    best = Math.min(best, Math.hypot(p[0] - a[0] - t * d[0], p[1] - a[1] - t * d[1]));
  }
  return best;
}
