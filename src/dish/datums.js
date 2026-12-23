// The dish's datums, shared by the petals, the hub, their seams and the hardware list: the rear surface, the hub and root
// faces, the bolt holes and seats at the hub, and where the petal rings meet. Heights are along the dish axis, with 0 at
// the reflector's vertex.
import { FASTENER, insertPilot } from '../core/params.js';
import { zAt } from '../core/mesh.js';
const PI = Math.PI;
export const ROOT = { seatR: 4.8, seatDepth: 5 };
// Root and hub-to-mount fastener geometry for the selected sizes (M4 gives the revision-12 interface exactly).
export const rootHole = (p) => {
  const F = FASTENER[p.rootBolt];
  return {
    r: F.clear / 2,
    seatR: F.washer / 2 + 0.3,
    hubR: F.clear / 2 + 0.05,
    pilot: insertPilot(p, p.rootBolt),
    depth: F.insert + 1,
  };
};
export const mountHole = (p) => {
  const F = FASTENER[p.mountBolt];
  return { r: F.clear / 2 + 0.05, seatR: F.washer / 2 + 0.5, pilot: insertPilot(p, p.mountBolt), depth: F.insert + 1 };
};
// How far the shell's rear lies below the reflecting face along the dish axis, r from it. The shell is p.thickness thick
// square to its surface, so this grows with the slope r / 2F: an axial thickness would leave the rim, the part that is
// held least, about 12% thinner than the middle.
export const rearDrop = (r, p) => p.thickness * Math.hypot(1, r / (2 * p.diameter * p.fd));
export function backZ(x, y, p) {
  const r = Math.hypot(x, y);
  if (!p.rearStyle) return zAt(r, p) - rearDrop(r, p);
  const q = p.facetSize,
    X = Math.round(x / q) * q,
    Y = Math.round(y / q) * q;
  return (2 * X * x + 2 * Y * y - X * X - Y * Y) / (4 * p.diameter * p.fd) - rearDrop(r, p);
}
export const rootBottom = (p) => zAt(45, p) - 10;
// Optional flat hub front: easier to print. It sits level with the highest petal edge,
// at the hub's corners (r 45 / cos(π/n)), so the hub is never below a petal. Along each edge, where the petals are lower,
// a chamfer runs down to meet them (see hubTop). Curved follows the parabola.
// Mount seats are 5 mm below the lowest point of the front around them.
export const hubFace = (p, n) => (p.hubFlat && !p.hubClamp ? zAt(45 / Math.cos(PI / n), p) : zAt(45, p));
// Through-bolt seats on the dish front. Recessed: 5 mm below the surface. Plain: a flat spot face at the lowest point
// under the washer, so it only cuts where the surface slopes (nothing on the flat hub).
// In a clamped hub's cap a washer and the head of the bolt lie below the front; in a screwed hub the seat is 5 mm deep.
export const hubSeatDepth = (p) => (p.hubClamp && p.mountBolt === 5 ? 6 : 5);
export const hubSeatFloor = (p, n) =>
  (p.hubFlat ? hubFace(p, n) : zAt(30 - mountHole(p).seatR, p)) - (p.mountSeat ? 0 : hubSeatDepth(p));
export const rootSeatFloor = (p) => zAt(52.5 - rootHole(p).seatR, p) - (p.rootSeat ? 0 : ROOT.seatDepth);
export function rowBounds(p, n, rows, j) {
  const end = (p.diameter / 2) * Math.cos(PI / n);
  return [45 + ((end - 45) * j) / rows, j === rows - 1 ? Infinity : 45 + ((end - 45) * (j + 1)) / rows];
}
