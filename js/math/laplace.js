/**
 * laplace.js — the canonical function as an integral, in the smallest cases
 * (Figures 12a and 12b).
 *
 * A polygon with distance functions h_i(x) = ⟨a_i, (1, x)⟩ has a cone K
 * spanned by the vectors a_i. Three ways of writing its canonical function:
 *
 *   (1) Laplace transform   C(x) = ∫_K exp(−⟨(1, x), v⟩) dv
 *   (2) cut-off volume      C(x) = d! · Vol( K ∩ {⟨(1, x), v⟩ ≤ 1} )
 *   (3) fixed dual          C(x) = (d−1)! · ∫_{P*} dy / (1 + x·y)^d
 *
 * with d = 3 for a polygon and d = 2 for a segment; P* is the slice v₀ = 1 of
 * the cone, the polar dual about the origin. (1) → (2): the part of the cone
 * below the level s has volume s^d times the volume below the level 1, and
 * ∫ e^{−s} d(s^d) = d!. (1) → (3): along the ray through (1, y) the integral is
 * ∫ e^{−t(1 + x·y)} t^{d−1} dt = (d−1)! / (1 + x·y)^d.
 */

/* ---------------- a segment [a, b] with a < 0 < b ---------------- */

/** The two rays of the cone: h₀ = x − a = ⟨(−a, 1), (1, x)⟩ and h₁ = b − x = ⟨(b, −1), (1, x)⟩. */
export const segmentRays = (a, b) => [[-a, 1], [b, -1]];

/** The polar dual of [a, b] about 0: the y with 1 + x y ≥ 0 for all x in the segment. */
export const segmentDual = (a, b) => [-1 / b, -1 / a];

/** The points where the line ⟨(1, x), v⟩ = level meets the two rays. */
export function segmentCut(a, b, x, level = 1) {
  const [r0, r1] = segmentRays(a, b), h0 = x - a, h1 = b - x;
  return [[(level * r0[0]) / h0, (level * r0[1]) / h0], [(level * r1[0]) / h1, (level * r1[1]) / h1]];
}

/** Area of the part of the cone below the level s: s² (b − a) / (2 h₀ h₁). */
export function segmentLevelArea(a, b, x, s = 1) {
  const [c0, c1] = segmentCut(a, b, x, s);
  return 0.5 * Math.abs(c0[0] * c1[1] - c0[1] * c1[0]);
}

/** Midpoint rule for ∫ dy / (1 + x y)² over the dual segment. */
export function segmentDualIntegral(a, b, x, N = 4000) {
  const [y0, y1] = segmentDual(a, b), dy = (y1 - y0) / N;
  let sum = 0;
  for (let k = 0; k < N; k++) { const t = 1 + x * (y0 + (k + 0.5) * dy); sum += 1 / (t * t); }
  return sum * dy;
}

/**
 * Midpoint rule for the Laplace transform ∫ exp(−⟨u, v⟩) dv over the plane cone
 * spanned by r0 and r1, in the coordinates v = s r0 + t r1 (cut off where the
 * integrand has fallen to e^{−T}).
 */
export function coneLaplace2(r0, r1, u, N = 600, T = 30) {
  const h0 = u[0] * r0[0] + u[1] * r0[1], h1 = u[0] * r1[0] + u[1] * r1[1];
  const ds = T / h0 / N, dt = T / h1 / N, det = Math.abs(r0[0] * r1[1] - r0[1] * r1[0]);
  let sum = 0;
  for (let i = 0; i < N; i++) {
    const e0 = Math.exp(-h0 * (i + 0.5) * ds);
    for (let j = 0; j < N; j++) sum += e0 * Math.exp(-h1 * (j + 0.5) * dt);
  }
  return sum * ds * dt * det;
}

/* ---------------- a polygon that contains the origin ---------------- */

/**
 * The projective map that carries the fixed dual P* (about the origin) to the
 * dual P*_x about the point x:  y ↦ y / (1 + x·y). Its Jacobian determinant
 * is 1 / (1 + x·y)³.
 */
export function dualMove(x, y) {
  const t = 1 + x[0] * y[0] + x[1] * y[1];
  return [y[0] / t, y[1] / t];
}

/** The factor by which dualMove enlarges areas at y. */
export const dualMagnification = (x, y) => 1 / (1 + x[0] * y[0] + x[1] * y[1]) ** 3;

/**
 * The part of the line p + t d inside a convex polygon (counter-clockwise),
 * as the two end points, or null if the line misses the polygon.
 */
export function clipLineToConvex(pts, p, d) {
  let t0 = -Infinity, t1 = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const nx = -(b[1] - a[1]), ny = b[0] - a[0];               // inward normal
    const f = nx * (p[0] - a[0]) + ny * (p[1] - a[1]), g = nx * d[0] + ny * d[1];
    if (Math.abs(g) < 1e-12) { if (f < 0) return null; continue; }
    if (g > 0) t0 = Math.max(t0, -f / g); else t1 = Math.min(t1, -f / g);
  }
  if (!(t0 < t1)) return null;
  return [[p[0] + t0 * d[0], p[1] + t0 * d[1]], [p[0] + t1 * d[0], p[1] + t1 * d[1]]];
}
