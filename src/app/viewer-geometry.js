// Drawing data for the preview: one set of buffers per part, in the part's own coordinates; every copy is a matrix.
import { affine } from '../core/scene.js';
const CREASE = Math.cos((32 * Math.PI) / 180); // faces that meet flatter than this shade as one smooth surface

// Triangle corners with smoothed normals, and the part's sharp edges as line segments. Meshes share vertices between
// faces, so neighbors are found by index.
export function shade(mesh) {
  const { v, f } = mesh,
    n = v.length,
    F = f.length,
    cross = new Float64Array(F * 3),
    unit = new Float64Array(F * 3),
    sliver = new Uint8Array(F),
    start = new Uint32Array(n + 1);
  for (let t = 0; t < F; t++) {
    const [ia, ib, ic] = f[t],
      a = v[ia],
      b = v[ib],
      c = v[ic],
      ux = b[0] - a[0],
      uy = b[1] - a[1],
      uz = b[2] - a[2],
      wx = c[0] - a[0],
      wy = c[1] - a[1],
      wz = c[2] - a[2],
      x = uy * wz - uz * wy,
      y = uz * wx - ux * wz,
      z = ux * wy - uy * wx,
      l = Math.hypot(x, y, z) || 1;
    cross.set([x, y, z], t * 3);
    unit.set([x / l, y / l, z / l], t * 3);
    // boolean cuts leave needle triangles whose direction means nothing: they never make an edge
    const longest = Math.max(
      ux * ux + uy * uy + uz * uz,
      wx * wx + wy * wy + wz * wz,
      (ux - wx) ** 2 + (uy - wy) ** 2 + (uz - wz) ** 2,
    );
    if (l * l < 0.0009 * longest) sliver[t] = 1;
    start[ia + 1]++;
    start[ib + 1]++;
    start[ic + 1]++;
  }
  for (let i = 0; i < n; i++) start[i + 1] += start[i];
  const next = start.slice(0, n),
    faces = new Uint32Array(F * 3);
  for (let t = 0; t < F; t++) for (const i of f[t]) faces[next[i]++] = t;
  const same = (s, t) =>
    unit[s * 3] * unit[t * 3] + unit[s * 3 + 1] * unit[t * 3 + 1] + unit[s * 3 + 2] * unit[t * 3 + 2] > CREASE;
  const positions = new Float32Array(F * 9),
    normals = new Float32Array(F * 9),
    seen = new Map(),
    edges = [];
  for (let t = 0; t < F; t++)
    for (let j = 0; j < 3; j++) {
      const i = f[t][j],
        k = f[t][(j + 1) % 3],
        o = t * 9 + j * 3;
      let x = 0,
        y = 0,
        z = 0;
      for (let q = start[i]; q < start[i + 1]; q++) {
        const s = faces[q];
        if (s !== t && !same(s, t)) continue;
        x += cross[s * 3];
        y += cross[s * 3 + 1];
        z += cross[s * 3 + 2];
      }
      const l = Math.hypot(x, y, z);
      if (l) normals.set([x / l, y / l, z / l], o);
      else normals.set([unit[t * 3], unit[t * 3 + 1], unit[t * 3 + 2]], o);
      positions.set(v[i], o);
      const key = i < k ? i * n + k : k * n + i,
        other = seen.get(key);
      if (other === undefined) seen.set(key, t);
      else if (!sliver[other] && !sliver[t] && !same(other, t)) edges.push(...v[i], ...v[k]);
    }
  return { positions, normals, edges: new Float32Array(edges) };
}
export function wireframe(mesh) {
  const out = new Float32Array(mesh.f.length * 18);
  mesh.f.forEach((t, k) => {
    for (let j = 0; j < 3; j++) {
      out.set(mesh.v[t[j]], k * 18 + j * 6);
      out.set(mesh.v[t[(j + 1) % 3]], k * 18 + j * 6 + 3);
    }
  });
  return out;
}
// Bounds of a mesh under a 3 × 4 matrix. `few` reads about that many vertices, enough to frame a scene.
export function extent(mesh, M, few = Infinity) {
  const min = [Infinity, Infinity, Infinity],
    max = [-Infinity, -Infinity, -Infinity],
    step = Math.max(1, Math.floor(mesh.v.length / few));
  for (let i = 0; i < mesh.v.length; i += step) {
    const v = mesh.v[i];
    for (let k = 0; k < 3; k++) {
      const x = M[k][0] * v[0] + M[k][1] * v[1] + M[k][2] * v[2] + M[k][3];
      if (x < min[k]) min[k] = x;
      if (x > max[k]) max[k] = x;
    }
  }
  return { min, max };
}
export const union = (a, b) => ({
  min: a.min.map((x, k) => Math.min(x, b.min[k])),
  max: a.max.map((x, k) => Math.max(x, b.max[k])),
});
// A round bar from a to b, for bought rods, tubes and legs.
export function bar(a, b, r, sides = 24) {
  const d = b.map((x, k) => x - a[k]),
    l = Math.hypot(...d) || 1,
    w = d.map((x) => x / l),
    side = Math.abs(w[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0],
    x = (([p, q, s], [t, u, v]) => [q * v - s * u, s * t - p * v, p * u - q * t])(w, side),
    n = Math.hypot(...x),
    U = x.map((q) => q / n),
    V = [w[1] * U[2] - w[2] * U[1], w[2] * U[0] - w[0] * U[2], w[0] * U[1] - w[1] * U[0]],
    v = [],
    f = [];
  for (const c of [a, b])
    for (let i = 0; i < sides; i++) {
      const t = (2 * Math.PI * i) / sides;
      v.push(c.map((q, k) => q + r * (Math.cos(t) * U[k] + Math.sin(t) * V[k])));
    }
  v.push(a, b);
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    f.push([i, j, sides + j], [i, sides + j, sides + i], [2 * sides, j, i], [2 * sides + 1, sides + i, sides + j]);
  }
  return { v, f };
}
export const IDENTITY = affine((q) => q);
