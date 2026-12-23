// What several tests ask of a printed part: that it is one closed body, and that it prints without support.
import assert from 'node:assert/strict';
import { bounds, volume } from '../src/core/mesh.js';
import { rad } from '../src/core/scene.js';
export function closed(mesh, name) {
  const edges = new Map();
  for (const f of mesh.f)
    for (let i = 0; i < 3; i++) {
      const a = f[i],
        b = f[(i + 1) % 3],
        k = Math.min(a, b) + ':' + Math.max(a, b),
        s = edges.get(k) || [0, 0];
      s[0]++;
      s[1] += a < b ? 1 : -1;
      edges.set(k, s);
    }
  for (const [n, w] of edges.values()) assert(n === 2 && w === 0, name + ' open edge');
  assert(volume(mesh) > 0, name + ' volume');
}
// Connected groups of the triangles that `pick` accepts, joined over shared edges.
export function groups(mesh, tris, pick) {
  const parent = tris.map((_, i) => i),
    root = (i) => {
      while (parent[i] !== i) i = parent[i] = parent[parent[i]];
      return i;
    },
    edges = new Map(),
    out = new Map();
  tris.forEach((t, i) => {
    if (!pick(t)) return;
    for (let k = 0; k < 3; k++) {
      const a = t.f[k],
        b = t.f[(k + 1) % 3],
        key = a < b ? a + ':' + b : b + ':' + a;
      if (edges.has(key)) parent[root(i)] = root(edges.get(key));
      else edges.set(key, i);
    }
  });
  tris.forEach((t, i) => {
    if (!pick(t)) return;
    const r = root(i);
    if (!out.has(r)) out.set(r, []);
    out.get(r).push(t);
  });
  return [...out.values()];
}
// The rules of scripts/check-printability.py, without its special cases for noise: a downward face steeper than 45
// degrees needs support unless it is a flat bridge up to 10 mm, a first-layer ledge or within 60 degrees of upright.
export function printability(mesh) {
  const cos = (d) => Math.cos(rad(d)),
    bed = bounds(mesh).min[2],
    tris = mesh.f.map((f) => {
      const [a, b, c] = f.map((i) => mesh.v[i]),
        u = b.map((x, k) => x - a[k]),
        v = c.map((x, k) => x - a[k]),
        n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
        l = Math.hypot(...n);
      return { f, nz: n[2] / l, area: l / 2, z: (a[2] + b[2] + c[2]) / 3 };
    }),
    area = (list) => list.reduce((s, t) => s + t.area, 0);
  const steep = groups(mesh, tris, (t) => t.nz < -(cos(45) + 0.01) && t.z > bed + 0.05)
    .filter((g) => area(g) >= 0.05)
    .map((g) => {
      const box = bounds({ v: g.flatMap((t) => t.f.map((i) => mesh.v[i])), f: [] }),
        big = g.filter((t) => t.area >= 0.005),
        nz = (big.length ? big : g).map((t) => t.nz);
      return {
        box,
        fine:
          (nz.every((x) => x <= -cos(20)) && Math.min(box.size[0], box.size[1]) <= 10) ||
          box.max[2] <= bed + 0.3 ||
          Math.min(...nz) >= -cos(30) - 1e-3,
      };
    });
  return {
    bodies: groups(mesh, tris, () => true).length,
    bed: area(tris.filter((t) => t.nz < -0.99 && t.z < bed + 0.01)),
    unsupported: steep.filter((g) => !g.fine).map((g) => g.box),
  };
}
