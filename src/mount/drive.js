// Geared elevation drive: a printed worm turns a gear sector cut into the back of the cheek. The worm cannot be driven
// backward by the dish (its lead angle is well under the friction angle), so the dish stays where the knob leaves it with
// no clamping force. 72 teeth to the full circle and one thread start make one turn of the knob 5 degrees.
//
// Model frame, as in cad/simple-mount.scad: elevation axis along X at (y 0, z axisZ), boresight +Y at elevation 0. The
// worm stands vertically behind the axis, beside the upright. This file works relative to the axis (z = 0 there).
//   sector  - teeth on the cheek's rear edge, same slab as the cheek (x 26..40), so it still prints flat
//   ear     - extends the upright backward and carries the housing on its x = 40 face
//   housing - a block with one vertical bore; the worm drops in from above, the sector enters through a window in front
//   worm    - worm and knob in one piece, printed knob down; an M6 bolt through it holds it in the housing
import { cylinder, hullPoints, loft, prism, revolve, unionAll } from '../core/solid.js';
const { PI, cos, sin, tan } = Math,
  deg = PI / 180;

const M = 1.65,
  TEETH = 72,
  WORM_D = 18;
export const DRIVE = {
  module: M,
  teeth: TEETH,
  flank: 32, // pressure angle in the worm's axial plane: the thread's underside prints at 58° from vertical, without support
  wormD: WORM_D,
  pitchR: (M * TEETH) / 2,
  tipR: (M * TEETH) / 2 + M,
  center: (M * TEETH) / 2 + WORM_D / 2,
  lead: PI * M,
  play: 0.25, // axial clearance between worm thread and sector teeth, both flanks together
  rootClear: 0.4, // sector tooth space beyond the worm's crest
  x: 33, // middle of the cheek slab
  range: [0, 90],
  stop: 1.5, // the hard stops act this many degrees beyond the range
  thread: [-11, 14.5], // worm thread, z; both ends taper to the core, the upper one so that it prints
  foot: { d: 12, z: [-15.5, -11], bore: 12.6 }, // lower bearing; its end face takes the dish's push downward
  journal: { d: 22.2, z: [22.5, 31], bore: 22.8 }, // upper bearing: wider than the thread, so the worm drops in from above
  knob: { d: 40, z: [39, 53], marks: 10 }, // high enough to pass over the sector's rim
  block: { x: [17.5, 40], y: [-96, -56], z: [-22, 30.6] }, // housing
  nose: { x: [19, 25.2], tip: -50, half: 3 }, // the pointer the scale is read at, and what the stop ribs hit
  gap: 0.8, // around the sector's rim and sides
  scale: { ticks: [50, 57], digits: 43.5 }, // radii on the sector's inner face
  screws: { y: -89.5, z: [-14, 20], slot: 1.2, depth: 11 }, // housing to ear, into inserts; slots let the mesh be set
  ear: { x: [40, 54], groove: 11.6 },
  bolt: 6,
  nut: 6.5, // lock nut pocket depth in the knob
};
const wormRoot = () => DRIVE.wormD / 2 - 1.25 * DRIVE.module;
export const degreesPerTurn = 360 / TEETH;
export const leadAngle = (Math.atan(DRIVE.lead / (PI * WORM_D)) * 180) / PI;

// The threaded length between z0 and z1 about the z axis, with a crest facing +x at z = 0. hand 1: right-hand. The thread
// is a trapezoid (its section in the axial plane) swept along the helix, joined to the core.
function thread(z0, z1, hand, steps = 48) {
  const D = DRIVE,
    t = tan(D.flank * deg),
    mid = D.wormD / 2,
    crest = mid + D.module,
    root = wormRoot(),
    half = (r) => D.lead / 4 - (r - mid) * t, // half the thread's axial width at r
    k0 = Math.floor((z0 / D.lead) * steps) - steps,
    k1 = Math.ceil((z1 / D.lead) * steps) + steps,
    rings = [];
  for (let k = k0; k <= k1; k++) {
    const a = (k / steps) * 2 * PI * hand,
      z = (k / steps) * D.lead;
    rings.push(
      [
        [root - 0.4, -half(root)],
        [root, -half(root)],
        [crest, -half(crest)],
        [crest, half(crest)],
        [root, half(root)],
        [root - 0.4, half(root)],
      ].map(([r, h]) => [r * cos(a), r * sin(a), z + h]),
    );
  }
  return loft(rings)
    .union(cylinder([0, 0, z0 - D.lead], [0, 0, z1 + D.lead], root - 0.3, 24))
    .intersect(cylinder([0, 0, z0 - 1], [0, 0, z1 + 1], crest + 1, 48));
}
// Worm axis frame -> model frame (relative to the elevation axis). The thread faces the sector at +y.
const onAxis = ([x, y, z]) => [DRIVE.x - y, x - DRIVE.center, z];
// Worm-axis frame -> model frame at elevation el, for a mount on the right, or on the left (the mirror image in x).
export const wormPlace = (el, left = false) => {
  const turn = spin(wormAngle(el, left ? 1 : -1)),
    flip = ([x, y, z]) => [-x, y, z];
  return left ? (q) => flip(onAxis(turn(flip(q)))) : (q) => onAxis(turn(q));
};
// Turn about the elevation axis by a degrees.
const tilt = (a) => {
  const c = cos(a * deg),
    s = sin(a * deg);
  return ([x, y, z]) => [x, c * y - s * z, s * y + c * z];
};
// Worm rotation (degrees about its own axis) that follows the sector to elevation el, for a thread of the given hand.
// The teeth at the back move down as the dish rises; a right-hand thread turned clockwise from above lifts them.
export const wormAngle = (el, hand = -1) => el * DRIVE.teeth * hand;
const spin = (a) => {
  const c = cos(a * deg),
    s = sin(a * deg);
  return ([x, y, z]) => [c * x - s * y, s * x + c * y, z];
};

// One tooth space, with exactly the shape a hob the size of the worm would cut: the region the worm's thread passes
// through as that space rolls past it. Take a point of the sector at depth x and radius r. When it stands `b` degrees past
// the contact point it lies at a known place beside the worm, so the turn at which each flank of the thread reaches it
// follows directly; the extremes over all b are the two sides of the tooth space there.
function toothSpace(hand) {
  const D = DRIVE,
    t = tan(D.flank * deg),
    mid = D.wormD / 2,
    crest = mid + D.module + D.rootClear,
    pitch = PITCH,
    outer = D.tipR + 0.8,
    rows = 7,
    ring = (x) => {
      const dx = D.x - x,
        floor = D.center - Math.sqrt(crest ** 2 - dx ** 2) + 0.002,
        lo = [],
        hi = [];
      for (let j = 0; j <= rows; j++) {
        const r = floor + ((outer - floor) * j) / rows;
        let a = Infinity,
          e = -Infinity;
        for (let b = -20; b <= 20; b += 0.125) {
          const y = D.center - r * cos(b * deg),
            z = -r * sin(b * deg),
            rho = Math.hypot(y, dx);
          if (rho > crest) continue;
          const h = D.lead / 4 + D.play / 2 - (rho - mid) * t,
            mean = (hand * D.lead * Math.atan2(dx, y)) / (2 * PI) - z;
          a = Math.min(a, b - ((mean + h) * pitch) / D.lead);
          e = Math.max(e, b - ((mean - h) * pitch) / D.lead);
        }
        lo.push([r, a]);
        hi.push([r, e]);
      }
      // from the middle of the floor out along one flank and back along the other: every point sees the first one
      const at = ([r, a]) => [x, -r * cos(a * deg), -r * sin(a * deg)];
      return [at([floor, (lo[0][1] + hi[0][1]) / 2]), ...hi.map(at), ...lo.reverse().map(at)];
    };
  return loft([25, 27, 29, 31, 33, 35, 37, 39, 41].map(ring));
}
const PITCH = 360 / TEETH;
// Tooth spaces the sector needs, counted from the contact point at elevation 0: every one the worm's thread can reach
// between the stops. The sector's end faces run down the middle of the outermost spaces, so no sliver of a tooth is left.
export const toothSpaces = () => {
  const D = DRIVE,
    reach = (Math.max(...D.thread.map(Math.abs)) / D.pitchR / deg) * 1.02 + D.stop;
  return [Math.floor((-D.range[1] - reach) / PITCH), Math.ceil((-D.range[0] + reach) / PITCH)];
};
// Sector angles in the cradle frame, measured like elevation: the contact point is at 180 - el.
export const sectorSpan = () => toothSpaces().map((k) => 180 + k * PITCH);
const polar = (r, a) => [r * cos(a * deg), r * sin(a * deg)];
const arc = (r, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => polar(r, a0 + ((a1 - a0) * i) / n));
// Slab parallel to the YZ plane from a (y, z) polygon, listed either way round.
const area = (poly) => poly.reduce((s, [a, b], i) => s + a * poly.at(i - 1)[1] - b * poly.at(i - 1)[0], 0);
const slab = (poly, x0, x1) =>
  prism(area(poly) < 0 ? poly : [...poly].reverse(), x0, x1).transform(([a, b, c]) => [c, a, b]);

// The nose's upper or lower flank from its tip outward, sloped 45 degrees so that it prints without support: (y, z).
const noseFlank = (up) => [0, 5.5].map((d) => [DRIVE.nose.tip - d, (up ? 1 : -1) * (DRIVE.nose.half + d)]);

// Engraved digits: seven-segment strokes, h tall, centered, in a plane given by `at` (text x, text y, depth -> model).
const SEGMENTS = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg'];
function digits(text, h, at, depth, w = 0.9) {
  const b = h * 0.5,
    bar = (x0, y0, x1, y1) => [
      [x0 - w / 2, y0 - w / 2],
      [x1 + w / 2, y0 - w / 2],
      [x1 + w / 2, y1 + w / 2],
      [x0 - w / 2, y1 + w / 2],
    ],
    seg = {
      a: bar(0, h, b, h),
      b: bar(b, h / 2, b, h),
      c: bar(b, 0, b, h / 2),
      d: bar(0, 0, b, 0),
      e: bar(0, 0, 0, h / 2),
      f: bar(0, h / 2, 0, h),
      g: bar(0, h / 2, b, h / 2),
    },
    step = b + 1.9,
    x0 = -((text.length - 1) * step + b) / 2;
  return [...text].flatMap((c, i) =>
    [...SEGMENTS[c]].map((k) => prism(seg[k], -depth, 1).transform(([x, y, z]) => at(x + x0 + i * step, y - h / 2, z))),
  );
}

// The sector (cradle frame), to be joined to the cheek: teeth, degree scale and the two stop ribs. It is the cheek's own
// slab, so everything prints flat: teeth in the layer plane, scale and ribs on top.
// `mirror`: the part will be mirrored for a left-hand mount, so its digits are cut reversed here.
export function sector(hand, mirror = false) {
  const D = DRIVE,
    [k0, k1] = toothSpaces(),
    [a0, a1] = sectorSpan(),
    n = 4 * (k1 - k0),
    [x0, x1] = [26, 40],
    foot = 0.6; // first-layer chamfer, as on the cheek
  const outline = (r, k) => [...arc(r, a0 + k, a1 - k, n), [0, 0]];
  const [lo, hi] = D.range,
    turned = (pts, a) => pts.map(([y, z]) => tilt(a)([0, y, z]).slice(1)),
    // A stop rib's near face is the nose's own flank, turned back to where it stands when the stop acts: they meet flat.
    rib = (up, el) => {
      const face = turned(noseFlank(up), -el);
      return slab([...face, ...turned(face, up ? -4.5 : 4.5).reverse()], D.nose.x[0] + 0.5, x0 + 1);
    };
  const body = unionAll([
    slab(outline(D.tipR, 0), x0, x1 - foot),
    slab(outline(D.tipR - foot, 0.6), x1 - foot - 0.01, x1),
    rib(false, lo - D.stop),
    rib(true, hi + D.stop),
  ]);
  const space = toothSpace(hand),
    cuts = [];
  for (let k = k0; k <= k1; k++) cuts.push(space.transform(tilt(k * PITCH)));
  for (let el = lo; el <= hi; el += 5) {
    const turn = tilt(180 - el),
      ten = el % 10 === 0,
      w = ten ? 0.6 : 0.4,
      [r0, r1] = D.scale.ticks;
    // built at angle 0 (along +y), then turned to its place
    cuts.push(
      slab(
        [
          [ten ? r0 - 1.5 : r0 + 2, -w],
          [r1, -w],
          [r1, w],
          [ten ? r0 - 1.5 : r0 + 2, w],
        ],
        x0 - 1,
        x0 + 0.6,
      ).transform(turn),
    );
    // digits read from the open side (looking along +x), upright when their mark stands at the pointer
    if (ten)
      cuts.push(...digits(String(el), 4.6, (x, y, z) => turn([x0 - z, D.scale.digits + (mirror ? -x : x), -y]), 0.6));
  }
  return body.subtract(unionAll(cuts));
}

// The worm with its knob (worm axis frame, z = 0 level with the elevation axis).
export function worm(hand, mirror = false) {
  const D = DRIVE,
    [z0, z1] = D.thread,
    J = D.journal,
    F = D.foot,
    K = D.knob,
    root = wormRoot(),
    crest = D.wormD / 2 + D.module,
    c = crest - root;
  const threads = thread(z0, z1, hand).intersect(
    revolve([
      // both tapers start inside the core, so no face lies on its surface and no thread root shows past its end
      [0, z0 + 0.3],
      [root - 0.3, z0 + 0.3],
      [crest, z0 + 0.3 + c * 0.6],
      [crest, z1 - c],
      [root - 0.3, z1 + 0.3],
      [0, z1 + 0.3],
    ]),
  );
  const [kz, top] = K.z,
    r = K.d / 2;
  // foot bearing, core, upper bearing, neck, knob; cones where a step would overhang (it prints knob down)
  let body = unionAll([
    threads,
    revolve(
      [
        [0, F.z[0]],
        [F.d / 2 - 0.5, F.z[0]],
        [F.d / 2, F.z[0] + 0.5],
        [F.d / 2, F.z[1] - 0.01],
        [root, F.z[1]],
        [root, J.z[0]],
        [J.d / 2, J.z[0]],
        [J.d / 2, J.z[1]],
        [root + 1, J.z[1] + J.d / 2 - root - 1],
        [root + 1, kz],
        [r - 1.2, kz],
        [r, kz + 1.2],
        [r, top - 0.8],
        [r - 0.8, top],
        [0, top],
      ],
      96,
    ),
  ]);
  // Grip flutes, ten of them: one flute is half a degree. The degrees 0 to 4 are cut beside every second one. They run
  // counterclockwise so that the reading climbs as the knob is turned clockwise, which raises the dish.
  const cuts = [],
    step = 360 / K.marks,
    way = mirror ? -1 : 1;
  for (let i = 0; i < K.marks; i++) {
    const a = 180 + way * i * step, // the pointer stands behind the knob
      [fx, fy] = polar(r + 3.4, a + step / 2),
      [px, py] = polar(r - 3.4, a),
      long = i % 2 === 0;
    cuts.push(cylinder([fx, fy, kz - 1], [fx, fy, top + 1], 5.4, 24));
    cuts.push(
      hullPoints(
        [-0.45, 0.45].flatMap((w) =>
          [long ? r - 3.6 : r - 2.6, r + 1].flatMap((q) => [top - 0.6, top + 1].map((z) => spin(a)([q, w, z]))),
        ),
      ),
    );
    if (long)
      cuts.push(...digits(String(i / 2), 4.4, (x, y, z) => spin(a)([r - 7 + y, mirror ? x : -x, top + z]), 0.6));
  }
  // M6 bore, and a pocket for the lock nut in the knob's top
  cuts.push(cylinder([0, 0, F.z[0] - 1], [0, 0, top + 1], 3.3, 24));
  cuts.push(hullPoints(hex(10.3).flatMap(([x, y]) => [top - D.nut, top + 1].map((z) => [x, y, z]))));
  // its ceiling (it prints upside down) steps in over a slot and a square, one layer pair each, so it is only bridges
  const [r6] = hex(10.3)[0],
    in6 = r6 - 3.3 / Math.sqrt(3);
  for (const [outline, k] of [
    [
      [
        [in6, -3.3],
        [r6, 0],
        [in6, 3.3],
        [-in6, 3.3],
        [-r6, 0],
        [-in6, -3.3],
      ],
      1,
    ],
    [
      [
        [3.3, -3.3],
        [3.3, 3.3],
        [-3.3, 3.3],
        [-3.3, -3.3],
      ],
      2,
    ],
  ])
    cuts.push(prism(outline, top - D.nut - 0.4 * k, top - D.nut + 0.01));
  return body.subtract(unionAll(cuts));
}
const hex = (af) => Array.from({ length: 6 }, (_, i) => polar(af / Math.sqrt(3), 60 * i));

// The housing (z = 0 level with the elevation axis): a block with one vertical bore. The sector passes through an arc cut
// out of its front, and the nose beside it carries the pointer.
export function housing(insertPilot) {
  const D = DRIVE,
    B = D.block,
    N = D.nose,
    [bx0, bx1] = B.x,
    [by0, by1] = B.y,
    [bz0, bz1] = B.z,
    c = 2,
    at = [D.x, -D.center],
    vertical = (r, z0, z1, n = 72) => cylinder([...at, z0], [...at, z1], r, n);
  const footprint = [
    [bx0 + c, by0],
    [bx1, by0],
    [bx1, by1],
    [bx0, by1],
    [bx0, by0 + c],
  ];
  // knob pointer: a post behind the knob
  const post = hullPoints([
    ...[bz1 - 1, D.knob.z[1]].flatMap((z) => [
      [D.x - 4, by0, z],
      [D.x + 4, by0, z],
      [D.x + 4, by0 + 2.5, z],
      [D.x - 4, by0 + 2.5, z],
    ]),
    ...[bz1 - 1, D.knob.z[1]].map((z) => [D.x, by0 + 5.5, z]),
  ]);
  const body = unionAll([
    prism(footprint, bz0, bz1),
    slab(
      [
        [by1 - 1, -(N.half + (N.tip - by1))],
        [N.tip, -N.half],
        [N.tip, N.half],
        [by1 - 1, N.half + (N.tip - by1)],
      ],
      ...N.x,
    ),
    post,
  ]);
  const cuts = [
    vertical(D.journal.bore / 2, D.foot.z[1] - 0.3, bz1 + 1),
    vertical(D.foot.bore / 2, D.foot.z[0], bz1),
    vertical(3.3, bz0 - 1, bz1),
    cylinder([25.2, 0, 0], [bx1 + 1, 0, 0], D.tipR + D.gap, 180), // the sector's path
    // and on up beside the bore: what is left there would begin in mid-air. The bore still holds the worm's far side, and
    // the groove in the upright its near one
    slab(
      [
        [-D.center + Math.sqrt((D.journal.bore / 2) ** 2 - (D.x - 25.2) ** 2) - 0.1, 0],
        [by1 + 1, 0],
        [by1 + 1, bz1 + 1],
        [-D.center + Math.sqrt((D.journal.bore / 2) ** 2 - (D.x - 25.2) ** 2) - 0.1, bz1 + 1],
      ],
      25.2,
      bx1 + 1,
    ),
    // pointer line across the nose
    slab(
      [
        [N.tip - 4, -0.5],
        [N.tip + 1, -0.5],
        [N.tip + 1, 0.5],
        [N.tip - 4, 0.5],
      ],
      N.x[0] - 1,
      N.x[0] + 0.8,
    ),
    // heat-set insert pilots from the ear's side, with a pointed roof
    ...D.screws.z.map((z) =>
      hullPoints(
        [bx1 - D.screws.depth, bx1 + 1].flatMap((x) => [
          ...Array.from({ length: 24 }, (_, i) => polar(insertPilot / 2, i * 15)).map(([y, h]) => [
            x,
            D.screws.y + y,
            z + h,
          ]),
          [x, D.screws.y, z + insertPilot / Math.SQRT2],
        ]),
      ),
    ),
  ];
  return body.subtract(unionAll(cuts));
}

// What the upright gains: the ear that carries the housing (add), and the worm's groove and the housing screw slots (cut).
export function ear(screwClear) {
  const D = DRIVE,
    [x0, x1] = D.ear.x,
    B = D.block,
    foot = 0.6,
    side = (g) => [
      ...arc(38 - g, 90, 270, 24),
      [B.y[0] + 6, B.z[0] + g],
      [B.y[0] + g, B.z[0] + 6],
      [B.y[0] + g, B.z[1] - 6],
      [B.y[0] + 6, B.z[1] - g],
    ];
  const pts = (g, x) => side(g).map(([y, z]) => [x, y, z]);
  return {
    add: hullPoints([...pts(foot, x0), ...pts(0, x0 + foot), ...pts(0, x1 - 1.5), ...pts(1.5, x1)]),
    cut: [
      // the worm's groove: clear of a circle around the worm, with 45° sides and a ceiling narrow enough to bridge
      prism(
        [
          [D.x, -D.ear.groove * Math.SQRT2],
          [D.x + D.ear.groove, -D.ear.groove * (Math.SQRT2 - 1)],
          [D.x + D.ear.groove, D.ear.groove * (Math.SQRT2 - 1)],
          [D.x, D.ear.groove * Math.SQRT2],
        ].map(([x, y]) => [x, y - D.center]),
        B.z[0] - 30,
        B.z[1] + 30,
      ),
      ...D.screws.z.map((z) =>
        hullPoints(
          [x0 - 1, x1 + 1].flatMap((x) =>
            [-1, 1].flatMap((k) =>
              Array.from({ length: 24 }, (_, i) => polar(screwClear / 2, i * 15)).map(([y, h]) => [
                x,
                D.screws.y + k * D.screws.slot + y,
                z + h,
              ]),
            ),
          ),
        ),
      ),
    ],
  };
}
