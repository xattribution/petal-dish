// Builds the whole model from the settings: segmentation, petals and hub, seam hardware, feed, mount and print plates.
import { rootChoice } from './core/connections.js';
import { defaults, usesClips, usesLevers, usesWedges, validate } from './core/params.js';
import { SettingError } from './core/setting-error.js';
import { patch, bounds, printMesh, packAll, zAt } from './core/mesh.js';
import { solidScope, solid } from './core/solid.js';
import { affine, rz } from './core/scene.js';
import { feedRow, rodCount, appendFeedParts } from './feed/feed.js';
import { appendMount } from './mount/mount.js';
import { printZ, sidePrint, supportedBed, chooseBed } from './dish/orient.js';
import { petalSignature, meshedPanel } from './dish/petal.js';
import { hubSolid } from './dish/hub.js';
import { bedChoices, dishPart } from './dish/memo.js';
import { plan } from './dish/plan.js';
import { clipSolid } from './dish/clip.js';
import { stationFrame, seamStations, leverProbe, installConnections, addLevers } from './dish/seams.js';
import { placeWedges } from './dish/wedge-placement.js';
import { rootScrew } from './dish/hardware.js';
import { dishWarnings } from './dish/warnings.js';
const PI = Math.PI,
  TAU = 2 * PI;
export function build(input) {
  const p = validate({ ...defaults, ...input }),
    layout = dishPart(p, 'plan', () => plan(p));
  return solidScope(() => {
    const { n, rows } = layout,
      parts = [],
      instances = [],
      step = TAU / n,
      rodRow = p.feedMode ? feedRow(p, n, rows) : -1;
    const add = (id, name, mesh, qty, angles, kind, row, spec = {}) => {
      let choice = bedChoices.get(mesh);
      if (!choice) {
        const pm =
          kind === 'panel'
            ? sidePrint(mesh, n, printZ(p))
            : kind === 'clip'
              ? printMesh({ v: mesh.v.map(([x, y, z]) => [x, z, -y]), f: mesh.f })
              : printMesh(mesh);
        choice = kind === 'panel' && p.rimSupport && row === rows - 1 ? supportedBed(mesh, p, n) : chooseBed(pm, p);
        if (choice && (kind === 'panel' || kind === 'hub')) bedChoices.set(mesh, choice);
      }
      if (!choice)
        throw new SettingError(
          `${name} does not fit the print volume with its joints. Use a larger print volume or more petals.`,
          'bedX',
        );
      const part = {
        id,
        name,
        mesh,
        print: choice.print || choice.mesh,
        output: choice.mesh,
        dim: choice.dim,
        qty,
        kind,
        row,
        spec,
        angle: 90,
        bedRotation: choice.yaw,
        supportMeshes: choice.support ? [choice.support] : [],
        ...(choice.rimSupport ? { rimSupport: choice.rimSupport } : {}),
      };
      parts.push(part);
      angles.forEach((a) => instances.push({ part, a }));
      return part;
    };
    if (p.connections) {
      for (let j = 0; j < rows; j++) {
        const groups = new Map();
        for (let i = 0; i < n; i++) {
          const angle = i * step + (p.staggerRings ? ((j % 2) * PI) / n : 0),
            mount = Boolean(p.feedMode && j === rodRow && i % (n / rodCount(p, n)) === 0),
            local = { ...p, rootThrough: rootChoice(p, i) },
            signature = petalSignature(local, n, rows, j, mount, angle);
          if (groups.has(signature)) groups.get(signature).angles.push(angle);
          else
            groups.set(signature, {
              ...dishPart(p, `panel:${j}:${signature}:${n}:${rows}`, () =>
                meshedPanel(local, n, rows, j, mount, angle),
              ),
              angles: [angle],
              mount,
            });
        }
        let v = 0;
        for (const group of groups.values()) {
          v++;
          add(
            `petal-${j + 1}-variant-${v}`,
            `Petal ${j + 1} · variant ${v}${group.mount ? ' · rod mount' : ''}`,
            group.mesh,
            group.angles.length,
            group.angles,
            'panel',
            j,
            group.spec,
          );
        }
      }
    } else {
      for (let j = 0; j < rows; j++)
        for (const mount of [false, true]) {
          const angles = Array.from({ length: n }, (_, i) => i)
            .filter((i) => Boolean(p.feedMode && j === rodRow && i % (n / rodCount(p, n)) === 0) === mount)
            .map((i) => i * step + (p.staggerRings ? ((j % 2) * PI) / n : 0));
          if (!angles.length) continue;
          const { mesh, spec } = dishPart(p, `panel:${j}:${mount}:${n}:${rows}`, () =>
            meshedPanel(p, n, rows, j, mount),
          );
          add(
            `petal-${j + 1}${mount ? '-mount' : ''}`,
            `Petal ${j + 1}${mount ? ' · rod mount' : ''}`,
            mesh,
            angles.length,
            angles,
            'panel',
            j,
            spec,
          );
        }
    }
    add(
      'hub',
      'Hub · clear center',
      dishPart(p, `hub:${n}`, () => solidScope(() => hubSolid(p, n).mesh())),
      1,
      [0],
      'hub',
      -1,
    );
    const seams = seamStations(parts);
    const m = {
      p,
      layout,
      parts,
      instances,
      ringPhases: Array.from({ length: rows }, (_, j) => (p.staggerRings ? ((j % 2) * PI) / n : 0)),
      depth: zAt(p.diameter / 2, p),
      focal: p.diameter * p.fd,
      bolts: 0,
    };
    if (p.connections) {
      installConnections(m, add);
    } else {
      if (usesClips(p))
        add(
          'seam-clip',
          'Seam clip',
          clipSolid(p.clipFit, p.clipDetent, (X, Y, U) => [X, U, Y]).mesh(),
          seams + Math.max(2, Math.ceil(seams / 10)),
          [],
          'clip',
          -1,
        );
      m.bolts = (p.seamJoint === 0 || p.seamJoint === 2 ? seams : 0) + n;
      // One wedge-key set per seam station, placed from the upper (male) flange, which every seam has exactly once.
      if (usesWedges(p)) {
        const list = [];
        for (const ins of instances.filter((i) => i.part.kind === 'panel'))
          for (const f of ins.part.spec.flanges)
            if (f.male) for (let k = 0; k < f.stations.length; k++) list.push({ ins, f, k, F: stationFrame(f, k) });
        if (list.length !== seams)
          throw new SettingError(
            'Seam stations do not pair across the seams. Change mesh or segmentation.',
            'resolution',
          );
        m.wedgeCounts = placeWedges(m, list);
      }
      // One clip or one lever set per seam station, shown installed; stations are shared by two petals, so pair them once.
      const fitted = usesClips(p)
        ? [parts.find((q) => q.kind === 'clip')]
        : usesLevers(p)
          ? addLevers(p, parts, seams)
          : [];
      if (fitted.length) {
        const placed = [],
          panels = instances.filter((i) => i.part.kind === 'panel');
        // A lever set sits on the +X side of the station; where that side meets another flange (ring junctions) it is turned to -X.
        const collides = usesLevers(p) ? leverProbe(panels) : null,
          leverSet = collides ? fitted.map((part) => solid(part.mesh)).reduce((x, y) => x.union(y)) : null;
        for (const ins of panels)
          for (const f of ins.part.spec.flanges)
            for (let k = 0; k < f.stations.length; k++) {
              const F = stationFrame(f, k),
                center = rz(F(0, 0, 0), ins.a);
              if (placed.some((q) => Math.hypot(...q.map((x, j) => x - center[j])) < 0.15)) continue;
              placed.push(center);
              // Where neither side has room (some ring junctions), that station takes a seam bolt instead; every station has the hole.
              let g = 1;
              if (collides && collides(leverSet, F, ins.a, 1)) {
                g = -1;
                if (collides(leverSet, F, ins.a, -1)) {
                  m.boltStations = (m.boltStations || 0) + 1;
                  continue;
                }
              }
              for (const part of fitted)
                instances.push({
                  part,
                  a: ins.a,
                  matrix:
                    part.kind === 'clip'
                      ? affine(([x, u, y]) => F(x, y, u))
                      : affine(([x, y, u]) => F(g * x, y, g * u)),
                });
            }
        if (placed.length !== seams)
          throw new SettingError(
            'Seam stations do not pair across the seams. Change mesh or segmentation.',
            'resolution',
          );
        const installed = placed.length - (m.boltStations || 0),
          spares = Math.max(2, Math.ceil(installed / 10));
        if (!installed)
          throw new SettingError('No seam has room for a lever. Use bolts or clips.', 'seamJoint', { seamJoint: 0 });
        for (const part of fitted) {
          if (part.kind === 'lever') part.qty = installed + spares;
          part.installed = installed;
          part.spares = part.qty - installed;
        }
        m.bolts += m.boltStations || 0;
      }
    }
    appendFeedParts(m, { patch, printMesh, bounds });
    appendMount(m);
    m.rootScrew = `M${p.rootBolt} × ${rootScrew(p)}`;
    m.warnings = dishWarnings(m);
    for (const part of parts) part.printIncluded = p.printSelection?.[part.kind] !== false;
    m.plates = p.packPlates ? packAll(parts, p) : [];
    return m;
  });
}
