// The crown the legs meet in, and the cap that locks them: both printed, joined by one coarse round thread.
//
// Every leg's tip drops into a slot that is open outward and upward, over a rib that fits the notch in the tip. The cap
// screws down on the tips, which stand a little proud, so it presses all of them at once. What hangs below the crown is
// printed with it: the collar of a feed at the focus, or the stem of the disc or the second reflector. A crown with
// something below it prints upside down; then a 45 degree cone closes the bore, so nothing hangs in the air.
// Frame: z along the dish axis, 0 at the crown's lower face.
import { box, cylinder, hullPoints, loft, prism, revolve, subtractAll, unionAll } from '../core/solid.js';
import { stockLength } from '../core/params.js';
import { rz } from '../core/scene.js';
import { CROWN, THREAD } from './leg-size.js';

const turned = (s, a) => (a ? s.transform((q) => rz(q, a)) : s);
// A round thread as a stack of circles of radius r, each shifted by e and turned a little further.
export function roundThread(r, e, lead, z0, z1, n = 48) {
  const steps = Math.ceil(((z1 - z0) / lead) * 24);
  return loft(
    Array.from({ length: steps + 1 }, (_, i) => {
      const z = z0 + ((z1 - z0) * i) / steps,
        a = (2 * Math.PI * z) / lead;
      return Array.from({ length: n }, (_, j) => {
        const b = (2 * Math.PI * j) / n;
        return [e * Math.cos(a) + r * Math.cos(b), e * Math.sin(a) + r * Math.sin(b), z];
      });
    }),
  );
}
// Under a stem: how deep the pocket for a screw's head or nut lies below the crown's lower face, at least. The cone from
// the bore ends there.
const CONE_TOP = CROWN.floor - 0.8,
  BORE = THREAD.r + THREAD.clear + THREAD.e + 0.05;
export const POCKET = +(BORE - CROWN.screw - CONE_TOP + 0.1).toFixed(2);
// The one M4 screw that holds a bowl or a second reflector: through the crown (or its stem of height `stem`) into the short
// insert in its back, with one washer. It enters 5 to 5.7 mm; the pocket is as deep as the stock length asks for.
export function hangScrew(stem) {
  if (!stem) return { length: 10, pocket: 0 };
  let length = 0;
  for (let l = 6; l <= stem + 6.5 - POCKET; l += 1) if (stockLength(l) === l) length = l;
  return { length, pocket: stem + 6.5 - length };
}
//   angles     of the legs                       thick    of the legs
//   radius     of the crown                      hole     radius of the hole through its floor
//   below      solids printed onto its underside, or null: then it prints on its floor, without a cone
//   pocket     depth of the screw's seat below the lower face, with something below
//   adapters   angles of plain M3 holes for an adapter of the person's own
export function crownBody({ angles, thick, radius, hole, below = null, pocket = 0, adapters = [] }) {
  const { height: H, floor: F } = CROWN,
    half = (thick + CROWN.slot) / 2,
    from = radius - CROWN.tip - 0.5,
    to = radius + 12,
    notch = radius - CROWN.notch,
    h = CROWN.ribHalf,
    // its mouth lies on the bed when the crown prints upside down: beveled, so that a wide first layer does not close it
    slot = box([(from + to) / 2, 0, F + 30], [(to - from) / 2, half, 30]).union(
      hullPoints(
        [from, to].flatMap((x) =>
          [
            [half, H - 0.6],
            [half + 1.6, H + 1],
          ].flatMap(([y, z]) => [
            [x, y, z],
            [x, -y, z],
          ]),
        ),
      ),
    ),
    rib = prism(
      [
        [notch - h, F - 0.5],
        [notch + h, F - 0.5],
        [notch + h, F],
        [notch + 0.4, F + CROWN.rib - 0.7],
        [notch - 0.4, F + CROWN.rib - 0.7],
        [notch - h, F],
      ],
      -half - 0.5,
      half + 0.5,
    ).transform(([x, z, y]) => [x, -y, z]);
  let s = subtractAll(
    revolve(
      [
        [0, 0],
        [radius - 2, 0],
        [radius, 2],
        [radius, H - 1],
        [radius - 1, H],
        [0, H],
      ],
      128,
    ),
    angles.map((a) => turned(slot, a)),
  ).union(unionAll(angles.map((a) => turned(rib, a))));
  if (below) s = s.union(below);
  const seat = -Math.max(pocket, 0),
    cuts = [
      roundThread(THREAD.r + THREAD.clear, THREAD.e, THREAD.lead, F, H + 1),
      cylinder([0, 0, -200], [0, 0, F + 1], hole, 48),
    ];
  if (below) {
    const narrow = Math.max(CROWN.screw, hole),
      end = CONE_TOP - (BORE - narrow);
    cuts.push(
      revolve(
        [
          [0, Math.min(seat, end)],
          [narrow, Math.min(seat, end)],
          [narrow, end],
          [BORE, CONE_TOP],
          [BORE, F + 0.2],
          [0, F + 0.2],
        ],
        64,
      ),
    );
    // The seat is a ceiling in print. A slot, then a square, one step each, turn it into short bridges.
    const floor = Math.min(seat, end),
      long = Math.sqrt(narrow * narrow - hole * hole);
    if (narrow > hole + 0.5)
      cuts.push(box([0, 0, floor - 0.12], [long, hole, 0.13]), box([0, 0, floor - 0.245], [hole, hole, 0.255]));
  }
  for (const a of adapters)
    cuts.push(
      turned(cylinder([radius - 8, 0, -1], [radius - 8, 0, H + 1], 1.7, 24), a),
      turned(cylinder([radius - 8, 0, H - 3.6], [radius - 8, 0, H + 1], 3.3, 32), a),
    );
  return subtractAll(s, cuts);
}
// The stem below a crown, without what sits at its end: a round column with a 45 degree flare, which keeps it attached
// where the cone of the bore comes closest.
export const stemFlare = (length, r = CROWN.stem) => {
  const flare = Math.min(CROWN.flare - r, length);
  return revolve(
    [
      [0, -length],
      [CROWN.flare - flare, -length],
      [CROWN.flare - flare, -flare],
      [CROWN.flare, 0],
      [CROWN.flare, 0.5],
      [0, 0.5],
    ],
    96,
  );
};
export const plainStem = (length) => stemFlare(length);
// The cap, head down on the bed. The bore takes a cable, or the end of the screw below it.
export const CAP = { grips: 12, grip: 4.5, bore: 6 };
export function capBody(radius) {
  const R = radius - 1,
    H = CROWN.cap,
    grips = Array.from({ length: CAP.grips }, (_, i) =>
      turned(cylinder([R + 2.6, 0, -1], [R + 2.6, 0, H + 1], CAP.grip, 32), (i * 2 * Math.PI) / CAP.grips),
    );
  return subtractAll(
    revolve(
      [
        [0, 0],
        [R - 1, 0],
        [R, 1],
        [R, H - 1],
        [R - 1, H],
        [0, H],
      ],
      128,
    ),
    grips,
  )
    .union(roundThread(THREAD.r, THREAD.e, THREAD.lead, H - 1, H + CROWN.height - CROWN.floor - 0.8))
    .subtract(cylinder([0, 0, -1], [0, 0, 40], CAP.bore, 48));
}
// The cap in place on the crown, turned so that its thread meets the crown's.
export const capPlace = ([x, y, z]) => {
  const at = CROWN.height + CROWN.proud + CROWN.cap;
  return rz([x, -y, at - z], (2 * Math.PI * at) / THREAD.lead);
};
