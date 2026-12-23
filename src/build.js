// Builds the whole model from the settings: segmentation, petals and hub, seam hardware, feed, mount and print plates.
import { rootChoice } from './core/connections.js';
import { defaults, validate } from './core/params.js';
import { SettingError } from './core/setting-error.js';
import { patch, bounds, printMesh, packAll, zAt } from './core/mesh.js';
import { solidScope } from './core/solid.js';
import { appendFeedParts } from './feed/feed.js';
import { appendMount } from './mount/mount.js';
import { printZ, sidePrint, supportedBed, chooseBed } from './dish/orient.js';
import { petalSignature, meshedPanel } from './dish/petal.js';
import { hubSolid } from './dish/hub.js';
import { bedChoices, dishPart } from './dish/memo.js';
import { plan } from './dish/plan.js';
import { seamStations, installConnections } from './dish/seams.js';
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
      step = TAU / n;
    const add = (id, name, mesh, qty, angles, kind, row, spec = {}) => {
      let choice = bedChoices.get(mesh);
      if (!choice) {
        const pm = kind === 'panel' ? sidePrint(mesh, n, printZ(p)) : printMesh(mesh);
        choice = kind === 'panel' && p.rimSupport && row === rows - 1 ? supportedBed(mesh, p, n) : chooseBed(pm, p);
        if (choice) bedChoices.set(mesh, choice);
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
            local = { ...p, rootThrough: rootChoice(p, i) },
            signature = petalSignature(local, n, rows, j, angle);
          if (groups.has(signature)) groups.get(signature).angles.push(angle);
          else
            groups.set(signature, {
              ...dishPart(p, `panel:${j}:${signature}:${n}:${rows}`, () => meshedPanel(local, n, rows, j, angle)),
              angles: [angle],
            });
        }
        let v = 0;
        for (const group of groups.values()) {
          v++;
          add(
            `petal-${j + 1}-variant-${v}`,
            `Petal ${j + 1} · variant ${v}`,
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
      for (let j = 0; j < rows; j++) {
        const angles = Array.from({ length: n }, (_, i) => i * step + (p.staggerRings ? ((j % 2) * PI) / n : 0)),
          { mesh, spec } = dishPart(p, `panel:${j}:${n}:${rows}`, () => meshedPanel(p, n, rows, j));
        add(`petal-${j + 1}`, `Petal ${j + 1}`, mesh, n, angles, 'panel', j, spec);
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
    if (p.connections) installConnections(m);
    else m.bolts = seamStations(parts) + n;
    appendFeedParts(m, { patch, printMesh, bounds });
    appendMount(m);
    m.rootScrew = `M${p.rootBolt} × ${rootScrew(p)}`;
    m.warnings = dishWarnings(m);
    for (const part of parts) part.printIncluded = p.printSelection?.[part.kind] !== false;
    m.plates = p.packPlates ? packAll(parts, p) : [];
    return m;
  });
}
