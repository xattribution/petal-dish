// The printed seam screw: one fat screw with a cone under its knob, threaded straight into the bed-side flange. It draws a
// gap shut by any amount and stops hard; the cone centers the two petals on each other. All sizes in mm. The screw's own
// frame: axis +z toward the tip, z = 0 where the knob meets the seat's outer edge.
import { cylinder, hullPoints, loft, prism, solid, unionAll } from '../core/solid.js';
const PI = Math.PI,
  TAU = 2 * PI;
export const SCREW = Object.freeze({
  pitch: 3.5,
  outer: 5.5, // thread radius
  core: 4.4,
  crest: 0.6, // width of the thread's flat top; its flanks stand at 45°, so they print in the petal without sagging
  play: 0.3, // radial room in the petal's thread for the nominal screw; the setting screwPlay changes the screw only
  head: 8, // knob radius, and the seat's at the land's face
  headHeight: 9,
  cone: (35 * PI) / 180, // the seat's half angle
  rise: 0.5, // how far the knob stands off the land when the cone sits
  land: 6, // the seat side's thickness at the screw
  hole: 5.9, // radius of the plain hole on the seat side
  length: 18, // from the knob's face to the tip
  boss: 11, // length and radius of the threaded boss
  bossR: 8.6,
  foot: 6, // the 45° foot that ties the boss to the shell
  room: 1, // between knob and shell
  socket: 6.2, // across flats, for a 6 mm hex key
  socketDepth: 5.5,
  flat: 3.84, // from the axis to the flat the screw is printed on: the core then leans at most 61° from vertical
  span: 92, // most between two screws, or a screw and the hub or a ring seam
});
const S = SCREW,
  slope = Math.tan(S.cone);
// Where the seam's fasteners go, screws and bolts alike. Two in the right places close a seam nearly as well as four: a
// contact model of a 500 mm petal leaves 0.16 mm of a 0.5 mm wedge gap against 0.14 mm. The last one sits as close to the
// rim as `clear` allows, because that is where a petal's angle error shows. The hub clamp and the ring seams hold the rest.
//   first   the closest to the start a fastener may sit
export function seamStations(p, start, end, { onBoss, rim, clear, first }) {
  const from = onBoss ? 54 : start,
    last = rim ? end - clear : end,
    count = Math.max(1, Math.ceil((last - from) / S.span - 1e-9) - (rim ? 0 : 1)),
    step = (last - from) / (rim ? count : count + 1);
  return Array.from({ length: count }, (_, i) => Math.min(Math.max(first, from + step * (i + 1)), end - 12));
}
// A solid of revolution whose radius also turns with the thread. radius(z, x): x is the distance along the axis from the
// middle of the thread's crest, 0 to half a pitch.
function threaded(z0, z1, radius, around = 72, dz = 0.125) {
  const rows = Math.round((z1 - z0) / dz),
    v = [],
    f = [];
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i < around; i++) {
      const z = z0 + ((z1 - z0) * j) / rows,
        a = (TAU * i) / around,
        turn = (((z - (S.pitch * a) / TAU) % S.pitch) + S.pitch) % S.pitch,
        r = radius(z, Math.min(turn, S.pitch - turn));
      v.push([r * Math.cos(a), r * Math.sin(a), z]);
    }
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < around; i++) {
      const a = j * around + i,
        b = j * around + ((i + 1) % around);
      f.push([a, b, b + around], [a, b + around, a + around]);
    }
  const low = v.push([0, 0, z0]) - 1,
    high = v.push([0, 0, z1]) - 1,
    top = rows * around;
  for (let i = 0; i < around; i++) {
    const k = (i + 1) % around;
    f.push([low, k, i], [high, top + i, top + k]);
  }
  return solid({ v, f });
}
const profile = (x, extra) => {
  const half = S.crest / 2,
    run = S.outer - S.core;
  return extra + (x <= half ? S.outer : x >= half + run ? S.core : S.outer - (x - half));
};
const cone = (z0, r0, z1, r1) =>
  hullPoints(
    [
      [z0, r0],
      [z1, r1],
    ].flatMap(([z, r]) =>
      Array.from({ length: 64 }, (_, i) => [r * Math.cos((TAU * i) / 64), r * Math.sin((TAU * i) / 64), z]),
    ),
  );
// play: radial room in the petal's thread. The petals never change with it.
export function screwSolid(play = S.play) {
  const extra = S.play - play,
    grips = [0, 1, 2, 3, 4, 5].map((i) => (TAU * i) / 6 + PI / 2).filter((a) => Math.sin(a) > -0.4),
    hex = Array.from({ length: 6 }, (_, i) => [
      (S.socket / Math.sqrt(3)) * Math.cos((TAU * i) / 6),
      (S.socket / Math.sqrt(3)) * Math.sin((TAU * i) / 6),
    ]);
  const knob = cone(-S.headHeight, S.head - 1, -S.headHeight + 1, S.head)
    .union(cylinder([0, 0, -S.headHeight + 0.99], [0, 0, 0.01], S.head, 64))
    .subtract(
      unionAll([
        ...grips.map((a) => {
          const at = (z) => [9.6 * Math.cos(a), 9.6 * Math.sin(a), z];
          return cylinder(at(-S.headHeight - 1), at(-1.2), 2.5, 24);
        }),
        prism(hex, -S.headHeight - 1, -S.headHeight + S.socketDepth),
      ]),
    );
  const under = cylinder([0, 0, 0], [0, 0, S.rise], S.head, 64).union(
      cone(S.rise, S.head, S.rise + (S.head - S.core - extra) / slope, S.core + extra),
    ),
    thread = threaded(2, S.length, (z, x) => Math.min(profile(x, extra), S.length - z + S.core - 0.4));
  return unionAll([knob, under, thread]).trim([0, 1, 0], -S.flat);
}
// On the bed, lying on its flat, so that the pull runs along the layers.
export const screwPrint = ([x, y, z]) => [z, x, y];
// The petal's thread between z = a and b, with a 45° mouth at both ends that also takes the first layer's flare.
const tap = (a, b) => {
  const mouth = (d) => S.core + S.play + 2.2 - d;
  return threaded(a - 0.5, b + 0.5, (z, x) => Math.max(profile(x, S.play), mouth(z - a), mouth(b - z)));
};
// For a plain M4 bolt in the same holes: a cone that fills the seat, and a disc for the boss's end.
export const BUSH = Object.freeze({ hole: 2.25, out: 2, disc: 8, thick: 3 });
export function boltBushes() {
  const bore = cylinder([0, 0, -40], [0, 0, 40], BUSH.hole, 32),
    low = S.land - (S.head - S.hole) / slope,
    turned = (s) => s.subtract(bore);
  return {
    // in the seat's frame, turned over: its flat outer face on the bed
    seat: turned(
      cylinder([0, 0, 0], [0, 0, BUSH.out + 0.01], S.head, 64).union(
        cone(BUSH.out, S.head, BUSH.out + S.land - low, S.hole - 0.2),
      ),
    ),
    // the short stub finds the mouth of the thread
    disc: turned(
      cylinder([0, 0, 0], [0, 0, BUSH.thick], BUSH.disc, 64).union(
        cone(BUSH.thick - 0.01, S.core + S.play + 1.8, BUSH.thick + 1.5, S.core + S.play + 0.3),
      ),
    ),
  };
}
// How far the screw's axis lies behind the shell's rear at a station where the rear climbs by `rise` along the seam. At a ring
// seam the shell also falls toward one side.
export const screwDepth = (rise, radial) => (S.head + S.room) * Math.hypot(1, rise) + (radial ? 0 : 1.2);
const circle = (r, n = 48) =>
  Array.from({ length: n }, (_, i) => [r * Math.cos((TAU * i) / n), r * Math.sin((TAU * i) / n)]);
// One side of a station, as solids of the petal: {pad, seat, cut}. `pad` joins the flange, `seat` (the knob's room) is cut from
// flanges and pads but never from the shell, `cut` goes through everything.
//   at(s, t, z)    a point: along the seam, into this petal, height
//   s, z           the screw's axis;   back(s), rear(s, t): the shell's rear at the seam and t away from it
//   up             the seam's direction climbs (1) or falls (-1) in print
//   head           the seat side; else the threaded side
//   gusset         the upper flange has a 45° gusset instead of a plain wall
//   behind(x)      cuts a solid off at the shell's rear
export function screwSide({ at, s, z, back, rear, up, head, radial, gusset, depth, wall, behind }) {
  const drop = back(s) - z,
    k = Math.hypot(1, (back(s + 1) - back(s - 1)) / 2),
    R = S.head + 2,
    ring = (points, t) => points.map(([x, y]) => at(s + x, t, z + y)),
    // round, with a 45° roof toward print-up
    roofed = (r) => [...circle(r), [up * r * Math.SQRT2, 0]],
    bore = (r0, t0, r1, t1) => hullPoints([...ring(roofed(r0), t0), ...ring(roofed(r1), t1)]);
  if (head) {
    let pad;
    if (gusset) {
      const g = Math.max(depth, drop + R * k, drop + S.head * k + (S.land - wall) + 0.2);
      pad = loft(
        Array.from({ length: 7 }, (_, i) => {
          const u = -R + (2 * R * i) / 6;
          return [
            [0, -g],
            [wall, -g],
            [wall + g, 0],
            [wall + g, 0.4],
            [0, 0.4],
          ].map(([t, y]) => at(s + u, t, rear(s + u, t) + y));
        }),
      );
    } else {
      // a land around the hole that grows out of the shell on a 45° ramp at the end that is lower in print
      const low = z - R * k,
        c = R * (Math.SQRT2 - 1),
        far = 40;
      pad = behind(
        loft(
          [0, S.land].map((t) =>
            [
              [-up * (R - 2 * c), low],
              [-up * (R - 2 * c + far), low + far],
              [up * R, low + far],
              [up * R, low],
            ].map(([u, y]) => at(s + u, t, y)),
          ),
        ),
      );
    }
    // The cone runs on until it is as wide as the knob's room: a flat step between them would print over air with many petals.
    const neck = S.land - (S.head - S.hole) / slope,
      wide = S.head + 0.5,
      out = S.land + 0.5 / slope,
      seat = bore(wide, out, wide, out + 30);
    return {
      pad: pad.subtract(seat),
      seat,
      cut: bore(S.hole, -1, S.hole, neck + 0.01).union(bore(S.hole, neck, wide + 0.1 * slope, out + 0.1)),
    };
  }
  const B = S.bossR;
  let pad = cylinder(at(s, 0, z), at(s, S.boss, z), B, 64);
  // on a ring seam the boss lies along the layers: a ramp carries it at its lower end
  if (!radial)
    pad = pad.union(
      loft(
        [0, S.boss].map((t) =>
          [
            [-up * B * 0.414, -B],
            [-up * (B * 0.414 + 40), 40 - B],
            [up * B * 0.9, 40 - B],
            [up * B * 0.9, -B * 0.414],
          ].map(([u, y]) => at(s + u, t, z + y)),
        ),
      ),
    );
  pad = behind(pad);
  let cut = tap(0, S.boss).transform(turnedTo(at, s, z));
  if (radial) {
    // the foot holds the boss when a gap is drawn shut: without it the layers part where the boss meets the shell
    const F = S.foot,
      half = B - 0.2;
    pad = pad.union(
      loft(
        [-1, -0.5, 0, 0.5, 1].map((q) => {
          const u = q * half;
          return [
            [wall - 0.1, rear(s + u, wall) - F - 3],
            [S.boss, rear(s + u, S.boss) - F],
            [S.boss + F, rear(s + u, S.boss + F)],
            [S.boss + F, rear(s + u, S.boss + F) + 0.4],
            [wall - 0.1, rear(s + u, wall) + 0.4],
          ].map(([t, y]) => at(s + u, t, y));
        }),
      ),
    );
    cut = cut.union(cylinder(at(s, S.boss - 0.3, z), at(s, S.boss + 20, z), S.core + S.play + 2.2, 48));
  } else {
    // the thread lies on its side here: a 45° roof over it and over both mouths
    const kite = (r) => {
        const q = r * Math.SQRT1_2;
        return [
          [0, 0],
          [up * q, -q],
          [up * r * Math.SQRT2, 0],
          [up * q, q],
        ];
      },
      r = S.outer + S.play,
      big = S.core + S.play + 2.3,
      roof = (r0, t0, r1, t1) => hullPoints([...ring(kite(r0), t0), ...ring(kite(r1), t1)]);
    cut = unionAll([
      cut,
      roof(r, -1, r, S.boss + 1),
      roof(big + 0.5, -0.5, r, big - r),
      roof(r, S.boss - (big - r), big + 0.5, S.boss + 0.5),
    ]);
  }
  return { pad, seat: null, cut };
}
// The turn that lays the screw's frame on a station, its axis into this petal: a proper rotation, so the thread stays
// right-handed on every petal.
function turnedTo(at, s, z) {
  const o = at(s, 0, z),
    axis = (q) => q.map((x, i) => x - o[i]),
    e = axis(at(s + 1, 0, z)),
    w = axis(at(s, 1, z)),
    y = [w[1] * e[2] - w[2] * e[1], w[2] * e[0] - w[0] * e[2], w[0] * e[1] - w[1] * e[0]];
  return ([a, b, c]) => o.map((x, i) => x + a * e[i] + b * y[i] + c * w[i]);
}
// The same for a screw that sits in the seat of the petal with the frame f (its spec) at station i: the axis runs from that
// petal through the seam into the other.
export function screwPlace(f, i) {
  const { o, e, v } = f.frame,
    at = (s, t, z) => [o[0] + s * e[0] - t * v[0], o[1] + s * e[1] - t * v[1], z],
    put = turnedTo(at, f.stations[i], f.levels[i]);
  return ([a, b, c]) => put([a, b, c - S.land - S.rise]);
}
