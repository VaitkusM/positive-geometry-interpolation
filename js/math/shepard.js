/**
 * shepard.js — Shepard's interpolation (inverse distance weighting).
 *
 * Data values f_i at points x_i (in any dimension) are averaged with weights
 *     w_i(x) = 1 / |x − x_i|^p ,        λ_i(x) = w_i(x) / Σ_k w_k(x),
 * for an exponent p > 0. The λ_i are positive, sum to one, and λ_i(x_j) is 1
 * for i = j and 0 otherwise, so the data are interpolated. Constants are
 * reproduced; linear functions are not (except between two points on a line
 * with p = 1, where the formula is linear interpolation).
 */

/** Distance between two points given as numbers (dimension 1) or arrays. */
export function distance(a, b) {
  if (typeof a === "number") return Math.abs(a - b);
  let s = 0;
  for (let k = 0; k < a.length; k++) s += (a[k] - b[k]) ** 2;
  return Math.sqrt(s);
}

/** The normalised weights λ_i(x). At a data point the weight of that point is 1 and the others are 0. */
export function shepardWeights(points, x, p = 2) {
  const d = points.map((q) => distance(q, x));
  const hit = d.findIndex((v) => v < 1e-14);
  if (hit >= 0) return d.map((_, i) => (i === hit ? 1 : 0));
  // divide by the smallest distance first, so that large exponents do not overflow
  const least = Math.min(...d), w = d.map((v) => Math.pow(least / v, p));
  const total = w.reduce((a, b) => a + b, 0);
  return w.map((v) => v / total);
}

/** The interpolated value Σ λ_i(x) f_i; the values may be numbers or arrays (points, colours). */
export function shepard(points, values, x, p = 2) {
  const lam = shepardWeights(points, x, p);
  if (typeof values[0] === "number") return lam.reduce((a, l, i) => a + l * values[i], 0);
  const out = new Array(values[0].length).fill(0);
  lam.forEach((l, i) => values[i].forEach((v, k) => { out[k] += l * v; }));
  return out;
}
