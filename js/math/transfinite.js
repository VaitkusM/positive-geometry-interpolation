/**
 * transfinite.js — kernels of barycentric interpolation on a domain with a
 * curved boundary (Section 0, "Curved boundaries: transfinite interpolation").
 *
 * The domain is the ellipse (y_0 / a)² + (y_1 / b)² ≤ 1, and x a point inside.
 * The boundary point seen from x in the direction θ is
 *     q(θ) = x + ρ(θ) u(θ),   u(θ) = (cos θ, sin θ).
 * A kernel is a weight w(x, θ) per unit angle; the interpolant of boundary
 * data f is  ∫ w f(q(θ)) dθ / ∫ w dθ.
 *
 *   "wachspress"        w = (g + g'') / ρ with g = 1/ρ    ( = κ ρ² / h³ )
 *   "meanvalue"         w = 1 / ρ                          ( g = 1 )
 *   "discreteharmonic"  w = (ρ + ρ'') / ρ                  ( g = ρ )
 *   "chords"            w = ρ̃ / (ρ + ρ̃), ρ̃(θ) = ρ(θ + π)   (Gordon and Wixom)
 *   "harmonic"          the Poisson kernel; only for a circle (a = b)
 *
 * The first three are the family g = ρ^(p−1), p = 0, 1, 2, the continuous
 * version of the three-point formula and of the closed polygon around x.
 */

export const FAMILY_EXPONENT = { wachspress: 0, meanvalue: 1, discreteharmonic: 2 };

/** Distance ρ(θ) from x to the ellipse with semi-axes a, b in the direction θ. */
export function ellipseRho(a, b, x, theta) {
  const u0 = Math.cos(theta), u1 = Math.sin(theta);
  const A = (u0 * u0) / (a * a) + (u1 * u1) / (b * b);
  const B = 2 * ((x[0] * u0) / (a * a) + (x[1] * u1) / (b * b));
  const C = (x[0] * x[0]) / (a * a) + (x[1] * x[1]) / (b * b) - 1;
  return (-B + Math.sqrt(B * B - 4 * A * C)) / (2 * A);
}

/** g(θ), g'(θ), g''(θ) for g = ρ^(p−1), by central differences. */
function supportData(a, b, x, p, theta) {
  const h = 1e-3, g = (t) => ellipseRho(a, b, x, t) ** (p - 1);
  const g0 = g(theta), gp = g(theta + h), gm = g(theta - h);
  return { g: g0, d1: (gp - gm) / (2 * h), d2: (gp - 2 * g0 + gm) / (h * h) };
}

/** The weight w(x, θ) per unit angle (not normalised). */
export function kernelWeight(a, b, x, kind, theta) {
  const rho = ellipseRho(a, b, x, theta);
  if (kind === "chords") {
    const back = ellipseRho(a, b, x, theta + Math.PI);
    return back / (rho + back);
  }
  if (kind === "harmonic") {
    if (Math.abs(a - b) > 1e-12) throw new Error("the Poisson kernel is implemented for a circle only");
    // Poisson kernel per unit length (a² − |x|²) / (2π a |q − x|²), times ds/dθ = ρ² / h, h = (q − x)·q / a
    const q = [x[0] + rho * Math.cos(theta), x[1] + rho * Math.sin(theta)];
    const h = ((q[0] - x[0]) * q[0] + (q[1] - x[1]) * q[1]) / a;
    return (a * a - x[0] * x[0] - x[1] * x[1]) / (2 * Math.PI * a * h);
  }
  const s = supportData(a, b, x, FAMILY_EXPONENT[kind], theta);
  return (s.g + s.d2) / rho;
}

/**
 * The kernel sampled at the N directions θ_k = 2π (k + ½) / N:
 * { theta, rho, w, total = ∫ w dθ, k = w / total, moment = ∫ k q dθ } .
 * Linear precision says moment = x.
 */
export function sampleKernel(a, b, x, kind, N = 720) {
  const theta = [], rho = [], w = [], d = (2 * Math.PI) / N;
  let total = 0;
  const moment = [0, 0];
  for (let k = 0; k < N; k++) {
    const t = (k + 0.5) * d, r = ellipseRho(a, b, x, t), v = kernelWeight(a, b, x, kind, t);
    theta.push(t); rho.push(r); w.push(v);
    total += v * d;
    moment[0] += v * d * (x[0] + r * Math.cos(t)); moment[1] += v * d * (x[1] + r * Math.sin(t));
  }
  return { theta, rho, w, total, k: w.map((v) => v / total), moment: [moment[0] / total, moment[1] / total] };
}

/**
 * The closed curve around x that replaces the polygon of recipe 2: the curve
 * with the support function g = ρ^(p−1), i.e. the envelope of the lines
 * { y : (y − x)·u(θ) = g(θ) }. Returns the points  g u + g' u'  relative to x.
 * Its element of length is (g + g'') dθ; where g + g'' < 0 the curve runs
 * backwards and has cusps.
 */
export function supportCurve(a, b, x, kind, N = 360) {
  const out = [];
  for (let k = 0; k < N; k++) {
    const t = (2 * Math.PI * k) / N, s = supportData(a, b, x, FAMILY_EXPONENT[kind], t);
    out.push([s.g * Math.cos(t) - s.d1 * Math.sin(t), s.g * Math.sin(t) + s.d1 * Math.cos(t)]);
  }
  return out;
}

/** Polygon inscribed in the ellipse, vertices at equal steps of the parameter, counter-clockwise. */
export function inscribedPolygon(a, b, n, phase = 0.3) {
  const pts = [];
  for (let k = 0; k < n; k++) {
    const t = phase + (2 * Math.PI * k) / n;
    pts.push([a * Math.cos(t), b * Math.sin(t)]);
  }
  return pts;
}

/**
 * Coordinates λ_i of a polygon rescaled to a weight per unit angle:
 * the points [θ_i, λ_i / Δθ_i], with θ_i the direction from x to p_i and
 * Δθ_i half the angle between the directions to its two neighbours.
 */
export function coordinateDensity(pts, x, lambda) {
  const n = pts.length, twoPi = 2 * Math.PI;
  const th = pts.map((p) => Math.atan2(p[1] - x[1], p[0] - x[0]));
  const wrap = (v) => ((v % twoPi) + twoPi) % twoPi;
  return th.map((t, i) => {
    const span = wrap(th[(i + 1) % n] - th[(i + n - 1) % n]) / 2;
    return [wrap(t), lambda[i] / span];
  });
}
