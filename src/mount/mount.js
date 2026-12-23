import { mountFrame as F } from './mount-meshes.js';
import { mountMesh, mountSizes, blankOf } from './mount-fasteners.js';
import { FASTENER, insertPilot, stockLength, stockDown } from '../core/params.js';
import { MOUNT_MESH_IGNORES, memoKey } from '../core/memo-keys.js';
import { bounds, rotateBed } from '../core/mesh.js';
import { affine, apply, rx, rz, rad, scenePoint, sceneBounds, localPoint } from '../core/scene.js';
import { SettingError } from '../core/setting-error.js';
import { solid } from '../core/solid.js';
import { DRIVE, degreesPerTurn, wormPlace } from './drive.js';
import { knobStack } from './azimuth-knob.js';
import { elevationLoads, tipping } from './loads.js';
import { tripodGeometry, tripodBase, tripodChecks, meshMass, TRIPOD } from './tripod.js';
// Printed parts for the selected options: [part name, variant]. Variants come from cad/simple-mount.scad; "-geared" adds
// the elevation drive (drive.js), which also has two parts of its own: the housing and the worm with its knob.
// Left: every part with a side is the mirror image ("-left"). Both: the yoke and cradle carry two arms ("-dual"), the right
// arms are the usual ones (with the drive or the arc lock) and the left arms mirror the plain ones.
export function mountParts(p) {
  const side = p.mountSides || 0,
    L = side === 1 ? '-left' : '',
    arc = p.mountDrive ? '-geared' : p.mountArcLock ? '-arc' : '',
    drive = p.mountDrive ? ['housing', 'worm'].map((x) => [x, x + L]) : [],
    base = p.mountBase ? [['base', p.mountBase === 2 ? 'base-legs' : 'base']] : [],
    knob = hasKnob(p) ? [['azimuth-knob', 'azimuth-knob']] : [];
  if (side === 2)
    return [
      ...base,
      ['yoke', p.mountBase ? 'yoke-dual' : 'yoke-dual-stand'],
      ['upright', 'upright' + arc],
      ['upright-left', 'upright-left'],
      ['cradle', 'cradle-dual'],
      ['cheek', 'cheek' + arc],
      ['cheek-left', 'cheek-left'],
      ...drive,
      ...knob,
    ];
  return [
    ...base,
    ['yoke', (p.mountBase ? 'yoke' : 'yoke-stand') + L],
    ['upright', 'upright' + arc + L],
    ['cradle', 'cradle' + L],
    ['cheek', 'cheek' + arc + L],
    ...drive,
    ...knob,
  ];
}
// The azimuth hand knob needs the printed base, whose pocket holds the bolt's head.
const hasKnob = (p) => Boolean(p.azimuthKnob && p.mountBase);
// Elevations the mount reaches: the drive runs between hard stops; seam hardware needs room under the cradle.
export const elevationRange = (p) => (p.mountDrive ? DRIVE.range : [-10, 100]);
export const clampCount = (p) => (p.mountSides === 2 ? 2 : 1);
// Mount meshes depend on the mount and dish settings but never on the aiming pose: pose-only rebuilds reuse them.
const meshMemo = new Map(),
  mountMemo = (variant, p, fn) => {
    const key = variant + memoKey(p, MOUNT_MESH_IGNORES);
    if (!meshMemo.has(key)) {
      if (meshMemo.size > 24) meshMemo.clear();
      meshMemo.set(key, fn());
    }
    return meshMemo.get(key);
  };
export function appendMount(m) {
  if (!m.p.mountMode) return;
  const p = m.p,
    turn = (q) => rz(q, rad(-p.azimuth)),
    floor = p.mountBase ? 0 : F.baseT,
    range = elevationRange(p),
    legs = p.mountBase === 2 ? tripodGeometry(p) : null;
  for (const [name, variant] of mountParts(p)) {
    const mesh = mountMemo(variant, p, () => (variant === 'base-legs' ? tripodBase(p, legs) : mountMesh(variant, p)));
    let choice;
    for (let yaw = 0; yaw < 180; yaw += 15) {
      const output = rotateBed(mesh, yaw),
        dim = bounds(output).size;
      if (dim[0] <= p.bedX - 2 * p.margin && dim[1] <= p.bedY - 2 * p.margin && dim[2] <= p.bedZ - 2) {
        choice = { output, dim, yaw };
        break;
      }
    }
    if (!choice) throw new SettingError(`Mount ${name} does not fit the print volume.`, 'bedX');
    const { output, dim, yaw } = choice;
    const part = {
      id: 'mount-' + name,
      name: 'Mount · ' + name,
      mesh,
      print: output,
      output,
      dim,
      qty: 1,
      kind: 'mount',
      row: -1,
      bedRotation: yaw,
      angle: 0,
      supportMeshes: [],
      spec: {
        variant,
        source:
          (mesh.source_sha256
            ? `cad/STL/blank/simple-${blankOf(variant)}.stl + fastener cuts (src/mount/mount-fasteners.js)`
            : `src/mount/${variant === 'azimuth-knob' ? variant : 'drive'}.js`) +
          (variant === 'base-legs' ? ' + leg sockets (src/mount/tripod.js)' : '') +
          (variant.includes('-geared') ? ' + elevation drive (src/mount/drive.js)' : '') +
          (variant.endsWith('-left') ? ', mirrored in x' : ''),
        source_sha256: mesh.source_sha256,
        frame: mesh.frame,
        sizes: mountSizes(p),
      },
    };
    m.parts.push(part);
    // print coordinates -> assembly frame (inverse SCAD print transform) -> world at the selected pose
    const model = (q) => apply(mesh.toModel, q),
      fn =
        mesh.frame === 'cradle'
          ? (q) => {
              const v = rx(model(q), rad(p.elevation));
              v[2] += F.axisZ;
              return turn(v);
            }
          : mesh.frame === 'worm'
            ? (q) => {
                const v = wormPlace(p.elevation, variant.endsWith('-left'))(model(q));
                v[2] += F.axisZ;
                return turn(v);
              }
            : name === 'base'
              ? model
              : (q) => turn(model(q));
    m.instances.push({ part, a: 0, matrix: affine(fn) });
  }
  // Interference at this pose: one solid per part, transformed per instance; only overlapping bounds are intersected.
  const base = new Map(),
    place = (i) => {
      if (!base.has(i.part)) base.set(i.part, solid(i.part.mesh));
      const s = base.get(i.part).transform((q) => scenePoint(m, i, q)),
        { min, max } = s.raw.boundingBox();
      return { id: i.part.id, name: i.part.name, s, min, max };
    },
    touch = (a, b) => a.min.every((v, k) => v <= b.max[k] + 0.01) && a.max.every((v, k) => v >= b.min[k] - 0.01);
  const mounts = m.instances.filter((i) => i.part.kind === 'mount').map(place);
  let maxOverlap = 0;
  for (const i of m.instances.filter((i) => i.part.kind !== 'mount')) {
    const s = place(i);
    for (const t of mounts) {
      if (!touch(s, t)) continue;
      const overlap = s.s.intersect(t.s).raw.volume();
      maxOverlap = Math.max(maxOverlap, overlap);
      if (overlap > 0.1)
        throw new SettingError(
          `${i.part.name} interferes with ${t.name} where the dish points now. Change the elevation.`,
          'elevation',
        );
    }
  }
  // clearances are measured below the lowest mount face: the base bottom (z 0) or, without the base, the yoke plate (z 14)
  const b = sceneBounds(m),
    lo = rad(range[0]),
    hi = rad(range[1]),
    toCradle = (q) => {
      const v = rx(q, -Math.PI / 2);
      v[1] += F.hubL + 16 - 45 ** 2 / (4 * m.focal);
      return v;
    },
    points = [];
  let sweepMin = floor;
  for (const i of m.instances.filter((i) => i.part.kind !== 'mount'))
    for (const q of i.part.mesh.v) {
      const v = toCradle(localPoint(i, q));
      if (legs) points.push(v);
      let critical = Math.atan2(v[1], v[2]) + Math.PI;
      while (critical > Math.PI) critical -= 2 * Math.PI;
      const angles = [lo, hi, ...(critical >= lo && critical <= hi ? [critical] : [])];
      for (const a of angles) sweepMin = Math.min(sweepMin, F.axisZ + v[1] * Math.sin(a) + v[2] * Math.cos(a));
    }
  let tripod = null;
  // Masses for the loads and the tipping check: printed parts (as solid), aluminum rods and mast, the feed payload at its
  // focus, and the mount. `masses` swing with the dish, `fixed` stay.
  const masses = [],
    fixed = [];
  {
    const P = TRIPOD.density,
      cache = new Map(),
      mass = (part) => {
        if (!cache.has(part)) cache.set(part, meshMass(part.mesh));
        return cache.get(part);
      };
    for (const i of m.instances) {
      const { volume, centroid } = mass(i.part),
        g = (volume / 1000) * P.print;
      if (i.part.kind !== 'mount') {
        masses.push([toCradle(localPoint(i, centroid)), g]);
        continue;
      }
      const mesh = i.part.mesh,
        q = apply(mesh.toModel, centroid);
      (mesh.frame === 'cradle' ? masses : fixed).push([q, g]);
    }
    if (m.feed) {
      const g = m.feed;
      for (const l of g.legs)
        masses.push([
          toCradle(l.lower.map((x, k) => (x + l.upper[k]) / 2)),
          ((Math.PI * (g.rodDiameter / 2) ** 2 * l.cutLength) / 1000) * P.aluminum,
        ]);
      if (g.mast?.tube)
        masses.push([
          toCradle([0, 0, (g.mast.footTop + g.mast.tubeTop) / 2]),
          ((Math.PI * (g.mast.diameter - 1) * g.mast.cutLength) / 1000) * P.aluminum,
        ]);
      masses.push([
        toCradle([
          0,
          0,
          g.bowl?.insertFocus ?? g.disc?.feedZ ?? g.secondary?.backFocus ?? g.carrierFace, // where the feed's front is
        ]),
        p.feedPayload,
      ]);
    }
  }
  const loads = elevationLoads({
    masses,
    range,
    diameter: p.diameter,
    vertex: F.hubL + 16 - 45 ** 2 / (4 * m.focal),
    drive: p.mountDrive,
    clamps: clampCount(p),
    clampBolt: p.clampBolt,
  });
  if (legs) {
    const checks = tripodChecks(legs, { points, masses, fixed, axisZ: F.axisZ, range, lowest: sweepMin, pose: p });
    tripod = {
      ...legs,
      legs: legs.legs.map(({ at, ...l }) => l),
      ...checks,
      ...tipping({
        mass: [...masses, ...fixed].reduce((s, [, g]) => s + g, 0) / 1000,
        footRadius: checks.footRadius,
        axisHeight: checks.height + F.axisZ,
        comOffset: checks.comOffset,
        diameter: p.diameter,
      }),
    };
  }
  m.mount = {
    mode: 'simple-alt-az',
    sizes: mountSizes(p),
    loads,
    tripod,
    azimuth: p.azimuth,
    elevation: p.elevation,
    base: !!p.mountBase,
    arcLock: !p.mountDrive && !!p.mountArcLock,
    drive: p.mountDrive
      ? {
          kind: 'worm',
          degreesPerTurn,
          worm: [p.mountSides === 1 ? -DRIVE.x : DRIVE.x, -DRIVE.center], // its axis, before the azimuth turn
          turns: p.elevation / degreesPerTurn,
          stops: DRIVE.range.map((a, i) => a + (i ? DRIVE.stop : -DRIVE.stop)),
        }
      : null,
    parts: mountParts(p).map(([name, variant]) => ({ id: 'mount-' + name, variant })),
    lowestFace: p.mountBase ? 'base bottom' : 'yoke plate bottom',
    lowestFaceZ: floor,
    standClearance: Math.max(0, floor - b.min[2]),
    sweepStandClearance: floor - sweepMin,
    checkedPose: true,
    maxOverlap,
    source: 'cad/simple-mount.scad',
    plateThickness: F.plateT,
    elevationRange: range,
  };
}
// Bolt sizes and lengths for the selected options. Joint socket heads sit in counterbores 0.5 mm below the face; the
// screw (length under the head) runs through the rest of the plate to the tenon face, past the 0.5 mm insert recess and
// through the whole insert, and must stop short of the pilot end. Clamp bolts: the azimuth
// socket head stops above the base bottom into the captive nut, or with a plain hole (nutSeat) reaches through a washer
// and nut under the base; the elevation hex head starts at its pocket floor, or with a plain hole (headSeat) on a washer
// on the cheek's inner face, and reaches through a washer and the wing nut.
export function mountBolts(p) {
  const j = p.jointBolt,
    c = p.clampBolt,
    J = FASTENER[j],
    C = FASTENER[c],
    ins = F.insert,
    washerT = c >= 10 ? 2 : 1.6,
    joint = (plate) => stockLength(plate - (J.capK + 0.5) - ins.inset + ins.recess + J.insert),
    [crIn, crOut] = F.cheek,
    [upIn, upOut] = F.upright,
    head = p.headSeat ? crIn - washerT : crIn + C.headK + 0.2;
  return {
    joint: { size: j, insert: J.insert, pilot: insertPilot(p, j), upright: joint(F.yokeT), cheek: joint(F.plateT) },
    clamp: {
      size: c,
      knob: hasKnob(p),
      azimuth: hasKnob(p)
        ? knobStack(p).bolt
        : p.nutSeat
          ? stockLength(F.baseT + F.yokeT + 2 * washerT + C.nutH + 1.5)
          : stockDown(F.baseT + F.yokeT + washerT),
      elevation: stockLength(upOut - head + washerT + c + 1.5),
      af: C.nutAF,
      fender: { 6: '18–24', 8: '24–30', 10: '30–40' }[c],
    },
    arc: p.headSeat ? Math.ceil((crOut - crIn + 1.6 + upOut - upIn + 1.6 + 8 + 2) / 5) * 5 : F.arc.boltLength,
    // the drive's bolt runs from a washer under the housing to a lock nut in the knob; its housing screws start on a
    // washer on the ear and pass the insert
    drive: p.mountDrive
      ? {
          size: DRIVE.bolt,
          bolt: stockLength(DRIVE.knob.z[1] - DRIVE.nut - DRIVE.block.z[0] + 1.6 + 6 + 1),
          housing: stockLength(DRIVE.ear.x[1] - DRIVE.ear.x[0] + 1 + 0.5 + J.insert),
        }
      : null,
    stand: p.standBolt,
    standPlain: !p.mountBase && !!p.standSeat,
    hub: p.mountBolt,
  };
}
export function mountHardware(m) {
  if (!m.p.mountMode) return [];
  const p = m.p,
    base = p.mountBase,
    arc = !p.mountDrive && p.mountArcLock,
    ins = F.insert,
    up = F.uprightScrews,
    ch = F.cheekScrews,
    B = mountBolts(p),
    J = B.joint,
    drive = B.drive,
    c = B.clamp.size,
    n = clampCount(p),
    each = n > 1 ? ' One per side.' : '';
  return [
    ...(base
      ? [
          {
            item: 'azimuth clamp screw',
            spec: `M${c} × ${B.clamp.azimuth} ${B.clamp.knob ? 'hex' : 'socket'} head`,
            quantity: 1,
            note: B.clamp.knob
              ? `Up through the base and the yoke into the knob${p.nutSeat ? ', with a washer under its head' : '; its head sits in the pocket under the base'}.`
              : p.nutSeat
                ? 'Down through the yoke and base; washer and nut under the base, listed separately.'
                : 'Nut captured under base; washer and nut listed separately.',
          },
        ]
      : []),
    {
      item: drive ? 'elevation pivot bolt' : 'elevation clamp bolt',
      spec: `M${c} × ${B.clamp.elevation} hex head`,
      quantity: n,
      note:
        (p.headSeat
          ? 'Head and a washer on the inner face of the cheek; hold the head with a wrench when tightening. '
          : 'Head sits in the hex pocket inside the cheek; ') +
        `${p.headSeat ? 'Fender' : 'fender'} washer and ${drive ? 'lock' : 'wing'} nut listed separately.` +
        each,
    },
    ...(p.headSeat
      ? [
          {
            item: 'elevation head washer',
            spec: `M${c} flat washer`,
            quantity: n,
            note: 'Under the bolt head on the inner face of the cheek.',
          },
        ]
      : []),
    ...(base
      ? [
          {
            item: 'azimuth washer',
            spec: `M${c} flat washer`,
            quantity: p.nutSeat ? 2 : 1,
            note: B.clamp.knob
              ? `${p.nutSeat ? 'One under the bolt head, one' : 'On the yoke plate,'} under the knob.`
              : p.nutSeat
                ? 'One under the socket head, one under the nut.'
                : 'Under socket head.',
          },
          {
            item: 'azimuth nut',
            spec: `M${c} hex nut`,
            quantity: 1,
            note: B.clamp.knob
              ? 'In the pocket in the azimuth knob.'
              : p.nutSeat
                ? base === 2
                  ? 'Under the base, between the leg sockets.'
                  : 'Under the base. Your stand needs a clearance hole for the nut and a socket wrench.'
                : 'Captured under base.',
          },
        ]
      : []),
    {
      item: 'elevation washer',
      spec: `M${c} fender washer, ${B.clamp.fender} mm OD`,
      quantity: n,
      note: `Under the ${drive ? 'lock' : 'wing'} nut.`,
    },
    drive
      ? {
          item: 'elevation nut',
          spec: `M${c} nyloc nut (ISO 7040)`,
          quantity: n,
          note: 'Snug only: it takes the play out of the pivot. The worm holds the angle.' + each,
        }
      : { item: 'elevation nut', spec: `M${c} wing nut`, quantity: n, note: 'Hand-operated clamp.' + each },
    ...(drive
      ? [
          {
            item: 'drive bolt',
            spec: `M${drive.size} × ${drive.bolt} hex head (ISO 4014 or 4017)`,
            quantity: 1,
            note: 'Up through the housing and the worm. Head and washer under the housing; turns with the knob.',
          },
          {
            item: 'drive washer',
            spec: `M${drive.size} flat washer`,
            quantity: 1,
            note: 'Between the bolt head and the housing. A little grease here and on the thread.',
          },
          {
            item: 'drive nut',
            spec: `M${drive.size} nyloc nut (ISO 7040)`,
            quantity: 1,
            note: 'In the hex pocket in the knob. Tighten until the worm has no end play and still turns by hand.',
          },
          {
            item: 'drive housing screw',
            spec: `M${J.size} × ${drive.housing} socket head (ISO 4762)`,
            quantity: 2,
            note: 'Through the slots in the upright into the housing inserts.',
          },
          {
            item: 'drive housing washer',
            spec: `M${J.size} flat washer`,
            quantity: 2,
            note: 'Under the housing screw heads, over the slots.',
          },
        ]
      : []),
    {
      item: 'mount heat-set insert',
      spec: `M${J.size} heat-set insert, ${J.insert} mm long or shorter, for a Ø${J.pilot} mm pilot`,
      quantity: n * (up.count + ch.count) + (drive ? 2 : 0),
      note: `${up.count} in ${n > 1 ? 'each' : 'the'} upright foot, ${ch.count} in ${n > 1 ? 'each' : 'the'} cheek end face${drive ? ', 2 in the drive housing' : ''}; pilots are ${ins.depth} mm deep. Seat 0.5 mm below the tenon entry face; do not bury the insert to the pilot end.`,
    },
    {
      item: 'upright joint screw',
      spec: `M${J.size} × ${J.upright} socket head (ISO 4762)`,
      quantity: n * up.count,
      note: 'Up through the yoke plate into the upright inserts; heads in the counterbores under the plate, 0.5 mm below its face.',
    },
    {
      item: 'cheek joint screw',
      spec: `M${J.size} × ${J.cheek} socket head (ISO 4762)`,
      quantity: n * ch.count,
      note: 'From the hub face through the cradle plate into the cheek inserts; heads in the counterbores below the face, fitted before the dish hub.',
    },
    ...(arc
      ? [
          {
            item: 'arc lock bolt',
            spec: `M6 × ${B.arc} hex head (ISO 4017)`,
            quantity: 1,
            note: p.headSeat
              ? 'Head and a washer on the inner face of the cheek; runs in the upright arc slot.'
              : 'Head captive in the second hex pocket inside the cheek; runs in the upright arc slot.',
          },
          {
            item: 'arc lock washer',
            spec: 'M6 flat washer, 12 mm OD (ISO 7089)',
            quantity: p.headSeat ? 2 : 1,
            note: `${p.headSeat ? 'One under the head inside the cheek, one' : 'Under the nut'} on the upright outer face. A larger washer fouls the M${c} wing nut.`,
          },
          {
            item: 'arc lock nut',
            spec: 'M6 nyloc nut (ISO 10511)',
            quantity: 1,
            note: `10 mm wrench. Not a wing nut: its wings would foul the M${c} wing nut.`,
          },
        ]
      : []),
    ...(base === 2
      ? legHardware(m.mount.tripod)
      : [
          {
            item: 'stand fixing screw',
            spec: B.standPlain
              ? `M${B.stand} socket head + washer / length from stand thickness plus the 10 mm plate`
              : `M${B.stand} socket head (ISO 4762) / length from stand thickness`,
            quantity: 4,
            note: base
              ? 'Through the base; heads must sit below the azimuth bearing face.'
              : B.standPlain
                ? 'No base: down through the plain holes in the yoke plate into the stand; heads and washers on top.'
                : 'No base: down through the counterbores in the yoke plate into the stand; the heads sit below its top face.',
          },
        ]),
  ];
}
const legHardware = (t) => {
  const b = t.bolt,
    f = (x) => +x.toFixed(1);
  return [
    {
      item: 'tripod leg',
      spec: `Ø${+t.d.toFixed(2)} mm rod, tube or dowel, ${t.minLegLength} mm or longer`,
      quantity: 3,
      note: `Each sits ${f(t.engagement)} mm deep in its socket. Cut the top end square. ${t.limitedBy === 'stability' ? 'Shorter legs make the dish easier to tip.' : 'Shorter legs let the dish reach the ground.'}`,
    },
    {
      item: 'leg cross bolt',
      spec: `M${b.size} × ${b.length} socket head`,
      quantity: 3,
      note: `Across the socket flats, ${f(b.fromOpenEnd)} mm in from the socket mouth. Push the leg fully home, then drill Ø${b.size + 0.2} through it using the socket hole as the guide.`,
    },
    { item: 'leg bolt nut', spec: `M${b.size} nyloc`, quantity: 3 },
    { item: 'leg bolt washer', spec: `M${b.size} flat washer`, quantity: 6, note: 'One on each flat face.' },
  ];
};
export function mountGuide(m) {
  if (!m.mount) return '';
  const p = m.p,
    base = p.mountBase,
    drive = p.mountDrive,
    arc = !drive && p.mountArcLock,
    up = F.uprightScrews,
    ch = F.cheekScrews,
    ins = F.insert,
    names = mountParts(p).map((x) => x[0]),
    below = base ? 'the base' : 'the yoke plate',
    B = mountBolts(p),
    J = B.joint,
    c = B.clamp.size,
    M = p.mountBolt,
    two = p.mountSides === 2;
  const sideText = two
    ? `The ${drive ? 'pivot' : 'elevation clamp'} is on both sides: an upright and a cheek on each, the left ones mirror images of the right. Do every step below on both sides${drive ? '; the gear drive is on the right' : arc ? '; the arc lock is on the right' : ''}. `
    : p.mountSides === 1
      ? drive
        ? 'The arm and its drive are on the left (seen from behind the dish), the mirror image of the standard right-hand ones. Clockwise still raises the dish. '
        : 'The elevation clamp is on the left (seen from behind the dish): every arm is the mirror image of the standard right-hand one. With the bolt head held in the cheek, a slip that lets the dish nod down turns the bolt the way that tightens its wing nut. '
      : '';
  return `${names.length} printed mount parts: ${names.join(', ')}. ${sideText} Keep the exported print orientations: ${base === 2 ? 'base top face down with the leg sockets standing up, ' : base ? 'base top face down, ' : ''}yoke plate with its bearing face down, upright and cheek lying on their clamp faces, cradle hub face down${drive ? ', housing standing on its flat bottom with the pointer post up, worm standing on its knob' : ''}. They need no supports. The bolts between hub and cradle are listed with the dish; do not buy them twice. ${p.hubClamp ? `The four M${M} bolts of the hub stand out behind its plate. Put the cradle over them, with the cheek already fitted, and add a washer and a second nut on each: snug, about 0.5 N·m.` : p.mountThrough ? 'Install the hub with its through bolts, washers and nuts; the hardware list says where they sit.' : `Use M${M} × ${stockDown(12 + 1 + FASTENER[M].insert - 0.5)} with one 1 mm washer through the 12 mm cradle: nominal ${stockDown(12 + 1 + FASTENER[M].insert - 0.5) - 13} mm insert entry. Verify the actual stack and never bottom out.`}

Joints first. Heat-set the ${(two ? 2 : 1) * (up.count + ch.count)} M${J.size} inserts: ${up.count} into the pilots in the bottom of ${two ? 'each' : 'the'} upright and ${ch.count} into ${two ? 'each' : 'the'} cheek's end face, each 0.5 mm below its tenon entry face (the tip of the 2 mm tenon), not below the surrounding shoulder. Let them cool and scrape off any raised rim so the faces stay flat. Drop the upright's 2 mm tenon into the matching pocket in the yoke plate (it locates against the shoulder on the inside) and drive the ${up.count} × M${J.size} × ${J.upright} socket heads up through the plate from underneath. The heads sit in their counterbores, below the bottom face${base ? ', which is the azimuth bearing face' : ''}. Drop the cheek's 2 mm tenon into the pocket in the back of the cradle plate, so its end face and its two ribs sit flat on the plate, and fit it with the ${ch.count} × M${J.size} × ${J.cheek} socket heads from the hub face, heads in their counterbores, before the dish hub goes on that face. Tighten firmly; do not strip the inserts.

${base === 2 ? tripodText(m.mount.tripod, B, p) : base ? (B.clamp.knob ? `${knobText(B, p)} Fix the base to the stand with four M${B.stand} socket head screws in the counterbores. ` : p.nutSeat ? `Fix the base to the stand with four M${B.stand} socket head screws; the stand needs a clearance hole under the center for the azimuth nut. Place the yoke on the base and fit M${c} × ${B.clamp.azimuth} with a washer under the head and a washer and nut under the base. ` : `Seat the M${c} azimuth nut under the base before fixing the base to the stand with four M${B.stand} socket head screws in the counterbores. Place the yoke on the base and fit M${c} × ${B.clamp.azimuth} plus washer. `) : `No base: put the yoke plate, upright already fitted, on a flat stand and drive four M${B.stand} ${B.standPlain ? 'socket heads with washers down through its holes' : 'socket heads down through its counterbores'}. Do this before the cradle goes on; the screws are reached from above beside the upright. There is no azimuth clamp without the base: set azimuth by turning or re-fixing the stand. The central ${FASTENER[c].clear} mm hole stays open. `}${p.headSeat ? `Put the M${c} × ${B.clamp.elevation} hex bolt through the cheek from the inside with a washer under its head, pass it through the upright, then fit the fender washer and ${drive ? 'lock' : 'wing'} nut; hold the head with a wrench the first time you tighten it.` : `Seat the M${c} × ${B.clamp.elevation} hex head in the pocket inside the cheek, pass it through the upright, then fit the fender washer and ${drive ? 'lock' : 'wing'} nut.`} ${drive ? driveText(B) : ''}${arc ? `Arc lock: ${p.headSeat ? `put the M6 × ${B.arc} bolt with a washer through its hole in the cheek from the inside` : `seat the M6 × ${B.arc} head in the second pocket inside the cheek`} before offering the cradle up, so the bolt enters the upright's arc slot together with the M${c}. Fit the M6 washer and nyloc on the outside. To aim, loosen the nyloc and the wing nut, set the angle, tighten the wing nut, then snug the nyloc with a 10 mm wrench. The slot covers −10° to 100° and its ends stop travel just beyond. ` : ''}${drive ? `Hold the dish while loosening the azimuth clamp, which is a friction clamp.` : `Hold the dish while loosening either axis. Aim by hand; these are friction clamps, not geared drives.${two ? ' Tighten both wing nuts evenly.' : ''}`}

${loadText(m.mount.loads)}

${base === 2 ? tripodLimits(m.mount.tripod) : ''}${standText(m, below)} Aim in this kit: azimuth ${p.azimuth}°, elevation ${p.elevation}°${drive ? `, ${turnsText(p.elevation)}` : ''}. Printed parts were checked against each other at this aim only; your stand, the hardware and the cable were not. Sweep the dish slowly by hand the first time. ${base && !B.clamp.knob ? `The hex key reaches the azimuth clamp from above with the elevation between ${elevationRange(p)[0]}° and 30°. ` : ''}The 30 mm hub opening and 34 mm cradle port remain accessible; route and strain-relieve cables before aiming.

ASA or a qualified reinforced ASA can be considered for rigid mount parts using the supplier profile, 5–6 walls and locally solid clamp/bolt zones. Test ${drive ? 'the drive, the azimuth clamp and creep' : 'clamp slip and creep'} under the actual mass and temperature, and check the insert joints for creep and loosening along with the clamps. No load or wind rating is established for the ${drive ? 'gear teeth, the ' : ''}clamps, the inserts or the joints. Do not compensate for slip by indefinitely increasing torque; inspect and revise the clamp or add a suitable metal load path.`;
}
// How far the dish hangs below the mount's lowest face, which is what the stand or post has to make room for.
export function standText(m, below = m.mount.base ? 'the base' : 'the yoke plate') {
  const now = Math.ceil(m.mount.standClearance),
    sweep = Math.ceil(m.mount.sweepStandClearance),
    [lo, hi] = m.mount.elevationRange;
  return sweep <= 0
    ? `The dish stays above the bottom of ${below} at every elevation, so a flat table will do.`
    : `The dish hangs up to ${sweep} mm below the bottom of ${below} between ${lo}° and ${hi}° (${now > 0 ? `${now} mm` : 'not at all'} at this aim), so it needs a post, a table edge or a stand taller than that, plus room for the cable and your hands.`;
}
// Where the knob stands for an elevation, counted from the 0° stop.
export const turnsText = (el) => `${+(el / degreesPerTurn).toFixed(2)} knob turns above 0°`;
const loadText = (l) =>
  `Loads, estimated and not measured: the dish and feed weigh about ${l.mass.toFixed(1)} kg as solid plastic, with their center ${Math.round(l.ahead)} mm ahead of the elevation axis, and pull with up to ${l.gravity.toFixed(1)} N·m. Wind adds ${l.wind.map((w) => `${w.torque.toFixed(1)} N·m at ${w.speed} m/s`).join(', ')}. The ${l.by === 'gear' ? 'gear teeth take' : 'clamp, tightened hard by hand, holds'} about ${l.hold.toFixed(1)} N·m${
    l.holdsWeight
      ? `, which weight and wind together reach near ${Math.floor(l.windLimit)} m/s. Stow the dish in any strong wind: the seams, the pivot and the stand were not tested.`
      : l.by === 'gear'
        ? ` for a moment and ${l.sustained.toFixed(1)} N·m for good, less than this dish weighs on them. Support it from behind or choose a smaller dish.`
        : ', less than this dish needs. Use the geared drive or the arc lock.'
  }`;
const driveText = (B) =>
  `Tighten that lock nut only until the pivot has no side play and the dish still swings freely: the worm holds the angle, not friction.

The pivot holes are made to slide on the bolt; if yours is tight, run a drill of the bolt's size through them by hand.

Elevation drive, last. Heat-set two M${B.joint.size} inserts into the flat side of the housing. Grease the worm lightly with silicone or PTFE grease and lower it into the housing, thread first. Push the M${B.drive.size} × ${B.drive.bolt} bolt with a washer up through the housing and the worm, drop the nyloc nut into the pocket in the knob, and turn the bolt head with a 10 mm wrench until the worm has no end play and still turns easily by hand. Swing the dish level so that the 0 mark on the gear stands in the middle of the opening, turn the knob until its 0 faces the post, and slide the housing in from behind so that the thread enters the teeth. Fit the two M${B.joint.size} × ${B.drive.housing} screws with washers through the slots, finger tight. Push the housing toward the dish until the teeth touch without play, let it back off by a sheet of paper, and tighten. The pointer on the housing should read 0 with the knob at 0; if the knob is off, slide the housing out and mesh it again.

To aim, turn the knob: clockwise raises the dish, one turn is ${degreesPerTurn}°, and one notch of the grip is half a degree. The gear scale gives the elevation to 5° and the knob gives the rest: 40 on the gear and 3 on the knob is 43°. The dish stays where you leave it. The gear stops at both ends; do not force the knob past them. `;
const knobText = (B, p) =>
  `${p.nutSeat ? `Push the M${B.clamp.size} × ${B.clamp.azimuth} hex bolt with a washer up through the base from below; your stand needs a clearance hole for its head.` : `Seat the head of the M${B.clamp.size} × ${B.clamp.azimuth} hex bolt in the pocket under the base, pointing up.`} Place the yoke over it, then a washer, and screw on the azimuth knob with its M${B.clamp.size} nut in the pocket on top. To turn the dish, loosen the knob, turn, tighten.`;
const tripodText = (t, B, p) => {
  const b = t.bolt,
    f = (x) => +x.toFixed(1),
    c = B.clamp.size;
  return `Tripod: ${B.clamp.knob ? knobText(B, p) : p.nutSeat ? `place the yoke on the base and fit M${c} × ${B.clamp.azimuth} with a washer under the head and a washer and nut under the base, between the leg sockets.` : `seat the M${c} azimuth nut in the pocket under the base, place the yoke on the base and fit M${c} × ${B.clamp.azimuth} plus washer.`} Push each Ø${+t.d.toFixed(2)} mm leg fully into its socket (${f(t.engagement)} mm), drill Ø${b.size + 0.2} through the leg using the socket's cross hole as the guide, and fit M${b.size} × ${b.length} with a washer on each flat and a nyloc. Leg 1 points along the azimuth-zero direction; point it toward where the dish spends most of its time. `;
};
const tripodLimits = (t) =>
  `Leg sockets: ${t.splay}° splay, Ø${+t.bore.toFixed(1)} mm bores ${+t.engagement.toFixed(1)} mm deep, walls ${+t.rootWall.toFixed(1)} mm at the base tapering to ${+t.tipWall.toFixed(1)} mm at the mouth. With ${t.minLegLength} mm legs the feet sit on a ${Math.round(2 * t.footRadius)} mm circle and the base stands ${Math.round(t.height)} mm up. At that length the tripod's weakest edge sits ${TRIPOD.stability} times farther out than the worst center-of-mass offset over the elevation range (${Math.round(t.comOffset)} mm), and the dish stays ${TRIPOD.ground} mm off the ground. As an estimate, wind from the front tips it at about ${t.tipSpeed.toFixed(0)} m/s as it stands; ${t.ballast < 0.5 ? 'it stays up at 10 m/s' : `it needs about ${Math.ceil(t.ballast)} kg hung under its center to stay up at 10 m/s`}. This is a static check only: no wind rating. Stake or weight the feet outdoors. ${t.blocked ? `The dish reaches a leg between ${t.blocked[0]}° and ${t.blocked[1]}° elevation when facing it; aim above ${t.clearFrom}° or between legs.` : 'The dish clears the legs at every azimuth and elevation.'} `;
