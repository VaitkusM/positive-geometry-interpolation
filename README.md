# Positive Geometries for Barycentric Interpolation — interactive applet

**Live page: <https://vaitkusm.github.io/positive-geometry-interpolation/>**
· **[as slides](https://vaitkusm.github.io/positive-geometry-interpolation/slides.html)**

![The canonical function of a pentagon over the whole plane: positive (blue) inside, infinite on the five edge lines, zero on the adjoint conic](img/teaser.png)

An interactive, self-contained introduction to the ideas of

> M. Vaitkus, *Positive Geometries for Barycentric Interpolation*, poster paper, IGS 2019.
> [arXiv:2101.08589](https://arxiv.org/abs/2101.08589)

The thesis of the paper: linear interpolation on a segment, barycentric
coordinates on a triangle and Wachspress coordinates on a convex polygon are
all **ratios of canonical forms of positive geometries** — rational functions
with poles on the boundary of the domain.

The page is written for a mixed audience (geometric modelling people who have
not met positive geometries, and mathematicians / physicists who have not met
barycentric coordinates) and contains more than twenty interactive figures. Section 0 is added
background (the classical formulas in their usual form, the common generalised barycentric
coordinates, and their versions for curved boundaries, the transfinite interpolants); Sections 1–7 follow
the 2019 paper; material published since then is collected in Section 8 and marked
"Later development" on the page, and figures that go beyond the paper's own are
marked "Added illustration".

| # | Figure | Shows |
|---|--------|-------|
| — | Teaser | the canonical function of a pentagon over the whole plane (sign and size), its pole lines and adjoint conic, and a draggable point with its coordinates |
| Map | Map of the topics | seventeen topics of the page and the relations between them; select a box for details |
| 0a | Linear interpolation *(added background)* | the usual form on a segment; each weight is the share of the piece on the other side of x |
| 0b | Triangle *(added background)* | the three areas of the formula λ_i = A_i/A; three corner colours blended by barycentric coordinates; level lines of one coordinate |
| 0c | Four kinds of coordinates *(added background)* | Wachspress, mean value, discrete harmonic and harmonic coordinates on a convex and on a non-convex polygon |
| 0d | Coordinates as a map into a simplex *(added background)* | the polygon lifted into the simplex with n corners by Wachspress or mean value coordinates; the segment of all non-negative coordinates of a point |
| 0e | Forms of the Wachspress weight *(added background)* | areas, angles, distances to the edges, polar dual and adjoint form for one vertex; all give the same coordinate |
| 0f | General constructions *(added background)* | the three-point formula and the polygon around the point, both with the exponent p (Wachspress, mean value, discrete harmonic), averaging over rays with the projection onto a circle around the point (Floater's derivation of the mean value coordinates), and Gordon–Wixom chords |
| 0g | Kernels for curved boundaries *(added background)* | the Wachspress, mean value, discrete harmonic and Gordon–Wixom kernels on an ellipse, as a band along the boundary and as a function of the direction; convergence of the coordinates of inscribed polygons; the closed curve around the point |
| 0h | Three applications *(added background)* | deforming a shape with a cage (mean value or Wachspress coordinates), flattening a mesh by convex combinations (uniform, mean value, cotangent weights), and pasting a piece into an image with mean value coordinates |
| 0i | S-patch *(added background)* | a Bézier simplex over a polygon with 3 to 6 sides, depth 1 to 3: blending functions, control net, boundary curves, de Casteljau's last step; control points can be raised and lowered |
| 1 | Segment | linear interpolation as a ratio of two poles (Shepard form) |
| 1b | Shepard's interpolation *(added background)* | inverse distance weighting with an exponent p: data on a line (flat spots, corners, cusps), scattered points in the plane, and the vertices of a polygon as data points (no linear precision) |
| 2 | Triangle | area coordinates = ratio-of-poles form |
| 2b | Wachspress weights *(added illustration)* | a weight with poles on the two edges at its vertex, the sum with poles on the whole boundary, and their ratio |
| 3 | Canonical function | 3D graph over polygons and regions with curved sides |
| 4 | Residues | the residue along an edge is the canonical function of the edge |
| 5 | Coordinates from forms | wedge / whole-shape ratio, and the polar dual polygon |
| 5a | Why the weights sum to one *(added illustration)* | the wedge functions added one vertex at a time: their sum over the plane, their far fields as functions of the direction, and the cancellation of the poles at infinity; the same for the two half lines of a segment |
| 5b | The wheel *(added remark)* | Wachspress weights as the spoke stresses of a wheel in equilibrium; the dual polygon as Maxwell's force diagram; comparison with mean value and discrete harmonic weights |
| 6 | Polyhedra *(added illustration)* | the same construction in 3D, with the dual polyhedron and its pyramids |
| 7 | Adjoint | the adjoint curve through the external intersection points |
| 8 | Line space | tetrahedral line complex and the octahedron (hypersimplex) |
| 9 | Disc | simple pole (polygons) versus branch point (disc) |
| 10 | Polycons *(later development)* | adjoint curves of regions with curved sides; Brüser's 2026 counterexample to Wachspress' conjecture |
| 11 | Polycon basis *(later development)* | Wachspress' own basis on the pizza slice, with a movable side node; not positive |
| 11b | Node and handle *(later development)* | a cubic with a node (teardrop, canonical form) smoothed to genus one (ambiguity): residue along the boundary |
| 11c | Rank and genus *(later development)* | Brown–Dupont's two numbers for eight plane curves, with the graph of components and crossings |
| 12 | Dual measure *(later development)* | canonical function as an integral over the dual with a density (Mazzucchelli–Raman) |
| 12a | Fixed dual and moving dual *(added illustration)* | the dual about the origin with the weight 1/(1 + x·y)³ and a grid, next to the dual about x with the image of the grid; a cell can be followed |
| 12b | Laplace transform for a segment *(added illustration)* | the cone of a segment in the plane, shaded by the exponential; the cut-off triangle; the integral added up by levels or along rays to the dual segment |
| 12c | Cone and cut *(added remark)* | 3D view: the cone of the edge normals is fixed, the point x chooses the cutting plane; the cut is the dual polygon |
| 12d | Spline on the dual *(added remark)* | the multivariate spline of the edge normals on the dual polygon; its Laplace transform is 1/Πh, the adjoint is the ratio to the uniform density |
| 12e | Removing vectors *(added remark)* | a derivative along an edge normal removes it from the spline; three vectors left give a flat triangle |
| 12f | One variable *(added remark)* | B-spline as the shadow of a simplex; 1/Π(x − tᵢ), its partial fractions and Lagrange's barycentric weights |
| 12g | Fibre polytope *(added remark)* | Duistermaat–Heckman: the spline value is the volume of the fibre polytope (reduced space); sides disappear across the diagonals |
| 12h | Volume minimisation *(added remark)* | the canonical function as the Martelli–Sparks–Yau volume of a toric cone; its minimum is the Santaló point; R-charges as Wachspress coordinates |
| 12i | Moment curve *(added remark)* | quadratic Lagrange basis as the coordinates of a point of a parabola in a triangle on that parabola |
| 12j | Residue theorem *(added remark)* | poles of the barycentric kernel with their residues and a movable circle: the integral is the sum of the enclosed residues |
| 12k | Rational barycentric interpolation *(added remark)* | polynomial, Berrut and Floater–Hormann weights: degree of precision, denominator, Lebesgue function |
| 12l | Poles of the interpolant *(added remark)* | zeros of the denominator in the complex plane for polynomial, Berrut, Floater–Hormann and equal weights; draggable nodes |
| 12m | Hermite's formula *(added remark)* | interpolation error as a contour integral and as a sum over poles; level curves of the node polynomial, Runge phenomenon |
| 12n | Triangulations from a contour *(added remark)* | canonical function of a quadrilateral as an integral with four poles; closing the contour above or below gives its two triangulations |
| 12o | Tropical limit on a segment *(added remark)* | the V-shaped function max((x−a)t, (x−b)t); the areas under exp(−T) are the two pole weights; smoothing gives a Beta function |
| 12p | Tropical limit *(added remark)* | the canonical function as the integral of exp(−T) for the piecewise linear function T of the polygon; Wachspress coordinates as shares of its linear pieces; smoothing gives a family of coordinates running to maximum entropy coordinates |
| 12q | Trees and cuts of the octahedron *(added remark)* | tree distances as heights cut the octahedron of line space into two pyramids; the tropical Plücker relation; the dual diagonal of a quadrilateral |
| 12r | Bézier curve with large weights *(added remark)* | weights s^λ; the limit is read off from the upper hull of the lifted points |
| 13 | Area vs perimeter *(later development)* | Wachspress and mean value normalisers as area and perimeter of the dual polygon |
| 14 | Smooth limit *(later development)* | inscribed polygons → the kernel of Warren et al. for the circle |
| 15 | Push-forward *(later development)* | quadrilateral from the unit square via the bilinear patch; parallelogram case |

## Running locally

No build step and no dependencies to install: plain HTML, CSS and JavaScript
(ES modules). Modules need to be served over HTTP, so from the repository root:

```sh
python3 -m http.server 8000     # then open http://localhost:8000
```

Formulas are typeset with [KaTeX](https://katex.org), loaded from a CDN (if it
is unreachable, the raw TeX is shown instead and everything else still works).

## Tests

All identities stated on the page are checked numerically (partition of unity,
linear precision, wedge ratios = classic Wachspress formula, canonical function
= 2 × dual area, residues, adjoint zeros, the published formulas of
Arkani-Hamed–Bai–Lam, 3D linear precision, Brüser's counterexample, …):

```sh
deno test --allow-read tests/
```

(`--allow-read` lets `tests/slides.test.js` read the two HTML files; without it
those checks are skipped.)

## Slides

`slides.html` presents the same material as a slide deck, with the same
interactive figures. The deck is a 1280 × 720 sheet that is scaled to the window.

| Key | |
|---|---|
| `→` `↓` `Space` `PageDown` | next slide |
| `←` `↑` `PageUp` | previous slide |
| `Home` / `End` | first / last slide |
| `O` | list of slides |
| `F` | full screen |
| `D` | light / dark |

While a slider of a figure has the focus, the arrow keys move the slider;
`PageDown` / `PageUp` (the keys of a presenter remote) always turn the slide.
`slides.html#wedges` opens the slide with that id, and `slides.html?print` lays
all slides out one per page, for printing or saving as PDF. The *Full text*
button opens the section of the page that belongs to the current slide.

## Code map

```
index.html            all text; each figure is <figure data-figure="NAME">
slides.html           the slide version: one <section class="slide"> per slide
css/style.css         design tokens (light + dark theme), layout, components
css/slides.css        the slide sheet, slide layouts, bar and list of slides, printing
js/main.js            entry point of the page: formulas, figures, navigation, theme switch
js/slides.js          entry point of the slides: scaling, keys, list of slides, printing
js/build.js           the table of figures and the functions that build them (shared by both)
js/math/              pure mathematics, no DOM — the part worth reusing
  polygon.js            conventions (CCW polygons, edge lines {n, p}), helpers
  canonical.js          canonical functions: segment, triangle, wedge, polygon,
                        adjoint, half disc, pizza slice, disc; polycon data
                        (pizza slice, Brüser's counterexample)
  barycentric.js        coordinates as ratios of forms, classic formulas, polar dual,
                        mean value and discrete harmonic coordinates, the three-point family
  harmonic.js           harmonic coordinates of a polygon, solved on a grid (finite differences)
  spatch.js             S-patches: multi-indices, Bernstein polynomials of a simplex, de Casteljau
  meshparam.js          flattening a mesh by convex combinations (uniform, mean value, cotangent weights)
  transfinite.js        kernels for a curved boundary (an ellipse): Wachspress, mean value, discrete harmonic, Gordon–Wixom, Poisson
  polytope3d.js         simple polyhedra from face planes, 3D Wachspress, 3D dual
  pushforward.js        inverse bilinear map (complex roots), push-forward of the square's form
  splines.js            multivariate (cone) splines of a polygon, adjoint as an operator, B-splines
  toric.js              fibre polytopes (Duistermaat–Heckman), link volume and its minimiser (Santaló point)
  tropical.js           the tropical function of a segment and a polygon, its smoothing, the coordinates λ^ε, maximum entropy coordinates; regular subdivisions of the octahedron; limits of rational Bézier curves
  interp.js             one variable: barycentric formula for any weights, Hermite contour integral, potentials, moment curve, residues, poles of rational interpolants
  contour.js            canonical function of a quadrilateral as a contour integral with four poles
  hodge.js              genus and combinatorial rank of plane curves (Brown–Dupont), the cubics y² = x²(1 − x) − ε
js/ui/
  stage.js              canvas wrapper: world coordinates, hi-DPI, draggable handles
  ramp.js               sequential colour ramp (heat map, 3D surface)
  theme.js              light / dark switch: follows the system until the reader chooses
  nav.js                contents panel, heading links, scroll tracking, links for "Figure N" / "Section N", back to top
  contour.js            marching squares for implicit curves
  widgets.js            buttons, sliders, bar chart, number formatting
js/figures/           one module per figure, each exporting init…(rootElement)
  common.js             default polygons, convexity-preserving vertex dragging
img/teaser.png        still of the teaser figure (js/figures/hero.js), used as link preview and in this README
tests/math.test.js    unit tests for js/math
tests/slides.test.js  consistency of slides.html with index.html and js/build.js
```

### Conventions (read `js/math/polygon.js` first)

- Points are `[x, y]`; polygons are counter-clockwise arrays of points.
- Edge `i` joins `p_i` and `p_{i+1}`; vertex `i` lies between edges `i−1` and `i`.
- An edge line is `{ n, p }` with inward unit normal `n`; `h_i(x) = n·(x − p)`.
- The canonical form is written `Ω = C(x, y) dx dy` in an affine chart. With this
  normalisation `C = 2 × area of the polar dual`; the paper's `Ω = C·ω` differs by
  a constant factor that cancels in all ratios.
- Wedge (Wachspress) weight of vertex `i`: `w_i = det(n_{i−1}, n_i) / (h_{i−1} h_i)`,
  canonical function of the polygon: `C_P = Σ w_i`, coordinates: `λ_i = w_i / C_P`.

### Adding a figure

1. Create `js/figures/myfigure.js` exporting `initMyFigure(root)`; build the DOM
   inside `root` (use `Stage` for canvases, `widgets.js` for controls).
2. Register it in the `FIGURES` table of `js/build.js`.
3. Put `<figure class="fig" data-figure="myfigure"><figcaption>…</figcaption></figure>`
   in `index.html`.

Navigation is generated from the page (`js/ui/nav.js`): the contents panel lists every
`h2`–`h4`, and "Figure 5" or "Section 8.2" in the text becomes a link automatically, so
new sections and figures need no extra markup beyond a caption that starts with
`<strong>Figure N.</strong>`. The map of topics is the pair of tables at the top of
`js/figures/conceptmap.js`.

### Adding a slide

Add a `<section class="slide …">` to `slides.html`; the comment at the top of that file
lists the layouts and attributes. A figure is used exactly as on the page
(`<figure class="fig" data-figure="NAME"></figure>`, without caption). Slides are 582 px
high below the title, and most figures are taller than that, so a slide can move the
read-outs of its figure into the text column (`data-notes="readout"`), show the figure
smaller (`style="--fig-zoom: 0.8"`) or change the width of the text column
(`--text-w`). `slides.html?print` shows all slides at once, which makes it easy to see
whether everything fits.

Colours come from CSS custom properties in `css/style.css`; never hard-code a
colour in a figure, or it will not follow the theme. The page follows the system's
light or dark setting until the reader uses the switch in the navigation bar; the
choice is kept in `localStorage`. In the DOM use `var(--name)`; on a canvas use
`s.color("name")` inside `draw`, which is called again when the theme changes.
