// One petal: the shell cut to its sector and ring, joined with its seam flanges, stiffeners, root boss and rod socket. Also
// the signature that tells which petals of a dish with per-joint connections are identical.
import { seamChoice } from '../core/connections.js';
import { SEAM_BOLT } from '../core/params.js';
import { patch, zAt } from '../core/mesh.js';
import { solidScope, solid, cylinder, loft } from '../core/solid.js';
import { petalRodSocket } from '../feed/feed.js';
import { RIM, rimBandSolid, ribSolids } from './stiffeners.js';
import { rootHole, backZ, rearDrop, rootBottom, rootSeatFloor, rowBounds } from './datums.js';
import { flange, flangeFrames } from './flange.js';
const PI = Math.PI,
  TAU = 2 * PI;
// Cut a petal's solid to its ring, from a at the inner edge to b at the outer one (Infinity at the rim), each less `inset`.
export function cutRing(s, p, n, a, b, inset = 0) {
  const h = PI / n;
  if (p.staggerRings) {
    // One shared 2n-sided polygon at each ring boundary. Each petal spans two faces.
    if (a > 45.001) {
      let inner = cylinder([0, 0, -100], [0, 0, p.diameter], p.diameter, 32);
      for (const t of [-h / 2, h / 2]) inner = inner.trim([-Math.cos(t), -Math.sin(t), 0], -a - inset);
      s = s.subtract(inner);
    } else s = s.trim([1, 0, 0], a + inset);
    if (Number.isFinite(b)) for (const t of [-h / 2, h / 2]) s = s.trim([-Math.cos(t), -Math.sin(t), 0], -b + inset);
    return s;
  }
  return s.trim([1, 0, 0], a + inset).trim([-1, 0, 0], Number.isFinite(b) ? -b + inset : -p.diameter);
}
// gap: the clearance to the neighboring ring or the hub, half of it on each part. The radial seams have none: the shell
// ends flush with its flanges, so the seam that lies on the bed starts as one flat face and the reflecting faces meet.
function clipped(s, p, n, a, b, gap = 0) {
  const h = PI / n;
  s = s.trim([Math.sin(h), Math.cos(h), 0], 0).trim([Math.sin(h), -Math.cos(h), 0], 0);
  return cutRing(s, p, n, a, b, gap / 2).intersect(
    cylinder(
      [0, 0, -100],
      [0, 0, p.diameter],
      p.diameter / 2,
      Math.max(96, Math.ceil((PI * p.diameter) / p.resolution)),
    ),
  );
}
// The reflecting face's edge along both radial seams is broken by a small 45° chamfer: in the side print it keeps the brim
// and the first layer's flare off the reflecting face, and two petals meet in a shallow V that foil or tape covers.
// front(s): the height of that edge at radius s; the chamfer runs from r0 to r1.
const SEAM_CHAMFER = 0.4;
function chamferSeams(body, p, h, r0, r1, front) {
  const c = SEAM_CHAMFER,
    count = Math.ceil((r1 - r0) / p.resolution);
  for (const side of [-1, 1])
    body = body.subtract(
      loft(
        Array.from({ length: count + 1 }, (_, i) => {
          const s = r0 + ((r1 - r0) * i) / count,
            z = front(s);
          return [
            [-1, z - c - 1],
            [c + 1, z + 1],
            [-1, z + 1],
          ].map(([t, zz]) => [s * Math.cos(h) + t * Math.sin(h), side * (s * Math.sin(h) - t * Math.cos(h)), zz]);
        }),
      ),
    );
  return body;
}
// Petals with the same root fastener, rod mount and seam choices are identical solids.
export const petalSignature = (p, n, rows, j, mount, angle) =>
  JSON.stringify([
    mount,
    j === 0 ? p.rootThrough : null,
    flangeFrames(p, n, rows, j).map(([frame, start, end]) => {
      const c = seamChoice(p, frame, start, end, angle);
      return [c.seamJoint, c.seamBolt];
    }),
  ]);
// Where ribs may not run: around every seam station (bolt seats and their driver space, clip windows, levers) on this
// petal's side of the seam, and around the rod socket with its side screw's access from the -y side.
function ribKeepOut(flanges, socket) {
  const zones = flanges.flatMap((f) => {
    const { o, e, v } = f.frame,
      K = f.joint === 4 ? 22 : f.joint === 3 ? 16 : f.joint ? 14 : (SEAM_BOLT[f.bolt] || SEAM_BOLT[3]).seatR + 4;
    return f.stations.map((s) => (x, y) => {
      const dx = x - o[0],
        dy = y - o[1],
        S = dx * e[0] + dy * e[1],
        T = dx * v[0] + dy * v[1];
      return Math.abs(S - s) < K && T > -10 && T < 24;
    });
  });
  if (socket) {
    const [sx] = socket.frame.A;
    zones.push((x, y) => Math.hypot(x - sx, y) < 22 || (Math.abs(x - sx) < 9 && y < 0));
  }
  return (x, y) => zones.some((z) => z(x, y));
}
export function panelSolid(p, n, rows, j, feed = false, angle = 0) {
  const h = PI / n,
    [a, b] = rowBounds(p, n, rows, j),
    R = p.diameter / 2;
  const lines = [];
  if (p.rearStyle)
    for (let k = -Math.ceil(R / p.facetSize); k <= Math.ceil(R / p.facetSize); k++)
      for (const normal of [
        [1, 0],
        [0, 1],
      ])
        lines.push([...normal, (k + 0.5) * p.facetSize]);
  let body = clipped(
    solid(
      patch({ r0: Math.max(1, a - 2), r1: R, a0: -h, a1: h, backFn: (x, y) => backZ(x, y, p), creaseLines: lines }, p),
    ),
    p,
    n,
    a,
    b,
    p.gap,
  );
  body = chamferSeams(body, p, h, Math.max(1, a - 5), R + 5, (s) => zAt(s, p));
  const makeFlange = (frame, start, end, ...args) => {
    const choice = seamChoice(p, frame, start, end, angle),
      f = flange({ ...p, ...choice }, frame, start, end, ...args);
    return { ...f, id: choice.id, family: choice.family, joint: choice.seamJoint, bolt: choice.seamBolt };
  };
  const flanges = flangeFrames(p, n, rows, j).map(([frame, start, end, ...args]) =>
    makeFlange(frame, start, end, ...args),
  );
  // Clip flange bodies to the seam planes (flat mating faces).
  // Seats clear every flange's gusset (a seat near a corner also opens the neighbor's), never the shell or a bolt pad.
  for (const f of flanges) {
    let fb = f.body;
    for (const g of flanges) if (g.seats) fb = fb.subtract(g.seats);
    for (const w of f.windows) fb = fb.subtract(w);
    body = body.union(f.pads ? fb.union(f.pads) : fb);
  }
  // Stiffeners: the rim band on the outer ring and the underside ribs, clear of seam hardware and the rod socket.
  const back = (x, y) => backZ(x, y, p),
    socket = feed ? petalRodSocket(p, { n, rows }, back) : null;
  if (p.rimBand && j === rows - 1)
    body = body.union(rimBandSolid(p, h, back, zAt(R, p) - rearDrop(R, p), (x, y) => zAt(Math.hypot(x, y), p)));
  if (p.ribs) {
    const inner = j === 0 ? 64 / Math.cos(h) : a,
      outer = j < rows - 1 ? b : R,
      ribs = ribSolids(p, h, back, {
        rMin: j === 0 ? inner + 4 : a - 6,
        rMax: j < rows - 1 ? b + 6 : p.rimBand ? R + 6 : R - 3,
        ringR: (inner + outer) / 2,
        keepOut: ribKeepOut(flanges, socket),
      });
    if (ribs) body = body.union(ribs);
  }
  body = clipped(body, p, n, a, b);
  // the front lip carries the same chamfer on its own top edge
  if (p.rimBand && p.rimLip > 0 && j === rows - 1)
    body = chamferSeams(body, p, h, R - RIM.wall - 1, R + 5, (s) => zAt(s, p) + p.rimLip);
  // the wedge-key register's ridges stand proud of the seam plane, so they join after the trim
  for (const f of flanges) for (const x of f.adds || []) body = body.union(x);
  // Root boss: the full width of the hub end, seam to seam, so the end stands solid from the bed to the upper flange.
  if (j === 0) {
    const bottom = rootBottom(p);
    let boss = solid(
      patch(
        { r0: 43, r1: 64 / Math.cos(h), a0: -h, a1: h, topFn: (x, y) => backZ(x, y, p) + 0.5, backFn: () => bottom },
        p,
      ),
    )
      .trim([1, 0, 0], 45)
      .trim([-1, 0, 0], -63);
    body = body.union(boss);
    const RH = rootHole(p);
    // holes along the dish axis lie horizontal in the side print: round plus a 45° roof toward print-up
    const up = [Math.sin(h), Math.cos(h)],
      across = [Math.cos(h), -Math.sin(h)],
      drop = (r) => [
        ...Array.from({ length: 32 }, (_, i) => {
          const a = (TAU * i) / 32;
          return [r * Math.cos(a), r * Math.sin(a)];
        }),
      ],
      roofR = (r) => [
        [-r * 0.707, -r * 0.707],
        [r * 0.707, -r * 0.707],
        [r * 0.707, r * 0.707],
        [0, r * Math.SQRT2],
        [-r * 0.707, r * 0.707],
      ];
    const bore = (poly, z0, z1) =>
      loft([z0, z1].map((z) => poly.map(([a, b]) => [52.5 + a * across[0] + b * up[0], a * across[1] + b * up[1], z])));
    if (p.rootThrough) {
      // through bolt: head and washer on a flat seat in the front (recessed or a plain spot face), nut on the hub's rear face
      const seat = rootSeatFloor(p),
        top = zAt(70, p) + 5;
      body = body.subtract(
        bore(drop(RH.r), bottom - 1, top)
          .union(bore(roofR(RH.r), bottom - 1, top))
          .union(bore(drop(RH.seatR), seat, top))
          .union(bore(roofR(RH.seatR), seat, top)),
      );
    } else
      body = body.subtract(
        bore(drop(RH.pilot / 2), bottom - 1, bottom + RH.depth).union(
          bore(roofR(RH.pilot / 2), bottom - 1, bottom + RH.depth),
        ),
      );
  }
  if (socket) {
    body = body.union(socket.body);
    for (const cut of socket.cuts) body = body.subtract(cut);
  }

  for (const f of flanges) for (const cut of f.cuts) body = body.subtract(cut);
  return {
    body,
    spec: {
      a,
      b,
      row: j,
      flanges: flanges.map(
        ({ stations, levels, tilts, key, frame, start, end, id, family, joint, bolt, male, register }) => ({
          stations,
          levels,
          tilts,
          key,
          frame,
          start,
          end,
          id,
          family,
          joint,
          bolt,
          male,
          ...(register.length ? { register } : {}),
        }),
      ),
      feedMount: feed,
      rootThrough: p.rootThrough,
    },
  };
}
// Each petal and the hub is built in its own scope, so its intermediate solids are freed before the next one starts.
export const meshedPanel = (...args) =>
  solidScope(() => {
    const { body, spec } = panelSolid(...args);
    return { mesh: body.mesh(), spec };
  });
