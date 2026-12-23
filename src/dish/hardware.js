// The dish's hardware: bolt lengths at the root and the mount, and the list of what to buy or print for the seams, the root
// and the mount.
import { rootChoice, mountChoice } from '../core/connections.js';
import { seamBolt, FASTENER, insertPilot, stockLength, stockDown } from '../core/params.js';
import { mountHole, rootBottom, hubSeatFloor, rootSeatFloor } from './datums.js';
import { KEY_LEG } from './seam-screw.js';
import { screwKeyRoom } from './seams.js';
export const hubMountGrip = (p, n) => hubSeatFloor(p, n) - (rootBottom(p) - 6);
// Hub-to-mount through bolt, before the adapter plate: from the hub rear to the nut, which sits in the front seat or, with
// a collector, on top of the mast foot's flange (the foot rests on the hub front). Plus a washer under the head and one
// under the nut, the nut, and 1.5 mm of thread past it. The adapter plate's thickness is added by the user.
const WASHER_T = { 3: 0.5, 4: 0.8, 5: 1, 6: 1.6 };
export const mountGrip = (m) => {
  const t = m.feed?.mast;
  return t ? t.footZ + t.flange - (rootBottom(m.p) - 6) : hubMountGrip(m.p, m.layout.n);
};
export const mountScrew = (m) =>
  Math.ceil(mountGrip(m) + 2 * WASHER_T[m.p.mountBolt] + FASTENER[m.p.mountBolt].nutH + 1.5);
// Root and hub-to-mount hardware for the selected sizes. Through bolts: nut and washers; blind: heat-set inserts.
// Root screw: through bolts span the recessed front seat, two washers up to 1 mm and the nut, plus 1.5 mm; blind screws
// enter the petal insert through one 1 mm washer.
export const rootScrew = (p) => {
  const F = FASTENER[p.rootBolt];
  return p.rootThrough
    ? stockLength(rootSeatFloor(p) - (rootBottom(p) - 6) + 2 + F.nutH + 1.5)
    : stockDown(6 + 1 + F.insert - 0.5);
};
function rootMountHardware(m) {
  const p = m.p,
    screw = mountScrew(m),
    n = m.layout.n,
    rt = !!p.rootThrough,
    mt = !!p.mountThrough,
    R = p.rootBolt,
    M = p.mountBolt,
    FR = FASTENER[R],
    FM = FASTENER[M],
    MH = mountHole(p),
    foot = m.feed?.mast ? m.feed.mast.flange : 0;
  const inserts = [];
  if (!rt) inserts.push([R, n]);
  if (!mt) inserts.push([M, 4]);
  const insertRows = [...new Set(inserts.map(([s]) => s))].map((s) => ({
    item: 'blind insert',
    spec: `M${s} / maximum ${FASTENER[s].insert} mm long`,
    quantity: inserts.filter(([x]) => x === s).reduce((a, [, q]) => a + q, 0),
    note: `Ø${insertPilot(p, s)} × ${FASTENER[s].insert + 1} mm blind pilot; seat 0.5 mm below entry. Match insert vendor pilot specification.`,
  }));
  return [
    ...(rt
      ? [
          {
            item: 'root screw',
            spec: `M${R} × ${rootScrew(p)} socket head`,
            quantity: n,
            note: `From the front, head and washer ${p.rootSeat ? 'on the flat spot face, standing above the reflecting face' : 'in the recessed seat'}; nut on the hub rear face.`,
          },
          { item: 'root nut', spec: `M${R}`, quantity: n },
          {
            item: 'root washer',
            spec: `M${R} / 0.8–1 mm, ${FR.washer} mm OD`,
            quantity: 2 * n,
            note: 'One under the head, one under the nut.',
          },
        ]
      : [
          {
            item: 'root screw',
            spec: `M${R} × ${rootScrew(p)}`,
            quantity: n,
            note: `From the hub rear into the petal insert, with one 1 mm washer; about ${rootScrew(p) - 7} mm entry. The reflecting face stays closed.`,
          },
          { item: 'root washer', spec: `M${R} / 1 mm`, quantity: n },
        ]),
    ...insertRows,
    {
      item: 'external mount screw',
      spec: mt
        ? `M${M} × ${Math.ceil((screw + 12) / 5) * 5} for a 12 mm adapter plate`
        : p.mountMode
          ? `M${M} × ${stockDown(12 + 1 + FM.insert - 0.5)} for the 12 mm cradle + 1 mm washer`
          : `M${M} / select from actual adapter stack`,
      quantity: 4,
      note: mt
        ? `60 mm BCD; Ø${(2 * MH.r).toFixed(1)} through the hub. Head behind the adapter; ${foot ? `washer and nut on top of the ${foot} mm mast foot, which these bolts also clamp` : p.mountSeat ? 'washer and nut on the hub front' : `washer and nut in the Ø${2 * MH.seatR} seats on the hub front`}. Use ${screw} mm plus your adapter thickness, rounded up.`
        : `60 mm BCD. Target ${FM.insert - 2}–${FM.insert - 1} mm entry; never bottom out in the ${FM.insert + 1} mm pocket.`,
    },
    ...(mt
      ? [
          { item: 'external mount nut', spec: `M${M}`, quantity: 4 },
          { item: 'external mount washer', spec: `M${M}`, quantity: 8, note: 'One under each head and nut.' },
        ]
      : [
          {
            item: 'external mount washer',
            spec: `M${M} / 1 mm`,
            quantity: 4,
            note: 'One under each screw head; include it when calculating insert engagement.',
          },
        ]),
  ];
}
// How to reach the seam bolts with a tool.
const reachNote = (m) =>
  (m.p.rimBand
    ? ' At the last bolt before the rim use an L-shaped or ball-end hex key: the rim band is in the way of a straight driver.'
    : '') +
  (m.layout.rows > 1
    ? ' At the seams between two rings put the nut on the hub side and turn the screw from the rim side.'
    : '');
// The seams' hardware. Nothing to buy where they are screwed: the kit holds the screws.
function seamHardware(m) {
  const { screws, bolts } = m.seams,
    rows = [],
    screw = m.parts.find((part) => part.id === 'seam-screw');
  if (screws)
    rows.push({
      item: 'printed seam screw',
      spec: screw.printIncluded === false ? 'reuse existing screws' : 'printed, in the kit',
      quantity: screw.qty,
      note: `${screws} in the seams and ${screw.spares} spare. Start them by hand and finish with a 6 mm hex key${screwKeyRoom(m) < KEY_LEG ? ', one with a ball end for the screws next to the hub' : ''}.`,
    });
  for (const size of [3, 4])
    if (bolts[size]) {
      const B = seamBolt({ seamBolt: size }),
        n = bolts[size];
      rows.push(
        {
          item: 'seam screw',
          spec: B.screw,
          quantity: n,
          note: 'Through both flanges from either side; a few threads past the nut.' + reachNote(m),
        },
        {
          item: 'seam nut',
          spec: B.nut,
          quantity: n,
          note: `Loose, on the flat seat opposite the head. Hold with a ${B.driver} mm nut driver or wrench.`,
        },
        { item: 'seam washer', spec: B.washer, quantity: 2 * n, note: 'One under the head, one under the nut.' },
      );
    }
  return rows;
}
// A clamped hub: only the four mount bolts. The same four nuts lie in the plate while the dish is put together and in the
// back of the mount's cradle afterward; a stand of your own takes them behind it, each with a washer.
const CRADLE = 12;
// On the printed mount the bolt ends at least 5 mm behind the cradle: the nut has to catch before it is in its pocket, and
// stay on when the bolts are opened by 4 mm to change a petal. Without it, the length that clamps the petals alone.
export const clampScrew = (m) =>
  m.p.mountMode ? Math.ceil(mountGrip(m) + WASHER_T[m.p.mountBolt] + CRADLE + 5) : mountScrew(m);
// Socket heads have thread over 2 d + 12 mm at least. Whether that reaches a nut whose face lies `face` below the head.
const threaded = (M, length, face) => length - (2 * M + 12) <= face;
function clampHardware(m) {
  const M = m.p.mountBolt,
    mounted = Boolean(m.p.mountMode),
    length = stockLength(clampScrew(m)),
    // before a mast is on, the head lies in the cap, and the nut in the plate or in the back of the cradle
    face = hubMountGrip(m.p, m.layout.n) + WASHER_T[M] - Math.min(FASTENER[M].nutH + 0.2, 3.5),
    short = !threaded(M, length, mounted ? face + CRADLE : face),
    adapter = stockLength(mountScrew(m) + CRADLE);
  return [
    {
      item: 'external mount screw',
      spec: `M${M} × ${length} socket head${short ? ', thread up to the head' : ''}`,
      quantity: 4,
      note:
        `From the front through the cap${mounted ? ', the plate and the cradle' : ' and the plate'}. They hold the petals too: about 0.5 N·m, no more. ` +
        (mounted
          ? threaded(M, length, face)
            ? ''
            : 'With thread up to the head they also clamp the petals while the dish is off its mount.'
          : `For a stand of your own add its thickness: M${M} × ${adapter} for 12 mm, with thread up to the head.`),
    },
    {
      item: 'external mount nut',
      spec: `M${M}`,
      quantity: 4,
      note: `In the pockets behind the plate${mounted ? ' while you put the dish together, then in those in the back of the cradle' : ', or behind a stand of your own'}.`,
    },
    {
      item: 'external mount washer',
      spec: `M${M}`,
      quantity: 4,
      note: `One under each head.${mounted ? '' : ' A stand of your own takes four more, under the nuts behind it.'}`,
    },
  ];
}
// Petals screwed to the hub one by one, where some take inserts and others through bolts.
function mixedHubHardware(m) {
  const { p } = m,
    n = m.layout.n,
    result = [];
  for (const type of [0, 1]) {
    const rootCount = Array.from({ length: n }, (_, i) => rootChoice(p, i)).filter((x) => x === type).length,
      mountCount = Array.from({ length: 4 }, (_, i) => mountChoice(p, i)).filter((x) => x === type).length;
    if (rootCount) {
      const rows = rootMountHardware({ ...m, p: { ...p, rootThrough: type, mountThrough: 1 } }).filter((x) =>
        x.item.startsWith('root'),
      );
      for (const row of rows) result.push({ ...row, quantity: (row.quantity * rootCount) / n });
    }
    if (mountCount) {
      const rows = rootMountHardware({ ...m, p: { ...p, rootThrough: 1, mountThrough: type } }).filter((x) =>
        x.item.startsWith('external mount'),
      );
      for (const row of rows) result.push({ ...row, quantity: (row.quantity * mountCount) / 4 });
    }
    if (type === 0 && rootCount + mountCount) {
      const inserts = [
        [p.rootBolt, rootCount],
        [p.mountBolt, mountCount],
      ].filter(([, q]) => q);
      for (const s of new Set(inserts.map(([x]) => x)))
        result.push({
          item: 'blind insert',
          spec: `M${s} / maximum ${FASTENER[s].insert} mm long`,
          quantity: inserts.filter(([x]) => x === s).reduce((a, [, q]) => a + q, 0),
          note: `Ø${insertPilot(p, s)} × ${FASTENER[s].insert + 1} mm blind pilot; seat 0.5 mm below entry.`,
        });
    }
  }
  return result;
}
export const hardwareSchedule = (m) => [
  ...seamHardware(m),
  ...(m.p.hubClamp
    ? clampHardware(m)
    : m.p.connections?.roots || m.p.connections?.mounts
      ? mixedHubHardware(m)
      : rootMountHardware(m)),
];
