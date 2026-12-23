// The feed's mast: one print from the hub's front to the cup that holds the feed, in the shadow of the disc or bowl above
// it. A round column on a foot with the hub's four mount holes; the cable runs inside. A mast taller than the printer is
// cut into pieces that screw together with the same kind of round thread as the crown and its cap.
// Heights are along the dish axis; the bodies stand in their own frame, the foot's lower face at z = 0.
import { cylinder, hullPoints, revolve, subtractAll, unionAll } from '../core/solid.js';
import { FASTENER } from '../core/params.js';
import { SettingError } from '../core/setting-error.js';
import { rad, rz } from '../core/scene.js';
import { hubFace } from '../dish/datums.js';
import { insertScrewCuts } from './sockets.js';
import { engraving, onWall, skewScale, scaleNumbers } from './engrave.js';
import { roundThread } from './crown.js';
import { THREAD } from './leg-size.js';
import { CUP_WALL } from './polarization.js';

//   flange, footRadius   the foot     fillet   around the column's root     floor   under the feed
//   wall    around the cable, at least      coax   radius of the hole in the cup's floor, at most
//   joint   how much wider the column is at a joint      stud   length of its thread
//   spread  over what height a column widens below a slim cup, at most
//   head    room around a bolt's washer in the round end of a keyhole
export const MAST = {
  flange: 6,
  footRadius: 38,
  fillet: 4,
  floor: 3,
  wall: 2.5,
  coax: 6,
  joint: 5,
  stud: 14,
  spread: 80,
  head: 0.6,
};
// Above a bolt's head the short leg of its hex key needs this much room (mm), by screw size.
const KEY = { 3: 16, 4: 18, 5: 23 };
// Radius of the column and of its bore.
const columnFor = (diameter) => (diameter >= 800 ? [20, 10] : [15, 7]);
export const cupDepthFor = (feed) => Math.min(25, Math.max(8, 0.4 * feed));
// A mast for a feed `feed` mm across whose cup has its rim at height cupRim. `shadow`: half-angle (degrees) of the dark
// cone below the focus, which gets wider toward the dish; the column may not get wider faster than it.
export function mastGeometry(p, cupRim, feed, n, shadow = 14) {
  const footZ = hubFace(p, n),
    cupDepth = cupDepthFor(feed),
    cupRadius = feed / 2 + CUP_WALL,
    H = cupRim - cupDepth - MAST.floor - footZ, // the underside of the cup's floor
    F = MAST.flange,
    refuse = (what) => {
      throw new SettingError(
        p.feedMode === 4
          ? `The feed ${what}. Use a larger focal ratio, a smaller feed or a larger dish.`
          : `The insert ${what}. Widen the insert half-angle or use a smaller insert.`,
        p.feedMode === 4 ? 'fd' : 'collectorAngle',
      );
    };
  if (H < F + 8) refuse('would sit inside the hub');
  // The cup widens at 45 degrees from the column. Over a low mast that cone comes down toward the four mount bolts, on a
  // 60 mm circle. Above the flange each has a washer and, on a clamped hub, a head and the hex key that turns it, else a
  // nut and up to 6.5 mm of screw end.
  const bolt = FASTENER[p.mountBolt],
    under = (r) => (cupRadius > r ? H - (cupRadius - r) : Infinity); // free height below the cup at a radius
  if (
    p.hubClamp
      ? under(30 - bolt.washer / 2) < F + 1.5 + bolt.capK || under(28) < F + 1 + bolt.capK + KEY[p.mountBolt]
      : cupRadius > 30 - bolt.washer / 2 && under(30 - bolt.washer / 2) < F + 1 + bolt.nutH + 6.5
  )
    refuse('stands so close to the hub that its cup would cover the mount bolts');
  let [column, bore] = columnFor(p.diameter),
    spread = 0;
  if (cupRadius < column) {
    // under a slim cup the column widens slowly, so that it stays in the shadow
    const rate = Math.min(1, 0.8 * Math.tan(rad(shadow)));
    column = Math.min(column, cupRadius + rate * Math.min(MAST.spread, H - F - MAST.fillet));
    bore = Math.min(bore, column - 2 * MAST.wall);
    spread = (column - cupRadius) / rate;
  } else spread = cupRadius - column;
  const cable = Math.max(1.5, Math.min(MAST.coax, feed / 2 - 1.5, bore)),
    height = H + MAST.floor + cupDepth,
    room = p.bedZ - 2,
    // a joint needs plain column: its wider part, 45 degrees to either side
    low = F + MAST.fillet + MAST.joint + 4,
    high = H - spread - MAST.joint - MAST.stud - 8;
  let joints = null;
  for (let k = 1; k <= 6 && !joints; k++) {
    const at = Array.from({ length: k - 1 }, (_, i) =>
        Math.min(high, Math.max(low, (height * (i + 1)) / k - (k > 1 ? MAST.stud / 2 : 0))),
      ),
      ends = [0, ...at, height],
      fits = at.every((z, i) => z >= (i ? at[i - 1] + 2 * MAST.stud + 2 * MAST.joint + 8 : low) && z <= high);
    if (fits && ends.slice(1).every((z, i) => z + (i < k - 1 ? MAST.stud : 0) - ends[i] <= room)) joints = at;
  }
  if (!joints)
    throw new SettingError(
      `The feed's mast is ${Math.ceil(height)} mm tall and cannot be cut into pieces of at most ${room} mm. Use a taller printer.`,
      'bedZ',
    );
  return {
    footZ,
    flange: F,
    flangeRadius: MAST.footRadius,
    height,
    column,
    bore,
    cable,
    spread,
    floor: H,
    joints,
    cupRim,
    cupDepth,
    cupRadius,
    cupBore: feed / 2 + 0.2,
    movement: (3 * (H + cupDepth) ** 3) / (3 * 2000 * ((Math.PI * (column ** 4 - bore ** 4)) / 4)),
  };
}
// What holds the feed in the cup and shows how far it is turned: a set screw in a rib opposite the scale's zero, 5 mm
// below the rim, and a mark every 5 degrees around the rim. `z0` is the cup's base, `rimZ` its height.
function cupGrip(m, z0, rimZ) {
  const at = z0 + rimZ - 5,
    outer = m.cupBore + 6.5,
    inner = m.cupBore + 0.5,
    turn = ([x, y, z]) => [-y, x, z],
    rib = hullPoints(
      [-4.5, 4.5].flatMap((x) => [
        [x, inner, at + 4],
        [x, outer, at + 4],
        [x, outer, at - 4],
        [x, inner, at - 4 - (outer - inner)],
      ]),
    ).transform(turn),
    r = m.cupRadius;
  const numbers = rimZ < 12.5 ? [] : scaleNumbers(r);
  return {
    rib,
    cuts: [
      ...insertScrewCuts(m.cupBore, at, outer).map((c) => c.transform(turn)),
      skewScale(r, z0 + rimZ),
      ...numbers.map((d) => engraving(String(d), 4, onWall(r, rad(d), z0 + rimZ - 11.2), { width: 0.9, vee: true })),
    ],
  };
}
// Angle between the two ends of a keyhole: at the narrow end the washer rests on the flange, all but half a millimeter.
export const keyTurn = (p) => {
  const washer = FASTENER[p.mountBolt].washer / 2;
  return 2 * Math.asin((2 * washer + MAST.head - 0.5) / 60);
};
// A hole of the foot for the mount bolt that stands at angle `a`. On a clamped hub the bolts hold the petals before the mast
// comes: each hole is a keyhole, wide enough for the head with its washer at one end. The foot goes over the loosened bolts
// and is turned clockwise, seen from the front, until they stop it; that is also the way they turn when they are tightened.
function footHole(p, a) {
  const { clear, washer } = FASTENER[p.mountBolt],
    through = (angle, r) => {
      const [x, y] = rz([30, 0, 0], angle);
      return cylinder([x, y, -1], [x, y, MAST.flange + 1], r, 48);
    },
    narrow = clear / 2 + 0.05;
  if (!p.hubClamp) return through(a, narrow);
  const steps = 6,
    slot = Array.from({ length: steps }, (_, k) =>
      [k, k + 1].map((q) => through(a - (keyTurn(p) * q) / steps, narrow)).reduce((x, y) => x.union(y).hull()),
    );
  return unionAll([...slot, through(a - keyTurn(p), washer / 2 + MAST.head)]);
}
// The thread of a joint, 4 mm inside the column's face.
const jointThread = (m) => ({ ...THREAD, r: m.column - 4 });
// The pieces of the mast from the foot up, each in the frame of the whole.
export function mastBodies(p, m) {
  const { flange: F, column: C, bore: B, floor: H, cupRadius: cup, height } = m,
    flare = m.joints.flatMap((z) => [
      [C, z - MAST.joint - 2],
      [C + MAST.joint, z - 2],
      [C + MAST.joint, z + 2],
      [C, z + 2 + MAST.joint],
    ]),
    wide = cup >= C;
  let s = revolve(
    [
      [0, 0],
      [MAST.footRadius, 0],
      [MAST.footRadius, F],
      [C + MAST.fillet, F],
      [C, F + MAST.fillet],
      ...flare,
      [C, H - m.spread],
      [cup, H],
      [cup, height],
      [0, height],
    ],
    128,
  );
  const grip = p.feedCollar ? cupGrip(m, H, MAST.floor + m.cupDepth) : null;
  if (grip) s = s.union(grip.rib);
  // The bore for the cable closes at 45 degrees below the cup's floor, and keeps its wall where the column gets slim.
  const slim = (z) => (wide ? Infinity : C - ((C - cup) * Math.max(0, z - (H - m.spread))) / m.spread - MAST.wall),
    inside = [];
  for (let i = 0; i <= 40; i++) {
    const z = (H * i) / 40;
    inside.push([Math.max(m.cable, Math.min(B, slim(z), m.cable + H - z)), z]);
  }
  const cone = H - (B - m.cable);
  if (cone > 0) inside.push([Math.min(B, slim(cone)), cone]);
  inside.sort((a, b) => a[1] - b[1]);
  const cuts = [
    revolve([[0, -1], [inside[0][0], -1], ...inside, [m.cable, H + MAST.floor + 0.01], [0, H + MAST.floor + 0.01]], 64),
    cylinder([0, 0, H + MAST.floor], [0, 0, height + 1], m.cupBore, 96),
    ...(grip ? grip.cuts : []),
  ];
  for (let i = 0; i < 4; i++) cuts.push(footHole(p, Math.PI / 4 + (i * Math.PI) / 2));
  s = subtractAll(s, cuts);
  const t = jointThread(m),
    // Turned tight, a loose thread has gone on by this much: the socket is made that far back, so that the marks of the
    // cup end where they belong.
    slack = -1.6 * Math.asin(t.clear / (2 * t.e)),
    stud = (z) => roundThread(t.r, t.e, t.lead, -1, MAST.stud).transform((q) => [q[0], q[1], q[2] + z]),
    socket = (z) =>
      roundThread(t.r + t.clear, t.e, t.lead, -1, MAST.stud + 0.6)
        .union(
          revolve(
            [
              [0, MAST.stud],
              [t.r + t.clear + t.e + 0.05, MAST.stud],
              [t.r + t.clear + t.e + 0.05, MAST.stud + 0.6],
              [B, MAST.stud + 0.6 + t.r + t.clear + t.e + 0.05 - B],
              [0, MAST.stud + 0.6 + t.r + t.clear + t.e + 0.05 - B],
            ],
            64,
          ),
        )
        .transform((q) => rz(q, slack))
        .transform((q) => [q[0], q[1], q[2] + z]);
  return [...m.joints, null].map((z, i) => {
    let piece = s;
    if (i) piece = piece.trim([0, 0, 1], m.joints[i - 1]).subtract(socket(m.joints[i - 1]));
    if (z !== null)
      piece = piece.trim([0, 0, -1], -z).union(stud(z).subtract(cylinder([0, 0, z - 2], [0, 0, z + 40], B, 64)));
    return piece;
  });
}
