/**
 * spatch.js — S-patches (Loop and DeRose 1989): Bézier simplices evaluated at
 * generalised barycentric coordinates of a polygon.
 *
 * For a convex polygon with n vertices and coordinates λ_1(x), …, λ_n(x), the
 * S-patch of depth d with control points P_i, one for each multi-index
 * i = (i_1, …, i_n) with i_1 + … + i_n = d, is
 *
 *     S(x) = Σ_i  B_i(λ(x)) P_i ,     B_i(λ) = d! / (i_1! … i_n!) · λ_1^{i_1} … λ_n^{i_n} .
 *
 * The B_i are the Bernstein polynomials of degree d in n variables (the terms
 * of the multinomial expansion of (λ_1 + … + λ_n)^d), so S = B ∘ λ, where B is
 * a Bézier simplex of dimension n − 1 and λ embeds the polygon in the simplex.
 */

/** All multi-indices of length n with sum d, in lexicographic order (largest first entry first). */
export function multiIndices(n, d) {
  const out = [];
  const rec = (prefix, left, k) => {
    if (k === n - 1) { out.push([...prefix, left]); return; }
    for (let v = left; v >= 0; v--) rec([...prefix, v], left - v, k + 1);
  };
  rec([], d, 0);
  return out;
}

const factorial = (m) => { let f = 1; for (let k = 2; k <= m; k++) f *= k; return f; };

/** The multinomial coefficient d! / (i_1! … i_n!). */
export function multinomial(index) {
  return factorial(index.reduce((a, b) => a + b, 0)) / index.reduce((a, v) => a * factorial(v), 1);
}

/** The Bernstein polynomials B_i(λ) for a list of multi-indices. */
export function bernstein(indices, lambda) {
  return indices.map((index) => index.reduce((a, v, k) => a * lambda[k] ** v, multinomial(index)));
}

/** The point Σ_i B_i(λ) P_i for control points of any dimension. */
export function spatchPoint(indices, control, lambda) {
  const B = bernstein(indices, lambda), out = new Array(control[0].length).fill(0);
  B.forEach((b, m) => control[m].forEach((v, c) => { out[c] += b * v; }));
  return out;
}

/**
 * The same point by the algorithm of de Casteljau for a simplex: d rounds of
 * affine combinations with the weights λ. Returns the levels, levels[0] being
 * the control points and levels[d] the single point S(x); levels[r] belongs to
 * the multi-indices of sum d − r.
 */
export function deCasteljau(n, d, control, lambda) {
  const levels = [{ indices: multiIndices(n, d), points: control }];
  for (let r = 1; r <= d; r++) {
    const prev = levels[r - 1], key = new Map(prev.indices.map((index, m) => [index.join(","), m]));
    const indices = multiIndices(n, d - r);
    const points = indices.map((index) => {
      const out = new Array(control[0].length).fill(0);
      for (let k = 0; k < n; k++) {
        const up = [...index]; up[k] += 1;
        prev.points[key.get(up.join(","))].forEach((v, c) => { out[c] += lambda[k] * v; });
      }
      return out;
    });
    levels.push({ indices, points });
  }
  return levels;
}

/**
 * Control points for which the patch is the identity map of the polygon
 * (linear precision): P_i = Σ_k (i_k / d) p_k.
 */
export function identityControl(indices, pts) {
  return indices.map((index) => {
    const d = index.reduce((a, b) => a + b, 0), out = new Array(pts[0].length).fill(0);
    index.forEach((v, k) => pts[k].forEach((c, j) => { out[j] += (v / d) * c; }));
    return out;
  });
}

/** Number of control points: the binomial coefficient (n + d − 1 choose d). */
export function controlCount(n, d) {
  let c = 1;
  for (let k = 1; k <= d; k++) c = (c * (n - 1 + k)) / k;
  return Math.round(c);
}
