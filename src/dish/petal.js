// One petal: the shell cut to its sector and ring, joined with its seam flanges, stiffeners and root boss, with a gap in
// the front lip where a feed's leg can stand. Also the signature that tells which petals of a dish with per-joint connections are identical.
import { screwed, seamChoice } from '../core/connections.js';
import { SEAM_BOLT } from '../core/params.js';
import { patch, zAt } from '../core/mesh.js';
import { solidScope, solid, cylinder, loft } from '../core/solid.js';
import { lipGap } from '../feed/rim-leg.js';
import { legsFitRim, legSize, FOOT } from '../feed/leg-size.js';
import { RIM, rimBandSolid, ribSolids } from './stiffeners.js';
import { rootHole, backZ, rearDrop, rootBottom, rootSeatFloor, rowBounds } from './datums.js';
import { flange, flangeFrames } from './flange.js';
import { rootNose } from './hub-clamp.js';
import { SCREW } from './seam-screw.js';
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
// Petals with the same root fastener and seam choices are identical solids.
export const petalSignature = (p, n, rows, j, angle) =>
  JSON.stringify([
    j === 0 ? p.rootThrough : null,
    flangeFrames(p, n, rows, j).map(([frame, start, end]) => {
      const c = seamChoice(p, frame, start, end, angle);
      return [c.seamJoint, c.seamJoint === 5 ? 0 : c.seamBolt];
    }),
  ]);
// How far the middle of a rib `high` mm tall stays from a printed screw's axis: at every height the knob, S.room behind the
// shell, passes the rib's side, which leans outward on a shell that slopes.
function screwBeside(high, slope) {
  let least = SCREW.head + 1.5;
  for (let y = -SCREW.head; y <= SCREW.head; y += 0.5) {
    const below = SCREW.head + SCREW.room - y; // under the shell
    if (below < high + 0.5)
      least = Math.max(
        least,
        Math.sqrt(SCREW.head ** 2 - y * y) + 1.3 + (high + 0.5 - below) / (1 - Math.min(0.8, slope)),
      );
  }
  return least;
}
// Where ribs may not run: around every seam station on this petal's side of the seam (a bolt's seat and its driver, or a
// printed screw's knob on its way in), and behind the middle of the rim (`hook`, from this radius out), where the foot of
// a feed's leg swings in.
function ribKeepOut(p, flanges, hook) {
  // a rib's side is as wide as it is tall, and wider where the shell slopes
  const side = Math.max(p.ribs & 1 ? p.ribHeight : 0, p.ribs & 2 ? p.ringHeight : 0);
  const zones = flanges.flatMap((f) => {
    const { o, e, v } = f.frame,
      screw = f.joint === 5,
      deep = screw ? SCREW.land + SCREW.length + SCREW.headHeight + 2 + side : 24;
    return f.stations.map((s) => {
      const slope = Math.hypot(o[0] + s * e[0], o[1] + s * e[1]) / (2 * p.diameter * p.fd),
        K = screw ? screwBeside(side, slope) : (SEAM_BOLT[f.bolt] || SEAM_BOLT[3]).seatR + 4;
      return (x, y) => {
        const dx = x - o[0],
          dy = y - o[1],
          S = dx * e[0] + dy * e[1],
          T = dx * v[0] + dy * v[1];
        return Math.abs(S - s) < K && T > -10 && T < deep;
      };
    });
  });
  if (hook) zones.push((x, y) => x > hook.from && Math.abs(y) < hook.half);
  return (x, y) => zones.some((z) => z(x, y));
}
export function panelSolid(p, n, rows, j, angle = 0) {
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
  const ringScrews = screwed(p, 'ring');
  const makeFlange = (frame, start, end, ...args) => {
    const choice = seamChoice(p, frame, start, end, angle),
      f = flange({ ...p, ...choice, ringScrews }, frame, start, end, ...args);
    return { ...f, id: choice.id, family: choice.family, joint: choice.seamJoint, bolt: choice.seamBolt };
  };
  const flanges = flangeFrames(p, n, rows, j).map(([frame, start, end, ...args]) =>
    makeFlange(frame, start, end, ...args),
  );
  // Seats clear every flange's gusset (a seat near a corner also opens the neighbor's), never the shell or a bolt pad.
  for (const f of flanges) {
    let fb = f.body;
    for (const g of flanges) if (g.seats) fb = fb.subtract(g.seats);
    body = body.union(f.pads ? fb.union(f.pads) : fb);
  }
  // Stiffeners: the rim band on the outer ring and the underside ribs, clear of seam hardware and of a leg's foot.
  const back = (x, y) => backZ(x, y, p),
    hook =
      j === rows - 1 && legsFitRim(p) ? { from: R - 20, half: legSize(p.diameter).thick / 2 + FOOT.play + 5 } : null;
  if (p.rimBand && j === rows - 1)
    body = body.union(rimBandSolid(p, h, back, zAt(R, p) - rearDrop(R, p), (x, y) => zAt(Math.hypot(x, y), p)));
  if (p.ribs) {
    const inner = j === 0 ? 64 / Math.cos(h) : a,
      outer = j < rows - 1 ? b : R,
      ribs = ribSolids(p, h, back, {
        rMin: j === 0 ? inner + 4 : a - 6,
        rMax: j < rows - 1 ? b + 6 : p.rimBand ? R + 6 : R - 3,
        ringR: (inner + outer) / 2,
        keepOut: ribKeepOut(p, flanges, hook),
      });
    if (ribs) body = body.union(ribs);
  }
  body = clipped(body, p, n, a, b);
  // the front lip carries the same chamfer on its own top edge
  if (p.rimBand && p.rimLip > 0 && j === rows - 1)
    body = chamferSeams(body, p, h, R - RIM.wall - 1, R + 5, (s) => zAt(s, p) + p.rimLip);
  // The gap where a leg stands. Every outer petal has it, with or without a feed, so all of a ring stay the same part.
  const gap = j === rows - 1 ? lipGap(p) : null;
  if (gap) body = body.subtract(gap);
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
    if (p.hubClamp) body = body.union(rootNose(p, n));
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
    if (p.rootThrough && !p.hubClamp) {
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
  for (const f of flanges) for (const cut of f.cuts) body = body.subtract(cut);
  return {
    body,
    spec: {
      a,
      b,
      row: j,
      flanges: flanges.map(({ stations, levels, tilts, frame, start, end, id, family, joint, bolt, male }) => ({
        stations,
        levels,
        tilts,
        frame,
        start,
        end,
        id,
        family,
        joint,
        bolt,
        male,
      })),
      rootThrough: p.rootThrough,
    },
  };
}
// Each petal and the hub is built in its own scope, so its intermediate solids are freed before the next one starts.
export function meshedPanel(p, ...args) {
  // About one petal in some hundreds has a sliver at one mesh spacing that no repair closes, and is fine at the next.
  for (const finer of [1, 0.9, 0.8, 0.65])
    try {
      return solidScope(() => {
        const { body, spec } = panelSolid(finer === 1 ? p : { ...p, resolution: finer * p.resolution }, ...args);
        return { mesh: body.mesh(), spec };
      });
    } catch (e) {
      if (e.field !== 'resolution' || finer === 0.65) throw e;
    }
}
