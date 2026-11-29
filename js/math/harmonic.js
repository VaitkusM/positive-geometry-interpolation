/**
 * harmonic.js — harmonic coordinates of a simple polygon, computed numerically.
 *
 * The harmonic coordinate λ_i is the solution of Laplace's equation Δλ_i = 0
 * inside the polygon whose boundary values are the piecewise linear "hat" of
 * vertex i: one at p_i, zero at the other vertices, linear along the edges.
 * There is no closed formula; this module solves the equation on a square grid.
 *
 * Method: finite differences with the Shortley–Weller treatment of the
 * boundary. An inner grid point whose neighbour in some direction lies beyond
 * the boundary uses, in place of that neighbour, the point where the grid line
 * crosses the boundary (at its true, shorter distance) and the boundary value
 * there. With arm lengths hW, hE to the west and east,
 *     u_xx ≈ 2 [ uW / (hW (hW + hE)) + uE / (hE (hW + hE)) − u0 / (hW hE) ],
 * and likewise in y. This is exact for linear functions, and the boundary data
 * are linear along the edges, so the computed coordinates sum to one and
 * reproduce the point (linear precision) up to the accuracy of the iteration,
 * on every grid. Their values converge to the harmonic coordinates as the grid
 * is refined. The matrix has positive off-diagonal weights, so the computed
 * coordinates lie between 0 and 1 (discrete maximum principle).
 *
 * The linear system is solved by Gauss–Seidel iteration with over-relaxation,
 * for all n coordinates at once.
 */

/** Is x inside the simple polygon pts (even–odd rule)? */
export function pointInPolygon(pts, x) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if ((a[1] > x[1]) !== (b[1] > x[1]) &&
        x[0] < a[0] + ((x[1] - a[1]) * (b[0] - a[0])) / (b[1] - a[1])) inside = !inside;
  }
  return inside;
}

/** Distance from x to the boundary of the polygon. */
export function distanceToBoundary(pts, x) {
  let best = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const e = [b[0] - a[0], b[1] - a[1]];
    const t = Math.max(0, Math.min(1, ((x[0] - a[0]) * e[0] + (x[1] - a[1]) * e[1]) / (e[0] * e[0] + e[1] * e[1])));
    best = Math.min(best, Math.hypot(x[0] - a[0] - t * e[0], x[1] - a[1] - t * e[1]));
  }
  return best;
}

const EPS = 1e-9; // tolerance, in grid steps, for points that lie on the boundary

/**
 * First crossing of the segment from q in direction d (length 1 = one grid
 * step) with the boundary. Returns null if there is none within the step,
 * otherwise { t, edge, s }: the crossing is q + t d = p_edge + s (p_edge+1 − p_edge).
 */
function firstCrossing(pts, q, d) {
  let best = null;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const e = [b[0] - a[0], b[1] - a[1]];
    const den = d[0] * e[1] - d[1] * e[0];
    if (den === 0) continue; // the edge is parallel to the grid line
    const t = ((a[0] - q[0]) * e[1] - (a[1] - q[1]) * e[0]) / den;
    const s = ((a[0] - q[0]) * d[1] - (a[1] - q[1]) * d[0]) / den;
    if (t >= 0 && t <= 1 + EPS && s >= -EPS && s <= 1 + EPS && (!best || t < best.t)) {
      best = { t: Math.min(t, 1), edge: i, s: Math.max(0, Math.min(1, s)) };
    }
  }
  return best;
}

/**
 * Solve for the harmonic coordinates of all vertices on a grid.
 *
 * @param {number[][]} pts   simple polygon
 * @param {object} [o]
 * @param {number} [o.cells=48]      number of grid steps across the longer side of the bounding box
 * @param {number[]} [o.through]     a point that is made a grid point (so that its values need no interpolation)
 * @param {number} [o.tol=1e-10]     stop when no value changes by more than this in one sweep
 * @param {number} [o.maxSweeps=4000]
 * @returns {{ h, x0, y0, nx, ny, index:Int32Array, values:Float64Array[], sweeps:number,
 *             at:(i:number,j:number)=>number[]|null }}
 *   grid point (i, j) is (x0 + i h, y0 + j h); index[j·nx + i] is its number among the inner
 *   points or −1; values[v][number] is λ_v there; at(i, j) returns all λ at an inner point.
 */
export function solveHarmonic(pts, o = {}) {
  const cells = o.cells ?? 48, tol = o.tol ?? 1e-10, maxSweeps = o.maxSweeps ?? 4000;
  const n = pts.length;
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const xmin = Math.min(...xs), xmax = Math.max(...xs), ymin = Math.min(...ys), ymax = Math.max(...ys);
  const h = Math.max(xmax - xmin, ymax - ymin) / cells;
  // shift the grid so that o.through is one of its points
  let x0 = xmin - h, y0 = ymin - h;
  if (o.through) {
    x0 = o.through[0] - Math.ceil((o.through[0] - x0) / h) * h;
    y0 = o.through[1] - Math.ceil((o.through[1] - y0) / h) * h;
  }
  const nx = Math.ceil((xmax - x0) / h) + 2, ny = Math.ceil((ymax - y0) / h) + 2;

  // number the inner grid points
  const index = new Int32Array(nx * ny).fill(-1);
  const where = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const q = [x0 + i * h, y0 + j * h];
    // (a grid point on the boundary itself is not an inner point: its value is given)
    if (pointInPolygon(pts, q) && distanceToBoundary(pts, q) > EPS * h) { index[j * nx + i] = where.length; where.push([i, j]); }
  }
  const m = where.length;

  // stencil of every inner point: four neighbours (W, E, S, N), each either an
  // inner point (nbr ≥ 0, weight c) or a boundary crossing (its weight times
  // the boundary value goes into the constant term of the two vertices of the edge)
  const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const nbr = new Int32Array(4 * m).fill(-1), coef = new Float64Array(4 * m), diag = new Float64Array(m);
  const rhs = Array.from({ length: n }, () => new Float64Array(m));
  const arm = new Float64Array(4), cross = new Array(4);
  for (let k = 0; k < m; k++) {
    const [i, j] = where[k], q = [x0 + i * h, y0 + j * h];
    for (let d = 0; d < 4; d++) {
      const c = firstCrossing(pts, q, [DIRS[d][0] * h, DIRS[d][1] * h]);
      const target = index[(j + DIRS[d][1]) * nx + i + DIRS[d][0]];
      // a neighbour is used only if it is an inner point and the way to it does not cross the boundary
      if (!c && target < 0) throw new Error("harmonic.js: no boundary crossing found next to an inner grid point");
      cross[d] = c;
      arm[d] = c ? Math.max(c.t, 1e-12) : 1;
      if (!c) nbr[4 * k + d] = target;
    }
    diag[k] = 2 / (arm[0] * arm[1]) + 2 / (arm[2] * arm[3]);
    for (let d = 0; d < 4; d++) {
      const other = arm[d ^ 1];
      const c = 2 / (arm[d] * (arm[d] + other));
      if (cross[d]) {
        const e = cross[d].edge;
        rhs[e][k] += c * (1 - cross[d].s);
        rhs[(e + 1) % n][k] += c * cross[d].s;
      } else coef[4 * k + d] = c;
    }
  }

  // Gauss–Seidel with over-relaxation, all coordinates at once
  const values = Array.from({ length: n }, () => new Float64Array(m).fill(1 / n));
  const omega = 2 / (1 + Math.sin(Math.PI / Math.max(cells, 4)));
  let sweeps = 0;
  for (; sweeps < maxSweeps; sweeps++) {
    let change = 0;
    for (let v = 0; v < n; v++) {
      const u = values[v], b = rhs[v];
      for (let k = 0; k < m; k++) {
        let s = b[k];
        for (let d = 0; d < 4; d++) { const t = nbr[4 * k + d]; if (t >= 0) s += coef[4 * k + d] * u[t]; }
        const next = u[k] + omega * (s / diag[k] - u[k]);
        const delta = Math.abs(next - u[k]);
        if (delta > change) change = delta;
        u[k] = next;
      }
    }
    if (change < tol) { sweeps++; break; }
  }
  const at = (i, j) => {
    const k = i >= 0 && j >= 0 && i < nx && j < ny ? index[j * nx + i] : -1;
    return k < 0 ? null : values.map((u) => u[k]);
  };
  return { h, x0, y0, nx, ny, index, values, sweeps, at };
}

/**
 * Harmonic coordinates of one point x inside the polygon: the grid is laid
 * through x, so that no interpolation between grid points is needed.
 */
export function harmonic(pts, x, cells = 48) {
  const g = solveHarmonic(pts, { cells, through: x });
  return g.at(Math.round((x[0] - g.x0) / g.h), Math.round((x[1] - g.y0) / g.h));
}
