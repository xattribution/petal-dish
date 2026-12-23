// Seam flanges: where they run on a petal, and one flange's solids: the wall with its gusset, and at each fastening
// station the seat and the thread of a printed screw, or the hole and seat of a bolt. petal.js joins them to the shell.
import { seamBolt, usesScrews } from '../core/params.js';
import { hullPoints, loft, unionAll } from '../core/solid.js';
import { SCREW, boreLevel, firstScrew, lastScrew, seamStations, screwDepth, screwSide } from './seam-screw.js';
import { screwed } from '../core/connections.js';
import { rimReach } from './stiffeners.js';
import { backZ, rootBottom, rowBounds } from './datums.js';
const PI = Math.PI,
  TAU = 2 * PI;
const washerR = (p) => (p.seamBolt === 4 ? 4.5 : 3.5);
// What a screw keeps clear of the rim: its knob, beside the foot of the rim band.
const screwRim = (p) => SCREW.head + (p.rimBand ? rimReach(p) + 5 : 4);
// Stations of a radial seam. The last fastener sits as near the rim as the rim band's foot allows: beside a screw's knob,
// or a bolt's nut and washer. The first one waits until the wall is deep enough to carry a bolt's whole washer (rampEnd:
// where the upper flange reaches its full depth D, 0 on the root boss), and a screw until it can be put in past the
// petal's other flange.
function radialStations(p, start, end, { onBoss, rampEnd, D, h }) {
  const screws = usesScrews(p),
    washer = washerR(p),
    reach = p.rimBand ? rimReach(p) : 0;
  const rim = end >= p.diameter / 2 - 1.5;
  return seamStations(p, start, end, {
    onBoss,
    rim,
    most: screws && !rim ? lastScrew(end, ringBosses(p, end, h)) : end - 12,
    clear: screws ? screwRim(p) : reach ? reach + seamBolt(p).seatR + 4 : 12,
    first: screws
      ? firstScrew(2 * h, p.diameter * p.fd)
      : start + Math.max(20, washer + (rampEnd * (7 + washer)) / (D - 0.5)),
  });
}
// Where the fasteners of a seam between two rings stand along it: one in the middle of each 92 mm. Between two staggered
// rings it is 60 to 90 mm long and takes one.
const ringStations = (start, end) => {
  const count = Math.max(1, Math.ceil((end - start) / SCREW.span - 1e-9));
  return Array.from({ length: count }, (_, i) => start + ((end - start) * (i + 0.5)) / count);
};
// What stands in the way at the ring seam at the outer end of a radial seam, as that seam sees it: [along it, across into
// the petal]. `threaded`: whether that seam has bosses for screws, or nuts and the ends of bolts.
function ringBosses(p, end, h) {
  const turn = p.staggerRings ? h / 2 : h, // from the radial seam to the middle of the ring seam beside it
    b = (end + 1) * Math.cos(turn),
    half = b * Math.tan(turn),
    middle = [b * Math.cos(turn), b * Math.sin(turn)],
    e = [-Math.sin(turn), Math.cos(turn)];
  return ringStations(-half, half).map((u) => ({
    at: [middle[0] + u * e[0], middle[1] + u * e[1]],
    e,
    threaded: p.ringScrews ?? screwed(p, 'ring'),
  }));
}
// Whether printed screws find their places on the radial seams of every ring, and how far from the axis the first may sit.
// 14 and 16 petals on a small dish leave no room to put them in, or none between two of them; and on short petals the
// bosses of the next ring seam are in the way.
export function screwRoom(p, n, rows) {
  const h = PI / n,
    first = firstScrew(2 * h, p.diameter * p.fd);
  let why = null;
  for (let j = 0; j < rows && !why; j++) {
    const [, start, end] = flangeFrames(p, n, rows, j)[0];
    if (!screwed(p, 'radial', start, end)) continue;
    const rim = j === rows - 1,
      most = rim ? end - screwRim(p) : lastScrew(end, ringBosses(p, end, h)),
      all = radialStations({ ...p, seamJoint: 5 }, start, end, { onBoss: j === 0, rampEnd: 0, D: 17, h });
    if (Math.max(first, start + SCREW.head) > (rim ? most : end - 12)) why = 'narrow';
    else if (Math.max(first, start + SCREW.head) > most) why = 'ring';
    else if (all.slice(1).some((s, i) => s - all[i] < 3 * SCREW.head)) why = 'narrow';
  }
  return { first, why, fits: !why };
}
// Integral edge flange: a wall square to the seam, joined to the shell by a 4 mm fillet on the bed-side edge and a full
// 45° gusset on the upper one (see plain below for the exception), with solid screw pads.
// With a faceted rear, the facet grid is snapped in each petal's own frame; on staggered rings the two halves of a ring
// seam come from petals turned pi/n apart, so each takes the lower of the two rear surfaces (bz): both then compute the
// same station levels.
export function flange(settings, frame, start, end, male, h, overlap = 0) {
  // a petal with printed screws is the same whatever bolt the setting names
  const p = usesScrews(settings) ? { ...settings, seamBolt: 4 } : settings;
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
  const screws = usesScrews(p),
    radial = o[0] === 0 && o[1] === 0,
    level = (s) => {
      if (!screws) return back(s) - drop;
      const z = back(s) - screwDepth((back(s + 1) - back(s - 1)) / 2, radial),
        // the thread of a ring seam is in the inner petal
        inward = male ? 1 : -1;
      return radial
        ? z
        : Math.min(
            z,
            boreLevel((u, t) => bz(...point(s + u, inward * t, 0))),
          );
    };
  const frameAt = (s) => {
    const z = level(s);
    return (X, Y, U) => point(s + U, X, z + Y);
  };
  // The upper flange of a radial seam starts thin at a ring joint and reaches its full depth D at rampEnd past the start.
  const rampEnd = Math.min((end - start) / 4, (20 * Math.sin(PI / 3)) / Math.sin(2 * h)),
    cs = 0,
    W = 3,
    // Radial seams with up to 8 petals: the upper wall leans at most 45° in the side print, so it needs no gusset
    // under it, and both edges of the petal get one section, 17 mm deep with a small fillet. Ring seams stay near 14 mm:
    // 17 mm would spread the nested petals of a two-ring dish onto one more plate.
    plain = radial && Math.round(PI / h) <= 8,
    D = plain
      ? 17
      : Math.max(14, drop + washerR(p) + 0.5 + 5 * Math.max(0, across * Math.sign(o[0] * v[0] + o[1] * v[1]))),
    // Next to the hub it comes out of the root boss no deeper than that, and grows from there at 45° in print: at its full
    // depth it would begin as a strand in mid-air, 7 mm long and held at one end.
    leave = (63 - W * Math.sin(h)) / Math.cos(h),
    onBoss = (s) => back(s) - rootBottom(p) + Math.max(0, s - leave) * 0.95 * Math.sin(2 * h),
    dAt = (s) =>
      !male || !radial
        ? D
        : frame.onBoss
          ? Math.min(D, onBoss(s))
          : Math.min(D, 0.5 + ((s - start) * (D - 0.5)) / rampEnd);
  const stations = radial
    ? radialStations(p, start, end, { onBoss: Boolean(frame.onBoss), rampEnd: frame.onBoss ? 0 : rampEnd, D, h })
    : ringStations(start, end);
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
    places = Array.from({ length: count + 1 }, (_, i) => start - overlap + ((end - start + 2 * overlap) * i) / count);
  // the ramp's two ends get sections of their own
  if (male && radial && frame.onBoss) {
    let full = leave;
    while (full < end && onBoss(full) < D) full += 0.25;
    for (const s of [leave, full])
      if (s > places[0] && s < places.at(-1) && places.every((x) => Math.abs(x - s) > 0.3)) places.push(s);
    places.sort((x, y) => x - y);
  }
  const rings = places.map(profile);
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
  const cuts = [];
  // Print-up in this flange's frame: faces whose normal is -sg·e point down; psi tilts them to 45° or better.
  const upU = e[0] * Math.sin(h) + e[1] * Math.cos(h),
    upT = v[0] * Math.sin(h) + v[1] * Math.cos(h),
    sg = upU < 0 ? -1 : 1;
  let pads = null,
    seats = null;
  const add = ({ pad, seat, cut }) => {
    pads = pads ? pads.union(pad) : pad;
    if (seat) seats = seats ? seats.union(seat) : seat;
    cuts.push(cut);
  };
  const side = {
    at: point,
    back,
    rear: (s, t) => {
      const q = point(s, t, 0);
      return backZ(q[0], q[1], p);
    },
    up: upU < 0 ? -1 : 1,
    climb: Math.abs(upU),
    radial,
    wall: W,
  };
  if (screws) {
    // everything behind the shell's rear, and 0.4 mm of the shell to join it
    const room = loft(
        Array.from({ length: 2 * count + 1 }, (_, i) => {
          const s = start - overlap - 2 + ((end - start + 2 * overlap + 4) * i) / (2 * count);
          return [
            [-0.02, back(s) - 60],
            [30, back(s) - 60],
            [30, side.rear(s, 30) + 0.4],
            [-0.02, side.rear(s, 0) + 0.4],
          ].map(([t, z]) => point(s, t, z));
        }),
      ),
      // the screw goes in from the upper petal on radial seams and from the outer one on ring seams, where the shell falls
      // away from its knob
      head = radial ? male : !male;
    for (const s of stations)
      add(
        screwSide({
          ...side,
          s,
          z: level(s),
          head,
          gusset: male && radial && !plain,
          depth: dAt(s),
          behind: (x) => x.intersect(room),
        }),
      );
  } else {
    let psi = 0;
    for (let d = 0; d <= 60; d++) {
      const ok = [d, -d].find(
        (x) => -Math.abs(upU) * Math.cos((x * PI) / 180) - upT * Math.sin((x * PI) / 180) >= -0.68,
      );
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
    // Under a leaning wall the pad's lower corner is the first of it to print. So it comes out of the wall gently.
    const hangs = radial && male,
      pw = SB.padW,
      padPoly = (s) => [
        [s - sg * (hangs ? pw + 10 : pw - 5 * Math.tan(psi)), 0],
        [s + sg * (pw + 2), 0],
        [s + sg * (pw + 2), 3],
        [s + sg * pw, 5],
        [s - sg * pw, 5],
        ...(hangs ? [[s - sg * (pw + 10), 3]] : []),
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
    for (const s of stations) {
      const F = frameAt(s);
      // A full-depth curved bearing land joins the shell and flange without a notch.
      // Its print-down end keeps the support-safe ramp, or runs out into the wall; the other end blends into
      // the 3 mm wall with a 2 mm chamfer. Bolt/washer datums remain unchanged.
      const pad = loft([-p.diameter, p.diameter].map((zz) => padPoly(s).map(([ss, t]) => point(ss, t, zz)))).intersect(
        padEnvelope,
      );
      const r = SB.holeR,
        round = Array.from({ length: 24 }, (_, i) => {
          const a = (TAU * i) / 24;
          return [r * Math.cos(a), r * Math.sin(a)];
        });
      const extrude = (poly) => loft([-1, 9].map((t) => poly.map(([u, w]) => F(t, w, u))));
      // Flat seats square to the bolt on both sides: the wall/pad face (t = 5) is exposed through the gusset or fillet.
      // Loose nut and washer; nothing captured. Cut from flanges only (panelSolid), so the shell is never opened.
      const R = SB.seatR,
        ring = Array.from({ length: 32 }, (_, i) => {
          const a = (TAU * i) / 32;
          return [R * Math.cos(a), R * Math.sin(a)];
        });
      // Next to a ring joint the seat runs into the ring flange's gusset. There its far end is a ceiling in the side print,
      // so a bolt seat ends in a point, steeper than 45°.
      const at = (poly, t) => poly.map(([u, w]) => F(t, w, u)),
        bore = (poly) => hullPoints([...at(poly, 5), ...at(poly, 21), F(21 + 1.5 * R, 0, 0)]),
        up = upU < 0 ? -1 : 1,
        top = up * R * Math.SQRT2,
        // In a gusset the roof goes on rising to the open side, like that of a screw's seat (seam-screw.js).
        open =
          male && radial && !plain
            ? [
                bore([
                  [0, 0],
                  [top, 0],
                  [top + up * 20, -20],
                  [0, -20],
                ]),
              ]
            : [],
        seat = unionAll([bore(ring), bore(roof(R)), ...open]);
      add({ pad, seat, cut: extrude(round).union(extrude(roof(r))) });
    }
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
