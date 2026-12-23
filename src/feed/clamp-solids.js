// The parts that hold a round feed and set its angle: the skew collar under the crown, the pointer ring on the feed, and
// the quarter-wave cartridge with its index ring. The rings and the cartridge are built in their print frame, on the bed
// at z = 0; the collar is part of the crown.
import { cylinder, prism, revolve, box, hullPoints, unionAll, subtractAll } from '../core/solid.js';
import { rz, rad } from '../core/scene.js';
import { teardrop } from './sockets.js';
import { engraving, onWall, onFace, skewScale, scaleNumbers, textWidth } from './engrave.js';
import { feedDiameter, feedProblem, polarizerMark, MARKS } from './polarization.js';
import { layoutOf } from './optics.js';
import { CROWN } from './leg-size.js';

// Clamp: a ring split by a slit, with two ears drawn together by one M3 screw. `clear` on the diameter.
export const CLAMP = {
  clear: 0.4,
  wall: 3.2,
  slit: 2,
  ear: 6,
  reach: 8.5,
  bolt: 4.3,
  hole: 1.7,
  nutAF: 5.8,
  nutDepth: 2.6,
  screw: 'M3 × 16 socket head',
};
const ringOf = (r0, r1, z0, z1, n = 128) =>
  revolve(
    [
      [r0, z0],
      [r1, z0],
      [r1, z1],
      [r0, z1],
    ],
    n,
  );
const turned = (s, a) => (a ? s.transform((q) => rz(q, a)) : s);
// Ears for a clamp whose wall ends at radius r, at angle `at`, between z0 and z1; and what is cut out of them.
function ears(r, at, z0, z1) {
  const half = CLAMP.slit / 2 + CLAMP.ear,
    out = r + CLAMP.reach;
  return turned(
    prism(
      [
        [r - 1.6, -half],
        [out - 1, -half],
        [out, 1 - half],
        [out, half - 1],
        [out - 1, half],
        [r - 1.6, half],
      ],
      z0,
      z1,
    ),
    at,
  );
}
function earCuts(r, rBore, at, slitZ, top, boltZ) {
  const half = CLAMP.slit / 2 + CLAMP.ear,
    x = r + CLAMP.bolt,
    inner = Math.max(0, rBore - 3);
  return [
    box(
      [(inner + r + CLAMP.reach + 1) / 2, 0, (slitZ + top + 1) / 2],
      [(r + CLAMP.reach + 1 - inner) / 2, CLAMP.slit / 2, (top + 1 - slitZ) / 2],
    ),
    teardrop([x, -half - 1, boltZ], [x, half + 1, boltZ], CLAMP.hole, [0, 0, 1]),
    cylinder([x, half - CLAMP.nutDepth, boltZ], [x, half + 1, boltZ], CLAMP.nutAF / Math.sqrt(3), 6),
  ].map((s) => turned(s, at));
}

// SKEW COLLAR, printed onto the underside of the crown: a solid floor with the cable's hole, then a split cup around the
// feed. The scale runs around the cup's rim.
//   seat   depth of the step the feed's back rests on     grip   how much of the feed the cup holds
//   edge   how far inside the crown's edge the collar starts, at most     ring   height of the pointer ring
export const COLLAR = { seat: 7, cable: 6, grip: 18, edge: 2, ring: 8 };
// The zero of every skew scale lies along the dish's x axis, which is level on the PETAL mount: on whichever side of
// the axis is farther from a leg. Clamp ears go midway between legs, as near to the opposite side as that allows.
export function skewAxes(g) {
  const gap = (a) => Math.min(...g.legs.map((l) => Math.abs(Math.atan2(Math.sin(a - l.angle), Math.cos(a - l.angle))))),
    zero = gap(Math.PI) > gap(0) + 1e-9 ? Math.PI : 0,
    between = g.legs.map((_, i) => g.phase + ((i + 0.5) * 2 * Math.PI) / g.legCount),
    off = (a) => Math.abs(Math.atan2(Math.sin(a - zero - Math.PI), Math.cos(a - zero - Math.PI)));
  return { zero, ear: between.reduce((best, a) => (off(a) < off(best) - 1e-9 ? a : best)) };
}
// Depths below the crown's lower face. `below(r)`: the depth at which the legs have come down to radius r; anything as wide
// as r has to start deeper, unless it stands between two legs.
export function collarLayout(p, g, below) {
  const bore = (feedDiameter(p) + CLAMP.clear) / 2,
    outer = bore + CLAMP.wall,
    base = Math.min(Math.max(outer, CROWN.flare), g.crownRadius - COLLAR.edge),
    start = outer > base ? Math.max(0, Math.ceil(below(outer + 1.5) - (outer - base))) : 0,
    seat = Math.max(COLLAR.seat, outer > base ? start + (outer - base) - 0.5 : 0),
    // the pointer ring below turns with the feed, so its ears pass the legs
    height = Math.ceil(Math.max(seat + COLLAR.grip, below(outer + CLAMP.reach + 1.5)));
  return { bore, outer, base, start, seat, height, crownRadius: g.crownRadius, ...skewAxes(g) };
}
// The collar in the crown's frame: what it adds below the crown, and what is cut out of the two together.
export function collarParts(c) {
  const { base, start, outer, bore, seat, height: H } = c,
    // built with depth as z, so angles turn the other way until it is turned over
    over = (s) => s.transform(([x, y, z]) => [x, -y, -z]),
    ear = -c.ear,
    zero = -c.zero,
    round = (pts) => revolve(pts, 128),
    edge = c.crownRadius - COLLAR.edge,
    reach = outer + CLAMP.reach + 1;
  const cup = round([
      [0, -0.5],
      [base, -0.5],
      [base, start],
      [outer, start + Math.abs(outer - base)],
      [outer, H],
      [0, H],
    ]),
    // the ears grow out of the crown's edge at 45 degrees, so nothing under them needs support
    cone = round([
      [0, -0.5],
      [edge - 0.5, -0.5],
      [Math.max(reach, edge), Math.max(reach, edge) - edge],
      [Math.max(reach, edge), H],
      [0, H],
    ]);
  return {
    add: over(cup.union(ears(outer, ear, -0.5, H).intersect(cone))),
    cuts: [
      cylinder([0, 0, seat], [0, 0, H + 1], bore, 128),
      ...earCuts(outer, bore, ear, seat + 0.6, H, H - 6),
      skewScale(outer, H, zero, true),
      ...scaleNumbers(outer).map((d) =>
        engraving(String(d), 4, onWall(outer, zero - rad(d), H - 7, true), { width: 0.9, vee: true }),
      ),
    ].map(over),
  };
}
// A pointer on a ring: a raised wedge at angle 0 whose tip is at the top.
const wedge = (r0, r1, H) =>
  hullPoints(
    [r0, r1].flatMap((r) => [
      [r, -3.2, 0],
      [r, 3.2, 0],
      [r, 3.2, 1],
      [r, -3.2, 1],
      [r, 0.3, H],
      [r, -0.3, H],
    ]),
  );
const probeText = (r, z, height) =>
  engraving('PROBE', height, onWall(r, (textWidth('PROBE', height) / 2 + 5) / r, z), { width: 0.8, vee: true });
// POINTER RING: clamps on the feed against the collar's rim. It shows the probe's direction on the scale, and it is the
// stop that brings the feed back to the same height after it has been turned.
export function pointerBody(c) {
  const H = COLLAR.ring;
  return subtractAll(
    ringOf(c.bore, c.outer, 0, H)
      .union(ears(c.outer, Math.PI, 0, H))
      .union(wedge(c.outer - 0.6, c.outer + 1.4, H)),
    [...earCuts(c.outer, c.bore, Math.PI, -1, H, H / 2), probeText(c.outer, 1.9, 4.2)],
  );
}

// QUARTER-WAVE CARTRIDGE. The sleeve and slab stand in the feed's throat; the flange outside the mouth turns inside the
// index ring, which is clamped on the feed with its pointer on the probe. Two spring fingers in the flange click into
// eight notches in the ring.
export const INDEX = {
  flange: 3,
  play: 0.4,
  gap: 0.35,
  wall: 2.8,
  lip: 0.9,
  clamp: 9,
  finger: 2,
  slot: 1.2,
  bump: 1.6,
};
export function indexLayout(p) {
  const feed = feedDiameter(p);
  const problem = feedProblem(p);
  if (problem) throw problem;
  const bore = (feed + CLAMP.clear) / 2,
    outer = bore + CLAMP.wall,
    flange = Math.max(feed / 2 + 1.5, p.throatDiameter / 2 + 9),
    chamber = flange + INDEX.gap,
    rim = Math.max(chamber + INDEX.wall, outer),
    clamp = Math.max(INDEX.clamp, rim - outer + 3),
    front = INDEX.flange + INDEX.play + INDEX.lip + INDEX.gap + 0.6,
    ear = Math.max(outer, rim - 4);
  return {
    bore,
    outer,
    flange,
    chamber,
    rim,
    clamp,
    // how far the ring stands in front of the feed's mouth
    front,
    height: clamp + front,
    ear,
    // the corners of the ears, the farthest points from the feed's axis
    reach: Math.hypot(ear + CLAMP.reach, CLAMP.slit / 2 + CLAMP.ear - 1),
    notch: chamber - 0.9,
  };
}
export function indexRingBody(q) {
  const lipZ = q.clamp + INDEX.flange + INDEX.play,
    lipR = q.flange - INDEX.lip,
    H = q.height;
  const body = revolve(
    [
      [q.bore, 0],
      [q.outer, 0],
      ...(q.rim > q.outer + 0.01 ? [[q.outer, q.clamp - (q.rim - q.outer)]] : []),
      [q.rim, q.clamp],
      [q.rim, H],
      [q.bore, H],
    ],
    128,
  );
  // The room the flange turns in. Cut last: around a small feed the clamp is narrower than the flange, and the pointer
  // would otherwise reach into it.
  const chamber = revolve(
    [
      [0, q.clamp],
      [q.chamber, q.clamp],
      [q.chamber, lipZ],
      [lipR, H - 0.6],
      [lipR, H + 1],
      [0, H + 1],
    ],
    128,
  );
  const cuts = [
    chamber,
    ...earCuts(q.ear, q.bore, Math.PI, -1, H, q.clamp / 2),
    // the notches: at every eighth of a turn from the pointer
    ...Array.from({ length: 8 }, (_, i) =>
      turned(cylinder([q.notch, 0, q.clamp], [q.notch, 0, lipZ], INDEX.bump + 0.2, 32), (i * Math.PI) / 4),
    ),
    box([(lipR + q.rim) / 2 + 1, 0, H], [(q.rim - lipR) / 2 + 3, 0.5, 0.7]),
  ];
  cuts.push(probeText(q.rim, q.clamp + 0.8, 3.6));
  return subtractAll(
    body
      .union(ears(q.ear, Math.PI, 0, q.clamp).subtract(cylinder([0, 0, -1], [0, 0, H], q.bore + 0.4, 96)))
      .union(wedge(q.outer - 0.6, q.rim + 1.4, H)),
    cuts,
  );
}
export function cartridgeBody(p, q, d) {
  const F = INDEX.flange,
    R = d.sleeveOuter / 2,
    Ri = R - d.wall,
    top = F + d.total,
    m = Ri + d.wall / 2;
  let s = revolve(
    [
      [Ri, 0],
      [q.flange - 1, 0],
      [q.flange, 1],
      [q.flange, F],
      [R, F],
      [R, top],
      [Ri, top],
    ],
    128,
  );
  // The slab, in the x-z plane. Each V opens to the sleeve, so the lower one closes upward at under 45 degrees.
  s = s.union(
    prism(
      [
        [-Ri, F],
        [0, F + d.notch],
        [Ri, F],
        [m, F],
        [m, top],
        [Ri, top],
        [0, top - d.notch],
        [-Ri, top],
        [-m, top],
        [-m, F],
      ],
      -d.slab / 2,
      d.slab / 2,
    )
      .transform(([x, y, z]) => [x, z, y])
      .intersect(cylinder([0, 0, 0], [0, 0, top], m, 128)),
  );
  const inner = q.flange - INDEX.finger,
    slot = inner - INDEX.slot,
    span = Math.min(rad(85), 22 / (q.flange - 1)),
    end = 2.6 / q.flange,
    cuts = [];
  // Spring fingers: a slot behind each and a gap at its tip leave an arc, fixed at one end, with the bump near the other.
  for (const at of [0, Math.PI]) {
    const wedgeOf = (a0, a1) =>
      hullPoints(
        [a0, (a0 + a1) / 2, a1].flatMap((a) =>
          [0, 1.6 * q.flange].flatMap((r) => [
            [r * Math.cos(at + a), r * Math.sin(at + a), -1],
            [r * Math.cos(at + a), r * Math.sin(at + a), F + 1],
          ]),
        ),
      );
    cuts.push(
      ringOf(slot, inner, -1, F + 1, 128).intersect(wedgeOf(-span, end + 1.4 / q.flange)),
      ringOf(slot, q.flange + 1, -1, F + 1, 128).intersect(wedgeOf(end, end + 1.4 / q.flange)),
    );
    s = s.union(
      turned(
        cylinder([q.notch, 0, 0], [q.notch, 0, F], INDEX.bump, 32).intersect(ringOf(inner, q.flange + 2, 0, F)),
        at,
      ),
    );
  }
  const band = [R + 0.5, slot - 0.5],
    letters = Math.min(5, band[1] - band[0] - 0.3),
    foot = (band[0] + band[1] - letters) / 2,
    layout = layoutOf(p);
  // Letters on the front of the flange, which prints on the bed. The one at the ring's pointer names the setting.
  for (const setting of Object.keys(MARKS)) {
    const { text, mouth } = polarizerMark(layout, 'cartridge', setting);
    for (const half of [0, Math.PI])
      cuts.push(engraving(text, letters, onFace(foot, rad(mouth) + half, 0, true), { width: 0.7 }));
  }
  // two holes to turn it by, with a pen or a hex key
  for (const x of [-1, 1]) {
    const r = (x * (band[0] + band[1])) / 2;
    cuts.push(cylinder([r, 0, -1], [r, 0, F + 1], Math.min(2.5, (band[1] - band[0]) / 2), 24));
  }
  return subtractAll(s, cuts);
}
