// The dish's hardware: bolt lengths at the root and the mount, and the list of what to buy or print for the seams, the root
// and the mount.
import { rootChoice, mountChoice } from '../core/connections.js';
import { WEDGE, seamBolt, FASTENER, insertPilot, stockLength, stockDown } from '../core/params.js';
import { mountHole, rootBottom, hubSeatFloor, rootSeatFloor } from './datums.js';
import { seamStations } from './seams.js';
import { filamentOf } from '../export/filament.js';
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
function rootMountHardware(m, screw) {
  const p = m.p,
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
// Wedge keys: the printed sets, the thumb-screw hardware at stations with no room for a wedge, and the optional
// same-slot alternatives.
function wedgeHardware(m, w) {
  const keys = m.parts.find((p) => p.id === 'wedge-key-key');
  if (!keys) return [];
  const t = w.thumb || 0;
  return [
    {
      item: 'wedge key set',
      spec:
        'printed, in the kit: T-key and 1:' +
        WEDGE.taper +
        ' wedge (PETG, PCTG or ASA; not a carbon-filled grade for the wedge)',
      quantity: keys.qty,
      note: `${w.installed} stations plus ${keys.qty - w.installed} spares${t ? ` (the other ${t} ${t === 1 ? 'station takes' : 'stations take'} the thumb-screw option)` : ''}${w.flipped ? `; ${w.flipped} sets go in end for end` : ''}. Key through both slots from the upper (gusset) flange, wedge pushed thin end first along the bed-side flange until finger-tight. No tools.`,
    },
    ...(t
      ? [
          {
            item: 'seam thumb screw',
            spec: 'M4 × 20 hex head (ISO 4017)',
            quantity: t,
            note: `At the ${t} ring-junction ${t === 1 ? 'station' : 'stations'} with no room for a wedge: head in the printed drift keeper's hex pocket on the upper flange, through both slots.`,
          },
          {
            item: 'seam thumb-screw nut',
            spec: 'M4 / 7 mm AF (ISO 4032)',
            quantity: t,
            note: 'Pressed into the printed Ø12 thumb nut; turn the thumb nut finger-tight.',
          },
          {
            item: 'seam thumb-screw washer',
            spec: 'M4 / 12 mm OD (DIN 9021)',
            quantity: t,
            note: 'Between the thumb nut and the bed-side flange.',
          },
        ]
      : []),
    {
      item: 'optional thumb-screw set',
      spec: 'M4 × 20 hex head + M4 nut + M4 / 12 mm OD washer',
      quantity: 2,
      note: 'For a station on a badly warped petal: same slot, unlimited draw, roughly 250–500 N by fingers. The kit prints two spare drift keepers and thumb nuts.',
    },
    {
      item: 'optional cable tie',
      spec: '3.6 mm wide, at least 150 mm, UV-stabilized PA66',
      quantity: 'as needed',
      note: 'Same slot, instead of a wedge key: through both walls and around both flange bottoms; about 100–200 N. Replace yearly.',
    },
  ];
}
// How to reach the seam bolts with a tool. bolted: some radial seams take bolts alone, and those reach close to the rim.
const reachNote = (m, bolted) =>
  (bolted && m.p.rimBand
    ? ' At the last bolt before the rim use an L-shaped or ball-end hex key: the rim band is in the way of a straight driver.'
    : '') +
  (m.layout.rows > 1
    ? ' At the seams between two rings put the nut on the hub side and turn the screw from the rim side.'
    : '');
function legacyHardwareSchedule(m) {
  const seams = seamStations(m.parts),
    sj = m.p.seamJoint,
    clips = m.parts.find((p) => p.kind === 'clip'),
    screw = mountScrew(m);
  const SB = seamBolt(m.p),
    levers = m.parts.find((p) => p.id === 'seam-lever-lever');
  return [
    ...(sj === 4 ? wedgeHardware(m, m.wedgeCounts) : []),
    ...(clips
      ? [
          {
            item: 'seam clip',
            spec: 'printed, in the kit',
            quantity: clips.qty,
            note: `${seams} stations plus ${clips.qty - seams} spares. Push straight up over both flanges from behind until both bumps click into the grooves; remove by springing one jaw outward with a flat screwdriver.`,
          },
        ]
      : []),
    ...(levers
      ? [
          {
            item: 'seam lever set',
            spec: `printed, in the kit: lever, draw bar and keeper (${filamentOf(levers, m.p).name}) plus a TPU 95A spring, for Ø${levers.spec.hole_d} holes`,
            quantity: levers.qty,
            note: `${levers.installed} stations plus ${levers.spares} spares${m.boltStations ? ` (the other ${m.boltStations} stations take bolts)` : ''}. Bar through both flanges, keeper and spring onto its neck from behind, lever onto the cross pin, then flip the handle down to clamp. No screws.`,
          },
        ]
      : []),
    ...(sj === 0 || sj === 2 || m.boltStations
      ? [
          {
            item: 'seam screw',
            spec: SB.screw,
            quantity: sj === 3 ? m.boltStations : seams,
            note:
              (sj === 3
                ? `At the ${m.boltStations} ring-junction stations with no room for a lever. `
                : sj
                  ? 'Optional at any station instead of a clip. '
                  : '') +
              'Through both flanges from either side; a few threads past the nut.' +
              reachNote(m, sj === 0),
          },
          {
            item: 'seam nut',
            spec: SB.nut,
            quantity: sj === 3 ? m.boltStations : seams,
            note: `Loose, on the flat seat opposite the head. Hold with a ${SB.driver} mm nut driver or wrench.`,
          },
          {
            item: 'seam washer',
            spec: sj >= 2 ? SB.smallWasher : SB.washer,
            quantity: 2 * (sj === 3 ? m.boltStations : seams),
            note:
              sj >= 2
                ? 'One under the head, one under the nut. Small washers keep clear of the clip groove above the bolt.'
                : 'One under the head, one under the nut.',
          },
        ]
      : []),
    ...rootMountHardware(m, screw),
  ];
}
function mixedHardwareSchedule(m) {
  const { p, connectionCounts: c } = m,
    n = m.layout.n,
    result = [];
  for (const size of [3, 4])
    if (c.bolts[size]) {
      const SB = seamBolt({ ...p, seamBolt: size });
      const small = c.small?.[size] ?? c.bolts[size],
        plain = c.bolts[size] - small;
      result.push(
        {
          item: 'seam screw',
          spec: SB.screw,
          quantity: c.bolts[size],
          note:
            'Match M' +
            size +
            ' holes.' +
            (small ? ' Bolts + clips stations also take a clip instead.' : '') +
            reachNote(m, plain > 0),
        },
        { item: 'seam nut', spec: SB.nut, quantity: c.bolts[size] },
      );
      if (plain) result.push({ item: 'seam washer', spec: SB.washer, quantity: 2 * plain });
      if (small)
        result.push({
          item: 'seam washer',
          spec: SB.smallWasher,
          quantity: 2 * small,
          note: 'Small washers at Both-style stations, clear of the clip groove above the bolt.',
        });
    }
  if (c.wedge || c.thumb) result.push(...wedgeHardware(m, m.wedgeCounts));
  for (const part of m.parts.filter((p) => p.kind === 'clip' || p.id.startsWith('seam-lever-lever')))
    result.push({
      item: part.kind === 'clip' ? 'seam clip' : 'seam lever set',
      spec: part.kind === 'clip' ? 'printed' : `printed / Ø${part.spec.hole_d} hole / TPU spring`,
      quantity: part.qty,
      note: `${part.installed} installed + ${part.spares} spares`,
    });
  for (const type of [0, 1]) {
    const rootCount = Array.from({ length: n }, (_, i) => rootChoice(p, i)).filter((x) => x === type).length,
      mountCount = Array.from({ length: 4 }, (_, i) => mountChoice(p, i)).filter((x) => x === type).length;
    if (rootCount) {
      const rows = hardwareSchedule({
        ...m,
        connectionCounts: null,
        p: { ...p, rootThrough: type, mountThrough: 1 },
      }).filter((x) => x.item.startsWith('root'));
      for (const row of rows) result.push({ ...row, quantity: (row.quantity * rootCount) / n });
    }
    if (mountCount) {
      const rows = hardwareSchedule({
        ...m,
        connectionCounts: null,
        p: { ...p, rootThrough: 1, mountThrough: type },
      }).filter((x) => x.item.startsWith('external mount'));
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
export function hardwareSchedule(m) {
  const rows = m.connectionCounts ? mixedHardwareSchedule(m) : legacyHardwareSchedule(m);
  return rows.map((row) => {
    const kind =
      row.item === 'seam clip'
        ? 'clip'
        : row.item === 'seam lever set'
          ? 'lever'
          : row.item === 'wedge key set'
            ? 'wedge'
            : null;
    return kind && m.p.printSelection?.[kind] === false
      ? {
          ...row,
          spec: row.spec.replace('in the kit', 'reuse existing parts'),
          note: (row.note || '') + ' Reuse compatible existing parts; excluded from print plates and STL kit.',
        }
      : row;
  });
}
