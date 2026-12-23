// The printed seam screw: one fat screw with a cone under its head, threaded straight into the bed-side flange. It draws a
// gap shut by any amount and stops hard; the cone centers the two petals on each other. Fingers turn its round knob, and a
// printed key on the triangle behind the knob finishes. All sizes in mm. The screw's own frame: axis +z toward the tip,
// z = 0 where the head meets the seat's outer edge.
import { cylinder, hullPoints, loft, solid, unionAll } from '../core/solid.js';
const PI = Math.PI,
  TAU = 2 * PI;
export const SCREW = Object.freeze({
  pitch: 3.5,
  outer: 5.5, // thread radius
  core: 4.4,
  crest: 0.6, // width of the thread's flat top; its flanks stand at 45°, so they print in the petal without sagging
  play: 0.3, // radial room in the petal's thread for the nominal screw; the setting screwPlay changes the screw only
  head: 8, // the head's radius, and the seat's at the land's face
  headHeight: 9,
  cone: (35 * PI) / 180, // the seat's half angle
  rise: 0.5, // how far the head stands off the land when the cone sits
  land: 6, // the seat side's thickness at the screw
  hole: 5.9, // radius of the plain hole on the seat side
  length: 18, // from the head's face to the tip
  boss: 11, // length and radius of the threaded boss
  bossR: 8.6,
  foot: 6, // the 45° foot that ties the boss to the shell
  room: 1, // between head and shell
  knob: 2.6, // height of the round part of the head, for the fingers; the rest is a triangle for the key
  corner: 1, // radius of the triangle's corners
  flat: 3.84, // from the axis to the flat the screw is printed on: the core then leans at most 61° from vertical
  span: 92, // most between two screws, or a screw and the hub or a ring seam
});
const S = SCREW,
  slope = Math.tan(S.cone);
// Where the seam's fasteners go, screws and bolts alike. Two in the right places close a seam nearly as well as four: a
// contact model of a 500 mm petal leaves 0.16 mm of a 0.5 mm wedge gap against 0.14 mm. The last one sits as close to the
// rim as `clear` allows, because that is where a petal's angle error shows. The hub clamp and the ring seams hold the rest.
//   first, most   the closest to the start a fastener may sit, and the furthest out
export function seamStations(p, start, end, { onBoss, rim, clear, first, most }) {
  const from = onBoss ? 54 : start,
    last = rim ? end - clear : end,
    count = Math.max(1, Math.ceil((last - from) / S.span - 1e-9) - (rim ? 0 : 1)),
    step = (last - from) / (rim ? count : count + 1);
  const all = Array.from({ length: count }, (_, i) => Math.min(Math.max(first, from + step * (i + 1)), most)),
    kept = [all.pop()];
  // From the outside in: where the seam is hardly long enough for one more, it would stand on its neighbor and is left out.
  while (all.length) {
    const s = all.pop();
    if (kept[0] - s >= 3 * S.head) kept.unshift(s);
  }
  return kept;
}
// The closest to the dish axis a screw can sit on a radial seam. Turned all the way out, its tip is still over the gusset
// under its seat, and its head before the boss and the foot on the petal's other flange, which stands at the angle `open`, a
// petal's width, to this one: 3 mm between the two let it come away toward the back. On a deep dish, where the shell climbs
// toward the rim, the gusset reaches further. Between wide petals the root boss is in the way instead, which ends 63 mm out
// along the middle of the petal.
export function firstScrew(open, focal) {
  const out = S.land + S.rise + S.length + S.headHeight + 3,
    tan = Math.tan(open);
  let first = 0;
  for (let y = 0; y <= S.head; y += 0.5) {
    // the head's half width at the height y over the screw's axis, and how far the other flange comes in there
    const half = Math.sqrt(S.head ** 2 - y * y),
      other = S.boss + Math.max(0, y - (S.head + S.room - S.foot));
    first = Math.max(first, half + (out + other / Math.cos(open)) / tan);
  }
  const boss = (63.5 - S.land * Math.sin(open / 2)) / Math.cos(open / 2) + S.head;
  return Math.max(boss, first / (1 - 2.25 / (focal * tan)));
}
// The furthest out a screw can sit on a radial seam that ends at a seam between rings (`end`, along the seam): the threaded
// bosses of that seam stand on the same petal, and the head has to pass them on its way in. `bosses`: where they stand, as
// {at: [along, across], e: [along, across], threaded}, a point on the ring seam and its direction away from the radial seam;
// where that seam is bolted, a nut and the end of a bolt stand there instead.
export function lastScrew(end, bosses) {
  const half = S.head + 0.6,
    // from the seated head's face to its end when the screw is out
    way = [
      [-half, S.land],
      [half, S.land],
      [half, S.land + S.rise + S.length + S.headHeight + 1],
      [-half, S.land + S.rise + S.length + S.headHeight + 1],
    ],
    meet = (a, b) =>
      [a, b].every((shape) =>
        shape.every((q, i) => {
          const r = shape[(i + 1) % shape.length],
            axis = [r[1] - q[1], q[0] - r[0]],
            on = (list) => list.map((x) => x[0] * axis[0] + x[1] * axis[1]);
          return Math.max(...on(a)) > Math.min(...on(b)) && Math.max(...on(b)) > Math.min(...on(a));
        }),
      ),
    stands = bosses.map(({ at, e, threaded }) => {
      // into the petal, away from the ring seam; on the side away from the radial seam the boss has a 45 degree ramp
      const point = (u, t) => [at[0] + u * e[0] - t * e[1], at[1] + u * e[1] + t * e[0]],
        [near, far, deep] = threaded ? [S.bossR, S.bossR + 7, S.boss + 0.4] : [5.5, 5.5, 13];
      return [point(-near, 0), point(far, 0), point(far, deep), point(-near, deep)];
    });
  let s = end - 12;
  while (
    s > 0 &&
    stands.some((b) =>
      meet(
        b,
        way.map(([u, t]) => [s + u, t]),
      ),
    )
  )
    s -= 0.5;
  return s;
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
const circle = (r, n = 48) =>
  Array.from({ length: n }, (_, i) => [r * Math.cos((TAU * i) / n), r * Math.sin((TAU * i) / n)]);
const cone = (z0, r0, z1, r1) =>
  hullPoints(
    [
      [z0, r0],
      [z1, r1],
    ].flatMap(([z, r]) =>
      Array.from({ length: 64 }, (_, i) => [r * Math.cos((TAU * i) / 64), r * Math.sin((TAU * i) / 64), z]),
    ),
  );
// The key turns a triangle that stands on the flat the screw is printed on. With that side given it
// reaches further out than a square or a hex: the key bears on it with three times the arm a 6 mm hex key has, and on flats instead of edges:
// calculated, it holds three times the torque that rounds off a hex socket. `grow` widens it for the key's hole.
const SIDES = [0, 1, 2].map((i) => -PI / 2 + (TAU * i) / 3);
const triangle = (grow, corner = S.corner, turn = 0) =>
  SIDES.flatMap((a) =>
    Array.from({ length: 7 }, (_, i) => {
      const at = a + PI / 3 + turn,
        reach = 2 * (S.flat + grow - corner),
        b = at + ((i - 3) / 6) * (TAU / 3);
      return [reach * Math.cos(at) + corner * Math.cos(b), reach * Math.sin(at) + corner * Math.sin(b)];
    }),
  );
// play: radial room in the petal's thread. The petals never change with it.
// `dots`: small pits in the end of the triangle, one in each corner, to tell the screws of the fit test apart.
export function screwSolid(play = S.play, dots = 0) {
  const extra = S.play - play,
    end = -S.headHeight,
    around = (r, a, z) => [r * Math.cos(a), r * Math.sin(a), z],
    knob = cone(-S.knob, S.head - 0.5, -S.knob + 0.5, S.head)
      .union(cylinder([0, 0, -S.knob + 0.49], [0, 0, 0.01], S.head, 64))
      .subtract(
        unionAll(
          [PI / 6, PI / 2, (5 * PI) / 6].map((a) =>
            cylinder(around(9.6, a, -S.knob - 1), around(9.6, a, -0.8), 2.5, 24),
          ),
        ),
      ),
    grip = hullPoints(
      [
        [end, -0.6],
        [end + 0.6, 0],
        [-S.knob + 0.01, 0],
      ].flatMap(([z, grow]) => triangle(grow, S.corner + grow).map(([x, y]) => [x, y, z])),
    );
  let head = grip.union(knob);
  if (dots)
    head = head.subtract(
      unionAll(
        SIDES.slice(0, dots).map((a) =>
          cylinder(around(3.7, a + PI / 3, end - 1), around(3.7, a + PI / 3, end + 0.8), 0.9, 16),
        ),
      ),
    );
  const under = cylinder([0, 0, 0], [0, 0, S.rise], S.head, 64).union(
      cone(S.rise, S.head, S.rise + (S.head - S.core - extra) / slope, S.core + extra),
    ),
    thread = threaded(2, S.length, (z, x) => Math.min(profile(x, extra), S.length - z + S.core - 0.4));
  return unionAll([head, under, thread]).trim([0, 1, 0], -S.flat);
}
// On the bed, lying on its flat, so that the pull runs along the layers.
export const screwPrint = ([x, y, z]) => [z, x, y];
// The key: a cup that slides over the triangle from behind, a neck, and a lever as long as one finger needs. Its hole is a
// star of two triangles, so it goes on every 60°. The cup just passes between the triangle and the shell, and the lever
// stands as close behind the head as the gussets allow: further back, one finger would tip the key off instead of turning it.
// The cup's rim lands on the knob and keeps it straight. The waist bends before the screw breaks. In the screw's frame, on
// the seated screw.
export const KEY = Object.freeze({
  play: 0.2, // between triangle and hole, on each side
  cup: 8.2, // radius
  gap: 0.4, // between the triangle's end and the hole's, so that the rim lands first
  floor: 1.2, // from the hole's end to the neck
  neck: 7, // radius
  back: 14.7, // from the knob's seat to the end of the key, where the lever is
  lever: { length: 42, waist: 6, tip: 6, thick: 5 },
});
export function keySolid() {
  const K = KEY,
    L = K.lever,
    end = -S.headHeight - K.gap,
    rim = -S.knob,
    round = (x, r, z0, z1) => cylinder([x, 0, z0], [x, 0, z1], r, 48),
    foot = end - K.floor,
    body = unionAll([
      round(0, K.cup, foot, rim),
      cone(foot - (K.cup - K.neck), K.neck, foot + 0.01, K.cup),
      round(0, K.neck, -K.back, foot),
      // the lever widens from its waist to a round end for the finger
      hullPoints(
        [
          [K.neck + 4, L.waist / 2],
          [L.length - L.tip, L.tip],
        ].flatMap(([x, r]) =>
          circle(r, 32).flatMap(([u, w]) => [
            [x + u, w, -K.back],
            [x + u, w, -K.back + L.thick],
          ]),
        ),
      ),
      hullPoints(
        [
          [0, K.neck - 0.5],
          [K.neck + 4, L.waist / 2],
        ].flatMap(([x, w]) =>
          [-w, w].flatMap((y) => [
            [x, y, -K.back],
            [x, y, -K.back + L.thick],
          ]),
        ),
      ),
    ]),
    // straight walls, so that the triangle bears over its whole height, and a flare at the mouth to find it: two hulls,
    // because one over both would run straight from the hole's end to the mouth
    flare = 0.5,
    wedge = (turn, ...rows) =>
      hullPoints(rows.flatMap(([z, grow]) => triangle(grow, S.corner + grow, turn).map(([x, y]) => [x, y, z]))),
    hole = [0, PI].flatMap((turn) => [
      wedge(turn, [end, K.play], [rim + 0.01, K.play]),
      wedge(turn, [rim - flare, K.play], [rim + 0.01, K.play + flare]),
    ]);
  return body.subtract(unionAll(hole));
}
// The petal's thread between z = a and b, with a 45° mouth at both ends that also takes the first layer's flare.
const MOUTH = S.core + S.play + 2.2;
const tap = (a, b) => {
  const mouth = (d) => MOUTH - d;
  return threaded(a - 0.5, b + 0.5, (z, x) => Math.max(profile(x, S.play), mouth(z - a), mouth(b - z)));
};
// For a plain M4 bolt in the same holes: a cone that fills the seat, and a plug for the mouth of the thread. The plug is no
// wider than that mouth, because the boss's foot is right beside it, and both are thin: at a ring seam of a deep dish the
// shell is so close that no bolt longer than 25 mm fits. `stands`: how far the plug stands out once it has found its place.
export const BUSH = Object.freeze({ hole: 2.25, out: 1, plug: 6.6, thick: 0.8, stands: 0.5, bolt: 25 });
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
    // as steep as the mouth, 45°
    plug: turned(
      cylinder([0, 0, 0], [0, 0, BUSH.thick], BUSH.plug, 64).union(
        cone(BUSH.thick - 0.01, BUSH.plug, BUSH.thick + BUSH.plug - S.core - 0.1, S.core + 0.1),
      ),
    ),
  };
}
// How far the screw's axis lies behind the shell's rear at a station where the rear climbs by `rise` along the seam.
export const screwDepth = (rise, radial) => (S.head + S.room) * Math.hypot(1, rise) + (radial ? 0 : 1.2);
// At a ring seam the shell falls toward the thread, on a deep dish by more than half of the boss's length: the highest axis
// whose bore stays out of the shell. rear(u, t): the shell's rear, u along the seam from the station, t into the threaded petal.
export function boreLevel(rear) {
  let level = Infinity;
  for (const [t, r] of [
    [S.boss, MOUTH],
    [S.boss - (MOUTH - S.outer - S.play), S.outer + S.play],
  ])
    for (let i = -8; i <= 8; i++) {
      const u = (i / 8) * r;
      level = Math.min(level, rear(u, t) - Math.sqrt(r * r - u * u) - 0.1);
    }
  return level;
}
// Pads reach this far across the seam. The petal is then cut at the seam in one go, wall and pads together: pads that end
// there by themselves leave slivers where two such faces meet.
const PAST = 1;
// One side of a station, as solids of the petal: {pad, seat, cut}. `pad` joins the flange, `seat` (room for the head, or
// for what stands out of the thread) is cut from flanges but never from the shell, `cut` goes through everything.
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
      // Toward print-up it closes over the roof of the head's room, and it is a little thicker than the seat needs: otherwise
      // loose tips and feather edges around that room would start in mid-air.
      const g = Math.max(depth, drop + R * k, drop + (S.head + 0.5) * k + (S.land + 0.5 / slope - wall) + 0.8),
        top = (S.head + 0.5) * Math.SQRT2 + 1.2;
      pad = loft(
        Array.from({ length: 7 }, (_, i) => {
          const u = up * (-R + ((R + top) * i) / 6);
          return [
            [-PAST, -g],
            [wall, -g],
            [wall + g, 0],
            [wall + g, 0.4],
            [-PAST, 0.4],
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
          [-PAST, S.land].map((t) =>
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
    // The cone runs on until it is as wide as the head's room: a flat step between them would print over air with many petals.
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
  let seat = null;
  let pad = cylinder(at(s, -PAST, z), at(s, S.boss, z), B, 64);
  // on a ring seam the boss lies along the layers: a ramp carries it at its lower end
  if (!radial)
    pad = pad.union(
      loft(
        [-PAST, S.boss].map((t) =>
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
    cut = cut.union(cylinder(at(s, S.boss - 0.3, z), at(s, S.boss + 20, z), MOUTH, 48));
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
    // Past the boss lies the flange's gusset, which has to make room, and on a deep dish the shell, which stays whole.
    const o = at(s, 0, z),
      n = at(s, -1, z).map((x, i) => x - o[i]);
    cut = cut.trim(n, n[0] * o[0] + n[1] * o[1] - S.boss - 0.05);
    seat = bore(MOUTH, S.boss - 0.2, MOUTH, S.boss + 20);
  }
  return { pad, seat, cut };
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
// petal through the seam into the other. The screw is turned until its thread lies in the petal's.
const seated = S.land + S.rise,
  turn = (-TAU * seated) / S.pitch;
export function screwPlace(f, i) {
  const { o, e, v } = f.frame,
    at = (s, t, z) => [o[0] + s * e[0] - t * v[0], o[1] + s * e[1] - t * v[1], z],
    put = turnedTo(at, f.stations[i], f.levels[i]),
    c = Math.cos(turn),
    n = Math.sin(turn);
  return ([x, y, z]) => put([c * x - n * y, n * x + c * y, z - seated]);
}
// The key on that screw, in the one of its six positions where the lever has the most room: behind the dish, a little toward
// the rim.
export function keyPlace(f, i) {
  const put = screwPlace(f, i),
    { e } = f.frame,
    turned = (k) => {
      const [c, s] = [Math.cos((TAU * k) / 6), Math.sin((TAU * k) / 6)];
      return ([x, y, z]) => put([c * x - s * y, s * x + c * y, z]);
    },
    from = put([0, 0, 0]),
    room = (k) => {
      const [x, y, z] = turned(k)([1, 0, 0]).map((v, j) => v - from[j]);
      return Math.sin(PI / 9) * (x * e[0] + y * e[1]) - Math.cos(PI / 9) * z;
    };
  return turned([0, 1, 2, 3, 4, 5].reduce((a, b) => (room(b) > room(a) ? b : a)));
}
