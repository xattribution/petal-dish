// Print orientation: how a petal is turned onto the bed for its side print, with or without its rim support, and the first
// turn about the vertical at which a part fits the bed.
import { bounds, printMesh, rotateBed, mergeMeshes, volume } from '../core/mesh.js';
import { solidScope, solid } from '../core/solid.js';
import { rimSupport } from './rim-support.js';
const PI = Math.PI;
// Side print: the petal stands on its lower seam flange. zs scales print Z (height) only: printers shrink differently
// along Z than in XY, and in this orientation that changes each petal's included angle (the upper seam leans 360°/n from
// the bed), which opens a wedge-shaped gap toward the rim that no seam fastener should have to pull shut.
export const printZ = (p) => (p.zScale ?? 100) / 100;
const sideRaw = (mesh, n, zs = 1) => {
  const h = PI / n,
    c = Math.cos(h),
    s = Math.sin(h);
  return { v: mesh.v.map(([x, y, z]) => [c * x - s * y, -z, (s * x + c * y) * zs]), f: mesh.f };
};
export function sidePrint(mesh, n, zs = 1) {
  return printMesh(sideRaw(mesh, n, zs));
}
// An outer petal with its breakaway rim support: the bed choice is made for both together (output, the file that is
// printed), and the petal alone (print) and the support alone are placed exactly as they sit in it.
export function supportedBed(mesh, p, n) {
  const support = rimSupport(p, n, mesh);
  if (!support) return null;
  const sm = support.solid.mesh(),
    both = solid(mesh).union(support.solid).mesh(),
    b = bounds(sideRaw(both, n, printZ(p))),
    shift = [(b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, b.min[2]];
  const choice = chooseBed(sidePrint(both, n, printZ(p)), p);
  if (!choice) return null;
  const place = (m) =>
    rotateBed({ v: sideRaw(m, n, printZ(p)).v.map((v) => v.map((x, k) => x - shift[k])), f: m.f }, choice.yaw);
  return {
    ...choice,
    print: place(mesh),
    support: place(sm),
    rimSupport: { tines: support.tines, volume: volume(sm), height: support.height },
  };
}
// The petal mesh with its support's wall added, for fit checks (bounds only).
export const withSupport = (p, n, rows, j, mesh) =>
  p.rimSupport && j === rows - 1
    ? mergeMeshes([
        mesh,
        solidScope(() => rimSupport(p, n, mesh, { tines: false })?.solid.rawMesh() ?? { v: [], f: [] }),
      ])
    : mesh;
export function chooseBed(mesh, p) {
  for (let yaw = 0; yaw < 180; yaw += 15) {
    const m = rotateBed(mesh, yaw),
      dim = bounds(m).size;
    if (dim[0] <= p.bedX - 2 * p.margin && dim[1] <= p.bedY - 2 * p.margin && dim[2] <= p.bedZ - 2)
      return { mesh: m, dim, yaw };
  }
  return null;
}
