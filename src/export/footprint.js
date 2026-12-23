// A printed part's space on a plate: per 4 mm height band, a footprint on a grid, grown by half the gap between parts
// (gapOf: p.plateGap rounded up to the grid). Two parts clash only where their footprints meet in the same band, so parts
// that lean the same way, like side-printed petals, can nest ("spoon") far closer than their bounding boxes allow.
export const PACK = { gap: 6, band: 4 };
const PI = Math.PI;
export const EPS = 1e-6;
export function boundsOf(v) {
  const min = [Infinity, Infinity, Infinity],
    max = [-Infinity, -Infinity, -Infinity];
  for (const q of v)
    for (let k = 0; k < 3; k++) {
      if (q[k] < min[k]) min[k] = q[k];
      if (q[k] > max[k]) max[k] = q[k];
    }
  return { min, max, size: max.map((x, k) => x - min[k]) };
}
export function usedVertices(mesh) {
  const used = new Uint8Array(mesh.v.length);
  for (const f of mesh.f) for (const i of f) used[i] = 1;
  return mesh.v.filter((_, i) => used[i]);
}
export const turn = (v, yaw) => {
  const c = Math.cos((yaw * PI) / 180),
    s = Math.sin((yaw * PI) / 180);
  return v.map(([x, y, z]) => [c * x - s * y, s * x + c * y, z]);
};
// Grid cell (mm): 1 mm up to a 320 mm bed, then 1.5 mm up to 480 mm and 3 mm beyond, to bound the work.
export const packCell = (p) => {
  const m = Math.max(p.bedX, p.bedY);
  return m <= 320 ? 1 : m <= 480 ? 1.5 : 3;
};
// The gap kept between parts (mm): p.plateGap, rounded up until half of it is a whole number of cells. Footprints grow by
// half the gap in whole cells, so rectangles spaced at an unrounded gap would fail the clearance check on their own
// plate. The default 6 mm is exact at every cell size. The gap follows the bed's own grid even where plan() packs on a
// coarser one to rank layouts.
export const gapOf = (p) => {
  const c = packCell(p);
  return 2 * c * Math.ceil((p.plateGap ?? PACK.gap) / 2 / c - EPS);
};
export const usable = (p) => ({ W: p.bedX - 2 * p.margin, H: p.bedY - 2 * p.margin });
const cellRange = (a, b) => {
  const i = Math.floor(a + EPS);
  return [i, Math.max(i, Math.ceil(b - EPS) - 1)];
};

// Footprint of a mesh turned by `yaw` degrees on a grid of `c` mm, dilated by half the gap, per height band.
// rows[k][j]: Int16Array of [x0, x1] cell pairs (inclusive) for band k, grid row j. Cell (0,0) has its corner at
// (b.min - r·c) in the turned mesh frame. pitch[0|1]: the shift in cells along x or y at which two copies stop clashing.
const footprints = new WeakMap();
export function footprint(mesh, yaw, c, gap = PACK.gap) {
  let byKey = footprints.get(mesh);
  if (!byKey) footprints.set(mesh, (byKey = new Map()));
  const key = yaw + ':' + c + ':' + gap;
  if (byKey.has(key)) return byKey.get(key);
  const all = turn(mesh.v, yaw),
    b = boundsOf(usedVertices({ v: all, f: mesh.f })),
    h = PACK.band,
    r = Math.ceil(gap / 2 / c - EPS);
  const nx0 = Math.max(1, Math.ceil(b.size[0] / c - EPS)),
    ny0 = Math.max(1, Math.ceil(b.size[1] / c - EPS)),
    nb = Math.max(1, Math.ceil(b.size[2] / h - EPS)),
    nx = nx0 + 2 * r,
    ny = ny0 + 2 * r;
  const V = all.map(([x, y, z]) => [(x - b.min[0]) / c + r, (y - b.min[1]) / c + r, z - b.min[2]]),
    grids = Array.from({ length: nb }, () => new Uint8Array(nx * ny));
  const clipZ = (poly, z, above) => {
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const P = poly[i],
        Q = poly[(i + 1) % poly.length],
        pi = above ? P[2] >= z : P[2] <= z,
        qi = above ? Q[2] >= z : Q[2] <= z;
      if (pi) out.push(P);
      if (pi !== qi) {
        const t = (z - P[2]) / (Q[2] - P[2]);
        out.push([P[0] + t * (Q[0] - P[0]), P[1] + t * (Q[1] - P[1]), z]);
      }
    }
    return out;
  };
  // a convex polygon's cells, row by row: the x range of the polygon inside each row strip
  const fill = (g, poly) => {
    let y0 = Infinity,
      y1 = -Infinity;
    for (const q of poly) {
      if (q[1] < y0) y0 = q[1];
      if (q[1] > y1) y1 = q[1];
    }
    const [r0, r1] = cellRange(y0, y1);
    for (let j = Math.max(0, r0); j <= Math.min(ny - 1, r1); j++) {
      let a = Infinity,
        e = -Infinity;
      for (let i = 0; i < poly.length; i++) {
        const P = poly[i],
          Q = poly[(i + 1) % poly.length],
          dy = Q[1] - P[1];
        let t0 = 0,
          t1 = 1;
        if (Math.abs(dy) < 1e-12) {
          if (P[1] < j - EPS || P[1] > j + 1 + EPS) continue;
        } else {
          let ta = (j - P[1]) / dy,
            tb = (j + 1 - P[1]) / dy;
          if (ta > tb) [ta, tb] = [tb, ta];
          t0 = Math.max(0, ta);
          t1 = Math.min(1, tb);
          if (t0 > t1 + EPS) continue;
        }
        const xa = P[0] + t0 * (Q[0] - P[0]),
          xb = P[0] + t1 * (Q[0] - P[0]);
        if (xa < a) a = xa;
        if (xb < a) a = xb;
        if (xa > e) e = xa;
        if (xb > e) e = xb;
      }
      if (a > e) continue;
      const [c0, c1] = cellRange(a, e);
      for (let x = Math.max(0, c0); x <= Math.min(nx - 1, c1); x++) g[j * nx + x] = 1;
    }
  };
  // surfaces inside each band, clipped to it; each face is also listed under the band middles it crosses
  const crossing = Array.from({ length: nb }, () => []);
  for (const f of mesh.f) {
    const T = [V[f[0]], V[f[1]], V[f[2]]],
      zmin = Math.min(T[0][2], T[1][2], T[2][2]),
      zmax = Math.max(T[0][2], T[1][2], T[2][2]);
    for (let k = Math.max(0, Math.floor(zmin / h)); k <= Math.min(nb - 1, Math.floor(zmax / h)); k++) {
      const mid = (k + 0.5) * h;
      if (zmin < mid && zmax > mid) crossing[k].push(T);
      // a face wholly inside the band needs no clipping
      if (zmin >= k * h && zmax <= (k + 1) * h) {
        fill(grids[k], T);
        continue;
      }
      let poly = clipZ(T, k * h, true);
      if (!poly.length) continue;
      poly = clipZ(poly, (k + 1) * h, false);
      if (poly.length) fill(grids[k], poly);
    }
  }
  // solid interiors: the cross-section at each band's middle, filled even-odd at row centers
  for (let k = 0; k < nb; k++) {
    const rows = Array.from({ length: ny }, () => []),
      z = (k + 0.5) * h;
    for (const T of crossing[k]) {
      const pts = [];
      for (let i = 0; i < 3; i++) {
        const P = T[i],
          Q = T[(i + 1) % 3];
        if ((P[2] - z) * (Q[2] - z) < 0) {
          const t = (z - P[2]) / (Q[2] - P[2]);
          pts.push([P[0] + t * (Q[0] - P[0]), P[1] + t * (Q[1] - P[1])]);
        }
      }
      if (pts.length !== 2) continue;
      const [A, B] = pts,
        lo = Math.min(A[1], B[1]),
        hi = Math.max(A[1], B[1]);
      for (let j = Math.max(0, Math.ceil(lo - 0.5)); j <= Math.min(ny - 1, Math.floor(hi - 0.5)); j++) {
        const yc = j + 0.5;
        if (yc < lo || yc >= hi) continue;
        rows[j].push(A[0] + ((yc - A[1]) / (B[1] - A[1])) * (B[0] - A[0]));
      }
    }
    for (let j = 0; j < ny; j++) {
      const xs = rows[j].sort((p, q) => p - q);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        const [c0, c1] = cellRange(xs[i], xs[i + 1]);
        for (let x = Math.max(0, c0); x <= Math.min(nx - 1, c1); x++) grids[k][j * nx + x] = 1;
      }
    }
  }
  // grow by r cells (square), then store runs and the stacking pitch
  const tmp = new Uint8Array(nx * ny),
    rows = [],
    pitch = [0, 0];
  for (const g of grids) {
    tmp.fill(0);
    for (let j = 0; j < ny; j++) {
      let last = -Infinity;
      for (let x = 0; x < nx; x++) {
        if (g[j * nx + x]) last = x;
        if (x - last <= r) tmp[j * nx + x] = 1;
      }
      last = Infinity;
      for (let x = nx - 1; x >= 0; x--) {
        if (g[j * nx + x]) last = x;
        if (last - x <= r) tmp[j * nx + x] = 1;
      }
    }
    g.fill(0);
    for (let x = 0; x < nx; x++) {
      let last = -Infinity;
      for (let j = 0; j < ny; j++) {
        if (tmp[j * nx + x]) last = j;
        if (j - last <= r) g[j * nx + x] = 1;
      }
      last = Infinity;
      for (let j = ny - 1; j >= 0; j--) {
        if (tmp[j * nx + x]) last = j;
        if (last - j <= r) g[j * nx + x] = 1;
      }
    }
    const band = [];
    for (let j = 0; j < ny; j++) {
      const runs = [];
      for (let x = 0; x < nx; x++) {
        if (!g[j * nx + x]) continue;
        let e = x;
        while (e + 1 < nx && g[j * nx + e + 1]) e++;
        runs.push(x, e);
        x = e;
      }
      band.push(runs.length ? Int16Array.from(runs) : null);
      if (runs.length) pitch[0] = Math.max(pitch[0], runs[runs.length - 1] - runs[0] + 1);
    }
    for (let x = 0; x < nx; x++) {
      let lo = -1,
        hi = -1;
      for (let j = 0; j < ny; j++)
        if (g[j * nx + x]) {
          if (lo < 0) lo = j;
          hi = j;
        }
      if (lo >= 0) pitch[1] = Math.max(pitch[1], hi - lo + 1);
    }
    rows.push(band);
  }
  const fp = { b, c, r, nx, ny, nb, rows, pitch };
  byKey.set(key, fp);
  return fp;
}
// Cell origin of a placement's footprint on the plate grid.
export const origin = (fp, x, y, W, H) => [
  Math.round((x + fp.b.min[0] + W / 2) / fp.c) - fp.r,
  Math.round((y + fp.b.min[1] + H / 2) / fp.c) - fp.r,
];
// Do two placed footprints meet in any shared band? (ax, ay) and (bx, by) are their cell origins.
export function clash(A, ax, ay, B, bx, by) {
  if (ax >= bx + B.nx || bx >= ax + A.nx || ay >= by + B.ny || by >= ay + A.ny) return false;
  const nb = Math.min(A.nb, B.nb),
    j0 = Math.max(ay, by),
    j1 = Math.min(ay + A.ny, by + B.ny);
  for (let k = 0; k < nb; k++) {
    const RA = A.rows[k],
      RB = B.rows[k];
    for (let J = j0; J < j1; J++) {
      const ra = RA[J - ay],
        rb = RB[J - by];
      if (!ra || !rb) continue;
      let i = 0,
        m = 0;
      while (i < ra.length && m < rb.length) {
        const a0 = ra[i] + ax,
          a1 = ra[i + 1] + ax,
          b0 = rb[m] + bx,
          b1 = rb[m + 1] + bx;
        if (a1 < b0) i += 2;
        else if (b1 < a0) m += 2;
        else return true;
      }
    }
  }
  return false;
}
// Whether a footprint with its cell origin at (ox, oy) keeps clear of the parts that stand on a plate.
export function roomBeside(others, p, c) {
  const { W, H } = usable(p);
  const Wc = Math.floor(W / c + EPS),
    Hc = Math.floor(H / c + EPS),
    occupied = new Map();
  // per band: prefix sums along each row of the cells the other parts' grown footprints cover
  const bandSums = (k) => {
    if (occupied.has(k)) return occupied.get(k);
    const g = new Uint8Array(Wc * Hc);
    for (const q of others) {
      const fp = footprint(q.part.output, q.yaw, c, gapOf(p)),
        [ox, oy] = origin(fp, q.x, q.y, W, H);
      if (k >= fp.nb) continue;
      fp.rows[k].forEach((runs, j) => {
        const Y = oy + j;
        if (!runs || Y < 0 || Y >= Hc) return;
        for (let i = 0; i < runs.length; i += 2)
          for (let X = Math.max(0, runs[i] + ox); X <= Math.min(Wc - 1, runs[i + 1] + ox); X++) g[Y * Wc + X] = 1;
      });
    }
    const s = new Int32Array((Wc + 1) * Hc);
    for (let Y = 0; Y < Hc; Y++)
      for (let X = 0; X < Wc; X++) s[Y * (Wc + 1) + X + 1] = s[Y * (Wc + 1) + X] + g[Y * Wc + X];
    occupied.set(k, s);
    return s;
  };
  const maxBand = Math.max(0, ...others.map((q) => footprint(q.part.output, q.yaw, c, gapOf(p)).nb));
  return (fp, ox, oy) => {
    for (let k = 0; k < Math.min(fp.nb, maxBand); k++) {
      const s = bandSums(k);
      for (let j = 0; j < fp.ny; j++) {
        const runs = fp.rows[k][j],
          Y = oy + j;
        if (!runs || Y < 0 || Y >= Hc) continue;
        for (let i = 0; i < runs.length; i += 2) {
          const x0 = Math.max(0, runs[i] + ox),
            x1 = Math.min(Wc - 1, runs[i + 1] + ox);
          if (x1 >= x0 && s[Y * (Wc + 1) + x1 + 1] - s[Y * (Wc + 1) + x0] > 0) return false;
        }
      }
    }
    return true;
  };
}
