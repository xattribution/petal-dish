// The polarizer disc on the rod carrier: a sheet of plastic with copper strips on the feed's side and foil on the back,
// an index plate behind the foil, and the stem of the carrier they turn against. Each is built in its print frame, on the
// bed at z = 0; the stem in the carrier's frame.
import { cylinder, prism, revolve, box, hullPoints, unionAll, subtractAll } from '../core/solid.js';
import { rz, rad } from '../core/scene.js';
import { stockLength } from '../core/params.js';
import { engraving, onFace, faceScale } from './engrave.js';
import { STRIPS, polarizerMark, MARKS } from './polarization.js';

export const DISC = {
  rib: { width: 0.8, height: 0.4 }, // beside each strip, to lay the tape against
  screwAt: 8, // two M3 screws hold the plate to the disc
  nutAF: 5.7,
  nutDepth: 2.6,
  pivot: 2.3, // radius of the M4 hole
  hub: 14.6, // radius of the notched end of the stem
  hubHeight: 6.4,
  stem: 9,
  finger: { inner: 15, thick: 2.2, height: 5, length: 23, slot: 1.2, bump: 1.7, at: 15.6 },
  notch: 1.9,
  pointer: 20.8, // radius of the fin's tip; the scale starts there, the letters stand outside it
  scale: 21.4,
  letters: { foot: 27.6, height: 5 },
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
// Heights of the stack, from the strips up: plastic, plate, stem. The plate is as thick as an M3 screw of stock length
// needs, so its nut is flush and full of thread.
export function discStack(d) {
  const screw = stockLength(d.plastic + 3.8);
  return {
    outer: d.radius + STRIPS.lip,
    screw,
    plate: screw + 0.2 - d.plastic,
    total: screw + 0.2,
    // layer height that makes the plastic a whole number of layers
    layer: d.plastic / Math.max(2, Math.round(d.plastic / 0.2)),
  };
}
// Printed foil side down. Strips run along x, one of them through the middle.
export function stripDiscBody(d, stack) {
  const R = stack.outer,
    t = d.plastic,
    { width, height } = DISC.rib,
    count = Math.floor((R - 1) / d.pitch),
    ribs = [];
  for (let i = -count - 1; i <= count; i++) {
    const y = i * d.pitch + d.strip / 2 + width / 2,
      half = Math.sqrt(Math.max(0, (R - 0.4) ** 2 - (Math.abs(y) + width / 2) ** 2));
    if (half > 4) ribs.push(box([0, y, t + height / 2 - 0.05], [half, width / 2, height / 2 + 0.05]));
  }
  const holes = [
    cylinder([0, 0, -1], [0, 0, t + 1], DISC.pivot, 32),
    // the bolt heads bear on the tape, not on the ribs
    cylinder([0, 0, t], [0, 0, t + 1], 5.2, 48),
  ];
  for (const x of [-DISC.screwAt, DISC.screwAt])
    holes.push(cylinder([x, 0, -1], [x, 0, t + 1], 1.7, 24), cylinder([x, 0, t], [x, 0, t + 1], 3.6, 32));
  return subtractAll(cylinder([0, 0, 0], [0, 0, t], R, 160).union(unionAll(ribs)), holes);
}
// Printed foil side down, marks up. Its x axis is the strips' direction, set by the two screws.
export function indexPlateBody(stack) {
  const R = stack.outer,
    P = stack.plate,
    F = DISC.finger,
    outer = F.inner + F.thick,
    top = P + F.height,
    span = F.length / (F.inner + F.thick / 2),
    root = 5 / outer,
    end = 2.4 / outer,
    gap = 1.5 / outer;
  const sector = (a0, a1) =>
    hullPoints(
      Array.from({ length: 5 }, (_, i) => a0 + ((a1 - a0) * i) / 4).flatMap((a) =>
        [0, 1.4 * R].flatMap((r) => [
          [r * Math.cos(a), r * Math.sin(a), -1],
          [r * Math.cos(a), r * Math.sin(a), top + 1],
        ]),
      ),
    );
  let s = cylinder([0, 0, 0], [0, 0, P], R, 160);
  const cuts = [cylinder([0, 0, -1], [0, 0, P + 1], DISC.pivot, 32)],
    fingers = [];
  for (const at of [Math.PI / 2, -Math.PI / 2]) {
    fingers.push(
      ringOf(F.inner, outer, 0, top).intersect(sector(at - span - root, at + end)),
      turned(
        cylinder([F.at, 0, 0], [F.at, 0, top], F.bump, 32).intersect(cylinder([0, 0, 0], [0, 0, top], outer, 96)),
        at,
      ),
    );
    // free the finger from the plate on both sides and at its tip
    cuts.push(
      ringOf(F.at - F.bump - 0.6, F.inner, -1, P + 1).intersect(sector(at - span, at + end + gap)),
      ringOf(outer, outer + F.slot, -1, P + 1).intersect(sector(at - span, at + end + gap)),
      ringOf(F.inner - 0.1, outer + 0.1, -1, P + 1).intersect(sector(at + end, at + end + gap)),
    );
  }
  for (const x of [-DISC.screwAt, DISC.screwAt])
    cuts.push(
      cylinder([x, 0, -1], [x, 0, P + 1], 1.7, 24),
      cylinder([x, 0, P - DISC.nutDepth], [x, 0, P + 1], DISC.nutAF / Math.sqrt(3), 6),
    );
  // finger grips
  const n = 2 * Math.round((Math.PI * R) / 13);
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) * 2 * Math.PI) / n;
    cuts.push(
      cylinder(
        [(R + 3.8) * Math.cos(a), (R + 3.8) * Math.sin(a), -1],
        [(R + 3.8) * Math.cos(a), (R + 3.8) * Math.sin(a), P + 1],
        5,
        32,
      ),
    );
  }
  s = subtractAll(s, cuts).union(unionAll(fingers));
  // What the carrier's pointer reads: turning the disc counterclockwise brings the marks on the clockwise side to it.
  const marks = [];
  for (const setting of Object.keys(MARKS)) {
    const { text, front } = polarizerMark('disc', 'strips', setting);
    for (const half of [0, 180])
      marks.push(engraving(text, DISC.letters.height, onFace(DISC.letters.foot, rad(half - front), P)));
  }
  for (const at of [90, -90]) marks.push(engraving('90', DISC.letters.height, onFace(DISC.letters.foot, rad(at), P)));
  marks.push(
    faceScale(
      DISC.scale,
      P,
      Array.from({ length: 72 }, (_, i) => [rad(5 * i), 5 * i]),
      (d) => (d % 45 === 0 ? 5 : d % 15 === 0 ? 3.5 : 2),
    ),
  );
  return subtractAll(s, marks);
}
// The carrier's stem for the disc, in the carrier's frame: from its lower face down to the plate at z = -height. The
// notched end carries the detents, the fin above the plate points at the setting. `azimuth`: where the fin stands.
export function discStem(height, azimuth) {
  const z = (up) => up - height,
    flare = DISC.hub - DISC.stem,
    H = DISC.hubHeight,
    clear = DISC.finger.height + 0.8,
    edge = DISC.finger.inner + DISC.finger.thick + 1.1,
    tip = DISC.pointer;
  const stem = revolve(
    [
      [0, z(0)],
      [DISC.hub, z(0)],
      [DISC.hub, z(H)],
      [DISC.stem, z(H + flare)],
      [DISC.stem, 1],
      [0, 1],
    ],
    96,
  );
  const fin = prism(
    [
      [5, clear],
      [edge, clear],
      [edge, 0.6],
      [tip, 0.6],
      [tip, clear + 2.2],
      [5, clear + 2.2 + tip - 5],
    ],
    -1.6,
    1.6,
  )
    .transform(([x, y, q]) => [x, -q, z(y)])
    .intersect(
      hullPoints(
        [
          [0, 1.6],
          [edge, 1.6],
          [tip, 0.5],
        ].flatMap(([r, w]) => [-w, w].flatMap((y) => [-1, height].map((up) => [r, y, z(up)]))),
      ),
    );
  const notches = Array.from({ length: 8 }, (_, i) => {
    const a = azimuth + (i * Math.PI) / 4,
      x = DISC.finger.at * Math.cos(a),
      y = DISC.finger.at * Math.sin(a);
    return cylinder([x, y, z(-1)], [x, y, z(clear)], DISC.notch, 32);
  });
  // the fin leaves the notch under it open: it starts above the fingers
  return subtractAll(stem, notches).union(turned(fin, azimuth));
}
