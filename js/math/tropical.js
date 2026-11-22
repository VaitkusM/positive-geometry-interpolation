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
