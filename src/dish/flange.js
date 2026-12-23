// Seam flanges: where they run on a petal, and one flange's solids: the wall with its gusset, and at each fastening
// station the bolt holes and seats. petal.js joins them to the shell.
import { seamBolt } from '../core/params.js';
import { hullPoints, loft } from '../core/solid.js';
import { rimReach } from './stiffeners.js';
import { backZ, rowBounds } from './datums.js';
const PI = Math.PI,
  TAU = 2 * PI;
// Bolts on a radial seam: evenly spaced, at most BOLT_PITCH apart, from close to the inner end to close to the outer one.
// The free edge past the last bolt is where a petal's angle error and lifted corners show, so that one sits as near the
// rim as its nut and washer allow beside the rim band's foot; at a ring joint, 22 mm (30 mm where four petals meet at one
// corner) lets a nut driver or a wrench past the ring flange's gusset.
// rampEnd: where the upper flange reaches its full depth D (0 on the root boss); the first bolt waits until the wall is
// deep enough to carry its whole washer.
const BOLT_PITCH = 60;
const washerR = (p) => (p.seamBolt === 4 ? 4.5 : 3.5);
function boltStations(p, start, end, rampEnd, D) {
  const washer = washerR(p),
    first = start + Math.max(20, washer + (rampEnd * (7 + washer)) / (D - 0.5)),
    last =
      end -
      (end < p.diameter / 2 - 1.5 ? (p.staggerRings ? 22 : 30) : p.rimBand ? rimReach(p) + seamBolt(p).seatR + 4 : 12);
  // A short inner seam has no room for two washers and a nut driver side by side: one bolt in the middle.
  if (last - first < 2 * washer + 2) return [(first + last) / 2];
  const count = Math.max(2, Math.ceil((last - first) / BOLT_PITCH - 1e-9) + 1);
  return Array.from({ length: count }, (_, i) => first + ((last - first) * i) / (count - 1));
}
// Integral edge flange: a wall square to the seam, joined to the shell by a 4 mm fillet on the bed-side edge and a full
// 45° gusset on the upper one (see plain below for the exception), with solid screw pads.
// With a faceted rear, the facet grid is snapped in each petal's own frame; on staggered rings the two halves of a ring
// seam come from petals turned pi/n apart, so each takes the lower of the two rear surfaces (bz): both then compute the
// same station levels.
export function flange(p, frame, start, end, male, h, overlap = 0) {
  const { o, e, v } = frame,
    point = (s, t, z) => [o[0] + s * e[0] + t * v[0], o[1] + s * e[1] + t * v[1], z],
    tw = p.rearStyle && (o[0] || o[1]) ? -2 * Math.atan2(o[1], o[0]) : 0,
    bz = (x, y) =>
      tw
        ? Math.min(backZ(x, y, p), backZ(Math.cos(tw) * x - Math.sin(tw) * y, Math.sin(tw) * x + Math.cos(tw) * y, p))
        : backZ(x, y, p),
    back = (s) => {
      const q = point(s, 0, 0);
      return bz(q[0], q[1]);
    };
  // A bolt sits 7 mm below the shell. At a ring joint of a deep dish the shell comes down toward the nut on the hub side,
  // so the bolt drops until the nut's far corner clears it; `across` is the slope there, the same for both flanges. Both
  // reach past the washer; on the rim side the lower edge rises with the shell over the 5 mm to the washer.
  const across = Math.hypot(o[0], o[1]) / (2 * p.diameter * p.fd),
    SB = seamBolt(p),
    drop = Math.max(7, across * (5.8 + 0.8 * p.seamBolt) + (SB.driver / Math.sqrt(3)) * Math.hypot(1, across) + 0.2);
  const level = (s) => back(s) - drop;
  const frameAt = (s) => {
    const z = level(s);
    return (X, Y, U) => point(s + U, X, z + Y);
  };
  // The upper flange of a radial seam starts thin at a ring joint and reaches its full depth D at rampEnd past the start.
  const radial = o[0] === 0 && o[1] === 0,
    rampEnd = Math.min((end - start) / 4, (20 * Math.sin(PI / 3)) / Math.sin(2 * h)),
    cs = 0,
    W = 3,
    // Bolted radial seams with up to 8 petals: the upper wall leans at most 45° in the side print, so it needs no gusset
    // under it, and both edges of the petal get one section, 17 mm deep with a small fillet. Ring seams stay near 14 mm:
    // 17 mm would spread the nested petals of a two-ring dish onto one more plate.
    plain = radial && Math.round(PI / h) <= 8,
    D = plain
      ? 17
      : Math.max(14, drop + washerR(p) + 0.5 + 5 * Math.max(0, across * Math.sign(o[0] * v[0] + o[1] * v[1]))),
    dAt = (s) => (male && radial && !frame.onBoss ? Math.min(D, 0.5 + ((s - start) * (D - 0.5)) / rampEnd) : D);
  const evenly = () => {
    const length = end - start,
      count = 2 * Math.max(1, Math.ceil(length / 240));
    return Array.from({ length: count }, (_, i) => start + (length * (i + 0.5)) / count);
  };
  const stations = radial ? boltStations(p, start, end, frame.onBoss ? 0 : rampEnd, D) : evenly();
  const profile = (s) => {
    const d = dAt(s);
    const outline =
      male && !plain
        ? [
            [cs, -d],
            [W, -d],
            [W + d, 0],
            [W + d, 0.5],
            [cs, 0.5],
          ]
        : [
            // from the inner corner of the fillet: loft fans each end face from its first point, which must see all others
            [W, -4],
            [W + 4, 0],
            [W + 4, 0.5],
            [cs, 0.5],
            [cs, -d],
            [W, -d],
          ];
    return outline.map(([t, z]) => {
      const q = point(s, t, 0);
      return point(s, t, backZ(q[0], q[1], p) + z);
    });
  };
  const count = Math.max(2, Math.ceil((end - start + 2 * overlap) / p.resolution)),
    rings = Array.from({ length: count + 1 }, (_, i) =>
      profile(start - overlap + ((end - start + 2 * overlap) * i) / count),
    );
  let body = loft(rings);
  const ends = [];
  // An end face whose outward normal (along ±e) points down more than 45° in the side print is cut back at the smallest
  // angle toward print-up that fixes it (the male flange's thin ramped start on the upper side, for example).
  {
    const uu = e[0] * Math.sin(h) + e[1] * Math.cos(h),
      ut = v[0] * Math.sin(h) + v[1] * Math.cos(h),
      sv = ut < 0 ? -1 : 1;
    for (const [sEnd, dir] of [
      [start - overlap, -1],
      [end + overlap, 1],
    ]) {
      if (dir * uu >= -0.68) continue;
      let a = 0;
      while (a < 1.2 && dir * uu * Math.cos(a) + Math.abs(ut) * Math.sin(a) < -0.68) a += 0.01;
      const n = [
          dir * e[0] * Math.cos(a) + sv * v[0] * Math.sin(a),
          dir * e[1] * Math.cos(a) + sv * v[1] * Math.sin(a),
          0,
        ],
        P = point(sEnd, sv < 0 ? W + dAt(sEnd) + 1 : 0, 0);
      ends.push([n.map((x) => -x), -(n[0] * P[0] + n[1] * P[1])]);
    }
    for (const plane of ends) body = body.trim(...plane);
  }
  const prism = (s0, s1, t0, t1, z0, z1) =>
    loft(
      [s0, s1].map((s) =>
        [
          [t0, z0],
          [t1, z0],
          [t1, z1],
          [t0, z1],
        ].map(([t, z]) => point(s, t, z)),
      ),
    );
  const cuts = [];
  // Print-up in this flange's frame: faces whose normal is -sg·e point down; psi tilts them to 45° or better.
  const upU = e[0] * Math.sin(h) + e[1] * Math.cos(h),
    upT = v[0] * Math.sin(h) + v[1] * Math.cos(h),
    sg = upU < 0 ? -1 : 1;
  let psi = 0;
  for (let d = 0; d <= 60; d++) {
    const ok = [d, -d].find((x) => -Math.abs(upU) * Math.cos((x * PI) / 180) - upT * Math.sin((x * PI) / 180) >= -0.68);
    if (ok !== undefined) {
      psi = (ok * PI) / 180;
      break;
    }
  }
  // Teardrop roof for a bolt hole along t: the apex points to print-up along the seam.
  const roof = (r) => {
    const c = upU < 0 ? -1 : 1;
    return [
      [-r * 0.707, -r * 0.707],
      [r * 0.707, -r * 0.707],
      [r * Math.SQRT2, 0],
      [r * 0.707, r * 0.707],
      [-r * 0.707, r * 0.707],
    ].map(([x, y]) => [c * x, c * y]);
  };
  const pw = SB.padW,
    padPoly = (s) => [
      [s - sg * (pw - 5 * Math.tan(psi)), 0],
      [s + sg * (pw + 2), 0],
      [s + sg * (pw + 2), 3],
      [s + sg * pw, 5],
      [s - sg * pw, 5],
    ];
  const padCount = count,
    padEnvelope = loft(
      Array.from({ length: padCount + 1 }, (_, i) => {
        const ss = start - overlap + ((end - start + 2 * overlap) * i) / padCount;
        return [
          [-0.02, -dAt(ss) + 0.1],
          [5.02, -dAt(ss) + 0.1],
          [5.02, 0.4],
          [-0.02, 0.4],
        ].map(([t, dz]) => {
          const q = point(ss, t, 0);
          return point(ss, t, backZ(q[0], q[1], p) + dz);
        });
      }),
    );
  let pads = null;
  for (const s of stations) {
    const F = frameAt(s);
    // A full-depth curved bearing land joins the shell and flange without a notch.
    // Its print-down end keeps the support-safe ramp; the other end blends into
    // the 3 mm wall with a 2 mm chamfer. Bolt/washer datums remain unchanged.
    const pad = loft([-p.diameter, p.diameter].map((zz) => padPoly(s).map(([ss, t]) => point(ss, t, zz)))).intersect(
      padEnvelope,
    );
    pads = pads ? pads.union(pad) : pad;
    body = body.union(pad);
    const r = SB.holeR,
      round = Array.from({ length: 24 }, (_, i) => {
        const a = (TAU * i) / 24;
        return [r * Math.cos(a), r * Math.sin(a)];
      });
    const extrude = (poly) => loft([-1, 9].map((t) => poly.map(([u, w]) => F(t, w, u))));
    cuts.push(extrude(round).union(extrude(roof(r))));
  }
  // Flat seats square to the bolt on both sides: the wall/pad face (t = 5) is exposed through the gusset or fillet.
  // Loose nut and washer; nothing captured. Cut from flanges only (panelSolid), so the shell is never opened.
  let seats = null;
  for (const s of stations) {
    const F = frameAt(s),
      R = SB.seatR,
      ring = Array.from({ length: 32 }, (_, i) => {
        const a = (TAU * i) / 32;
        return [R * Math.cos(a), R * Math.sin(a)];
      });
    // Next to a ring joint the seat runs into the ring flange's gusset. There its far end is a ceiling in the side print,
    // so a bolt seat ends in a point, steeper than 45°.
    const at = (poly, t) => poly.map(([u, w]) => F(t, w, u)),
      bore = (poly) => hullPoints([...at(poly, 5), ...at(poly, 21), F(21 + 1.5 * R, 0, 0)]),
      seat = bore(ring).union(bore(roof(R)));
    seats = seats ? seats.union(seat) : seat;
  }
  return {
    body,
    seats,
    pads,
    cuts,
    male,
    stations,
    levels: stations.map(level),
    tilts: stations.map(() => 0),
    frame,
    start,
    end,
  };
}
// Every flange on a petal: [frame, start, end, male, half-angle, overlap]. Shared by panelSolid and petalSignature.
export function flangeFrames(p, n, rows, j) {
  const h = PI / n,
    [a, b] = rowBounds(p, n, rows, j),
    R = p.diameter / 2,
    defs = [];
  for (const sign of [-1, 1])
    defs.push([
      {
        o: [0, 0],
        e: [Math.cos(h), sign * Math.sin(h)],
        v: [Math.sin(h), -sign * Math.cos(h)],
        ...(j === 0 ? { onBoss: true } : {}),
      },
      Math.max(63, a / Math.cos(p.staggerRings && j > 0 ? h / 2 : h) + 1),
      Math.min(R, Number.isFinite(b) ? b / Math.cos(p.staggerRings ? h / 2 : h) : R) - 1,
      sign === 1,
      h,
    ]);
  if (p.staggerRings) {
    for (const [r, male] of [
      [a, false],
      [b, true],
    ])
      if ((male && j < rows - 1) || (!male && j > 0))
        for (const t of [-h / 2, h / 2]) {
          const c = Math.cos(t),
            s = Math.sin(t),
            L = r * Math.tan(h / 2);
          defs.push([
            { o: [r * c, r * s], e: [-s, c], v: male ? [-c, -s] : [c, s] },
            -L,
            L,
            male,
            h,
            20 * Math.tan(h / 2) + 1,
          ]);
        }
  } else {
    if (j > 0) defs.push([{ o: [a, 0], e: [0, 1], v: [1, 0] }, -a * Math.tan(h), a * Math.tan(h), false, h]);
    if (j < rows - 1) defs.push([{ o: [b, 0], e: [0, 1], v: [-1, 0] }, -b * Math.tan(h), b * Math.tan(h), true, h]);
  }
  return defs;
}
