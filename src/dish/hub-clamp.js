// The clamped hub: a flat plate behind the petals and a cap in front, held together by the four mount bolts. Every petal has
// a hooked nose at its inner end; the cap's wedge rim presses the noses down on the plate and pulls them inward. No root
// screws and no inserts. The plate still has the holes for M4 root screws and every petal the pilot for an insert, so a
// clamp that disappoints costs no petal.
import { frontNotch } from './hub.js';
import { FASTENER } from '../core/params.js';
import { zAt } from '../core/mesh.js';
import { cylinder, hullPoints, loft, prism, subtractAll, unionAll } from '../core/solid.js';
import { hubSeatDepth, mountHole, rootBottom, rootHole } from './datums.js';
const PI = Math.PI,
  TAU = 2 * PI;
// Along the petal's middle line, from the dish axis; heights above the plate (mm).
export const CLAMP = Object.freeze({
  inner: 39, // the nose's end
  outer: 45, // where the petal's body begins
  tip: 5.8, // the nose's height at its end, `land` long
  land: 1.2,
  root: 3.2, // and where it meets the petal
  room: 0.4, // around the noses
  air: 0.5, // between cap and plate
  stop: 0.25, // the same at the bolts: a bolt pulled too hard meets the plate before it bends the cap
  rib: 0.3, // small ribs on the cap's wedge that crush, so that every petal is held although they print a little differently
  plate: 6,
  radius: 60,
});
const C = CLAMP,
  steep = (C.tip - C.root) / (C.outer - C.inner - C.land);
const turned =
  (a) =>
  ([x, y, z]) => [Math.cos(a) * x - Math.sin(a) * y, Math.sin(a) * x + Math.cos(a) * y, z];
const boltAt = (i) => [30 * Math.cos(PI / 4 + (i * PI) / 2), 30 * Math.sin(PI / 4 + (i * PI) / 2)];
// A nose's section, grown by `room` at the end and pushed on past the petal's body by `past`.
const section = (z, room = 0, past = 0) => [
  [C.inner - room, z - (room ? 1 : 0)],
  [C.outer + past, z - (room ? 1 : 0)],
  [C.outer + past, z + C.root - (past ? steep * past : 0)],
  [C.inner + C.land, z + C.tip],
  [C.inner - room, z + C.tip + room],
];
export function rootNose(p, n) {
  const h = PI / n,
    y = 70 * Math.tan(h) + 5;
  return loft([-y, y].map((t) => section(rootBottom(p), 0, 0.5).map(([x, z]) => [x, t, z])))
    .trim([Math.sin(h), Math.cos(h), 0], 0)
    .trim([Math.sin(h), -Math.cos(h), 0], 0);
}
export function clampPlate(p, n) {
  const top = rootBottom(p),
    low = top - C.plate,
    M = mountHole(p),
    F = FASTENER[p.mountBolt],
    hole = (x, y, r) => cylinder([x, y, low - 1], [x, y, top + 1], r, 48),
    cuts = [hole(0, 0, 15)];
  for (let i = 0; i < 4; i++) {
    const [x, y] = boltAt(i),
      af = (F.nutAF + 0.35) / Math.sqrt(3),
      hex = Array.from({ length: 6 }, (_, k) => [x + af * Math.cos((TAU * k) / 6), y + af * Math.sin((TAU * k) / 6)]);
    // a nut lies in the back of the plate and cannot turn: it holds the hub together while the dish is off its mount. An M5
    // nut stands out a little, so that enough of the plate is left under it.
    cuts.push(hole(x, y, M.r), prism(hex, low - 1, low + Math.min(F.nutH + 0.2, 3.5)));
  }
  for (let i = 0; i < n; i++) {
    const a = (TAU * i) / n;
    cuts.push(hole(52.5 * Math.cos(a), 52.5 * Math.sin(a), rootHole(p).hubR));
  }
  return subtractAll(cylinder([0, 0, low], [0, 0, top], C.radius, 128), cuts);
}
// The seat for a bolt's head, whose floor is a ceiling in print: a slot, then a square as wide as the hole, one layer each,
// so that it prints as short bridges.
function headSeat(x, y, floor, top, { r, seatR }) {
  const step = 0.25,
    long = Math.sqrt(seatR * seatR - r * r),
    slab = (a, b, z) =>
      prism(
        [
          [x - a, y - b],
          [x + a, y - b],
          [x + a, y + b],
          [x - a, y + b],
        ],
        z,
        floor + 0.01,
      );
  return [cylinder([x, y, floor], [x, y, top], seatR, 48), slab(long, r, floor - step), slab(r, r, floor - 2 * step)];
}
export function clampCap(p, n) {
  const z = rootBottom(p),
    front = zAt(45, p),
    edge = C.outer - p.gap / 2 - 0.15,
    corner = edge / Math.cos(PI / n),
    M = mountHole(p),
    outline = Array.from({ length: n }, (_, i) => {
      const a = ((i + 0.5) * TAU) / n;
      return [corner * Math.cos(a), corner * Math.sin(a)];
    });
  let cap = prism(outline, z + C.air, front);
  const half = PI / n,
    y = 60 * Math.tan(half) + 5,
    // the room for one nose, as a loft along y; the rim's slope is the nose's own
    room = loft([-y, y].map((t) => section(z, C.room, 8).map(([x, q]) => [x, t, q])))
      .trim([Math.sin(half), Math.cos(half), 0], -0.02)
      .trim([Math.sin(half), -Math.cos(half), 0], -0.02),
    ribs = [-1, 1].map((side) => {
      const at = side * C.outer * Math.tan(half) * 0.5,
        line = (x, t, lift) => [x, at + t, z + C.tip - steep * (x - C.inner - C.land) - lift];
      return hullPoints(
        [C.inner + C.land + 0.4, edge - 0.4].flatMap((x) => [
          line(x, -0.6, -0.4),
          line(x, 0.6, -0.4),
          line(x, 0, C.rib),
        ]),
      );
    });
  const all = (list) => Array.from({ length: n }, (_, i) => list.map((s) => s.transform(turned((TAU * i) / n)))).flat();
  cap = subtractAll(cap, all([room])).union(unionAll(all(ribs)));
  const cuts = [cylinder([0, 0, z - 1], [0, 0, front + 1], 15, 96), frontNotch(front)];
  for (let i = 0; i < 4; i++) {
    const [x, y0] = boltAt(i);
    cap = cap.union(cylinder([x, y0, z + C.stop], [x, y0, z + C.air + 1], 7.5, 48));
    cuts.push(cylinder([x, y0, z - 1], [x, y0, front + 1], M.r, 48));
    if (!p.mountSeat) cuts.push(...headSeat(x, y0, front - hubSeatDepth(p), front + 1, M));
  }
  return subtractAll(cap, cuts);
}
// Both print on their front face: the plate's nut pockets and the cap's wedge then open upward.
export const facedown = ([x, y, z]) => [x, -y, -z];
