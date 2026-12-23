// Geometry fingerprints, for refactoring: every part mesh, instance, plate, manifest and guide of a set of designs,
// hashed. A change that should not touch geometry must leave them all equal; a change that should shows exactly which
// parts moved.
//   npm run golden -- save      before the change (writes tmp/golden.json, not committed)
//   npm run golden              after it: lists every difference
import crypto from 'node:crypto';
import fs from 'node:fs';
import { spawn } from 'node:child_process';

const FILE = 'tmp/golden.json';
const SHARDS = 4;
const big = { bedX: 325, bedY: 320, bedZ: 325 };
const DESIGNS = {
  default: {},
  arcLock: { mountMode: 1, mountDrive: 0, azimuthKnob: 0, mountArcLock: 1 },
  screwedHub: { diameter: 600, ...big, hubClamp: 0, feedMode: 1 },
  bolts: { seamJoint: 0, hubClamp: 0 },
  boltsM3: { seamJoint: 0, seamBolt: 3, mountMode: 1, mountDrive: 0, azimuthKnob: 0, mountSides: 2 },
  deepRings: { diameter: 600, sectors: 12, rows: 2, fd: 0.25, ...big },
  cassegrain: {
    diameter: 500,
    ...big,
    feedMode: 2,
    frequencyGHz: 12,
    mountMode: 1,
    mountDrive: 0,
    azimuthKnob: 0,
    mountBase: 2,
  },
  gregorian: {
    feedMode: 3,
    diameter: 500,
    ...big,
    mountMode: 1,
    mountDrive: 0,
    azimuthKnob: 0,
    mountBase: 2,
    mountSides: 1,
  },
  facets: { rearStyle: 1, ribs: 3, diameter: 500 },
  through: { hubClamp: 0, rootThrough: 1, mountThrough: 0, hubFlat: 0, rootBolt: 5, mountBolt: 3 },
  big: { diameter: 1000, ...big, feedMode: 1 },
  override: { diameter: 600, ...big, connections: { families: { ring: { seamJoint: 0 } }, joints: {} } },
  bare: { rimSupport: 0, rimBand: 2, zScale: 100.4, staggerRings: 0, diameter: 600, ...big },
  fewestPlates: { segmentGoal: 1, diameter: 600, ...big },
  disc: { diameter: 500, ...big, feedMode: 4, frequencyGHz: 12.2, polarization: 2, mountMode: 1 },
  cartridge: { feedMode: 1, polarizer: 1, frequencyGHz: 12.2, mountMode: 1, mountBase: 2, mountSides: 2 },
  bowlCartridge: { feedMode: 3, polarizer: 1, frequencyGHz: 12.2, diameter: 500, ...big },
  lipRib: { supportStyle: 1, rimLip: 2, thickness: 3, fd: 0.5 },
  noBase: {
    mountMode: 1,
    mountDrive: 0,
    azimuthKnob: 0,
    mountBase: 0,
    clampBolt: 10,
    jointBolt: 5,
    headSeat: 1,
    standSeat: 1,
    feedMode: 1,
    rodDiameter: 0,
    frequencyGHz: 10,
  },
};
const sha = (...chunks) => {
  const h = crypto.createHash('sha256');
  for (const c of chunks) h.update(c);
  return h.digest('hex').slice(0, 16);
};
const meshHash = (m) =>
  sha(Float64Array.from(m.v.flat().map((v) => Math.round(v * 1e5) / 1e5 + 0)), Uint32Array.from(m.f.flat()));

const [mode = 'compare', shard] = process.argv.slice(2);
if (mode === 'shard') {
  const { build, defaults } = await import('../src/dish/geometry.js');
  const { manifest, guide } = await import('../src/export/exports.js');
  const result = {};
  Object.entries(DESIGNS).forEach(([name, settings], i) => {
    if (i % SHARDS !== Number(shard)) return;
    try {
      const m = build({ ...defaults, ...settings });
      const entry = {};
      for (const p of m.parts) entry['part ' + p.id] = [p.qty, meshHash(p.mesh), meshHash(p.output)].join(' ');
      entry.instances = sha(JSON.stringify(m.instances.map((x) => [x.part.id, x.a, x.matrix])));
      entry.plates = sha(JSON.stringify(m.plates.map((q) => q.placements.map((z) => [z.copy, z.x, z.y, z.yaw]))));
      entry.manifest = sha(JSON.stringify(manifest(m)).replace(/"(build|app|generator|code)":"[^"]*"/g, ''));
      entry.guide = sha(guide(m));
      result[name] = entry;
    } catch (e) {
      result[name] = { error: e.message };
    }
  });
  process.stdout.write(JSON.stringify(result));
} else {
  const outputs = await Promise.all(
    Array.from(
      { length: SHARDS },
      (_, i) =>
        new Promise((resolve, reject) => {
          const child = spawn(process.execPath, ['scripts/golden.mjs', 'shard', String(i)], {
            stdio: ['ignore', 'pipe', 'inherit'],
          });
          let text = '';
          child.stdout.on('data', (d) => (text += d));
          child.on('close', (code) => (code ? reject(Error(`shard ${i} failed`)) : resolve(JSON.parse(text))));
        }),
    ),
  );
  const now = Object.assign({}, ...outputs);
  if (mode === 'save') {
    fs.mkdirSync('tmp', { recursive: true });
    fs.writeFileSync(FILE, JSON.stringify(now, null, 1));
    console.log(`Saved ${Object.keys(now).length} designs to ${FILE}.`);
  } else {
    const before = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    let different = 0;
    for (const name of Object.keys(DESIGNS)) {
      const [a, b] = [before[name] ?? {}, now[name] ?? {}];
      const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => a[k] !== b[k]);
      if (keys.length)
        console.log(`${name}: ${keys.map((k) => (k in a ? (k in b ? k : `${k} (gone)`) : `${k} (new)`)).join(', ')}`);
      different += keys.length;
    }
    console.log(different ? `${different} differences.` : `Identical: ${Object.keys(DESIGNS).length} designs.`);
    process.exit(different ? 1 : 0);
  }
}
