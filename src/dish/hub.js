// The hub: its front surface (flat with edge chamfers, or the parabola), its outline between the petals, and its solid with
// the root and mount holes.
import { mountChoice } from '../core/connections.js';
import { patch, zAt } from '../core/mesh.js';
import { solid, cylinder, prism, hullPoints } from '../core/solid.js';
import { rootHole, mountHole, rootBottom, hubFace, hubSeatFloor } from './datums.js';
const PI = Math.PI,
  TAU = 2 * PI;
// Flat hub front with edge chamfers: level at H inside, falling linearly over `w` to the petal edge height at each edge.
// Hub edge line: the petals' inner edge (45) less half the gap and the optional hub clearance (hubFloat). The chamfer
// reaches the petal's edge height exactly at the hub edge.
export const hubEdge = (p) => 45 - p.gap / 2 - (p.hubFloat || 0);
export function hubTop(p, n) {
  const H = hubFace(p, n),
    w = Math.max(2, H - zAt(45, p)),
    e = hubEdge(p),
    c = Array.from({ length: n }, (_, i) => [Math.cos((i * TAU) / n), Math.sin((i * TAU) / n)]);
  return {
    H,
    w,
    lines: c.map(([x, y]) => [x, y, e - w]),
    fn: (x, y) => {
      let k = 0,
        best = -Infinity;
      for (let i = 0; i < n; i++) {
        const s = x * c[i][0] + y * c[i][1];
        if (s > best) {
          best = s;
          k = i;
        }
      }
      const d = e - best;
      if (d >= w) return H;
      const t = -x * c[k][1] + y * c[k][0],
        edge = zAt(Math.hypot(45, t), p);
      return edge + ((H - edge) * Math.max(0, d)) / w;
    },
  };
}
// A small groove in the front, from beside a mast's foot out to the edge, along the dish's x axis: the direction that is
// level on the mount. Legs, crown and angle scales are set by it. `z`: the height of the front's edge.
export const frontNotch = (z) =>
  hullPoints([38.5, 52].flatMap((x) => [[x, 0, z - 1], ...[-4, 4].map((y) => [x, y, z + 3])]));
export function hubSolid(p, n) {
  const bottom = rootBottom(p) - 6,
    top = rootBottom(p),
    R = 60,
    flat = hubTop(p, n);
  let center = solid(
    patch(
      {
        r0: 15,
        r1: R,
        a0: 0,
        a1: TAU,
        ...(p.hubFlat
          ? { topFn: flat.fn, creaseLines: flat.lines, extraR: Array.from({ length: 41 }, (_, i) => 38 + i * 0.5) }
          : {}),
        backFn: () => bottom,
      },
      p,
    ),
  );
  const e = hubEdge(p) / Math.cos(PI / n);
  center = center.intersect(
    prism(
      Array.from({ length: n }, (_, i) => {
        const a = ((i + 0.5) * TAU) / n;
        return [e * Math.cos(a), e * Math.sin(a)];
      }),
      bottom - 1,
      p.diameter,
    ),
  );
  let hub = cylinder([0, 0, bottom], [0, 0, top], R, 128)
    .subtract(cylinder([0, 0, bottom - 1], [0, 0, top + 1], 15, 96))
    .union(center);
  // every hole in one subtraction: the cuts are disjoint, so their union is cheap and the hub is cut once
  const cuts = [frontNotch(zAt(45, p))];
  for (let i = 0; i < n; i++) {
    const a = (i * TAU) / n,
      x = 52.5 * Math.cos(a),
      y = 52.5 * Math.sin(a);
    cuts.push(cylinder([x, y, bottom - 1], [x, y, top + 1], rootHole(p).hubR + (p.hubFloat || 0)));
  }
  const MH = mountHole(p);
  for (let i = 0; i < 4; i++) {
    const a = PI / 4 + (i * PI) / 2,
      x = 30 * Math.cos(a),
      y = 30 * Math.sin(a);
    let c = cylinder(
      [x, y, bottom - 1],
      [x, y, mountChoice(p, i) ? p.diameter : bottom + MH.depth],
      mountChoice(p, i) ? MH.r : MH.pilot / 2,
    );
    if (mountChoice(p, i) && !(p.mountSeat && p.hubFlat))
      c = c.union(cylinder([x, y, hubSeatFloor(p, n)], [x, y, p.diameter], MH.seatR, 48));
    cuts.push(c);
  }
  return hub.subtract(cuts.reduce((a, b) => a.union(b)));
}
