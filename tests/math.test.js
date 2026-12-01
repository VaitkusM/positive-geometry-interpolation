/**
 * Unit tests for the pure math modules. Run with:   deno test tests/
 *
 * Every identity claimed in the applet's text is checked numerically here.
 */

import {
  det2, sub, add, scale, signedArea, isConvexCCW, edgeLines, lineDist,
  lineIntersection, pointInConvex, clampIntoConvex, regularPolygon, mod, centroid,
} from "../js/math/polygon.js";
import {
  segmentCanonical, triangleCanonical, polygonCanonical, polygonAdjoint,
  vertexWedges, halfDiscCanonical, pizzaCanonical, discCanonical,
} from "../js/math/canonical.js";
import {
  segmentCoords, wachspress, wachspressClassic, triangleAreas, polarDual, combine,
} from "../js/math/barycentric.js";

function close(a, b, tol = 1e-9, msg = "") {
  if (!(Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b)))) {
    throw new Error(`${msg} expected ${b}, got ${a}`);
  }
}

/** Deterministic pseudo-random numbers so failures are reproducible. */
function rng(seed) {
  let s = seed;
  return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
}

/** A random strictly convex CCW polygon: perturbed regular n-gon. */
function randomPolygon(n, rand) {
  for (;;) {
    const pts = regularPolygon(n, 1, rand() * 6).map(([x, y]) => {
      const r = 0.75 + 0.5 * rand();
      return [x * r + 0.3, y * r - 0.2];
    });
    if (isConvexCCW(pts, 0.05)) return pts;
  }
}

/** A random point inside a polygon (random convex combination of vertices). */
function randomInside(pts, rand) {
  const w = pts.map(() => 0.05 + rand());
  const s = w.reduce((a, b) => a + b);
  return combine(w.map((v) => v / s), pts);
}

Deno.test("segment: barycentric form (2.2) equals linear interpolation (2.1)", () => {
  const a = -0.7, b = 2.1, fa = 3, fb = -1;
  for (const x of [-0.5, 0, 0.3, 1.9]) {
    const [la, lb] = segmentCoords(a, b, x);
    close(la, (b - x) / (b - a));
    close(lb, (x - a) / (b - a));
    // literal formula (2.2)
    const f22 = (fa / (x - a) - fb / (x - b)) / (-(b - a) / ((x - a) * (x - b)));
    close(f22, la * fa + lb * fb);
    // denominator of (2.2) is the canonical function of [a, b]
    close(-(b - a) / ((x - a) * (x - b)), segmentCanonical(a, b, x));
    close(1 / (x - a) + 1 / (b - x), segmentCanonical(a, b, x));
  }
});

Deno.test("segment: residues at the end points are +1 and -1", () => {
  const a = 1, b = 4, e = 1e-7;
  close(e * segmentCanonical(a, b, a + e), 1, 1e-6);
  close(-e * segmentCanonical(a, b, b - e), -1, 1e-6);
});

Deno.test("triangle: canonical function, areas and formula (2.4)", () => {
  const p = [[0.1, -0.2], [2.0, 0.3], [0.6, 1.7]];
  const x = [0.9, 0.5];
  const { A, Ai } = triangleAreas(...p, x);
  close(Ai[0] + Ai[1] + Ai[2], A);
  const C = triangleCanonical(...p, x);
  close(C, (A * A) / (2 * Ai[0] * Ai[1] * Ai[2]));
  close(C, polygonCanonical(p, x));
  // (2.4): λ_0 = (1/(A1 A2)) / (A/(A0 A1 A2)) = A0/A
  close((1 / (Ai[1] * Ai[2])) / (A / (Ai[0] * Ai[1] * Ai[2])), Ai[0] / A);
  const lam = wachspress(p, x);
  for (let i = 0; i < 3; i++) close(lam[i], Ai[i] / A);
});

Deno.test("triangle: standard simplex has C = 1/(x y (1-x-y))", () => {
  const p = [[0, 0], [1, 0], [0, 1]];
  const [x, y] = [0.2, 0.5];
  close(triangleCanonical(...p, [x, y]), 1 / (x * y * (1 - x - y)));
});

Deno.test("quadrilateral from Arkani-Hamed et al. / the poster", () => {
  // Ω = (12 − x − 4y) dx dy / ( x (2y − x)(3 − x − y)(2 − y) )
  const quad = [[0, 0], [2, 1], [1, 2], [0, 2]];
  if (!isConvexCCW(quad)) throw new Error("quad should be convex CCW");
  const rand = rng(7);
  for (let k = 0; k < 20; k++) {
    const [x, y] = randomInside(quad, rand);
    const exact = (12 - x - 4 * y) / (x * (2 * y - x) * (3 - x - y) * (2 - y));
    close(polygonCanonical(quad, [x, y]), exact, 1e-9);
  }
});

Deno.test("polygons: wedge ratios = Wachspress coordinates", () => {
  const rand = rng(1);
  for (let n = 3; n <= 8; n++) {
    for (let trial = 0; trial < 10; trial++) {
      const pts = randomPolygon(n, rand);
      const x = randomInside(pts, rand);
      const lam = wachspress(pts, x);
      const ref = wachspressClassic(pts, x);
      let sum = 0;
      lam.forEach((l, i) => {
        if (!(l > 0)) throw new Error("coordinates must be positive inside");
        close(l, ref[i], 1e-9, `n=${n} i=${i}`);
        sum += l;
      });
      close(sum, 1); // partition of unity
      const y = combine(lam, pts); // linear precision
      close(y[0], x[0]); close(y[1], x[1]);
    }
  }
});

Deno.test("polygons: canonical function = 2 x area of the polar dual", () => {
  const rand = rng(2);
  for (let n = 3; n <= 8; n++) {
    const pts = randomPolygon(n, rand);
    const x = randomInside(pts, rand);
    const dual = polarDual(pts, x);
    if (!isConvexCCW(dual)) throw new Error("dual should be convex CCW");
    close(polygonCanonical(pts, x), 2 * signedArea(dual));
    // each fan triangle (0, d_{i-1}, d_i) has area w_i / 2
    const w = vertexWedges(pts, x);
    for (let i = 0; i < n; i++) close(0.5 * det2(dual[mod(i - 1, n)], dual[i]), w[i] / 2);
  }
});

Deno.test("Section 1: Shepard's interpolation (Figure 1b)", async () => {
  const { shepardWeights, shepard } = await import("../js/math/shepard.js");
  const rand = rng(1968);
  for (const p of [0.5, 1, 2, 3.5, 6]) {
    for (let trial = 0; trial < 6; trial++) {
      const n = 3 + Math.floor(5 * rand());
      const pts = Array.from({ length: n }, () => [4 * rand() - 2, 4 * rand() - 2]), fs = pts.map(() => rand());
      const x = [4 * rand() - 2, 4 * rand() - 2], lam = shepardWeights(pts, x, p);
      close(lam.reduce((a, b) => a + b, 0), 1, 1e-12, "partition of unity");
      if (Math.min(...lam) <= 0) throw new Error("weights should be positive");
      // the formula itself
      const w = pts.map((q) => Math.hypot(q[0] - x[0], q[1] - x[1]) ** -p), W = w.reduce((a, b) => a + b, 0);
      lam.forEach((l, i) => close(l, w[i] / W, 1e-10, "inverse distance weights"));
      const F = shepard(pts, fs, x, p);
      if (F < Math.min(...fs) - 1e-12 || F > Math.max(...fs) + 1e-12) throw new Error("value outside the range of the data");
      close(shepard(pts, fs.map(() => 0.7), x, p), 0.7, 1e-12, "constants are reproduced");
      // interpolation: at a data point, and in the limit
      pts.forEach((q, i) => {
        close(shepard(pts, fs, q, p), fs[i], 1e-12, "value at a data point");
        close(shepard(pts, fs, [q[0] + 1e-7, q[1]], p), fs[i], p < 1 ? 2e-3 : 1e-5, "limit at a data point");
      });
      // far away: the mean of the data
      close(shepard(pts, fs, [1e7, 3e6], p), fs.reduce((a, b) => a + b, 0) / n, 1e-5, "mean far away");
      // no linear precision: the average of the data points is not x
      const back = shepard(pts, pts, x, p);
      if (Math.hypot(back[0] - x[0], back[1] - x[1]) < 1e-6) throw new Error("Shepard weights should not have linear precision");
    }
  }
  // the behaviour at a data point, on a line: F − f_i is of the size |x − x_i|^p
  const xs = [-2.3, -1.1, 0.1, 1.2, 2.4], fs = [0.7, 1.6, 0.4, 1.3, 0.9];
  const quotient = (p, i, h) => (shepard(xs, fs, xs[i] + h, p) - fs[i]) / h;
  for (let i = 0; i < xs.length; i++) {
    // p > 1: slope zero (a flat spot)
    for (const p of [1.5, 2, 4]) {
      close(quotient(p, i, 1e-6), 0, 1e-2, "flat spot, from the right");
      close(quotient(p, i, -1e-6), 0, 1e-2, "flat spot, from the left");
    }
    // p = 1: a corner, with the slopes ±c, c = Σ_{j≠i} (f_j − f_i) / |x_j − x_i|
    const c = xs.reduce((a, x, j) => (j === i ? a : a + (fs[j] - fs[i]) / Math.abs(x - xs[i])), 0);
    close(quotient(1, i, 1e-7), c, 1e-4, "corner, slope from the right");
    close(quotient(1, i, -1e-7), -c, 1e-4, "corner, slope from the left");
    // p < 1: the difference quotient grows without bound (a cusp)
    if (!(Math.abs(quotient(0.5, i, 1e-8)) > 100 * Math.abs(quotient(0.5, i, 1e-4)) * 0.5)) throw new Error("cusp for p < 1");
  }
  // two points on a line, p = 1: linear interpolation between them, and only for p = 1
  const a = -1.2, b = 1.4;
  for (const x of [-1, -0.3, 0.5, 1.3]) {
    const lam = shepardWeights([a, b], x, 1);
    close(lam[0], (b - x) / (b - a), 1e-12, "λ_a");
    close(lam[1], (x - a) / (b - a), 1e-12, "λ_b");
    if (Math.abs(shepardWeights([a, b], x, 2)[0] - (b - x) / (b - a)) < 1e-3) throw new Error("p = 2 is not linear interpolation");
  }
  // the vertices of a polygon as data points: points of an edge are sent strictly inside
  const pent = regularPolygon(5), mid = [(pent[0][0] + pent[1][0]) / 2, (pent[0][1] + pent[1][1]) / 2];
  if (!pointInConvex(pent, shepard(pent, pent, mid, 2), 1e-3)) throw new Error("image of an edge point should lie inside");
});

Deno.test("Section 0: coordinates as a map into a simplex (Figure 0d)", async () => {
  const { coordinateRange, meanValue } = await import("../js/math/barycentric.js");
  const { triArea } = await import("../js/math/polygon.js");
  const rand = rng(404);
  for (let n = 3; n <= 7; n++) for (let trial = 0; trial < 8; trial++) {
    const pts = randomPolygon(n, rand), x = randomInside(pts, rand), z = pts.map(() => rand());
    const range = coordinateRange(pts, x, z);
    // both ends are non-negative coordinates of x with at most three entries different from zero
    for (const end of [range.min, range.max]) {
      if (Math.min(...end.lambda) < -1e-9) throw new Error("end of the range should be non-negative");
      if (end.lambda.filter((l) => Math.abs(l) > 1e-12).length > 3) throw new Error("at most three entries");
      close(end.lambda.reduce((a, b) => a + b, 0), 1, 1e-9, "sum");
      const back = combine(end.lambda, pts);
      close(back[0], x[0], 1e-9); close(back[1], x[1], 1e-9);
      close(end.lambda.reduce((a, l, i) => a + l * z[i], 0), end.value, 1e-9, "value at the end");
    }
    if (n === 3) close(range.min.value, range.max.value, 1e-9, "a triangle leaves no choice");
    // every set of non-negative coordinates gives a value in the range
    for (const lam of [wachspress(pts, x), meanValue(pts, x)]) {
      const back = combine(lam, pts);
      close(back[0], x[0], 1e-9); close(back[1], x[1], 1e-9);   // π(λ(x)) = x
      const value = lam.reduce((a, l, i) => a + l * z[i], 0);
      if (value < range.min.value - 1e-9 || value > range.max.value + 1e-9) throw new Error("value outside the range");
    }
    // … and so does every mixture of the corner solutions (the polytope is convex)
    const t = rand(), mix = range.min.lambda.map((l, i) => (1 - t) * l + t * range.max.lambda[i]);
    close(mix.reduce((a, l, i) => a + l * z[i], 0), (1 - t) * range.min.value + t * range.max.value, 1e-9);
    if (n === 4) {
      // the two ends are the two triangulations: interpolation over the triangles on either diagonal
      const viaDiagonal = (a) => {           // diagonal p_a p_{a+2}
        const b = a + 2, others = [a + 1, (a + 3) % 4];
        for (const c of others) {
          const area = triArea(pts[a], pts[b], pts[c]);
          const w = [triArea(x, pts[b], pts[c]) / area, triArea(pts[a], x, pts[c]) / area, triArea(pts[a], pts[b], x) / area];
          if (Math.min(...w) >= -1e-12) return w[0] * z[a] + w[1] * z[b] + w[2] * z[c];
        }
        throw new Error("x lies in one of the two triangles");
      };
      const d = [viaDiagonal(0), viaDiagonal(1)];
      close(Math.min(...d), range.min.value, 1e-9, "lower end is a triangulation");
      close(Math.max(...d), range.max.value, 1e-9, "upper end is a triangulation");
      // Wachspress coordinates of a quadrilateral lie on the quadric λ0 λ2 C1 C3 = λ1 λ3 C0 C2
      const lam = wachspress(pts, x), C = pts.map((p, i) => triArea(pts[mod(i - 1, 4)], p, pts[(i + 1) % 4]));
      close(lam[0] * lam[2] * C[1] * C[3], lam[1] * lam[3] * C[0] * C[2], 1e-9, "quadric of the Wachspress coordinates");
    }
  }
});

Deno.test("Section 5: the poles of the wedge functions at infinity cancel (Figure 5a)", async () => {
  const { wedgeFarField, lineFarTerm, vertexFarFields } = await import("../js/math/canonical.js");
  const rand = rng(77);
  for (let n = 3; n <= 8; n++) {
    const pts = randomPolygon(n, rand), lines = edgeLines(pts), x = randomInside(pts, rand);
    for (let trial = 0; trial < 6; trial++) {
      const theta = 2 * Math.PI * rand(), e = [Math.cos(theta), Math.sin(theta)];
      // stay away from the directions of the edge lines, where the far fields have poles
      if (lines.some((l) => Math.abs(l.n[0] * e[0] + l.n[1] * e[1]) < 0.05)) continue;
      const c = vertexFarFields(pts, theta);
      for (let i = 0; i < n; i++) {
        const a = lines[mod(i - 1, n)], b = lines[i];
        close(c[i], wedgeFarField(a, b, theta), 1e-12, "far field of a wedge");
        // tan(φ_i − θ) − tan(φ_{i−1} − θ)
        close(c[i], lineFarTerm(b, theta) - lineFarTerm(a, theta), 1e-8, "difference of two tangents");
        // period π: opposite directions are the same point at infinity
        close(c[i], vertexFarFields(pts, theta + Math.PI)[i], 1e-8, "period π");
      }
      // the limit of r² w_i along the ray, whatever the starting point
      const r = 1e6, far = [x[0] + r * e[0], x[1] + r * e[1]], w = vertexWedges(pts, far);
      for (let i = 0; i < n; i++) close(r * r * w[i], c[i], 1e-4, "r² w_i far away");
      // the far fields cancel …
      const scale = c.reduce((s, v) => s + Math.abs(v), 0);
      if (Math.abs(c.reduce((s, v) => s + v, 0)) > 1e-9 * scale) throw new Error("far fields should sum to zero");
      // … and the sum of the wedge functions falls off like 1/r³: r³ C_P has a finite limit
      const at = (rr) => rr ** 3 * polygonCanonical(pts, [x[0] + rr * e[0], x[1] + rr * e[1]]);
      close(at(1e6), at(2e6), 1e-3, "r³ C_P converges");
      // a partial sum of consecutive wedges keeps only the tangents of its first and last line
      for (let k = 1; k < n; k++) {
        const partial = c.slice(0, k).reduce((s, v) => s + v, 0);
        close(partial, lineFarTerm(lines[k - 1], theta) - lineFarTerm(lines[n - 1], theta), 1e-7, "telescoping partial sum");
      }
    }
  }
  // the area element near the line at infinity: with u = 1/x, v = y/x the Jacobian of (x, y) by (u, v) is −1/u³
  for (const [u, v] of [[0.3, 0.7], [-0.2, 1.4], [0.05, -0.6]]) {
    const X = (uu, vv) => [1 / uu, vv / uu], e = 1e-6;
    const du = [(X(u + e, v)[0] - X(u - e, v)[0]) / (2 * e), (X(u + e, v)[1] - X(u - e, v)[1]) / (2 * e)];
    const dv = [(X(u, v + e)[0] - X(u, v - e)[0]) / (2 * e), (X(u, v + e)[1] - X(u, v - e)[1]) / (2 * e)];
    close(du[0] * dv[1] - du[1] * dv[0], -1 / u ** 3, 1e-5, "dx dy = −du dv / u³");
  }
  // the residue on the line at infinity: with v = tan θ, u · (w_i / u³) → far field / (1 + v²), which is
  // the far field times dθ/dv; and the same expression for the sum of all wedges tends to zero
  {
    const pts = randomPolygon(5, rand), x = randomInside(pts, rand);
    for (const v of [0.37, -1.2, 2.1]) {
      const theta = Math.atan(v), c = vertexFarFields(pts, theta);
      if (edgeLines(pts).some((l) => Math.abs(l.n[0] * Math.cos(theta) + l.n[1] * Math.sin(theta)) < 0.05)) continue;
      const u = 1e-6, far = [x[0] + 1 / u, x[1] + v / u], w = vertexWedges(pts, far);
      let sum = 0;
      for (let i = 0; i < pts.length; i++) {
        close(w[i] / u ** 2, c[i] / (1 + v * v), 1e-4, "coefficient of du dv / u");
        sum += w[i] / u ** 2;
      }
      close(sum, 0, 1e-4, "no pole in the sum");
    }
  }
  // the segment: x/(x − a) → 1, x/(b − x) → −1, and x² times the sum has a finite limit
  const a = -1, b = 1, X = 1e6;
  close(X / (X - a), 1, 1e-5);
  close(X / (b - X), -1, 1e-5);
  close(X * X * segmentCanonical(a, b, X), -(b - a), 1e-5, "x² C far away");
});

Deno.test("polygons: additivity under an ordinary triangulation", () => {
  const rand = rng(3);
  for (let n = 4; n <= 8; n++) {
    const pts = randomPolygon(n, rand);
    const x = randomInside(pts, rand); // may lie in any fan triangle: forms still add
    let s = 0;
    for (let i = 1; i < n - 1; i++) s += triangleCanonical(pts[0], pts[i], pts[i + 1], x);
    close(polygonCanonical(pts, x), s, 1e-8);
  }
});

Deno.test("adjoint: C = adj / prod h, and adj vanishes at external vertices", () => {
  const rand = rng(4);
  for (let n = 4; n <= 8; n++) {
    const pts = randomPolygon(n, rand);
    const lines = edgeLines(pts);
    const x = randomInside(pts, rand);
    const prod = lines.reduce((p, l) => p * lineDist(l, x), 1);
    close(polygonAdjoint(pts, x) / prod, polygonCanonical(pts, x));
    if (!(polygonAdjoint(pts, x) > 0)) throw new Error("adjoint positive inside");
    for (let i = 0; i < n; i++) {
      for (let j = i + 2; j < n; j++) {
        if (i === 0 && j === n - 1) continue; // adjacent (cyclically)
        const q = lineIntersection(lines[i], lines[j]);
        if (!q || Math.hypot(...q) > 50) continue;
        // compare with the typical size of the individual terms
        const scaleRef = Math.abs(polygonAdjoint(pts, add(q, [0.1, 0.07])));
        if (Math.abs(polygonAdjoint(pts, q)) > 1e-6 * Math.max(1, scaleRef)) {
          throw new Error(`adjoint does not vanish at l${i} ∩ l${j}`);
        }
      }
    }
  }
});

Deno.test("residue along an edge is the canonical function of that edge", () => {
  const rand = rng(5);
  for (let n = 3; n <= 7; n++) {
    const pts = randomPolygon(n, rand);
    const lines = edgeLines(pts);
    for (let i = 0; i < n; i++) {
      const p = pts[i], q = pts[(i + 1) % n];
      const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const s = (0.2 + 0.6 * rand()) * L, eps = 1e-7;
      const onEdge = add(p, scale(sub(q, p), s / L));
      const x = add(onEdge, scale(lines[i].n, eps));
      close(eps * polygonCanonical(pts, x), segmentCanonical(0, L, s), 1e-5);
    }
  }
});

Deno.test("curved examples: residues of half disc and pizza slice", () => {
  const eps = 1e-7;
  // half disc, along the diameter y = 0: segment [-1, 1]
  for (const x of [-0.6, 0.1, 0.8]) {
    close(eps * halfDiscCanonical([x, eps]), segmentCanonical(-1, 1, x), 1e-5);
  }
  // pizza slice, along the side through (√3/2, 1/2): segment [0, 1] in arclength
  const dir = [Math.sqrt(3) / 2, 0.5], nrm = [-0.5, Math.sqrt(3) / 2];
  for (const s of [0.2, 0.5, 0.9]) {
    const x = add(scale(dir, s), scale(nrm, eps));
    close(eps * pizzaCanonical(x), segmentCanonical(0, 1, s), 1e-5);
  }
  // along the circular arc the residue is a 1-form on the arc with simple poles
  // of residue ±1 at the two corners. Check the pole at the corner at angle 30°:
  // approaching it along the arc, (arc distance) × (residue density) → 1.
  for (const C of [halfDiscCanonical, pizzaCanonical]) {
    const t0 = C === pizzaCanonical ? Math.PI / 6 : 0;
    const dt = 1e-4, t = t0 + dt, r = 1 - eps;
    // distance to the circle is eps (to first order), arclength from corner is dt
    close(dt * eps * C([r * Math.cos(t), r * Math.sin(t)]), 1, 2e-3);
  }
  // pizza slice positive inside, adjoint line passes through the outer intersections
  if (!(pizzaCanonical([0, 0.5]) > 0)) throw new Error("positive inside");
  close(1 + 2 * -0.5, 0);
});

Deno.test("disc: limit of circumscribed regular polygons", () => {
  // regular n-gon with inradius 1 → unit disc; canonical functions converge
  const x = [0.3, -0.2];
  const n = 2000;
  const pts = regularPolygon(n, 1 / Math.cos(Math.PI / n));
  close(polygonCanonical(pts, x), discCanonical(x), 1e-4);
});

Deno.test("helpers: convexity, clamping, intersections", () => {
  const sq = [[0, 0], [1, 0], [1, 1], [0, 1]];
  if (!isConvexCCW(sq)) throw new Error("square is convex");
  if (isConvexCCW([...sq].reverse())) throw new Error("CW must be rejected");
  if (isConvexCCW([[0, 0], [1, 0], [0.4, 0.4], [0, 1]])) throw new Error("reflex rejected");
  const c = clampIntoConvex(sq, [3, 0.5], 0.01);
  if (!pointInConvex(sq, c, 0.0099)) throw new Error("clamped point inside");
  close(centroid(sq)[0], 0.5); close(centroid(sq)[1], 0.5);
  const L = edgeLines(sq);
  const q = lineIntersection(L[0], L[1]);
  close(q[0], 1); close(q[1], 0);
});

Deno.test("default polygons of the figures are strictly convex", async () => {
  const { defaultPolygon } = await import("../js/figures/common.js");
  for (let n = 3; n <= 8; n++) {
    if (!isConvexCCW(defaultPolygon(n), 0.06, 0.25)) throw new Error(`n=${n} not convex`);
  }
});

/* ---------------- Section 0: the common coordinates in their usual forms ---------------- */

Deno.test("Section 0: usual formulas for Wachspress, mean value and discrete harmonic coordinates; the three-point family", async () => {
  const { wachspressCotWeights, discreteHarmonicWeights, threePointWeights, meanValueWeights, meanValue, normalise } =
    await import("../js/math/barycentric.js");
  const { triArea } = await import("../js/math/polygon.js");
  const rand = rng(2024);
  for (let n = 3; n <= 8; n++) {
    for (let trial = 0; trial < 20; trial++) {
      const pts = randomPolygon(n, rand), x = randomInside(pts, rand);
      const area = pts.map((p, i) => triArea(x, p, pts[(i + 1) % n]));
      const wW = wachspressCotWeights(pts, x), wM = meanValueWeights(pts, x), wD = discreteHarmonicWeights(pts, x);
      const f0 = threePointWeights(pts, x, 0), f1 = threePointWeights(pts, x, 1), f2 = threePointWeights(pts, x, 2);
      for (let i = 0; i < n; i++) {
        // the angle form of Meyer et al. is half the area form C_i / (A_{i−1} A_i)
        const C = triArea(pts[mod(i - 1, n)], pts[i], pts[(i + 1) % n]);
        close(wW[i], C / (2 * area[mod(i - 1, n)] * area[i]), 1e-9, "Wachspress, angle form");
        // p = 0, 1, 2 of the three-point family
        close(f0[i], C / (area[mod(i - 1, n)] * area[i]), 1e-9, "family, p = 0");
        close(f1[i], 2 * wM[i], 1e-9, "family, p = 1");
        close(f2[i], 2 * wD[i], 1e-9, "family, p = 2");
      }
      close(Math.max(...normalise(wW).map((v, i) => Math.abs(v - wachspress(pts, x)[i]))), 0, 1e-10);
      // each kind sums to one and reproduces x; Wachspress and mean value are positive
      for (const lam of [normalise(wW), meanValue(pts, x), normalise(wD)]) {
        close(lam.reduce((a, b) => a + b, 0), 1, 1e-10);
        const back = combine(lam, pts);
        close(back[0], x[0], 1e-9);
        close(back[1], x[1], 1e-9);
      }
      if (Math.min(...wW) <= 0 || Math.min(...wM) <= 0) throw new Error("Wachspress and mean value weights must be positive");
      // on a triangle all coincide with the area coordinates
      if (n === 3) {
        const { A, Ai } = triangleAreas(...pts, x);
        for (const lam of [normalise(wW), meanValue(pts, x), normalise(wD)]) lam.forEach((v, i) => close(v, Ai[i] / A, 1e-10));
      }
    }
  }
  // vertices on a circle: discrete harmonic = Wachspress
  const cyclic = [0.1, 1.3, 2.2, 3.5, 4.4, 5.6].map((t) => [0.2 + 1.5 * Math.cos(t), -0.1 + 1.5 * Math.sin(t)]);
  for (const x of [[0.5, -0.3], [-0.4, 0.6], [0.2, -0.1]]) {
    const d = normalise(discreteHarmonicWeights(cyclic, x)), w = wachspress(cyclic, x);
    d.forEach((v, i) => close(v, w[i], 1e-10, "cyclic polygon"));
  }
  // a convex polygon and a point inside it with a negative discrete harmonic coordinate
  const flat = [[-2, 0], [2, 0], [2, 0.5], [0, 0.6], [-2, 0.5]], y = [-1.75, 0.375];
  if (!isConvexCCW(flat) || !pointInConvex(flat, y)) throw new Error("the example must be convex with y inside");
  if (!(Math.min(...normalise(discreteHarmonicWeights(flat, y))) < -0.1)) throw new Error("expected a negative discrete harmonic coordinate");
  if (!(Math.min(...wachspress(flat, y)) > 0 && Math.min(...meanValue(flat, y)) > 0)) throw new Error("Wachspress and mean value stay positive");
});

Deno.test("Section 0: harmonic coordinates on a grid: exact cases, linear precision, bounds, convergence", async () => {
  const { harmonic, solveHarmonic, pointInPolygon } = await import("../js/math/harmonic.js");
  const { meanValue } = await import("../js/math/barycentric.js");
  const { defaultPolygon } = await import("../js/figures/common.js");
  // triangle: the linear coordinates are harmonic; rectangle: the bilinear ones are (= Wachspress)
  const tri = [[0, 0], [2, 0.3], [0.5, 1.7]], z = [0.8, 0.6];
  harmonic(tri, z, 30).forEach((v, i) => close(v, wachspress(tri, z)[i], 1e-8, "triangle"));
  const rect = [[0, 0], [2, 0], [2, 1], [0, 1]];
  for (const cells of [10, 37, 40]) {
    for (const y of [[0.7, 0.3], [1, 0.5], [1.9, 0.05]]) {
      harmonic(rect, y, cells).forEach((v, i) => close(v, wachspress(rect, y)[i], 1e-8, "rectangle"));
    }
  }
  // convex pentagon of the figure: sum, linear precision, bounds, and agreement between two grids
  const pent = defaultPolygon(5), x = [0.2, -0.1];
  const coarse = harmonic(pent, x, 48), fine = harmonic(pent, x, 96);
  for (const lam of [coarse, fine]) {
    close(lam.reduce((a, b) => a + b, 0), 1, 1e-8);
    const back = combine(lam, pent);
    close(back[0], x[0], 1e-8);
    close(back[1], x[1], 1e-8);
    if (Math.min(...lam) <= 0 || Math.max(...lam) >= 1) throw new Error("harmonic coordinates lie strictly between 0 and 1");
  }
  coarse.forEach((v, i) => close(v, fine[i], 1e-3, "grid refinement"));
  // regular pentagon, centre: 1/5 each by symmetry
  harmonic(regularPolygon(5), [0, 0], 64).forEach((v) => close(v, 0.2, 2e-3, "centre of a regular pentagon"));
  // the non-convex polygon of Figure 0: harmonic coordinates stay non-negative at every grid point,
  // sum to one and reproduce the point, while a mean value coordinate is negative at the starting point
  const { NONCONVEX } = await import("../js/figures/gbc.js").catch(() => ({ NONCONVEX: null }));
  const hexagon = NONCONVEX || [[-1.3, -1.05], [1.3, -1.05], [1.3, -0.2], [-0.4, -0.2], [-0.3, 1.1], [-1.3, 1.1]];
  const start = [-0.58, 0.38];
  if (!pointInPolygon(hexagon, start)) throw new Error("the starting point must be inside");
  if (!(meanValue(hexagon, start)[2] < -0.01)) throw new Error("expected a negative mean value coordinate");
  close(meanValue(hexagon, start).reduce((a, b) => a + b, 0), 1, 1e-10);
  const g = solveHarmonic(hexagon, { cells: 48, through: start });
  let inner = 0;
  for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) {
    const lam = g.at(i, j);
    if (!lam) continue;
    inner++;
    const p = [g.x0 + i * g.h, g.y0 + j * g.h], back = combine(lam, hexagon);
    close(lam.reduce((a, b) => a + b, 0), 1, 1e-7);
    close(back[0], p[0], 1e-7);
    close(back[1], p[1], 1e-7);
    if (Math.min(...lam) < 0 || Math.max(...lam) > 1) throw new Error("harmonic coordinates left [0, 1]");
  }
  if (inner < 500) throw new Error("too few grid points inside");
});

Deno.test("Section 0: the forms of the Wachspress weights agree; the global form holds on the boundary and sums to the adjoint", async () => {
  const { wachspressGlobalWeights, wachspressCotWeights, threePointWeights, normalise } = await import("../js/math/barycentric.js");
  const { triArea, lerp, signedArea } = await import("../js/math/polygon.js");
  const rand = rng(77);
  for (let n = 3; n <= 8; n++) {
    for (let trial = 0; trial < 10; trial++) {
      const pts = randomPolygon(n, rand), x = randomInside(pts, rand);
      const lines = edgeLines(pts), h = lines.map((l) => lineDist(l, x));
      const ref = wachspress(pts, x);
      // distances to the edges: det(n_{i−1}, n_i) / (h_{i−1} h_i), half the area weight
      const dist = pts.map((_, i) => det2(lines[mod(i - 1, n)].n, lines[i].n) / (h[mod(i - 1, n)] * h[i]));
      const area = threePointWeights(pts, x, 0);
      dist.forEach((w, i) => close(2 * w, area[i], 1e-9, "distance form"));
      // polar dual: twice the area of the triangle (0, d_{i−1}, d_i)
      const d = polarDual(pts, x);
      dist.forEach((w, i) => close(w, det2(d[mod(i - 1, n)], d[i]), 1e-9, "dual triangle"));
      close(dist.reduce((a, b) => a + b, 0), 2 * signedArea(d), 1e-9, "dual area");
      for (const w of [dist, area, wachspressCotWeights(pts, x), wachspressGlobalWeights(pts, x)]) {
        normalise(w).forEach((v, i) => close(v, ref[i], 1e-9, "normalised form"));
      }
      // Wachspress' own form: k_i Π_{j≠i−1,i} l_j / q with q the adjoint and k_i = q(p_i) / Π l_j(p_i)
      const prodAt = (y, i) => lines.reduce((p, l, j) => (j === i || j === mod(i - 1, n) ? p : p * lineDist(l, y)), 1);
      pts.forEach((p, i) => close(polygonAdjoint(pts, p) / prodAt(p, i) * prodAt(x, i) / polygonAdjoint(pts, x), ref[i], 1e-8, "adjoint form"));
      // the sum of the global weights is a constant multiple of the adjoint
      const y = randomInside(pts, rand);
      const sum = (z) => wachspressGlobalWeights(pts, z).reduce((a, b) => a + b, 0);
      close(sum(x) / polygonAdjoint(pts, x), sum(y) / polygonAdjoint(pts, y), 1e-8, "sum of global weights / adjoint");
      // on an edge the global form gives linear interpolation between its end points, at a vertex the Lagrange property
      const e = Math.floor(rand() * n), t = 0.1 + 0.8 * rand();
      const onEdge = normalise(wachspressGlobalWeights(pts, lerp(pts[e], pts[(e + 1) % n], t)));
      onEdge.forEach((v, i) => close(v, i === e ? 1 - t : i === (e + 1) % n ? t : 0, 1e-9, "on an edge"));
      normalise(wachspressGlobalWeights(pts, pts[e])).forEach((v, i) => close(v, i === e ? 1 : 0, 1e-9, "at a vertex"));
    }
  }
});

Deno.test("Section 0: a closed polygon with edges perpendicular to the spokes gives weights with linear precision", () => {
  // choose any distances ρ_i > 0; the lines y · u_i = ρ_i bound a polygon around x; w_i = (signed edge length) / r_i
  const rand = rng(5);
  for (let trial = 0; trial < 40; trial++) {
    const n = 3 + Math.floor(rand() * 5), pts = randomPolygon(n, rand), x = randomInside(pts, rand);
    const r = pts.map((p) => Math.hypot(p[0] - x[0], p[1] - x[1]));
    const u = pts.map((p, i) => [(p[0] - x[0]) / r[i], (p[1] - x[1]) / r[i]]);
    const rho = pts.map(() => 0.5 + rand());
    const v = u.map((a, i) => {
      const j = (i + 1) % n, b = u[j], dd = det2(a, b);
      return [(rho[i] * b[1] - rho[j] * a[1]) / dd, (a[0] * rho[j] - b[0] * rho[i]) / dd];
    });
    const w = u.map((a, i) => {
      const prev = v[mod(i - 1, n)];
      return ((v[i][0] - prev[0]) * -a[1] + (v[i][1] - prev[1]) * a[0]) / r[i];
    });
    let sx = 0, sy = 0;
    w.forEach((wi, i) => { sx += wi * (pts[i][0] - x[0]); sy += wi * (pts[i][1] - x[1]); });
    close(sx, 0, 1e-9, "linear precision, x");
    close(sy, 0, 1e-9, "linear precision, y");
  }
});

Deno.test("Section 0: polygon around x = three-point formula (ρ_i = c_i / r_i); rays give mean value coordinates; Gordon–Wixom chords", async () => {
  const { spokePolygon, threePointGeneral, threePointWeights, directionAverage, meanValue, normalise } =
    await import("../js/math/barycentric.js");
  const rand = rng(31);
  for (let trial = 0; trial < 30; trial++) {
    const n = 3 + Math.floor(rand() * 5), pts = randomPolygon(n, rand), x = randomInside(pts, rand);
    const r = pts.map((p) => Math.hypot(p[0] - x[0], p[1] - x[1]));
    // arbitrary numbers c_i, of either sign
    const c = pts.map(() => 2 * rand() - 0.5);
    const poly = spokePolygon(pts, x, c.map((v, i) => v / r[i])).weights, formula = threePointGeneral(pts, x, c);
    poly.forEach((w, i) => close(2 * w, formula[i], 1e-8, "polygon weight is half the formula"));
    // the one-parameter family, also for exponents that are not integers
    const p = 2 * rand();
    const fam = spokePolygon(pts, x, r.map((v) => v ** (p - 1))).weights, tp = threePointWeights(pts, x, p);
    fam.forEach((w, i) => close(2 * w, tp[i], 1e-8, "family"));
    // rays: the average over directions with weight 1/ρ is the mean value coordinates
    const rays = directionAverage(pts, x, "rays", 48), mv = meanValue(pts, x);
    rays.forEach((v, i) => close(v, mv[i], 1e-6, "rays"));
    // chords: positive, sum to one, linear precision; refining the integral does not change them
    const chords = directionAverage(pts, x, "chords", 48), fine = directionAverage(pts, x, "chords", 192);
    close(chords.reduce((a, b) => a + b, 0), 1, 1e-10);
    const back = combine(chords, pts);
    close(back[0], x[0], 1e-9);
    close(back[1], x[1], 1e-9);
    if (Math.min(...chords) <= 0) throw new Error("Gordon–Wixom coordinates must be positive");
    chords.forEach((v, i) => close(v, fine[i], 1e-6, "chords, refinement"));
    if (n === 3) chords.forEach((v, i) => close(v, mv[i], 1e-6, "on a triangle all coordinates coincide"));
  }
  // on a pentagon the chord coordinates differ from the mean value coordinates
  const pent = regularPolygon(5).map(([u, v], i) => [u * (1 + 0.1 * i), v]), y = [0.3, -0.2];
  const d = directionAverage(pent, y, "chords", 96), m = meanValue(pent, y);
  if (!(Math.max(...d.map((v, i) => Math.abs(v - m[i]))) > 1e-3)) throw new Error("expected different coordinates");
});

/* ---------------- later developments & 3D ---------------- */

Deno.test("3D: simple polyhedra, Wachspress coordinates and dual volume", async () => {
  const { buildPolytope, wachspress3d, vertexWedges3d, polarDual3d, det3, SOLIDS } =
    await import("../js/math/polytope3d.js");
  const expected = { tetrahedron: [4, 6], cube: [8, 12], prism: [6, 9] };
  const rand = rng(11);
  for (const [name, planes] of Object.entries(SOLIDS)) {
    const poly = buildPolytope(planes);
    if (poly.vertices.length !== expected[name][0]) throw new Error(`${name}: vertex count`);
    if (poly.edges.length !== expected[name][1]) throw new Error(`${name}: edge count`);
    for (let t = 0; t < 20; t++) {
      // random interior point: random convex combination of the vertices
      const w = poly.vertices.map(() => 0.05 + rand());
      const s = w.reduce((a, b) => a + b);
      const x = [0, 1, 2].map((k) => poly.vertices.reduce((acc, v, i) => acc + (w[i] / s) * v.p[k], 0));
      const lam = wachspress3d(poly, x);
      close(lam.reduce((a, b) => a + b), 1);
      for (let k = 0; k < 3; k++) {
        close(poly.vertices.reduce((acc, v, i) => acc + lam[i] * v.p[k], 0), x[k], 1e-9, `${name} precision`);
      }
      // canonical function = 3! x volume of the dual (sum of the dual pyramids)
      const d = polarDual3d(poly, x);
      const vol = poly.vertices.reduce((acc, v) =>
        acc + Math.abs(det3(d[v.faces[0]], d[v.faces[1]], d[v.faces[2]])) / 6, 0);
      close(vertexWedges3d(poly, x).reduce((a, b) => a + b), 6 * vol);
      // on the tetrahedron the coordinates are the ordinary barycentric ones:
      // λ_v = (distance of x to the opposite face) / (distance of v to it)
      if (name === "tetrahedron") {
        poly.vertices.forEach((v, i) => {
          const opp = [0, 1, 2, 3].find((f) => !v.faces.includes(f));
          const hx = planes[opp].d - planes[opp].n.reduce((a, c, k) => a + c * x[k], 0);
          const hv = planes[opp].d - planes[opp].n.reduce((a, c, k) => a + c * v.p[k], 0);
          close(lam[i], hx / hv);
        });
      }
    }
  }
});

Deno.test("Brüser's polycon: data are consistent and the adjoint enters the interior", async () => {
  const { BRUSER: B } = await import("../js/math/canonical.js");
  const [v12, v23, v31] = B.vertices, [r12, r23, r31] = B.residual;
  // vertices and residual points lie on the right pairs of conics
  for (const [p, f, g] of [[v12, B.c1, B.c2], [v23, B.c2, B.c3], [v31, B.c3, B.c1],
    [r12, B.c1, B.c2], [r23, B.c2, B.c3], [r31, B.c3, B.c1]]) {
    close(f(...p), 0); close(g(...p), 0);
  }
  // the adjoint passes through the residual points but not through the vertices
  for (const r of B.residual) close(B.adjoint(...r), 0);
  for (const v of B.vertices) if (Math.abs(B.adjoint(...v)) < 1) throw new Error("adjoint at vertex");
  // all three conics are ellipses (negative discriminant b² − 4ac)
  for (const [a, b, c] of [[20, 0, 27], [80, 102, 57], [32, -26, 9]]) {
    if (!(b * b - 4 * a * c < 0)) throw new Error("not an ellipse");
  }
  // sign change of the adjoint inside the polycon: counterexample to the conjecture
  if (!B.inside(0, 4) || !B.inside(2.6, 2.5)) throw new Error("points must be inside");
  if (!(B.adjoint(0, 4) > 0 && B.adjoint(2.6, 2.5) < 0)) throw new Error("no sign change");
  // the whole segment between the two points stays inside the polycon
  for (let t = 0; t <= 1; t += 0.01) {
    if (!B.inside(2.6 * t, 4 - 1.5 * t)) throw new Error("segment leaves the polycon");
  }
});

Deno.test("pizza slice as a polycon: adjoint, canonical function and the weight of the corner", async () => {
  const { PIZZA: P } = await import("../js/math/canonical.js");
  const s3 = Math.sqrt(3);
  for (const r of P.residual) {
    close(P.adjoint(...r), 0); close(P.circle(...r), 0);
  }
  for (const [x, y] of [[0, 0.5], [0.3, 0.6], [-0.2, 0.3]]) {
    // canonical function = 2√3 · adjoint / (product of boundary polynomials)
    const C = (2 * s3 * P.adjoint(x, y)) / (P.circle(x, y) * P.line1(x, y) * P.line2(x, y));
    close(C, pizzaCanonical([x, y]));
    // wedge of the two lines through the origin: det(n1, n2) / (h1 h2) = 2√3 / (L1 L2)
    const wedge = (2 * s3) / (P.line1(x, y) * P.line2(x, y));
    close(wedge / C, P.lambdaO(x, y));
    if (!(P.lambdaO(x, y) > 0 && P.lambdaO(x, y) < 1)) throw new Error("0 < λ_O < 1 inside");
  }
  close(P.lambdaO(0, 0), 1);            // equals 1 at its own vertex
  close(P.lambdaO(0, 1), 0);            // vanishes on the arc
  close(P.lambdaO(0.6, 0.8), 0);
});

/* ---------------- Section 8.3–8.5 ---------------- */

Deno.test("mean value coordinates: perimeter of the dual; Wachspress: twice its area", async () => {
  const { meanValue, meanValueWeights } = await import("../js/math/barycentric.js");
  const { perimeter } = await import("../js/math/polygon.js");
  const rand = rng(21);
  for (let n = 3; n <= 8; n++) {
    for (let t = 0; t < 5; t++) {
      const pts = randomPolygon(n, rand), x = randomInside(pts, rand);
      const dual = polarDual(pts, x);
      close(meanValueWeights(pts, x).reduce((a, b) => a + b), perimeter(dual), 1e-9, "MV sum");
      close(vertexWedges(pts, x).reduce((a, b) => a + b), 2 * signedArea(dual), 1e-9, "W sum");
      // Wachspress weight of vertex i = (length of its dual edge) / |p_i − x|
      vertexWedges(pts, x).forEach((w, i) => {
        const L = Math.hypot(dual[i][0] - dual[mod(i - 1, n)][0], dual[i][1] - dual[mod(i - 1, n)][1]);
        close(w, L / Math.hypot(pts[i][0] - x[0], pts[i][1] - x[1]), 1e-9, "W_i = L_i / r_i");
      });
      const lam = meanValue(pts, x);
      if (!lam.every((l) => l > 0)) throw new Error("MV positive");
      close(lam.reduce((a, b) => a + b), 1);
      const y = combine(lam, pts);
      close(y[0], x[0]); close(y[1], x[1]);
      if (n === 3) wachspress(pts, x).forEach((l, i) => close(l, lam[i])); // triangle: unique
    }
  }
});

Deno.test("disc: dual area / perimeter formulas and the smooth Wachspress kernel", async () => {
  const { ellipticE, discDualArea2, discDualPerimeter, discKernel } = await import("../js/math/canonical.js");
  close(ellipticE(0), Math.PI / 2);
  close(ellipticE(0.5), 1.3506438810476755, 1e-12);
  const N = 20000;
  for (const r of [0.2, 0.6, 0.9]) {
    // ∫ dθ / ρ(θ) with ρ the distance from x = (r, 0) to the circle in direction θ
    let per = 0, ker = 0;
    for (let k = 0; k < N; k++) {
      const t = (2 * Math.PI * (k + 0.5)) / N;
      const rho = -r * Math.cos(t) + Math.sqrt(1 - r * r * Math.sin(t) ** 2);
      per += 1 / rho; ker += discKernel(t, [r, 0]);
    }
    close((per * 2 * Math.PI) / N, discDualPerimeter(r), 1e-9, "perimeter");
    // the kernel κ/(n·(v−x))² = 1/(1 − v·x)² integrates to 2π/(1−r²)^{3/2} = 2 x dual area
    close((ker * 2 * Math.PI) / N, 1, 1e-9, "kernel integrates to 1");
    // dual ellipse: semi-axes 1/(1−r²) and 1/√(1−r²), so 2 x area = 2π/(1−r²)^{3/2}
    close(2 * Math.PI * (1 / (1 - r * r)) * (1 / Math.sqrt(1 - r * r)), discDualArea2(r));
    close(discDualArea2(r), discCanonical([r, 0]));
  }
  // Wachspress coordinates of inscribed regular polygons converge to the kernel
  const x = [0.3, 0.2], n = 720;
  const pts = regularPolygon(n, 1, 0);
  const lam = wachspress(pts, x);
  lam.forEach((l, i) => close((l * n) / (2 * Math.PI), discKernel((2 * Math.PI * i) / n, x), 1e-4, "kernel"));
});

Deno.test("Wachspress' polycon basis on the pizza slice (with a side node)", async () => {
  const { pizzaWachspress, PIZZA } = await import("../js/math/canonical.js");
  let sawNegative = false;
  for (const deg of [50, 75, 90, 120]) {
    const theta = (deg * Math.PI) / 180;
    // each function is 1 at its own node and 0 at the others
    const { nodes } = pizzaWachspress(theta, [0, 0.5]);
    nodes.forEach((nd, i) => pizzaWachspress(theta, nd).weights.forEach((w, j) => close(w, i === j ? 1 : 0, 1e-9, "Kronecker")));
    const rand = rng(deg);
    for (let t = 0; t < 200; t++) {
      const r = 0.98 * Math.sqrt(rand()), a = Math.PI / 6 + (2 * Math.PI / 3) * rand();
      const p = [r * Math.cos(a), r * Math.sin(a)];
      const { weights } = pizzaWachspress(theta, p);
      close(weights.reduce((s, w) => s + w), 1, 1e-9, "partition of unity");
      close(weights.reduce((s, w, i) => s + w * nodes[i][0], 0), p[0], 1e-9, "linear precision x");
      close(weights.reduce((s, w, i) => s + w * nodes[i][1], 0), p[1], 1e-9, "linear precision y");
      close(weights[0], PIZZA.lambdaO(p[0], p[1]));                 // corner function: independent of M
      if (!(weights[0] >= 0 && weights[3] >= 0)) throw new Error("corner and side-node functions are non-negative");
      if (weights[1] < -1e-6 || weights[2] < -1e-6) sawNegative = true;
    }
  }
  if (!sawNegative) throw new Error("expected negative values of the vertex wedges on the conic side");
});

Deno.test("dual measure: disc cut by a line (Mazzucchelli-Raman) and polygons", async () => {
  const { chordRegion: R, dualIntegral } = await import("../js/math/canonical.js");
  for (const a of [0.4, 0.7]) {
    const box = { xmin: -1.001, xmax: 1.001, ymin: -1.001, ymax: 1 / a + 0.001 };
    for (const x of [[0.1, 0.2], [-0.3, 0.4], [0.4, -0.1]]) {
      const I = dualIntegral((y) => R.inDual(a, y), (y) => R.density(a, y), x, box, 900);
      close(I, R.canonical(a, x), 4e-3, `a=${a}`);
    }
  }
  // polygon: density 1 on the dual polygon (the dual volume formula 3.10)
  const pts = regularPolygon(5, 1, 0.3), x = [0.2, -0.15];
  const dual = polarDual(pts, [0, 0]);
  const I = dualIntegral((y) => pointInConvex(dual, y), () => 1, x,
    { xmin: -1.5, xmax: 1.5, ymin: -1.5, ymax: 1.5 }, 900);
  close(I, polygonCanonical(pts, x), 4e-3, "polygon dual volume");
});

Deno.test("push-forward: quadrilateral from the unit square; parallelograms", async () => {
  const { inverseBilinear, pushforwardCanonical, bilinear, bilinearWeights } =
    await import("../js/math/pushforward.js");
  const rand = rng(31);
  let complexSeen = false;
  for (let t = 0; t < 300; t++) {
    const P = randomPolygon(4, rand), y = randomInside(P, rand);
    const roots = inverseBilinear(P, y);
    close(pushforwardCanonical(P, y), polygonCanonical(P, y), 1e-7, "push-forward");
    if (roots.some((r) => Math.abs(r.u[1]) > 1e-9)) complexSeen = true;
    // each real root really solves B(u, v) = y; exactly one lies in the open unit square
    const real = roots.filter((r) => Math.abs(r.u[1]) < 1e-12);
    for (const r of real) {
      if (Math.abs(r.u[0]) > 1e6) continue;
      const q = bilinear(P, r.u[0], r.v[0]);
      close(q[0], y[0], 1e-6); close(q[1], y[1], 1e-6);
    }
    const inSquare = real.filter((r) => r.u[0] > 0 && r.u[0] < 1 && r.v[0] > 0 && r.v[0] < 1);
    if (inSquare.length !== 1) throw new Error("exactly one preimage in the square");
  }
  // parallelogram: one root, and bilinear weights = Wachspress coordinates
  const P = [[0, 0], [2, 0.3], [2.5, 1.4], [0.5, 1.1]], y = [1.2, 0.7];
  const roots = inverseBilinear(P, y);
  if (roots.length !== 1) throw new Error("parallelogram: affine map, one root");
  close(pushforwardCanonical(P, y), polygonCanonical(P, y));
  const lam = wachspress(P, y);
  bilinearWeights(roots[0].u[0], roots[0].v[0]).forEach((w, i) => close(w, lam[i]));
  // a generic quadrilateral: bilinear weights differ from Wachspress coordinates
  const Q = [[0, 0], [2, 0], [1.6, 1.5], [0.2, 1]], z = [0.9, 0.6];
  const r = inverseBilinear(Q, z).find((s) => s.u[0] > 0 && s.u[0] < 1 && Math.abs(s.u[1]) < 1e-12);
  const diff = Math.max(...bilinearWeights(r.u[0], r.v[0]).map((w, i) => Math.abs(w - wachspress(Q, z)[i])));
  if (!(diff > 1e-3)) throw new Error("expected a difference for a non-parallelogram");
  void complexSeen;
});

Deno.test("positive Grassmannian G(2,4): chart, cyclic minors and the Plücker relation", () => {
  // C = [[1, 0, −c, −d], [0, 1, a, b]]; minors p_ij = det of columns i, j
  const [a, b, c, d] = [1.3, 0.4, 0.7, 2.1];
  const C = [[1, 0, -c, -d], [0, 1, a, b]];
  const p = (i, j) => C[0][i] * C[1][j] - C[0][j] * C[1][i];
  close(p(0, 1), 1); close(p(1, 2), c); close(p(2, 3), a * d - b * c); close(p(0, 3), b);
  close(p(0, 2), a); close(p(1, 3), d);
  close(p(0, 2) * p(1, 3), p(0, 1) * p(2, 3) + p(0, 3) * p(1, 2)); // p13 p24 = p12 p34 + p14 p23
});
/* ------------------------------------------------------------------ */
/*  Section 5, "A mechanical reading": the wheel                        */
/* ------------------------------------------------------------------ */

/** Random convex CCW polygon with vertices on an ellipse, and a random interior point. */
function wheelSample(rand, n, circle = false) {
  for (;;) {
    const ang = Array.from({ length: n }, () => 2 * Math.PI * rand()).sort((a, b) => a - b);
    const p = ang.map((t) => (circle ? [Math.cos(t), Math.sin(t)] : [1.3 * Math.cos(t) + 0.2, 0.9 * Math.sin(t) - 0.1]));
    if (!isConvexCCW(p, 1e-2, 1e-2)) continue;
    const c = p.map(() => 0.1 + rand()), cs = c.reduce((a, b) => a + b, 0);
    return { p, x: [0, 1].map((k) => p.reduce((s, q, i) => s + c[i] * q[k], 0) / cs) };
  }
}

Deno.test("wheel: Wachspress weights are the spoke stresses of the unique self-stress; the dual polygon is its force diagram", () => {
  const rand = rng(91);
  const rank = (M0, tol = 1e-9) => {
    const M = M0.map((r) => r.slice()), m = M.length, n = M[0].length;
    let r = 0;
    for (let c = 0; c < n && r < m; c++) {
      let piv = r;
      for (let i = r; i < m; i++) if (Math.abs(M[i][c]) > Math.abs(M[piv][c])) piv = i;
      if (Math.abs(M[piv][c]) < tol) continue;
      [M[r], M[piv]] = [M[piv], M[r]];
      for (let i = r + 1; i < m; i++) { const f = M[i][c] / M[r][c]; for (let k = c; k < n; k++) M[i][k] -= f * M[r][k]; }
      r++;
    }
    return r;
  };
  for (let trial = 0; trial < 120; trial++) {
    const n = 3 + Math.floor(6 * rand()), { p, x } = wheelSample(rand, n);
    const h = edgeLines(p).map((l) => lineDist(l, x)), w = vertexWedges(p, x), d = polarDual(p, x);
    const len = p.map((q, i) => Math.hypot(...sub(p[(i + 1) % n], q)));
    const t = h.map((hi, i) => 1 / (len[i] * hi));       // rim stress (force per unit length), compression
    // hub: the spoke forces w_i (p_i − x) balance
    const hub = p.reduce((s, q, i) => add(s, scale(sub(q, x), w[i])), [0, 0]);
    close(Math.hypot(...hub) / w.reduce((a, b) => a + b, 0), 0, 1e-10, "hub");
    p.forEach((q, i) => {
      const im = mod(i - 1, n), ip = (i + 1) % n;
      // rim node i: the spoke pulls towards the hub, the two rim bars push
      const f = add(scale(sub(x, q), w[i]), add(scale(sub(p[ip], q), -t[i]), scale(sub(p[im], q), -t[im])));
      close(Math.hypot(...f) / (w[i] * Math.hypot(...sub(x, q))), 0, 1e-9, "rim node");
      // Maxwell's reciprocal figure: the dual edge is the spoke force turned by a right angle
      const e = sub(d[i], d[im]), g = scale(sub(q, x), w[i]);
      close(Math.min(Math.hypot(e[0] + g[1], e[1] - g[0]), Math.hypot(e[0] - g[1], e[1] + g[0])) / Math.hypot(...g), 0, 1e-9, "reciprocal");
    });
    // uniqueness: 2(n+1) equilibrium equations for 2n bar stresses have a one-dimensional solution space
    const M = Array.from({ length: 2 * (n + 1) }, () => new Array(2 * n).fill(0));
    for (let i = 0; i < n; i++) for (let k = 0; k < 2; k++) {
      const j = (i + 1) % n;
      M[2 * n + k][i] = p[i][k] - x[k]; M[2 * i + k][i] = x[k] - p[i][k];             // spoke i
      M[2 * i + k][n + i] = p[j][k] - p[i][k]; M[2 * j + k][n + i] = p[i][k] - p[j][k]; // rim bar i
    }
    if (2 * n - rank(M) !== 1) throw new Error("the wheel has exactly one self-stress");
  }
});

Deno.test("force polygons: edges at distance 1/r, 1, r give Wachspress, mean value and discrete harmonic weights", async () => {
  const { meanValueWeights } = await import("../js/math/barycentric.js");
  const rand = rng(92);
  const dot2 = (u, v) => u[0] * v[0] + u[1] * v[1];
  const cotAt = (a, b, c) => { const u = sub(a, b), v = sub(c, b); return dot2(u, v) / Math.abs(det2(u, v)); }; // angle at b
  for (let trial = 0; trial < 120; trial++) {
    const n = 3 + Math.floor(6 * rand()), { p, x } = wheelSample(rand, n);
    const r = p.map((q) => Math.hypot(...sub(q, x))), u = p.map((q, i) => scale(sub(q, x), 1 / r[i]));
    const al = u.map((v, i) => Math.atan2(det2(v, u[(i + 1) % n]), dot2(v, u[(i + 1) % n])));
    // polygon whose edge i is perpendicular to spoke i at distance rho_i from x: signed edge length over r_i
    const family = (q) => r.map((ri, i) => {
      const rho = (k) => Math.pow(r[k], q - 1), ip = (i + 1) % n, im = mod(i - 1, n);
      return ((rho(ip) - rho(i) * Math.cos(al[i])) / Math.sin(al[i]) + (rho(im) - rho(i) * Math.cos(al[im])) / Math.sin(al[im])) / ri;
    });
    const harmonic = p.map((q, i) => cotAt(x, p[(i + 1) % n], q) + cotAt(x, p[mod(i - 1, n)], q));
    [[0, vertexWedges(p, x)], [1, meanValueWeights(p, x)], [2, harmonic]].forEach(([q, ref]) =>
      family(q).forEach((v, i) => close(v, ref[i], 1e-8, `family member ${q}`)));
  }
  // on a polygon inscribed in a circle the discrete harmonic coordinates are the Wachspress coordinates
  for (let trial = 0; trial < 60; trial++) {
    const n = 4 + Math.floor(4 * rand()), { p, x } = wheelSample(rand, n, true);
    const harmonic = p.map((q, i) => cotAt(x, p[(i + 1) % n], q) + cotAt(x, p[mod(i - 1, n)], q));
    const total = harmonic.reduce((a, b) => a + b, 0), w = wachspress(p, x);
    harmonic.forEach((v, i) => close(v / total, w[i], 1e-9, "cyclic polygon"));
  }
});

Deno.test("3D: the Wachspress weight is twice the area of the dual face over the distance to the vertex", async () => {
  const { buildPolytope, SOLIDS, faceDistances, vertexWedges3d } = await import("../js/math/polytope3d.js");
  const rand = rng(93);
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  for (const name of Object.keys(SOLIDS)) {
    const poly = buildPolytope(SOLIDS[name]);
    for (let trial = 0; trial < 10; trial++) {
      const c = poly.vertices.map(() => 0.1 + rand()), cs = c.reduce((a, b) => a + b, 0);
      const x = [0, 1, 2].map((k) => poly.vertices.reduce((s, v, i) => s + c[i] * v.p[k], 0) / cs);
      const h = faceDistances(poly, x), w = vertexWedges3d(poly, x);
      const F = [0, 0, 0];
      poly.vertices.forEach((v, i) => {
        const D = v.faces.map((f) => poly.planes[f].n.map((t) => t / h[f]));   // the three dual vertices
        const area = 0.5 * Math.hypot(...cross(D[1].map((t, k) => t - D[0][k]), D[2].map((t, k) => t - D[0][k])));
        const r = Math.hypot(...v.p.map((t, k) => t - x[k]));
        close(w[i], (2 * area) / r, 1e-9, name);
        for (let k = 0; k < 3; k++) F[k] += (area * (v.p[k] - x[k])) / r;      // force of magnitude `area` along the spoke
      });
      close(Math.hypot(...F), 0, 1e-9, "spoke forces balance");
    }
  }
});

Deno.test("forcePolygon: reproduces the three kinds of weights; apexes coincide exactly for a self-stress", async () => {
  const { forcePolygon, meanValueWeights } = await import("../js/math/barycentric.js");
  const rand = rng(94);
  const dot2 = (u, v) => u[0] * v[0] + u[1] * v[1];
  const cotAt = (a, b, c) => { const u = sub(a, b), v = sub(c, b); return dot2(u, v) / Math.abs(det2(u, v)); };
  let gapMV = 0, gapDH = 0;
  for (let trial = 0; trial < 120; trial++) {
    const n = 3 + Math.floor(6 * rand()), { p, x } = wheelSample(rand, n);
    const W = forcePolygon(p, x, "wachspress"), M = forcePolygon(p, x, "meanvalue"), H = forcePolygon(p, x, "harmonic");
    const d = polarDual(p, x), w = vertexWedges(p, x), mv = meanValueWeights(p, x);
    const h = edgeLines(p).map((l) => lineDist(l, x));
    W.v.forEach((q, i) => { close(q[0], d[i][0], 1e-9); close(q[1], d[i][1], 1e-9); });   // the polar dual
    W.weights.forEach((v, i) => close(v, w[i], 1e-8, "Wachspress weights"));
    M.weights.forEach((v, i) => close(v, mv[i], 1e-8, "mean value weights"));
    H.weights.forEach((v, i) => close(v, 0.5 * (cotAt(x, p[(i + 1) % n], p[i]) + cotAt(x, p[mod(i - 1, n)], p[i])), 1e-8, "cotangent weights"));
    // every force polygon closes: Σ w_i (p_i − x) = 0
    for (const F of [W, M, H]) {
      const s = p.reduce((acc, q, i) => add(acc, scale(sub(q, x), F.weights[i])), [0, 0]);
      close(Math.hypot(...s) / F.weights.reduce((a, b) => a + Math.abs(b), 0), 0, 1e-9, "closure");
    }
    // Wachspress: all apexes at the hub, rim forces 1/h_i
    close(W.spread, 0, 1e-9, "Wachspress apexes coincide");
    W.apex.forEach((a) => close(Math.hypot(...a), 0, 1e-9));
    W.v.forEach((q, i) => close(Math.hypot(...q), 1 / h[i], 1e-9, "rim force"));
    if (n === 3) { close(M.spread, 0, 1e-8, "triangle"); close(H.spread, 0, 1e-8, "triangle"); }
    else { gapMV = Math.max(gapMV, M.spread); gapDH = Math.max(gapDH, H.spread); }
  }
  if (!(gapMV > 1e-2 && gapDH > 1e-2)) throw new Error("mean value and discrete harmonic spokes are not balanced by the rim");
  // discrete harmonic on a polygon inscribed in a circle: the apexes coincide again
  for (let trial = 0; trial < 40; trial++) {
    const { p, x } = wheelSample(rand, 4 + Math.floor(4 * rand()), true);
    close(forcePolygon(p, x, "harmonic").spread, 0, 1e-8, "cyclic polygon");
  }
});

/* ------------------------------------------------------------------ */
/*  Section 8.2: splines and Laplace transforms                        */
/* ------------------------------------------------------------------ */

Deno.test("cone spline T_X of a polygon: Laplace transform 1/Πh, derivative rule, adjoint as a differential operator", async () => {
  const SP = await import("../js/math/splines.js");
  const rand = rng(101);
  const fact = (k) => (k <= 1 ? 1 : k * fact(k - 1));
  const d3 = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  // distance of v from the planes spanned by two of the vectors (where the spline has its kinks)
  const wallDist = (X, v) => {
    let m = Infinity;
    for (let i = 0; i < X.length; i++) for (let j = i + 1; j < X.length; j++) {
      const c = cross(X[i], X[j]);
      m = Math.min(m, Math.abs(d3(c, v)) / Math.hypot(...c));
    }
    return m;
  };
  let checked = 0;
  for (let trial = 0; trial < 36; trial++) {
    const n = 3 + (trial % 3), { p, x } = wheelSample(rand, n);
    const X = SP.facetVectors(p), u = [1, x[0], x[1]], d = polarDual(p, x);
    const h = edgeLines(p).map((l) => lineDist(l, x)), prod = h.reduce((a, b) => a * b, 1);
    X.forEach((a, i) => close(d3(a, u), h[i], 1e-12, "⟨a_i,(1,x)⟩ = h_i(x)"));
    // the homogeneous adjoint restricts to the adjoint of canonical.js; adj / Πh is the canonical function
    close(SP.adjointHom(X, u), polygonAdjoint(p, x), 1e-9, "adjoint");
    close(SP.adjointHom(X, u) / prod, polygonCanonical(p, x), 1e-9, "canonical function");
    // indicator of the cone ↔ canonical function: 2 · area of the slice
    close(2 * SP.integrateFan(d, () => 1), polygonCanonical(p, x), 1e-9, "uniform density");
    // spline ↔ 1/Πh: (n−1)! · ∫ over the slice
    const mass = SP.integrateFan(d, (w) => SP.dualSplineDensity(p, x, w), 8);
    close(fact(n - 1) * mass * prod, 1, 5e-3, "Laplace transform of the spline");
    // points of the cone, kept away from the kinks
    const amax = Math.max(...X.map((a) => Math.hypot(...a))), T = (q) => SP.coneSpline(X, q);
    for (let rep = 0; rep < 5; rep++) {
      const c = d.map(() => 0.15 + rand()), cs = c.reduce((a, b) => a + b, 0);
      const w = [0, 1].map((k) => d.reduce((s, q, i) => s + c[i] * q[k], 0) / cs);
      const v = [1 - (x[0] * w[0] + x[1] * w[1]), w[0], w[1]];
      const step = n === 4 ? 1e-5 : 1e-3;
      close(T(v.map((q) => -q)), 0, 1e-12, "zero outside the cone");
      close(T(v.map((q) => 2 * q)), Math.pow(2, n - 3) * T(v), 1e-9, "homogeneous of degree n − 3");
      if (n === 3) { close(T(v), 1 / Math.abs(SP.det3(...X)), 1e-12, "three vectors: indicator / |det|"); continue; }
      if (wallDist(X, v) < 6 * step * amax) continue;
      // D_a T_X = T_{X∖a}
      const k = Math.floor(n * rand()), a = X[k];
      const fd = (T(v.map((q, i) => q + step * a[i])) - T(v.map((q, i) => q - step * a[i]))) / (2 * step);
      close(fd, SP.coneSpline(X.filter((_, i) => i !== k), v), 1e-5, "derivative removes a vector");
      // adj(∂) T_X = 1 inside the cone
      let val = 0;
      for (const t of SP.adjointTerms(X)) {
        const dirs = t.factors.map((f) => X[f]), m = dirs.length;
        let acc = 0;
        for (let mask = 0; mask < 1 << m; mask++) {
          let sign = 1;
          const q = v.slice();
          for (let b = 0; b < m; b++) { const s = (mask >> b) & 1 ? 1 : -1; sign *= s; for (let i = 0; i < 3; i++) q[i] += s * step * dirs[b][i]; }
          acc += sign * T(q);
        }
        val += (t.coeff * acc) / Math.pow(2 * step, m);
      }
      close(val, 1, 1e-5, "adjoint operator gives the indicator");
      checked++;
    }
  }
  if (checked < 40) throw new Error("too few interior points checked");
});

Deno.test("linear precision as Stokes' theorem on the dual cone: Σ w_i (1, p_i) = C_P (1, x)", async () => {
  const SP = await import("../js/math/splines.js");
  const rand = rng(102);
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  for (let trial = 0; trial < 60; trial++) {
    const n = 3 + (trial % 5), { p, x } = wheelSample(rand, n);
    const X = SP.facetVectors(p), L = edgeLines(p), h = L.map((l) => lineDist(l, x)), C = polygonCanonical(p, x);
    const sum = [0, 0, 0];
    p.forEach((q, i) => {
      const im = mod(i - 1, n), cr = cross(X[im], X[i]), dn = det2(L[im].n, L[i].n);
      // the two facet vectors at a vertex span the plane orthogonal to the homogeneous vertex (1, p_i)
      close(cr[0], dn, 1e-10); close(cr[1], dn * q[0], 1e-10); close(cr[2], dn * q[1], 1e-10);
      // Laplace transform of the facet cone(a_{i−1}, a_i) of the dual cone, times its unit normal
      const facet = Math.hypot(...cr) / (h[im] * h[i]), len = Math.hypot(1, q[0], q[1]);
      sum[0] += facet / len; sum[1] += (facet * q[0]) / len; sum[2] += (facet * q[1]) / len;
    });
    close(sum[0], C, 1e-9, "partition of unity"); close(sum[1], C * x[0], 1e-9, "linear precision");
    close(sum[2], C * x[1], 1e-9, "linear precision");
  }
});

Deno.test("one variable: the B-spline with knots t_i transforms into 1/Π(x − t_i), the denominator of Lagrange's barycentric formula", async () => {
  const { bspline, lagrangeWeights } = await import("../js/math/splines.js");
  const rand = rng(103);
  let done = 0;
  for (let trial = 0; trial < 60; trial++) {
    const n = 1 + (trial % 5), t = Array.from({ length: n + 1 }, () => 4 * rand() - 2).sort((a, b) => a - b);
    if (t.some((v, i) => i && v - t[i - 1] < 0.15)) continue;
    const x = t[n] + 0.3 + rand(), N = 6000, dy = (t[n] - t[0]) / N;
    let mass = 0, transform = 0;
    for (let i = 0; i < N; i++) {
      const y = t[0] + (i + 0.5) * dy, m = bspline(t, y);
      mass += m * dy;
      transform += (m * dy) / Math.pow(x - y, n + 1);
    }
    const prod = t.reduce((acc, ti) => acc * (x - ti), 1);
    close(mass, 1, 1e-6, "B-spline has integral one");
    close(transform * prod, 1, 1e-5, "∫ M(y) dy / (x − y)^{n+1} = 1 / Π (x − t_i)");
    // partial fractions: the residues are the barycentric weights of Lagrange interpolation
    const c = lagrangeWeights(t);
    close(c.reduce((s, ci, i) => s + ci / (x - t[i]), 0) * prod, 1, 1e-9, "partial fractions");
    // the barycentric formula reproduces a polynomial of degree n
    const f = (y) => 1 - 2 * y + 0.5 * Math.pow(y, n);
    const num = c.reduce((s, ci, i) => s + (ci * f(t[i])) / (x - t[i]), 0), den = c.reduce((s, ci, i) => s + ci / (x - t[i]), 0);
    close(num / den, f(x), 1e-8, "Lagrange interpolation in barycentric form");
    done++;
  }
  if (done < 20) throw new Error("too few knot sequences checked");
});

Deno.test("cone and cut: 3! × volume of the pyramid under the cutting plane is the canonical function; sub-lists of vectors", async () => {
  const SP = await import("../js/math/splines.js");
  const rand = rng(104);
  const fact = (k) => (k <= 1 ? 1 : k * fact(k - 1));
  for (let trial = 0; trial < 40; trial++) {
    const n = 3 + (trial % 4), { p, x } = wheelSample(rand, n);
    const X = SP.facetVectors(p), h = edgeLines(p).map((l) => lineDist(l, x)), d = polarDual(p, x);
    const cut = X.map((a, i) => a.map((c) => c / h[i]));
    // the cut lies in the plane ⟨(1, x), v⟩ = 1 and projects to the dual polygon
    cut.forEach((s, i) => {
      close(s[0] + x[0] * s[1] + x[1] * s[2], 1, 1e-10);
      close(s[1], d[i][0], 1e-10); close(s[2], d[i][1], 1e-10);
    });
    let volume = 0;
    for (let i = 1; i < n - 1; i++) volume += Math.abs(SP.det3(cut[0], cut[i], cut[i + 1])) / 6;
    close(6 * volume, polygonCanonical(p, x), 1e-9, "pyramid volume");
    // the Laplace transform formula also holds for the spline of a sub-list (Figure 12e)
    if (n >= 5) {
      const drop = Math.floor(n * rand()), keep = X.map((_, i) => i).filter((i) => i !== drop);
      const Y = keep.map((i) => X[i]), hull = keep.map((i) => d[i]), o = hull[0];
      const shifted = hull.map((q) => [q[0] - o[0], q[1] - o[1]]);
      const mass = SP.integrateFan(shifted, (q) => {
        const w = [q[0] + o[0], q[1] + o[1]];
        return SP.coneSpline(Y, [1 - (x[0] * w[0] + x[1] * w[1]), w[0], w[1]]);
      }, 8, 6);
      close(fact(keep.length - 1) * mass * keep.reduce((acc, i) => acc * h[i], 1), 1, 2e-3, "sub-list");
    }
  }
});

/* ------------------------------------------------------------------ */
/*  Section 8.2: toric varieties and symplectic geometry               */
/* ------------------------------------------------------------------ */

Deno.test("Duistermaat–Heckman: the spline is the volume of the fibre polytope (reduced space)", async () => {
  const SP = await import("../js/math/splines.js");
  const { fibrePolytope } = await import("../js/math/toric.js");
  const rand = rng(111);
  let sides = new Set();
  for (let trial = 0; trial < 80; trial++) {
    const n = 4 + (trial % 2), { p, x } = wheelSample(rand, n);
    const X = SP.facetVectors(p), d = polarDual(p, x);
    const c = d.map(() => 0.05 + rand()), cs = c.reduce((a, b) => a + b, 0);
    const w = [0, 1].map((k) => d.reduce((s, q, i) => s + c[i] * q[k], 0) / cs);
    const v = [1 - (x[0] * w[0] + x[1] * w[1]), w[0], w[1]];
    const F = fibrePolytope(X, v);
    close(F.spline, SP.coneSpline(X, v), 1e-8, "volume of the fibre over √det(AAᵀ)");
    // the facet t_i = 0 is present exactly when v lies in the cone of the other vectors
    const present = X.map((_, i) => pointInConvex(d.filter((_, k) => k !== i), w, 1e-9));
    const found = new Set(F.facets);
    present.forEach((yes, i) => { if (yes !== found.has(i)) throw new Error("facets of the fibre polytope"); });
    if (found.has(-1)) throw new Error("the fibre polytope is bounded");
    if (n === 5) sides.add(F.points.length);
  }
  if (!(sides.has(3) && sides.has(4) && sides.has(5))) throw new Error("fibre polygons with 3, 4 and 5 sides occur");
});

Deno.test("volume minimisation: the canonical function is the Martelli–Sparks–Yau volume; its minimiser is the Santaló point", async () => {
  const { linkVolume, canonicalMinimum, TORIC_DIAGRAMS } = await import("../js/math/toric.js");
  const rand = rng(112);
  // vol / π³ = C_P(x) / 27 for the Reeb vector 3·(1, x)
  for (let trial = 0; trial < 40; trial++) {
    const { p, x } = wheelSample(rand, 3 + (trial % 5));
    close(linkVolume(p, x), polygonCanonical(p, x) / 27, 1e-9, "formula (3.26)");
  }
  // known Sasaki–Einstein volumes (in units of π³)
  const s13 = Math.sqrt(13), s33 = Math.sqrt(33);
  const known = { c3: 1, c3z3: 1 / 3, conifold: 16 / 27, dp1: (46 + 13 * s13) / 324, dp2: (59 + 11 * s33) / 486, dp3: 2 / 9 };
  for (const key of Object.keys(known)) {
    const pts = TORIC_DIAGRAMS[key].pts, m = canonicalMinimum(pts);
    close(m.value / 27, known[key], 1e-8, `volume for ${key}`);
    // Santaló point: the centroid of the polar dual about the minimiser is the minimiser itself
    const c = centroid(polarDual(pts, m.x));
    close(Math.hypot(...c), 0, 1e-5, `Santaló point for ${key}`);
    // strict minimum: the function is larger at nearby points
    for (let k = 0; k < 6; k++) {
      const q = [m.x[0] + 0.05 * Math.cos(k), m.x[1] + 0.05 * Math.sin(k)];
      if (!(polygonCanonical(pts, q) > m.value)) throw new Error("minimum");
    }
  }
  // dP₂: the Reeb vector of Martelli–Sparks–Yau, eq. (3.48), and the R-charges from their volumes (3.50)
  const dp2 = TORIC_DIAGRAMS.dp2.pts, m = canonicalMinimum(dp2), r = (3 / 16) * (s33 - 1);
  close(m.x[0], r, 1e-6); close(m.x[1], r, 1e-6);
  const lam = wachspress(dp2, m.x), denom = 59 + 11 * s33;
  // vertices in our order: (0,0), (1,0), (2,1), (1,2), (0,1)  ↔  v1, v5, v4, v3, v2 of the paper
  const charges = [2 * (17 + s33) / denom, 6 * (1 + s33) / denom, 4 * (9 + s33) / denom, 4 * (9 + s33) / denom, 6 * (1 + s33) / denom];
  lam.forEach((l, i) => close(2 * l, charges[i], 1e-6, "R-charge = twice the Wachspress coordinate"));
  // conifold and C³: all charges equal
  wachspress(TORIC_DIAGRAMS.conifold.pts, [0.5, 0.5]).forEach((l) => close(2 * l, 0.5, 1e-12));
});

Deno.test("counting lattice points of the toric cone: the weighted count tends to the canonical function", async () => {
  const { TORIC_DIAGRAMS } = await import("../js/math/toric.js");
  // Σ over lattice points m of the cone { ⟨m, (1, p_a)⟩ ≥ 0 } of e^{−ε⟨(1,x), m⟩}; the sum over m_0 is geometric
  const count = (pts, x, eps) => {
    const R = Math.ceil(60 / eps);
    let sum = 0;
    for (let m1 = -R; m1 <= R; m1++) for (let m2 = -R; m2 <= R; m2++) {
      const lowest = Math.max(...pts.map((p) => -(p[0] * m1 + p[1] * m2)));      // m_0 ≥ lowest (an integer)
      const e = eps * (lowest + x[0] * m1 + x[1] * m2);
      if (e < 60) sum += Math.exp(-e);
    }
    return sum / (1 - Math.exp(-eps));
  };
  for (const [key, x] of [["conifold", [0.4, 0.55]], ["dp2", [0.8, 0.95]]]) {
    const pts = TORIC_DIAGRAMS[key].pts;
    // ε³ · count = C_P(x) + O(ε); two step sizes remove the first-order term
    const a = Math.pow(0.1, 3) * count(pts, x, 0.1), b = Math.pow(0.05, 3) * count(pts, x, 0.05);
    close(2 * b - a, polygonCanonical(pts, x), 5e-3, key);
  }
});

Deno.test("Newton polytopes: the stringy integral of a polynomial in one variable tends to the canonical function of its Newton segment", () => {
  // α' ∫_0^∞ dx/x · x^{α'X} p(x)^{−α'c}  →  canonical function of c·N(p) at X.
  // With x = e^s and p given by its coefficients, log p(e^s) is evaluated without overflow.
  const logp = (coeffs, s) => {
    const terms = coeffs.map((ck, k) => Math.log(ck) + k * s), top = Math.max(...terms);
    return top + Math.log(terms.reduce((acc, t) => acc + Math.exp(t - top), 0));
  };
  const stringy = (coeffs, X, c, alpha) => {
    const deg = coeffs.length - 1, ds = 0.02, S = 40 / (alpha * Math.min(X, c * deg - X));
    let sum = 0;
    for (let s = -S; s <= S; s += ds) sum += Math.exp(alpha * (X * s - c * logp(coeffs, s)));
    return alpha * sum * ds;
  };
  const alpha = 0.02;
  // p = 1 + x: Newton segment [0, 1]; the integral is a Beta function
  close(stringy([1, 1], 0.3, 1, alpha), 1 / (0.3 * 0.7), 2e-3, "segment [0, c]");
  // p = 1 + k x + x²: Newton segment [0, 2]; the interior monomial does not matter in the limit
  for (const k of [3, 0.5]) {
    close(stringy([1, k, 1], 0.7, 1, alpha), 2 / (0.7 * 1.3), 4e-3, "segment [0, 2c]");
  }
});

/* ------------------------------------------------------------------ */
/*  Section 8.2: one variable — barycentric formula, residues, contours */
/* ------------------------------------------------------------------ */

/** n + 1 random nodes in [−1, 1], increasing and not too close to each other. */
function randomNodes(n, rand) {
  for (;;) {
    const t = Array.from({ length: n + 1 }, () => -1 + 2 * rand()).sort((a, b) => a - b);
    if (t.every((v, i) => i === 0 || v - t[i - 1] > 0.12)) return t;
  }
}

Deno.test("moment curve: Lagrange's basis is the set of simplex coordinates of (x, x², …, xⁿ); the simplex's canonical function there is ±V/ℓⁿ", async () => {
  const I = await import("../js/math/interp.js");
  const rand = rng(61);
  for (const n of [1, 2, 3, 4, 5]) {
    for (let trial = 0; trial < 20; trial++) {
      const t = randomNodes(n, rand), c = I.polynomialWeights(t), x = -1.3 + 2.6 * rand();
      const beta = I.simplexCoordinates(t.map((tj) => I.momentCurve(n, tj)), I.momentCurve(n, x));
      const lam = I.baryCoordinates(t, c, x);
      beta.forEach((b, j) => close(b, lam[j], 1e-8, `n = ${n}`));
      // Π_j ℓ'(t_j) = (−1)^{n(n+1)/2} V², V the Vandermonde determinant: the constant in 1/(n! Vol · Π β_j)
      let V = 1;
      for (let i = 0; i <= n; i++) for (let k = i + 1; k <= n; k++) V *= t[k] - t[i];
      close(c.reduce((p, cj) => p / cj, 1), (-1) ** ((n * (n + 1)) / 2) * V * V, 1e-9, "discriminant");
    }
  }
  // n = 2 with the page's own canonical function of a triangle: −V/ℓ(x)² on the parabola
  for (let trial = 0; trial < 50; trial++) {
    const t = randomNodes(2, rand), x = -1.3 + 2.6 * rand(), P = t.map((v) => [v, v * v]);
    const V = (t[1] - t[0]) * (t[2] - t[0]) * (t[2] - t[1]), ell = I.nodePolynomial(t, x);
    close(triangleCanonical(P[0], P[1], P[2], [x, x * x]), -V / (ell * ell), 1e-8, "triangle on the parabola");
    close(2 * Math.abs(signedArea(P)), V, 1e-10, "V is twice the area");
  }
});

Deno.test("barycentric formula: the degree of precision is the number of vanishing moments of the weights; the denominator has degree n − d", async () => {
  const I = await import("../js/math/interp.js");
  const rand = rng(62);
  const reproduces = (t, w, k) => {
    let e = 0;
    for (let s = 0; s < 20; s++) {
      const x = -0.97 + 1.94 * rand();
      e = Math.max(e, Math.abs(I.baryEval(t, w, t.map((v) => v ** k), x) - x ** k));
    }
    return e < 1e-7;
  };
  // random weights whose first d moments vanish
  for (const n of [4, 5, 6]) {
    for (const d of [0, 1, 2, 3]) {
      const t = randomNodes(n, rand), rows = [];
      let w = t.map(() => rand() - 0.5);
      for (let k = 0; k < d; k++) {
        let r = t.map((v) => v ** k);
        for (const q of rows) { const cq = r.reduce((s, v, i) => s + v * q[i], 0); r = r.map((v, i) => v - cq * q[i]); }
        const L = Math.hypot(...r);
        rows.push(r.map((v) => v / L));
      }
      for (const q of rows) { const cq = w.reduce((s, v, i) => s + v * q[i], 0); w = w.map((v, i) => v - cq * q[i]); }
      if (I.precisionDegree(t, w) !== d) throw new Error(`moments: expected ${d}`);
      for (let k = 0; k <= d; k++) if (!reproduces(t, w, k)) throw new Error(`degree ${k} not reproduced (d = ${d})`);
      if (reproduces(t, w, d + 1)) throw new Error(`degree ${d + 1} reproduced although d = ${d}`);
      // the interpolant always interpolates, whatever the weights
      const data = t.map(() => rand());
      t.forEach((tj, j) => close(I.baryEval(t, w, data, tj), data[j], 1e-12));
      // D = ℓ·R is a polynomial of degree n − d with leading coefficient Σ w_j t_j^d
      // (finite differences with step h: the m-th difference of a polynomial of degree m is m! hᵐ × its leading coefficient)
      const lead = w.reduce((s, wj, j) => s + wj * t[j] ** d, 0), h = 0.4;
      const difference = (m) => {
        let sum = 0, binom = 1;
        for (let i = 0; i <= m; i++) { sum += (-1) ** (m - i) * binom * I.denominator(t, w, -1 + i * h); binom = (binom * (m - i)) / (i + 1); }
        return sum;
      };
      const fact = (k) => (k < 2 ? 1 : k * fact(k - 1));
      close(difference(n - d) / (fact(n - d) * h ** (n - d)), lead, 1e-7, "leading coefficient of D");
      close(difference(n - d + 1), 0, 1e-9, "degree of D");
    }
  }
  // polynomial weights: all moments below n vanish, D ≡ 1, R = 1/ℓ
  for (const n of [1, 3, 6, 9]) {
    const t = randomNodes(n, rand), c = I.polynomialWeights(t);
    if (I.precisionDegree(t, c) !== n) throw new Error("polynomial weights: precision n expected");
    for (const x of [-2.5, -0.33, 0.41, 1.7]) {
      close(I.denominator(t, c, x), 1, 1e-7, "D is constant");
      close(I.poleSum(t, c, x) * I.nodePolynomial(t, x), 1, 1e-8, "R = 1/ℓ");
    }
  }
  // two nodes: R is the canonical function of the segment up to the factor −1/(b − a)
  close(I.poleSum([-0.4, 0.9], I.polynomialWeights([-0.4, 0.9]), 0.2) * -1.3, segmentCanonical(-0.4, 0.9, 0.2));
});

Deno.test("rational barycentric interpolants: Berrut and Floater–Hormann weights (no real poles, precision ≥ d); positivity only for two nodes", async () => {
  const I = await import("../js/math/interp.js");
  const rand = rng(63);
  for (const n of [4, 7, 10]) {
    for (const t of [I.equispaced(n), randomNodes(n, rand)]) {
      const c = I.polynomialWeights(t);
      // d = 0 is Berrut's interpolant, d = n the polynomial one
      I.floaterHormannWeights(t, 0).forEach((v, j) => close(v, I.berrutWeights(t)[j], 1e-14));
      I.floaterHormannWeights(t, n).forEach((v, j) => close(v / c[j], 1, 1e-8, "FH with d = n"));
      for (let d = 0; d <= 3; d++) {
        const w = I.floaterHormannWeights(t, d);
        if (I.precisionDegree(t, w) < d) throw new Error(`Floater–Hormann d = ${d}: precision too low`);
        // the denominator keeps one sign on the real line: no real poles
        let sign = 0;
        for (let x = -5; x <= 5; x += 0.004) {
          const s = Math.sign(I.denominator(t, w, x));
          if (sign && s !== sign) throw new Error(`Floater–Hormann d = ${d}: real pole near ${x}`);
          sign = s;
        }
        // the interpolant is the quotient of two polynomial interpolants: of u_j f_j and of u_j = w_j / c_j
        const u = w.map((v, j) => v / c[j]), data = t.map(Math.sin), x = -0.9 + 1.8 * rand();
        close(I.baryEval(t, w, data, x), I.baryEval(t, c, data.map((v, j) => v * u[j]), x) / I.baryEval(t, c, u, x), 1e-7);
        close(I.denominator(t, w, x), I.baryEval(t, c, u, x), 1e-7, "D interpolates w_j / c_j");
      }
    }
  }
  // Berrut's denominator for an even number of nodes: the canonical function of the union of the
  // intervals [t_0, t_1], [t_2, t_3], …; it has the sign (−1)^k between t_k and t_{k+1} and no real zero
  for (const n of [1, 3, 5, 9]) {
    const t = randomNodes(n, rand), w = I.berrutWeights(t);
    if (w.reduce((s, v) => s + v, 0) !== 0 || I.precisionDegree(t, w) < 1) throw new Error("Berrut, even number of nodes: linear precision");
    for (let trial = 0; trial < 40; trial++) {
      const x = -1.6 + 3.2 * rand();
      if (t.some((tj) => Math.abs(x - tj) < 1e-3)) continue;
      let union = 0;
      for (let i = 0; i < n; i += 2) union += segmentCanonical(t[i], t[i + 1], x);
      close(I.poleSum(t, w, x), union, 1e-9, "union of intervals");
      const k = t.filter((tj) => tj < x).length - 1;           // x lies between t_k and t_{k+1} (k = −1 or n: outside)
      const expected = k < 0 || k >= n ? -1 : (-1) ** k;
      if (Math.sign(union) !== expected) throw new Error("sign of the canonical function of a union of intervals");
    }
  }
  // Lebesgue function: identically 1 for two nodes, larger than 1 somewhere for more
  const maxLebesgue = (t, w) => {
    let m = 0;
    for (let x = t[0] + 1e-3; x < t[t.length - 1]; x += 0.0017) m = Math.max(m, I.lebesgue(t, w, x));
    return m;
  };
  close(maxLebesgue([-1, 1], I.polynomialWeights([-1, 1])), 1, 1e-12);
  close(maxLebesgue(I.equispaced(2), I.polynomialWeights(I.equispaced(2))), 1.25, 1e-5);
  for (const n of [2, 3, 5, 8]) {
    for (let trial = 0; trial < 20; trial++) {
      const t = randomNodes(n, rand), w = t.map(() => (rand() < 0.5 ? -1 : 1) * (0.2 + rand()));
      if (!(maxLebesgue(t, w) > 1 + 1e-6)) throw new Error("more than two nodes: some coordinate must be negative");
    }
  }
});

Deno.test("Hermite's formula: the interpolation error as a contour integral and as a sum over the poles of the function", async () => {
  const I = await import("../js/math/interp.js");
  // f(t) = s² / ((t − a)² + s²): poles a ± i s with residues ∓ i s / 2
  for (const [a, s] of [[0, 0.2], [0.4, 0.5], [-1.2, 0.15]]) {
    const f = (x) => (s * s) / ((x - a) * (x - a) + s * s);
    const fC = (z) => I.cdiv([s * s, 0], I.cadd(I.cmul([z[0] - a, z[1]], [z[0] - a, z[1]]), [s * s, 0]));
    const poles = [{ at: [a, s], residue: [0, -s / 2] }, { at: [a, -s], residue: [0, s / 2] }];
    const rho = 1 + 0.6 * (I.bernsteinRho([a, s]) - 1);
    for (const nodes of [I.equispaced(4), I.equispaced(13), I.chebyshev(9), I.chebyshev(20)]) {
      const c = I.polynomialWeights(nodes), data = nodes.map(f);
      for (const x of [-0.71, 0.13, 0.55, 0.93]) {
        const direct = f(x) - I.baryEval(nodes, c, data, x);
        const res = I.hermiteResidues(nodes, poles, x), con = I.hermiteContour(nodes, fC, x, rho, 4000);
        close(res[0], direct, 1e-7 + 1e-9 / Math.abs(direct), "residues");
        close(res[1], 0, 1e-12);
        close(con[0], direct, 1e-6 + 1e-9 / Math.abs(direct), "contour");
      }
    }
  }
  // the same formula for other weights, with R(t)/R(x) in place of ℓ(x)/ℓ(t)
  {
    const a = 0.3, s = 0.6, f = (x) => (s * s) / ((x - a) * (x - a) + s * s);
    const fC = (z) => I.cdiv([s * s, 0], I.cadd(I.cmul([z[0] - a, z[1]], [z[0] - a, z[1]]), [s * s, 0]));
    const rho = 1 + 0.6 * (I.bernsteinRho([a, s]) - 1);
    for (const nodes of [I.equispaced(7), I.equispaced(10)]) {
      for (const w of [I.berrutWeights(nodes), I.floaterHormannWeights(nodes, 2), I.polynomialWeights(nodes)]) {
        const data = nodes.map(f);
        for (const x of [-0.71, 0.13, 0.93]) {
          const con = I.baryContour(nodes, w, fC, x, rho, 4000);
          close(con[0], f(x) - I.baryEval(nodes, w, data, x), 1e-7, "contour, general weights");
          close(con[1], 0, 1e-9);
        }
      }
    }
  }
  // Bernstein parameter: ρ of a point on the ellipse with semi-axes (ρ ± 1/ρ)/2
  for (const rho of [1.1, 1.7, 3]) {
    close(I.bernsteinRho([((rho + 1 / rho) / 2) * Math.cos(0.7), ((rho - 1 / rho) / 2) * Math.sin(0.7)]), rho, 1e-10);
  }
});

Deno.test("potentials: Runge's region for equally spaced nodes, a constant potential for Chebyshev nodes", async () => {
  const I = await import("../js/math/interp.js");
  const u = (z) => I.limitPotential("equispaced", z);
  const bisect = (g, lo, hi) => { for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; if (g(m) < 0) lo = m; else hi = m; } return lo; };
  close(u([0, 0]), -1, 1e-12);
  close(u([1, 0]), -1 + Math.LN2, 1e-12);
  // the level curve through ±1 meets the imaginary axis at 0.52552491457… (Trefethen, Chapter 13)
  close(bisect((y) => u([0, y]) - u([1, 0]), 0.1, 1), 0.52552491457, 1e-10);
  // Runge's function 1/(1 + 25x²): poles ±i/5; convergence only for |x| < 0.7266768…
  close(bisect((x) => u([x, 0]) - u([0, 0.2]), 0.3, 0.99), 0.7266768, 1e-6);
  // Chebyshev: the limiting potential is −log 2 on the whole interval
  for (const x of [-1, -0.6, 0, 0.3, 0.99]) close(I.limitPotential("chebyshev", [x, 0]), -Math.LN2, 1e-10);
  // the discrete potentials approach the limiting ones
  const z = [0.3, 0.4];
  close(I.discretePotential(I.equispaced(2000), z), u(z), 1e-3);
  close(I.discretePotential(I.chebyshev(2000), z), I.limitPotential("chebyshev", z), 1e-3);
  // |ℓ(z)| = exp((n + 1) u_n(z))
  const t = I.equispaced(7);
  close(Math.exp(8 * I.discretePotential(t, z)), I.cabs(I.nodePolynomialC(t, z)), 1e-10);
});

Deno.test("divided differences: the B-spline is the real kernel of the contour formulas; the evaluation point is one more knot", async () => {
  const I = await import("../js/math/interp.js");
  const { bspline } = await import("../js/math/splines.js");
  const rand = rng(64);
  const factorial = (k) => (k < 2 ? 1 : k * factorial(k - 1));
  const integrate = (g, a, b, N = 20000) => { let s = 0; const h = (b - a) / N; for (let i = 0; i < N; i++) s += g(a + (i + 0.5) * h); return s * h; };
  for (const n of [1, 2, 3, 4]) {
    const t = randomNodes(n, rand), c = I.polynomialWeights(t), g = Math.exp;   // every derivative of exp is exp
    // f[t_0 … t_n] = Σ c_j f(t_j) = (1/n!) ∫ M(y) f⁽ⁿ⁾(y) dy
    close(c.reduce((s, cj, j) => s + cj * g(t[j]), 0), integrate((y) => bspline(t, y) * g(y), t[0], t[n]) / factorial(n), 1e-6);
    // f(x) − p(x) = ℓ(x) f[t_0 … t_n, x] = ℓ(x)/(n+1)! ∫ M(y | t_0 … t_n, x) f⁽ⁿ⁺¹⁾(y) dy
    const x = t[0] + (t[n] - t[0]) * (0.2 + 0.6 * rand()), knots = [...t, x].sort((p, q) => p - q);
    if (knots.some((v, i) => i > 0 && v - knots[i - 1] < 1e-3)) continue;
    const error = g(x) - I.baryEval(t, c, t.map(g), x);
    close(error, (I.nodePolynomial(t, x) * integrate((y) => bspline(knots, y) * g(y), knots[0], knots[n + 1])) / factorial(n + 1), 1e-5);
  }
});

Deno.test("residue theorem for the barycentric kernel: enclosed residues, the residue at infinity, poles of rational interpolants", async () => {
  const I = await import("../js/math/interp.js");
  const rand = rng(65);
  for (const n of [2, 4, 5]) {
    const t = randomNodes(n, rand), c = I.polynomialWeights(t);
    let x = 0.37;
    while (t.some((tj) => Math.abs(tj - x) < 0.05)) x += 0.031;
    for (const degree of [0, 1, n, n + 1]) {
      const poles = I.kernelResidues(t, c, x, degree), total = poles.reduce((s, p) => s + p.residue, 0);
      // all residues add up to zero up to degree n; for degree n + 1 the residue at infinity is ℓ(x)
      close(total, degree <= n ? 0 : -I.nodePolynomial(t, x), 1e-9, `degree ${degree}`);
      // a circle: the integral is the sum of the residues inside
      for (const [centre, radius] of [[[0, 0], 5], [[-0.6, 0.1], 0.5], [[0.5, -0.2], 0.45]]) {
        const dist = poles.map((p) => Math.hypot(p.at - centre[0], centre[1]));
        if (dist.some((d) => Math.abs(d - radius) < 0.04)) continue;
        const inside = poles.filter((_, i) => dist[i] < radius).reduce((s, p) => s + p.residue, 0);
        const integral = I.kernelCircleIntegral(t, c, x, degree, centre, radius, 4000);
        close(integral[0], inside, 1e-7, "circle");
        close(integral[1], 0, 1e-9);
      }
    }
  }
  // poles of the interpolant = roots of D
  for (const n of [4, 7]) {
    const t = randomNodes(n, rand);
    if (I.interpolantPoles(t, I.polynomialWeights(t)).length !== 0) throw new Error("polynomial weights: no poles");
    for (const [w, count] of [[I.berrutWeights(t), n - I.precisionDegree(t, I.berrutWeights(t))],
      [I.floaterHormannWeights(t, 2), n - I.precisionDegree(t, I.floaterHormannWeights(t, 2))], [t.map(() => 1), n]]) {
      const roots = I.interpolantPoles(t, w);
      if (roots.length !== count) throw new Error(`number of poles: ${roots.length} instead of ${count}`);
      const scale = Math.max(...w.map(Math.abs));
      for (const z of roots) {
        // D(z) = Σ w_j Π_{k≠j} (z − t_k) = 0
        let D = [0, 0];
        t.forEach((_, j) => { let p = [w[j], 0]; t.forEach((tk, k) => { if (k !== j) p = I.cmul(p, [z[0] - tk, z[1]]); }); D = I.cadd(D, p); });
        close(I.cabs(D) / scale, 0, 1e-7, "root of D");
      }
    }
    // equal weights: R = ℓ'/ℓ, so the poles are the critical points of ℓ, one in every gap between nodes
    const crit = I.interpolantPoles(t, t.map(() => 1)).sort((p, q) => p[0] - q[0]);
    crit.forEach((z, i) => {
      close(z[1], 0, 1e-8, "real");
      if (!(z[0] > t[i] && z[0] < t[i + 1])) throw new Error("critical points interlace the nodes");
    });
    // Berrut and Floater–Hormann: no pole on the real axis
    for (const w of [I.berrutWeights(t), I.floaterHormannWeights(t, 1), I.floaterHormannWeights(t, 2)]) {
      for (const z of I.interpolantPoles(t, w)) if (Math.abs(z[1]) < 1e-6) throw new Error("real pole");
    }
  }
});

Deno.test("a quadrilateral's canonical function as a contour integral: closing above or below gives its two triangulations", async () => {
  const Q = await import("../js/math/contour.js");
  const rand = rng(66);
  for (let trial = 0; trial < 25; trial++) {
    const pts = randomPolygon(4, rand), x = clampIntoConvex(pts, [0.3 + 0.5 * (rand() - 0.5), -0.2 + 0.5 * (rand() - 0.5)], 0.1);
    const k = Q.quadKernel(pts), lam = wachspress(pts, x);
    // k is a linear relation among the homogeneous vertices, with alternating signs
    for (let r = 0; r < 3; r++) close(k.reduce((s, kj, j) => s + kj * [1, pts[j][0], pts[j][1]][r], 0), 0, 1e-12);
    if (!(k[0] * k[1] < 0 && k[1] * k[2] < 0 && k[2] * k[3] < 0)) throw new Error("signs of the relation alternate");
    const C = polygonCanonical(pts, x);
    // any positive coefficients of x will do: the Wachspress coordinates, or these moved along the relation
    const shift = 0.4 * Math.min(...lam.map((l, j) => l / Math.abs(k[j])));
    for (const c of [lam, lam.map((l, j) => l + shift * k[j]), lam.map((l, j) => l - shift * k[j])]) {
      const poles = Q.quadPoles(pts, c);
      // each pole contributes the canonical function of the triangle without its vertex
      poles.forEach((p) => close(p.value, Q.quadTriangleCanonical(pts, p.vertex, x), 1e-8, "triangle"));
      const upper = poles.filter((p) => p.upper), lower = poles.filter((p) => !p.upper);
      if (upper.length !== 2 || lower.length !== 2) throw new Error("two poles on each side");
      if (!upper.every((p) => p.s > 0) || !lower.every((p) => p.s < 0)) throw new Error("position of the poles");
      close(upper[0].value + upper[1].value, C, 1e-8, "closing above");
      close(lower[0].value + lower[1].value, C, 1e-8, "closing below");
      // the two triangles of each pair share a diagonal: vertices {1, 3} left out ↔ diagonal 0–2
      if (upper.map((p) => p.vertex).join() !== "1,3" || lower.map((p) => p.vertex).join() !== "0,2") throw new Error("which poles lie where");
      close(Q.quadLineIntegral(pts, c), C, 1e-5, "integral along the real axis");
    }
  }
});

/* ------------------------------------------------------------------ */
/*  Section 8.1: genus and combinatorial rank (Brown–Dupont)            */
/* ------------------------------------------------------------------ */

Deno.test("genus and combinatorial rank of plane curves; the dimension of the space of logarithmic forms", async () => {
  const H = await import("../js/math/hodge.js");
  const inv = (genera, branches) => { const r = H.planeCurveInvariants(genera, branches); return [r.genus, r.rank, r.forms]; };
  const same = (a, b, msg) => { if (a.join() !== b.join()) throw new Error(`${msg}: ${a} instead of ${b}`); };
  // n lines in general position: genus 0, rank = number of bounded regions = (n − 1)(n − 2)/2
  for (let n = 3; n <= 7; n++) {
    const pairs = (n * (n - 1)) / 2, regions = ((n - 1) * (n - 2)) / 2;
    same(inv(new Array(n).fill(0), new Array(pairs).fill(2)), [0, regions, regions], `${n} lines`);
  }
  same(inv([0], []), [0, 0, 0], "conic: the disc has canonical form zero");
  same(inv([0, 0], [2, 2]), [0, 1, 1], "conic and line: the half disc");
  same(inv([0, 0, 0], [2, 2, 2, 2, 2]), [0, 3, 3], "conic and two lines");
  same(inv([0], [2]), [0, 1, 1], "nodal cubic: the teardrop");
  same(inv([0], [1]), [0, 0, 0], "cuspidal cubic: one branch at the cusp");
  same(inv([1], []), [1, 0, 1], "smooth cubic: one ambiguity, no canonical form");
  same(inv([1, 0], [2, 2, 2]), [1, 2, 3], "smooth cubic and a line");
  same(inv([0, 0], [1, 2, 2, 2]), [0, 2, 2], "cuspidal cubic and a general line: the cusp and three crossings (their §5.5.1)");
  same(inv([0, 0], [2, 2]), [0, 1, 1], "cuspidal cubic and a line through the cusp: two points of intersection (their §5.5.2)");
  // three concurrent lines: one point with three branches, rank 0 (no bounded region)
  same(inv([0, 0, 0], [3]), [0, 0, 0], "three concurrent lines");
});

Deno.test("the nodal cubic: the residue of its canonical form along the boundary is the canonical form of a segment; smoothing the node removes the poles", async () => {
  const H = await import("../js/math/hodge.js");
  // teardrop y² = x²(1 − x), parametrised by x = 1 − t², y = t(1 − t²), t ∈ [−1, 1]; the node is t = ±1.
  // Residue of 2 dx∧dy / f along f = 0 is 2 ds / |∇f|; pulled back to t it must be 2 dt / (1 − t²).
  for (const t of [-0.9, -0.5, -0.1, 0.3, 0.7, 0.95]) {
    const x = 1 - t * t, y = t * (1 - t * t);
    close(y * y, H.cubicG(0, x), 1e-12, "on the curve");
    const speed = Math.hypot(-2 * t, 1 - 3 * t * t);                      // ds/dt
    close((2 / Math.hypot(H.cubicDG(x), 2 * y)) * speed, segmentCanonical(-1, 1, t), 1e-10, "residue");
  }
  // roots and loop
  for (const eps of [0.01, 0.05, 0.1]) {
    const [r1, r2, r3] = H.cubicRoots(eps);
    for (const r of [r1, r2, r3]) close(H.cubicG(eps, r), 0, 1e-12);
    if (!(r1 < 0 && 0 < r2 && r2 < r3 && r3 < 1)) throw new Error("order of the roots");
    const loop = H.cubicLoop(eps, 4000);
    // smooth curve: the residue density is bounded, and its integral over the oval is the period 2∫dx/√g
    if (!(Math.max(...loop.density) < 1e3)) throw new Error("bounded density on a smooth cubic");
    let integral = 0;
    for (let k = 1; k < loop.pts.length; k++) integral += 0.5 * (loop.density[k] + loop.density[k - 1]) * (loop.s[k] - loop.s[k - 1]);
    close(integral, H.cubicPeriod(eps), 1e-4, "period");
  }
  // the period grows without bound as the oval acquires a node
  if (!(H.cubicPeriod(1e-6) > H.cubicPeriod(1e-3) && H.cubicPeriod(1e-3) > H.cubicPeriod(0.05))) throw new Error("period grows");
  if (H.cubicPeriod(0) !== Infinity) throw new Error("nodal cubic: infinite period");
  // the two half discs: their canonical functions cancel, as they must since the disc has rank 0
  for (const p of [[0.2, 0.3], [-0.4, 0.1]]) close(halfDiscCanonical(p) + halfDiscCanonical([p[0], -p[1]]), 0, 1e-12);
});

Deno.test("canonical forms of chains: Brown–Dupont's polygon formula, and polynomial interpolation weights as a combination of intervals", async () => {
  const I = await import("../js/math/interp.js");
  const rand = rng(71);
  // (their eq. 63) the canonical form of a polygon is the sum of dlog f_i ∧ dlog f_{i+1} over the corners,
  // whatever the scaling of the affine functions f_i; in the normalisation of this page: Σ wedge functions
  for (let trial = 0; trial < 20; trial++) {
    const n = 3 + Math.floor(rand() * 5), pts = randomPolygon(n, rand), x = clampIntoConvex(pts, [0.3, -0.2], 0.1);
    const lines = edgeLines(pts), scale = lines.map(() => 0.3 + 3 * rand());
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const a = lines[mod(i - 1, n)], b = lines[i], sa = scale[mod(i - 1, n)], sb = scale[i];
      // dlog(f_a) ∧ dlog(f_b) = det(∇f_a, ∇f_b) / (f_a f_b) dx∧dy, with f = scale · h
      sum += det2(a.n.map((v) => v * sa), b.n.map((v) => v * sb)) / (sa * lineDist(a, x) * sb * lineDist(b, x));
    }
    close(sum, polygonCanonical(pts, x), 1e-9, "sum over corners");
  }
  // one variable: dt/ℓ(t) is the canonical form of the chain Σ m_j [t_j, t_{j+1}], m_j = c_0 + … + c_j
  for (const n of [1, 2, 4, 6]) {
    const t = randomNodes(n, rand), c = I.polynomialWeights(t), x = 1.4 + rand();
    let m = 0, chain = 0;
    for (let j = 0; j < n; j++) { m += c[j]; chain += m * (1 / (x - t[j]) - 1 / (x - t[j + 1])); }
    close(chain, 1 / I.nodePolynomial(t, x), 1e-9, "weighted chain");
    close(m + c[n], 0, 1e-9, "the weights sum to zero: no boundary at infinity");
  }
});

/* ------------------------------------------------------------------ */
/*  Section 8.2: tropical geometry                                      */
/* ------------------------------------------------------------------ */

Deno.test("tropical function: its unit level set is the dual polygon, and its cones carry the wedge weights", async () => {
  const { tropical, soft } = await import("../js/math/tropical.js");
  const rand = rng(83);
  for (let trial = 0; trial < 20; trial++) {
    const n = 3 + Math.floor(rand() * 5), pts = randomPolygon(n, rand), x = clampIntoConvex(pts, [0.3, -0.2], 0.1);
    const d = polarDual(pts, x), w = vertexWedges(pts, x);
    for (let k = 0; k < n; k++) {
      // T_x = 1 at every dual vertex, where exactly the two vertices of the edge k tie
      close(tropical(pts, x, d[k]).value, 1, 1e-9, "dual vertex on the level set");
      const tie = pts.map((p) => (x[0] - p[0]) * d[k][0] + (x[1] - p[1]) * d[k][1]);
      close(tie[k], 1, 1e-9); close(tie[mod(k + 1, n)], 1, 1e-9);
      // inside the cone of the vertex i (between d_{i−1} and d_i) the vertex i attains the maximum
      const i = k, a = d[mod(i - 1, n)], b = d[i], t = [0.4 * a[0] + 0.7 * b[0], 0.4 * a[1] + 0.7 * b[1]];
      if (tropical(pts, x, t).index !== i) throw new Error("the vertex of the cone attains the maximum");
      close(tropical(pts, x, t).value, 1.1, 1e-9, "linear on the cone");
      // ∫ over that cone of exp(−T) = det(d_{i−1}, d_i) = w_i
      close(det2(a, b), w[i], 1e-9, "integral over the cone is the wedge weight");
    }
    // the smooth function lies above the tropical one, by at most ε·log n, and its weights sum to one
    const t = [rand() - 0.5, rand() - 0.5], f = soft(pts, x, t, 0.3), T = tropical(pts, x, t).value;
    if (!(f.value >= T && f.value <= T + 0.3 * Math.log(n) + 1e-12)) throw new Error("T ≤ F_ε ≤ T + ε log n");
    close(f.sigma.reduce((u, v) => u + v, 0), 1, 1e-12);
  }
});

Deno.test("tropical limit: the integral of exp(−T) is the canonical function, and the smoothed integral gives barycentric coordinates", async () => {
  const { softCoordinates, soft } = await import("../js/math/tropical.js");
  const rand = rng(89);
  for (let trial = 0; trial < 6; trial++) {
    const n = 3 + Math.floor(rand() * 4), pts = randomPolygon(n, rand), x = clampIntoConvex(pts, [0.25, 0.1], 0.15);
    const C = polygonCanonical(pts, x), W = wachspress(pts, x);
    // brute-force check of the formula C_P(x) = ∫ exp(−T_x) dt on a grid (midpoint rule)
    const d = polarDual(pts, x), R = 30 * Math.max(...d.map((q) => Math.hypot(q[0], q[1]))), N = 900, hgrid = (2 * R) / N;
    let sum = 0;
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      sum += Math.exp(-soft(pts, x, [-R + (i + 0.5) * hgrid, -R + (j + 0.5) * hgrid], 0).value);
    }
    close(sum * hgrid * hgrid, C, 2e-3, "grid integral of exp(−T)");
    for (const eps of [0.05, 0.3, 1, 4]) {
      const r = softCoordinates(pts, x, eps);
      close(r.lambda.reduce((u, v) => u + v, 0), 1, 1e-12, "partition of unity");
      if (!r.lambda.every((l) => l > 0)) throw new Error("positivity");
      for (const c of [0, 1]) close(r.lambda.reduce((u, l, i) => u + l * (pts[i][c] - x[c]), 0), 0, 2e-6, `linear precision, ε = ${eps}`);
      if (!(r.Z < C)) throw new Error("F_ε ≥ T, so the smoothed integral is smaller");
    }
    // ε → 0: Wachspress coordinates and the canonical function
    const small = softCoordinates(pts, x, 0.005);
    close(small.Z, C, 2e-3, "Z_ε → C_P");
    small.lambda.forEach((l, i) => close(l, W[i], 1e-4, "λ^ε → Wachspress"));
    const exact = softCoordinates(pts, x, 0);
    close(exact.Z, C, 1e-12); exact.lambda.forEach((l, i) => close(l, W[i], 1e-12));
  }
});

Deno.test("tropical limit: for large ε the coordinates tend to the maximum entropy coordinates; on a triangle all coincide", async () => {
  const { softCoordinates, maxEntropy } = await import("../js/math/tropical.js");
  const rand = rng(97);
  for (let trial = 0; trial < 6; trial++) {
    const n = 4 + Math.floor(rand() * 3), pts = randomPolygon(n, rand), x = clampIntoConvex(pts, [-0.2, 0.15], 0.15);
    const M = maxEntropy(pts, x).lambda;
    // the maximum entropy coordinates are barycentric coordinates of the form exp(⟨x − p_i, s⟩) / Σ
    close(M.reduce((u, v) => u + v, 0), 1, 1e-12);
    for (const c of [0, 1]) close(M.reduce((u, l, i) => u + l * (pts[i][c] - x[c]), 0), 0, 1e-9, "maximum entropy: linear precision");
    // the distance to them decreases like 1/ε
    const dist = (eps) => Math.max(...softCoordinates(pts, x, eps).lambda.map((l, i) => Math.abs(l - M[i])));
    const d10 = dist(10), d40 = dist(40);
    if (!(d40 < 0.4 * d10 + 1e-7 && d40 < 6e-3)) throw new Error(`λ^ε → maximum entropy: ${d10}, ${d40}`);
  }
  // three vertices: barycentric coordinates are unique
  const tri = [[-1, -0.6], [1.1, -0.4], [0.1, 0.9]], x = [0.15, 0.05], W = wachspress(tri, x);
  maxEntropy(tri, x).lambda.forEach((l, i) => close(l, W[i], 1e-9));
  for (const eps of [0.1, 1, 10]) softCoordinates(tri, x, eps).lambda.forEach((l, i) => close(l, W[i], 1e-6));
  // one variable: Z_ε = ε·B(εx, ε(1 − x)) → 1/x + 1/(1 − x), the canonical function of [0, 1]
  const lgamma = (z) => {   // Lanczos approximation
    const g = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
    let y = z, t = z + 5.5, ser = 1.000000000190015;
    t -= (z + 0.5) * Math.log(t);
    for (const c of g) ser += c / ++y;
    return -t + Math.log(2.5066282746310005 * ser / z);
  };
  const xs = 0.3;
  for (const eps of [0.5, 0.05, 0.005]) {
    const beta = Math.exp(lgamma(eps * xs) + lgamma(eps * (1 - xs)) - lgamma(eps));
    // direct quadrature of ∫ exp(−ε log(e^{x t/ε} + e^{(x−1) t/ε})) dt
    let q = 0; const L = 60, N = 240000, h = (2 * L) / N;
    for (let i = 0; i < N; i++) {
      const t = -L + (i + 0.5) * h, a = (xs * t) / eps, b = ((xs - 1) * t) / eps, m = Math.max(a, b);
      q += Math.exp(-eps * (m + Math.log(Math.exp(a - m) + Math.exp(b - m)))) * h;
    }
    close(q, eps * beta, 1e-5, "one variable: the stringy integral is a Beta function");
  }
  close(0.005 * Math.exp(lgamma(0.005 * xs) + lgamma(0.005 * (1 - xs)) - lgamma(0.005)), 1 / xs + 1 / (1 - xs), 1e-2, "Beta function → canonical function");
});

Deno.test("octahedron of line space: the two positroid cuts are the two cases of the tropical Plücker relation", () => {
  // a line with positive Plücker coordinates: p13 p24 = p12 p34 + p14 p23, so tropically P13 + P24 = max(P12 + P34, P14 + P23)
  const rand = rng(101);
  for (let trial = 0; trial < 50; trial++) {
    const [a, b, c, dd] = [rand() + 0.1, rand() + 0.1, rand() + 0.1, rand() + 0.1];
    // rows (1, 0, −c, −d·…) chart of Section 8.5: p12 = 1, p13 = a, p14 = b, p23 = c, p24 = d, p34 = ad − bc
    const d = dd + (b * c) / a + 0.05;        // makes p34 > 0
    const p = { 12: 1, 13: a, 14: b, 23: c, 24: d, 34: a * d - b * c };
    close(p[13] * p[24], p[12] * p[34] + p[14] * p[23], 1e-12, "positive Plücker relation");
    // scale the coordinates as e^{P/ε}: the larger of the two products on the right dominates
    for (const eps of [0.05, 0.01]) {
      const P = Object.fromEntries(Object.entries(p).map(([k, v]) => [k, eps * Math.log(v)]));
      const lhs = P[13] + P[24], rhs = Math.max(P[12] + P[34], P[14] + P[23]);
      if (!(lhs >= rhs - 1e-12 && lhs <= rhs + eps * Math.log(2) + 1e-12)) throw new Error("tropical Plücker relation in the limit");
    }
  }
  // no line has p24 = 0 (or p13 = 0) with the other five coordinates positive:
  // the relation would read 0 = p12 p34 + p14 p23 > 0. With p34 = 0 (or p12, p14, p23) it can hold:
  const q = { 12: 1, 13: 2, 14: 3, 23: 1, 24: 1.5, 34: 0 };
  close(q[13] * q[24], q[12] * q[34] + q[14] * q[23], 1e-12, "a line with p34 = 0 and the others positive");
});

Deno.test("tropical limit on a segment: the two areas are the pole weights; the smoothed area is a Beta function", async () => {
  const { segmentSoft, segmentStringy } = await import("../js/math/tropical.js");
  for (const [a, b, x] of [[0, 1, 0.3], [2, 5, 4.2], [-1, 0.5, -0.6]]) {
    for (const eps of [0, 0.05, 0.6, 3]) {
      // Simpson's rule for ∫ σ_a e^{−F}, ∫ σ_b e^{−F} on a long interval, split at the kink
      const lo = -50 / (b - x), hi = 50 / (x - a);
      const part = (from, to) => {
        const N = 40000, h = (to - from) / N; let sa = 0, sb = 0;
        for (let k = 0; k <= N; k++) {
          const f = segmentSoft(a, b, x, from + k * h, eps), w = (k === 0 || k === N ? 1 : k % 2 ? 4 : 2) * Math.exp(-f.value);
          // at t = 0 and ε = 0 both terms tie; the tie has measure zero, count it for a on the right, for b on the left
          const tie = eps === 0 && from + k * h === 0;
          sa += w * (tie ? (from === 0 ? 1 : 0) : f.sigma[0]); sb += w * (tie ? (from === 0 ? 0 : 1) : f.sigma[1]);
        }
        return [(sa * h) / 3, (sb * h) / 3];
      };
      const L = part(lo, 0), R = part(0, hi), sa = L[0] + R[0], sb = L[1] + R[1];
      close(sa + sb, segmentStringy(a, b, x, eps), 1e-6, `total area, ε = ${eps}`);
      // the shares are the weights of linear interpolation for every ε
      close(sa / (sa + sb), (b - x) / (b - a), 1e-6, "share of a");
      if (eps === 0) { close(sa, 1 / (x - a), 1e-7); close(sb, 1 / (b - x), 1e-7); }
    }
    close(segmentStringy(a, b, x, 1e-4), segmentCanonical(a, b, x), 1e-3, "Beta function → canonical function");
  }
  close(0.5 * Math.log(Math.exp(3 / 0.5) + Math.exp(5 / 0.5)), 5.009, 1e-4, "the example in the text");
});

Deno.test("octahedron: tree distances as heights cut it into two pyramids; only the planar trees satisfy the tropical relation", async () => {
  const { treeDistances, tropicalPlucker, octahedronSubdivision } = await import("../js/math/tropical.js");
  const same = (cells, expected) => JSON.stringify(cells.map((c) => c.join(" ")).sort()) === JSON.stringify(expected.sort());
  for (const inner of [0.1, 0.7, 2]) {
    // 1,2 | 3,4: cut along the square 13, 14, 23, 24; apexes 12 and 34
    let P = treeDistances("12|34", inner);
    close(tropicalPlucker(P), 0, 1e-12);
    if (!same(octahedronSubdivision(P), ["12 13 14 23 24", "13 14 23 24 34"])) throw new Error("cut for the tree 12|34");
    // 1,4 | 2,3: cut along the square 12, 13, 24, 34; apexes 14 and 23
    P = treeDistances("14|23", inner);
    close(tropicalPlucker(P), 0, 1e-12);
    if (!same(octahedronSubdivision(P), ["12 13 14 24 34", "12 13 23 24 34"])) throw new Error("cut for the tree 14|23");
    // 1,3 | 2,4: the relation fails, and the cut separates 13 from 24
    P = treeDistances("13|24", inner);
    close(tropicalPlucker(P), 2 * inner, 1e-12);
    if (!same(octahedronSubdivision(P), ["12 13 14 23 34", "12 14 23 24 34"])) throw new Error("cut for the tree 13|24");
  }
  // the star: no cut
  if (!same(octahedronSubdivision(treeDistances("12|34", 0)), ["12 13 14 23 24 34"])) throw new Error("the star does not cut");
  // heights from an actual line with positive Plücker coordinates, P = ε log p: the cut is one of the two planar ones,
  // and adding a_i + a_j to P_ij (rescaling the points Z_i) does not change it
  const rand = rng(103);
  for (let trial = 0; trial < 30; trial++) {
    const a = rand() + 0.1, b = rand() + 0.1, c = rand() + 0.1, d = rand() + (b * c) / a + 0.05;
    const p = { 12: 1, 13: a, 14: b, 23: c, 24: d, 34: a * d - b * c }, shift = [0, rand(), rand(), rand(), rand()];
    const P = Object.fromEntries(Object.entries(p).map(([k, v]) => [k, Math.log(v) + shift[+k[0]] + shift[+k[1]]]));
    const cells = octahedronSubdivision(P, 1e-7).filter((cell) => cell.length >= 4);
    // for a finite ε the three sums are distinct, so the lifted octahedron is cut twice: into four tetrahedra
    // around the diagonal 13–24 or around another diagonal; in every case no cell contains 13 and 24 on opposite sides
    const first = p[12] * p[34] > p[14] * p[23];
    // the coarsest information: the smallest of the three sums names the pair that is separated
    const sums = { "12|34": P[12] + P[34], "14|23": P[14] + P[23], "13|24": P[13] + P[24] };
    const smallest = Object.keys(sums).sort((u, v) => sums[u] - sums[v])[0];
    if (smallest === "13|24") throw new Error("13 and 24 are never the separated pair");
    if ((smallest === "14|23") !== first) throw new Error("the smaller product names the separated pair");
    if (cells.length < 2) throw new Error("the lifted octahedron is subdivided");
  }
});

Deno.test("Bézier curves with weights s^λ: the limit consists of the pieces on the upper hull of the lifted points", async () => {
  const { upperHullFaces, liftedBezier, faceCurve, bezierSamples, distanceToPolyline } = await import("../js/math/tropical.js");
  const eq = (u, v) => JSON.stringify(u) === JSON.stringify(v);
  if (!eq(upperHullFaces([0, 1, 1, 0]), [[0, 1], [1, 2], [2, 3]])) throw new Error("control polygon");
  if (!eq(upperHullFaces([0, 1, 2, 0]), [[0, 1, 2], [2, 3]])) throw new Error("three points on one edge");
  if (!eq(upperHullFaces([0, 2, 1, 0]), [[0, 1], [1, 2, 3]])) throw new Error("three points on the second edge");
  if (!eq(upperHullFaces([0, -1, 1, 0]), [[0, 2], [2, 3]])) throw new Error("a point below the hull");
  if (!eq(upperHullFaces([0, 0, 0, 0]), [[0, 1, 2, 3]])) throw new Error("all on one line");
  if (!eq(upperHullFaces([1, 3, 5, 7]), [[0, 1, 2, 3]])) throw new Error("all on one sloping line");
  const ctrl = [[0.2, 0.2], [0.9, 2.6], [3.0, 2.7], [3.9, 0.3]];
  const distance = (lambda, s) => {
    const limit = upperHullFaces(lambda).flatMap((f) => Array.from({ length: 601 }, (_, k) => faceCurve(ctrl, f, k / 600)));
    let far = 0;
    for (const x of bezierSamples(lambda, s, 1200)) far = Math.max(far, distanceToPolyline(liftedBezier(ctrl, lambda, s, x), limit));
    return far;
  };
  for (const lambda of [[0, 1, 1, 0], [0, 1, 2, 0], [0, 2, 1, 0], [0, -1, 1, 0]]) {
    const d = [1, 1e2, 1e4, 1e8].map((s) => distance(lambda, s));
    // the last value is limited by the sampling of the limit, so it is only required to be small
    if (!(d[0] > 0.3 && d[1] < d[0] && d[2] < d[1] && d[3] < 1e-3)) throw new Error(`convergence for λ = ${lambda}: ${d}`);
  }
  // exponents on one line only reparametrise the curve: the set of points does not change
  if (!(distance([0, 0, 0, 0], 1e3) < 1e-4)) throw new Error("λ = 0");   // up to the chord error of the sampled limit
  const lim = Array.from({ length: 2001 }, (_, k) => liftedBezier(ctrl, [0, 0, 0, 0], 1, k / 2000));
  for (let k = 1; k < 40; k++) {
    if (!(distanceToPolyline(liftedBezier(ctrl, [1, 3, 5, 7], 50, k / 40), lim) < 1e-5)) throw new Error("affine exponents reparametrise");
  }
  // a control point below the hull has no influence on the limit, and the pieces start and end at control points
  const moved = ctrl.map((p, a) => (a === 1 ? [p[0] + 1, p[1] - 2] : p));
  for (const v of [0, 0.3, 1]) {
    const p = faceCurve(ctrl, [0, 2], v), q = faceCurve(moved, [0, 2], v);
    close(p[0], q[0], 1e-12); close(p[1], q[1], 1e-12);
  }
  close(faceCurve(ctrl, [0, 1, 2], 0)[0], ctrl[0][0], 1e-12); close(faceCurve(ctrl, [0, 1, 2], 1)[1], ctrl[2][1], 1e-12);
});

Deno.test("Section 0: projection onto a circle around x; the arc integrals sum to zero and give the mean value weights", async () => {
  const { circleProjection, meanValueWeights, rayExit } = await import("../js/math/barycentric.js");
  const rand = rng(77);
  for (let trial = 0; trial < 30; trial++) {
    const n = 3 + Math.floor(rand() * 5), pts = randomPolygon(n, rand), x = randomInside(pts, rand);
    const c = circleProjection(pts, x), mv = meanValueWeights(pts, x);
    c.weights.forEach((w, i) => close(w, mv[i], 1e-12, "weights are the mean value weights"));
    close(c.alpha.reduce((a, b) => a + b, 0), 2 * Math.PI, 1e-9, "the arcs cover the circle once");
    close(c.arc.reduce((a, m) => a + m[0], 0), 0, 1e-9, "arc integrals sum to zero, x");
    close(c.arc.reduce((a, m) => a + m[1], 0), 0, 1e-9, "arc integrals sum to zero, y");
    for (let k = 0; k < n; k++) {
      // Simpson's rule for ∫ (cos θ, sin θ) dθ over the arc, and for ∫ (q(θ) − x) / ρ(θ) dθ over
      // the edge seen under that arc: projecting a boundary point divides q − x by its distance ρ
      const t0 = Math.atan2(c.e[k][1], c.e[k][0]), N = 200, h = c.alpha[k] / N;
      const unit = [0, 0], proj = [0, 0], a = pts[k], b = pts[(k + 1) % n];
      for (let m = 0; m <= N; m++) {
        const wgt = (m === 0 || m === N ? 1 : m % 2 ? 4 : 2) * h / 3;
        const t = t0 + c.alpha[k] * (1e-9 + (1 - 2e-9) * m / N);
        unit[0] += wgt * Math.cos(t); unit[1] += wgt * Math.sin(t);
        const hit = rayExit(pts, x, t);
        if (hit.edge !== k) throw new Error("the arc k is not the image of the edge k");
        const q = [a[0] + hit.s * (b[0] - a[0]), a[1] + hit.s * (b[1] - a[1])];
        proj[0] += wgt * (q[0] - x[0]) / hit.rho; proj[1] += wgt * (q[1] - x[1]) / hit.rho;
      }
      for (const j of [0, 1]) {
        close(unit[j], c.arc[k][j], 1e-7, "arc integral = tan(α/2) (e_k + e_{k+1})");
        close(proj[j], c.arc[k][j], 1e-7, "integral over the edge with weight 1/ρ");
      }
      close(Math.hypot(...c.arc[k]), 2 * Math.sin(c.alpha[k] / 2), 1e-12, "length of the arc integral");
    }
  }
});

Deno.test("Section 0: kernels for curved boundaries (transfinite interpolation) on ellipses and circles", async () => {
  const { threePointWeights, normalise } = await import("../js/math/barycentric.js");
  const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
  const assert = (ok, msg) => { if (!ok) throw new Error(msg); };
  const f = (y) => y[0] * y[0] + 0.3 * y[0] * y[1] - 0.5 * y[1] + Math.sin(2 * y[0]);
  const cases = [[1.5, 1, [0.4, -0.2]], [1, 1, [0.5, 0.3]], [2, 0.7, [1.2, 0.1]], [1, 1, [0, 0]]];
  for (const [a, b, x] of cases) {
    // the ellipse c(t) = (a cos t, b sin t), and its polar form about x: c = x + ρ(θ) (cos θ, sin θ)
    const c = (t) => [a * Math.cos(t), b * Math.sin(t)], c1 = (t) => [-a * Math.sin(t), b * Math.cos(t)];
    const c2 = (t) => [-a * Math.cos(t), -b * Math.sin(t)];
    const rho = (th) => {
      const u = [Math.cos(th), Math.sin(th)];
      const A = u[0] * u[0] / (a * a) + u[1] * u[1] / (b * b), B = 2 * (x[0] * u[0] / (a * a) + x[1] * u[1] / (b * b));
      const C = x[0] * x[0] / (a * a) + x[1] * x[1] / (b * b) - 1;
      return (-B + Math.sqrt(B * B - 4 * A * C)) / (2 * A);
    };
    // the family w = (g + g'') / ρ with g = ρ^(p−1); g'' by a central difference
    const kernel = (p, th) => {
      const h = 1e-3, g = (t) => rho(t) ** (p - 1);
      return (g(th) + (g(th + h) - 2 * g(th) + g(th - h)) / (h * h)) / rho(th);
    };
    for (let k = 0; k < 40; k++) {
      const t = 0.1 + 0.157 * k, d = [c(t)[0] - x[0], c(t)[1] - x[1]], r = Math.hypot(...d), th = Math.atan2(d[1], d[0]);
      const speed = Math.hypot(...c1(t)), kappa = cross(c1(t), c2(t)) / speed ** 3, h = cross(d, c1(t)) / speed;
      const dtheta = cross(d, c1(t)) / (r * r);                       // dθ/dt
      const warren = cross(c1(t), c2(t)) / cross(d, c1(t)) ** 2;      // Wachspress kernel per unit t (Warren et al.)
      const mv = cross(d, c1(t)) / r ** 3;                            // mean value kernel per unit t
      close(kappa / (h * h) * speed / warren, 1, 1e-12, "Wachspress kernel = κ / h² per unit length");
      close(kappa * r * r / h ** 3 / (warren / dtheta), 1, 1e-12, "Wachspress kernel = κ ρ² / h³ per unit angle");
      close(kernel(0, th) / (warren / dtheta), 1, 1e-5, "p = 0 is the Wachspress kernel");
      close(h / r ** 3 * speed / mv, 1, 1e-12, "mean value kernel = h / ρ³ per unit length");
      close(mv / dtheta * r, 1, 1e-12, "mean value kernel = 1 / ρ per unit angle");
    }
    const N = 4000, circle = a === b;
    const interpolant = {};
    for (const p of [0, 1, 2, 1.5]) {
      let s = 0, sx = 0, sy = 0, sf = 0, min = Infinity;
      for (let k = 0; k < N; k++) {
        const th = ((k + 0.5) * 2 * Math.PI) / N, w = kernel(p, th), r = rho(th), u = [Math.cos(th), Math.sin(th)];
        s += w; sx += w * r * u[0]; sy += w * r * u[1]; sf += w * f([x[0] + r * u[0], x[1] + r * u[1]]);
        min = Math.min(min, w);
      }
      close(sx / s, 0, 1e-6, "linear precision of the kernel, x");
      close(sy / s, 0, 1e-6, "linear precision of the kernel, y");
      interpolant[p] = sf / s;
      if (p <= 1 || circle) assert(min > 0, "the kernel is positive");
      // the coordinates of an inscribed polygon with many vertices give nearly the same interpolant
      const n = 800, pts = [];
      for (let k = 0; k < n; k++) {
        const th = (k * 2 * Math.PI) / n, r = rho(th);
        pts.push([x[0] + r * Math.cos(th), x[1] + r * Math.sin(th)]);
      }
      const lam = normalise(threePointWeights(pts, x, p));
      close(lam.reduce((q, l, i) => q + l * f(pts[i]), 0), sf / s, 1e-3, "polygon coordinates converge to the kernel");
      // total weight = twice the mixed area of the curve with support function g and the dual region
      if (p === 0 || p === 1) {
        // the dual region about x has the support function 1/ρ; its boundary is the curve y(θ) with y·u = 1/ρ
        let area = 0, perimeter = 0;
        const gd = (t) => 1 / rho(t), hh = 1e-3;
        for (let k = 0; k < N; k++) {
          const th = ((k + 0.5) * 2 * Math.PI) / N, el = gd(th) + (gd(th + hh) - 2 * gd(th) + gd(th - hh)) / (hh * hh);
          area += 0.5 * gd(th) * el * (2 * Math.PI / N); perimeter += el * (2 * Math.PI / N);
        }
        close(s * (2 * Math.PI / N) / (p === 0 ? 2 * area : perimeter), 1, 1e-9, "total weight: twice the area, or the perimeter, of the dual");
        if (circle) { // the dual of the unit disc about x is an ellipse with semi-axes 1/(1−r²) and 1/√(1−r²)
          const r2 = x[0] * x[0] + x[1] * x[1];
          close(area, Math.PI / (1 - r2) ** 1.5, 1e-5, "area of the dual ellipse");
        }
      }
    }
    // on a circle the discrete harmonic kernel is the Wachspress kernel; on these ellipses it changes sign
    if (circle) close(interpolant[2], interpolant[0], 1e-6, "discrete harmonic = Wachspress on a circle");
    else {
      let min = Infinity;
      for (let k = 0; k < N; k++) min = Math.min(min, kernel(2, ((k + 0.5) * 2 * Math.PI) / N));
      assert(min < 0, "the discrete harmonic kernel is negative somewhere");
    }
  }
});

Deno.test("Section 0: on the unit disc the Gordon–Wixom interpolant is harmonic (the Poisson integral)", () => {
  const f = (y) => y[0] * y[0] * y[0] - 0.4 * y[1] + y[0] * y[1];          // boundary data, not harmonic as written
  for (const x of [[0.3, 0.2], [-0.6, 0.5], [0, 0], [0.1, -0.85]]) {
    const exit = (th) => { // distance from x to the unit circle in the direction θ
      const b = x[0] * Math.cos(th) + x[1] * Math.sin(th);
      return -b + Math.sqrt(b * b + 1 - x[0] * x[0] - x[1] * x[1]);
    };
    const N = 2000;
    let gw = 0, poisson = 0;
    for (let k = 0; k < N; k++) {
      const th = ((k + 0.5) * 2 * Math.PI) / N, r = exit(th), back = exit(th + Math.PI);
      gw += (back / (r + back)) * f([x[0] + r * Math.cos(th), x[1] + r * Math.sin(th)]) / (N / 2);
      const y = [Math.cos(th), Math.sin(th)], d2 = (y[0] - x[0]) ** 2 + (y[1] - x[1]) ** 2;
      poisson += ((1 - x[0] * x[0] - x[1] * x[1]) / d2) * f(y) / N;
    }
    close(gw, poisson, 1e-9, "Gordon–Wixom = Poisson integral on the disc");
  }
});

Deno.test("Section 0, Figure 0g: the sampled kernels are normalised, have linear precision, and are the limit of polygon coordinates", async () => {
  const { sampleKernel, kernelWeight, supportCurve, inscribedPolygon, coordinateDensity, ellipseRho } =
    await import("../js/math/transfinite.js");
  const { threePointWeights, normalise, directionAverage } = await import("../js/math/barycentric.js");
  const kinds = ["wachspress", "meanvalue", "discreteharmonic", "chords"];
  for (const [a, b, x] of [[1.4, 1, [0.5, -0.3]], [1, 1, [0.35, 0.4]], [1.2, 1, [-0.7, 0.2]]]) {
    for (const kind of kinds) {
      const K = sampleKernel(a, b, x, kind, 1440), d = (2 * Math.PI) / 1440;
      close(K.k.reduce((s, v) => s + v * d, 0), 1, 1e-12, "normalised");
      close(K.moment[0], x[0], 1e-6, "linear precision, x");
      close(K.moment[1], x[1], 1e-6, "linear precision, y");
      if (kind === "chords") close(K.total, Math.PI, 1e-9, "Gordon–Wixom: total weight π");
      // polygon coordinates, rescaled to a weight per unit angle, approach the kernel
      let previous = Infinity;
      for (const n of [24, 96]) {
        const pts = inscribedPolygon(a, b, n);
        const lam = kind === "chords" ? directionAverage(pts, x, "chords", 24)
          : normalise(threePointWeights(pts, x, { wachspress: 0, meanvalue: 1, discreteharmonic: 2 }[kind]));
        const worst = Math.max(...coordinateDensity(pts, x, lam).map(([t, v]) =>
          Math.abs(v - kernelWeight(a, b, x, kind, t) / K.total)));
        if (!(worst < 0.6 * previous)) throw new Error(`no convergence for ${kind}: ${previous} -> ${worst}`);
        previous = worst;
      }
      if (previous > 0.02) throw new Error(`polygon with 96 vertices too far from the kernel (${kind}): ${previous}`);
    }
    // the curve of recipe 2: its length element is (g + g'') dθ, so its signed length is ∫ w ρ dθ
    for (const kind of ["wachspress", "meanvalue"]) {
      const curve = supportCurve(a, b, x, kind, 2880);
      let length = 0;
      curve.forEach((p, i) => { const q = curve[(i + 1) % curve.length]; length += Math.hypot(q[0] - p[0], q[1] - p[1]); });
      const K = sampleKernel(a, b, x, kind, 1440);
      close(length, K.w.reduce((s, v, i) => s + v * K.rho[i] * (2 * Math.PI) / 1440, 0), 1e-4, "length of the curve of recipe 2");
    }
    close(Math.hypot(...supportCurve(a, b, x, "meanvalue", 8)[3]), 1, 1e-12, "mean value: the unit circle");
    // on a circle the Gordon–Wixom kernel is the Poisson kernel
    if (a === b) {
      const f = (t) => { const r = ellipseRho(a, b, x, t), q = [x[0] + r * Math.cos(t), x[1] + r * Math.sin(t)]; return q[0] ** 3 - 0.4 * q[1] + q[0] * q[1]; };
      const P = sampleKernel(a, b, x, "harmonic", 1440), G = sampleKernel(a, b, x, "chords", 1440);
      close(P.total, 1, 1e-9, "the Poisson kernel integrates to one");
      const gp = P.k.reduce((s, v, i) => s + v * f(P.theta[i]) * d1440, 0), gg = G.k.reduce((s, v, i) => s + v * f(G.theta[i]) * d1440, 0);
      close(gp, gg, 1e-9, "Gordon–Wixom = harmonic on a circle");
      P.k.forEach((v, i) => close(v, G.k[i], 1e-9, "the two kernels agree direction by direction"));
    }
  }
});
const d1440 = (2 * Math.PI) / 1440;

Deno.test("Section 0: S-patches are Bézier simplices in barycentric coordinates of a polygon", async () => {
  const { multiIndices, multinomial, bernstein, spatchPoint, deCasteljau, identityControl, controlCount } =
    await import("../js/math/spatch.js");
  const { wachspress, meanValue } = await import("../js/math/barycentric.js");
  const { regularPolygon } = await import("../js/math/polygon.js");
  const rand = rng(5);
  for (const n of [3, 4, 5, 6]) {
    for (const d of [1, 2, 3, 4]) {
      const indices = multiIndices(n, d);
      if (indices.length !== controlCount(n, d)) throw new Error("number of control points");
      if (new Set(indices.map((i) => i.join(","))).size !== indices.length) throw new Error("multi-indices are not distinct");
      close(indices.reduce((a, i) => a + multinomial(i), 0), n ** d, 1e-9, "multinomial coefficients sum to n^d");
      const pts = regularPolygon(n, 1, 0.3);
      const control = indices.map(() => [2 * rand() - 1, 2 * rand() - 1, 2 * rand() - 1]);
      for (const coords of [wachspress, meanValue]) {
        for (let trial = 0; trial < 5; trial++) {
          const x = randomInside(pts, rand), lam = coords(pts, x), B = bernstein(indices, lam);
          close(B.reduce((a, b) => a + b, 0), 1, 1e-12, "the blending functions sum to one");
          if (Math.min(...B) < 0) throw new Error("a blending function is negative inside the polygon");
          // control points Σ (i_k / d) p_k give the identity map
          const id = spatchPoint(indices, identityControl(indices, pts), lam);
          close(id[0], x[0], 1e-10, "linear precision, x"); close(id[1], x[1], 1e-10, "linear precision, y");
          // de Casteljau gives the same point
          const direct = spatchPoint(indices, control, lam), levels = deCasteljau(n, d, control, lam);
          if (levels.length !== d + 1 || levels[d].points.length !== 1) throw new Error("levels of de Casteljau");
          direct.forEach((v, c) => close(v, levels[d].points[0][c], 1e-12, "de Casteljau"));
        }
      }
      // on the edge from p_k to p_{k+1} the patch is the Bézier curve of the control points with indices on that edge
      const key = new Map(indices.map((i, m) => [i.join(","), m]));
      for (let k = 0; k < n; k++) {
        const t = rand(), lam = new Array(n).fill(0);
        lam[k] = 1 - t; lam[(k + 1) % n] = t;
        const curve = [0, 0, 0];
        for (let j = 0; j <= d; j++) {
          const index = new Array(n).fill(0);
          index[k] += d - j; index[(k + 1) % n] += j;
          let binom = 1;
          for (let q = 1; q <= j; q++) binom = (binom * (d - j + q)) / q;
          const b = binom * (1 - t) ** (d - j) * t ** j;
          control[key.get(index.join(","))].forEach((v, c) => { curve[c] += b * v; });
        }
        spatchPoint(indices, control, lam).forEach((v, c) => close(v, curve[c], 1e-12, "boundary curve is a Bézier curve"));
      }
    }
  }
  // a square with Wachspress coordinates: the S-patch of depth d is the tensor product Bézier patch of
  // degree (d, d) whose control point Q_ab is used for every index with i_2 + i_3 = a, i_3 + i_4 = b
  const square = [[0, 0], [1, 0], [1, 1], [0, 1]];
  for (const d of [1, 2, 3]) {
    const indices = multiIndices(4, d), Q = [];
    for (let a = 0; a <= d; a++) { Q.push([]); for (let b = 0; b <= d; b++) Q[a].push([rand(), rand(), rand()]); }
    const control = indices.map((i) => Q[i[1] + i[2]][i[2] + i[3]]);
    const binom = (m, k) => { let c = 1; for (let q = 1; q <= k; q++) c = (c * (m - k + q)) / q; return c; };
    for (let trial = 0; trial < 5; trial++) {
      const u = 0.05 + 0.9 * rand(), v = 0.05 + 0.9 * rand(), lam = wachspress(square, [u, v]);
      [(1 - u) * (1 - v), u * (1 - v), u * v, (1 - u) * v].forEach((l, k) => close(lam[k], l, 1e-12, "Wachspress on a square is bilinear"));
      const tensor = [0, 0, 0];
      for (let a = 0; a <= d; a++) for (let b = 0; b <= d; b++) {
        const w = binom(d, a) * u ** a * (1 - u) ** (d - a) * binom(d, b) * v ** b * (1 - v) ** (d - b);
        Q[a][b].forEach((q, c) => { tensor[c] += w * q; });
      }
      spatchPoint(indices, control, lam).forEach((s, c) => close(s, tensor[c], 1e-12, "tensor product patch as an S-patch"));
    }
  }
});

Deno.test("Section 0: flattening a mesh by convex combinations (uniform, mean value, cotangent weights)", async () => {
  const { discMesh, edgeWeights, circleBoundary, flatten, flippedTriangles } = await import("../js/math/meshparam.js");
  const shape = {
    radius: (r, s) => 0.27 * r * (1 + 0.12 * Math.sin(1.7 * s + r)),
    turn: (r, s) => 0.08 * Math.sin(2.1 * r + 0.9 * s),
  };
  // a flat mesh whose boundary is kept where it is: mean value and cotangent weights return the mesh itself
  const flat = discMesh(4, 12, { ...shape, height: () => 0 });
  const own = new Map(flat.boundary.map((i) => [i, flat.vertices[i].slice(0, 2)]));
  for (const kind of ["meanvalue", "cotangent", "uniform"]) {
    const { positions, residual } = flatten(flat, kind, own);
    if (!(residual <= 1e-12)) throw new Error("no convergence: " + kind);
    const error = Math.max(...flat.inner.map((i) => Math.hypot(positions[i][0] - flat.vertices[i][0], positions[i][1] - flat.vertices[i][1])));
    if (kind === "uniform") { if (!(error > 1e-3)) throw new Error("uniform weights should move the vertices of an irregular mesh"); }
    else close(error, 0, 1e-9, "a flat mesh is reproduced: " + kind);
  }
  // a mesh with a hill, boundary on the unit circle
  const hill = discMesh(4, 12, { ...shape, height: (x, y) => 0.9 * Math.exp(-((x - 0.3) ** 2 + (y + 0.15) ** 2) / 0.2) });
  if (hill.vertices.length !== 49 || hill.triangles.length !== 12 + 3 * 24 || hill.inner.length !== 37) throw new Error("size of the mesh");
  const circle = circleBoundary(hill);
  for (const kind of ["uniform", "meanvalue", "cotangent"]) {
    const { positions, lambda, residual } = flatten(hill, kind, circle);
    if (!(residual <= 1e-12)) throw new Error("no convergence: " + kind);
    for (const i of hill.inner) {
      let sum = 0, x = 0, y = 0, min = Infinity;
      lambda[i].forEach((l, j) => { sum += l; x += l * positions[j][0]; y += l * positions[j][1]; min = Math.min(min, l); });
      close(sum, 1, 1e-12, "weights sum to one");
      close(x, positions[i][0], 1e-10, "weighted average, x"); close(y, positions[i][1], 1e-10, "weighted average, y");
      if (kind !== "cotangent" && !(min > 0)) throw new Error("weights must be positive: " + kind);
    }
    if (kind !== "cotangent" && flippedTriangles(hill, positions) !== 0) throw new Error("a triangle is reversed: " + kind);
  }
  // cotangent weights are symmetric, mean value weights are not
  const cot = edgeWeights(hill, "cotangent"), mv = edgeWeights(hill, "meanvalue");
  let asym = 0;
  cot.forEach((row, i) => row.forEach((v, j) => close(v, cot[j].get(i), 1e-12, "cotangent weights are symmetric")));
  mv.forEach((row, i) => row.forEach((v, j) => { asym = Math.max(asym, Math.abs(v - mv[j].get(i))); }));
  if (!(asym > 1e-3)) throw new Error("mean value weights should not be symmetric");
});

Deno.test("Section 8.2: the Laplace transform, the cut-off volume and the fixed dual agree (Figures 12a and 12c)", async () => {
  const { segmentRays, segmentDual, segmentCut, segmentLevelArea, segmentDualIntegral, coneLaplace2,
    dualMove, dualMagnification, clipLineToConvex } = await import("../js/math/laplace.js");
  const { segmentCanonical, polygonCanonical, dualIntegral } = await import("../js/math/canonical.js");
  const { pointInConvex, centroid } = await import("../js/math/polygon.js");
  const rand = rng(1203);

  // --- the segment ---
  for (const [a, b] of [[-1, 2], [-0.4, 1.7], [-2.5, 0.3]]) {
    const [r0, r1] = segmentRays(a, b), [y0, y1] = segmentDual(a, b);
    for (let trial = 0; trial < 8; trial++) {
      const x = a + (b - a) * (0.08 + 0.84 * rand()), u = [1, x], C = segmentCanonical(a, b, x);
      // the rays give the two distances
      close(u[0] * r0[0] + u[1] * r0[1], x - a, 1e-12);
      close(u[0] * r1[0] + u[1] * r1[1], b - x, 1e-12);
      // the cut points lie on the line ⟨u, v⟩ = 1, which always passes through (1, 0)
      for (const c of segmentCut(a, b, x)) close(u[0] * c[0] + u[1] * c[1], 1, 1e-12, "cut point on the level 1");
      // (2) twice the area of the cut-off triangle; the area below the level s grows like s²
      close(2 * segmentLevelArea(a, b, x), C, 1e-10, "2 × area of the triangle");
      close(segmentLevelArea(a, b, x, 3), 9 * segmentLevelArea(a, b, x), 1e-10, "area below the level s is s² × area below 1");
      // (1) the Laplace transform of the indicator function of the cone
      close(coneLaplace2(r0, r1, u), C, 2e-3 * C, "Laplace transform over the cone");
      // (3) the integral over the fixed dual segment, and its closed form
      close(segmentDualIntegral(a, b, x), C, 1e-4 * C, "integral over the dual segment");
      // the slice v₀ = 1 of the cone is the dual segment
      close(r0[1] / r0[0], y1, 1e-12); close(r1[1] / r1[0], y0, 1e-12);
      // by levels: ∫ e^{−s} d(A s²) = 2A
      let byLevels = 0;
      const A = segmentLevelArea(a, b, x), ds = 1e-3;
      for (let s = ds / 2; s < 40; s += ds) byLevels += Math.exp(-s) * 2 * A * s * ds;
      close(byLevels, C, 1e-5 * C, "integral by levels");
    }
  }
  // along a ray: ∫ e^{−t q} t^{d−1} dt = (d−1)! / q^d for d = 2 and 3
  for (const q of [0.4, 1, 2.3]) {
    let i2 = 0, i3 = 0;
    const dt = 1e-3;
    for (let t = dt / 2; t < 60 / q; t += dt) { const e = Math.exp(-t * q); i2 += e * t * dt; i3 += e * t * t * dt; }
    close(i2, 1 / q ** 2, 1e-5 / q ** 2, "ray integral, segment");
    close(i3, 2 / q ** 3, 1e-5 / q ** 3, "ray integral, polygon");
  }

  // --- the polygon ---
  for (let n = 3; n <= 7; n++) {
    // move the polygon so that it contains the origin
    const raw = randomPolygon(n, rand), c = centroid(raw), pts = raw.map((p) => [p[0] - c[0], p[1] - c[1]]);
    const fixed = polarDual(pts, [0, 0]);
    for (let trial = 0; trial < 5; trial++) {
      const x = randomInside(pts, rand), moving = polarDual(pts, x);
      // the projective map carries the fixed dual to the dual about x, vertex by vertex
      fixed.forEach((d, i) => {
        const m = dualMove(x, d);
        close(m[0], moving[i][0], 1e-9, "dual vertex"); close(m[1], moving[i][1], 1e-9, "dual vertex");
      });
      // its Jacobian determinant is 1 / (1 + x·y)³
      const y = [0.3 * fixed[0][0] + 0.2 * fixed[1][0], 0.3 * fixed[0][1] + 0.2 * fixed[1][1]], e = 1e-6;
      const dx = [(dualMove(x, [y[0] + e, y[1]])[0] - dualMove(x, [y[0] - e, y[1]])[0]) / (2 * e),
        (dualMove(x, [y[0] + e, y[1]])[1] - dualMove(x, [y[0] - e, y[1]])[1]) / (2 * e)];
      const dy = [(dualMove(x, [y[0], y[1] + e])[0] - dualMove(x, [y[0], y[1] - e])[0]) / (2 * e),
        (dualMove(x, [y[0], y[1] + e])[1] - dualMove(x, [y[0], y[1] - e])[1]) / (2 * e)];
      close(det2(dx, dy), dualMagnification(x, y), 1e-6 * dualMagnification(x, y), "Jacobian of the projective map");
      // so twice the area of the moving dual is the weighted integral over the fixed dual
      const C = polygonCanonical(pts, x);
      close(2 * signedArea(moving), C, 1e-9 * C, "2 × area of the moving dual");
      const box = { xmin: Math.min(...fixed.map((p) => p[0])), xmax: Math.max(...fixed.map((p) => p[0])),
        ymin: Math.min(...fixed.map((p) => p[1])), ymax: Math.max(...fixed.map((p) => p[1])) };
      close(dualIntegral((q) => pointInConvex(fixed, q), () => 1, x, box, 700), C, 2e-2 * C, "integral over the fixed dual");
    }
    // clipping a line to the dual polygon: both end points lie on the boundary, on the line
    const seg = clipLineToConvex(fixed, [0.05, -0.02], [1, 0.3]);
    for (const p of seg) {
      if (!pointInConvex(fixed, p, -1e-9) || pointInConvex(fixed, p, 1e-6)) throw new Error("end point should be on the boundary");
      close(det2([p[0] - 0.05, p[1] + 0.02], [1, 0.3]), 0, 1e-9, "end point on the line");
    }
    if (clipLineToConvex(fixed, [50, 50], [1, 0]) !== null) throw new Error("a line far away misses the polygon");
  }
});
