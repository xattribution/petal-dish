import assert from 'node:assert/strict';
import { build, defaults, hardwareSchedule, stationFrame, validate, volume } from '../src/dish/geometry.js';
import { connectionCatalog } from '../src/core/connections.js';
import { localPoint, rz } from '../src/core/scene.js';
import { cylinder, solid, solidScope } from '../src/core/solid.js';
import { manifest, kit } from '../src/export/exports.js';
import { unzip } from '../src/export/zip.js';
const names = async (m) => Object.keys(await unzip(kit(m)));
// Every joint can be set by itself: the seams of a family, one seam, one petal at the hub, one hole of the mount.
for (const staggerRings of [0, 1]) {
  const parameters = { ...defaults, hubClamp: 0, diameter: 700, resolution: 10, staggerRings, packPlates: 1 },
    base = build(parameters),
    catalog = connectionCatalog(base),
    target = catalog.find((j) => j.family === 'radial');
  assert(catalog.filter((j) => j.family === 'radial' || j.family === 'ring').every((j) => j.parts.length === 2));
  assert(catalog.filter((j) => j.family === 'radial' || j.family === 'ring').every((j) => j.method === 5));
  const m = build({
      ...parameters,
      connections: {
        families: { radial: { seamJoint: 0, seamBolt: 3 } },
        joints: { [target.id]: { seamJoint: 0, seamBolt: 4 } },
        roots: { 0: 1 },
        mounts: { 1: 0 },
      },
      printSelection: { screw: false },
    }),
    changed = connectionCatalog(m);
  const joint = changed.find((j) => j.id === target.id),
    stations = (list) => list.reduce((n, j) => n + j.stations, 0);
  assert.equal(joint.method, 0);
  assert.equal(joint.size, 4);
  assert.equal(joint.parts.length, 2);
  assert(changed.filter((j) => j.family === 'ring').every((j) => j.method === 5));
  assert(changed.filter((j) => j.family === 'radial' && j !== joint).every((j) => j.method === 0 && j.size === 3));
  assert(changed.filter((j) => j.family === 'root' && j.index !== 0).every((j) => j.method === 0));
  assert.equal(changed.find((j) => j.id === 'root:0').method, 1);
  assert(m.parts.filter((p) => p.row === 0).length > 1);
  assert(m.parts.every((p) => volume(p.mesh) > 0));
  // what the seams take, counted in the model, in the list of joints and on the dish
  assert.deepEqual(m.seams, {
    screws: stations(changed.filter((j) => j.family === 'ring')),
    bolts: { 3: stations(changed.filter((j) => j.family === 'radial' && j !== joint)), 4: joint.stations },
  });
  assert.equal(m.instances.filter((i) => i.part.kind === 'screw').length, m.seams.screws);
  assert.equal(m.bolts, m.seams.bolts[3] + m.seams.bolts[4] + m.layout.n);
  assert(m.plates.every((p) => p.placements.every((q) => q.part.kind !== 'screw')));
  const schedule = hardwareSchedule(m);
  for (const [spec, n] of [
    ['M3 × 16 socket head', m.seams.bolts[3]],
    ['M4 × 20 socket head', m.seams.bolts[4]],
  ])
    assert.equal(schedule.find((h) => h.item === 'seam screw' && h.spec === spec).quantity, n);
  assert.match(schedule.find((h) => h.item === 'printed seam screw').spec, /^reuse/);
  assert.equal(
    schedule.filter((h) => h.item === 'root screw').reduce((n, h) => n + h.quantity, 0),
    m.layout.n,
  );
  assert.equal(schedule.find((h) => h.item === 'root nut').quantity, 1);
  assert.equal(
    schedule.filter((h) => h.item === 'external mount screw').reduce((n, h) => n + h.quantity, 0),
    4,
  );
  const man = manifest(m);
  assert.equal(man.connections.length, changed.length);
  assert.equal(man.seam_fastening, 'mixed');
  assert.deepEqual(man.seam_methods, {
    bolts: changed.filter((j) => j.family === 'radial').length,
    'printed screws': changed.filter((j) => j.family === 'ring').length,
  });
  const files = await names(m);
  assert(files.includes('CONNECTIONS.csv'));
  assert(!files.some((n) => n.startsWith('seam-screw_qty-')), 'screws that are not printed are not in the kit');
  for (const strip of ['screw', 'bolt-M3', 'bolt-M4'])
    for (const side of ['A', 'B']) assert(files.includes(`FIT_TEST/seam-${strip}-strip-${side}.stl`), strip + side);
  for (const n of [
    'seam-screw-play-0.25',
    'seam-screw-play-0.40',
    'seam-screw-play-0.55',
    'screw-key',
    'M4-bush-seat',
    'M4-bush-boss',
  ])
    assert(files.includes(`FIT_TEST/${n}.stl`), n);
  console.log(
    'PASS paired mixed seams, individual overrides, root/mount hardware, print exclusion and export map',
    staggerRings,
  );
}
// One overridden joint on a 600 mm dish: the two halves of a station, computed from different petal variants,
// can land either side of a 0.1 mm rounding boundary; pairing must still match them (UI review bug B1).
for (const seamJoint of [0, 5]) {
  const parameters = { ...defaults, diameter: 600, bedX: 300, bedY: 300, bedZ: 330, seamJoint },
    id = connectionCatalog(build(parameters)).find((j) => j.family === 'radial').id;
  for (const own of [{ seamJoint: 5 - seamJoint }, { seamJoint: 0, seamBolt: 3 }, { seamJoint: 5, seamBolt: 3 }]) {
    const m = build({ ...parameters, connections: { joints: { [id]: own } } }),
      joints = connectionCatalog(m),
      joint = joints.find((j) => j.id === id);
    assert.equal(joint.method, own.seamJoint);
    assert(joints.every((j) => j === joint || j.method === seamJoint));
    assert.equal(
      m.seams.screws + m.seams.bolts[3] + m.seams.bolts[4],
      joints.reduce((n, j) => n + j.stations, 0),
    );
  }
  console.log('PASS single-joint overrides on a 600 mm dish pair every station, the rest', seamJoint);
}
// Screws and bolts side by side in one dish: where a ring seam meets the petal seams, neither stands in the other's way.
for (const [radial, ring] of [
  [5, 0],
  [0, 5],
])
  for (const o of [
    { diameter: 600, sectors: 8 },
    { diameter: 600, sectors: 12, fd: 0.25 },
    { diameter: 700, sectors: 8, staggerRings: 0 },
  ]) {
    const m = build({
        ...{
          ...defaults,
          bedX: 350,
          bedY: 350,
          bedZ: 350,
          resolution: 10,
          packPlates: 0,
          rimSupport: 0,
          rows: 2,
          ...o,
        },
        connections: { families: { radial: { seamJoint: radial }, ring: { seamJoint: ring } } },
      }),
      label = `${JSON.stringify(o)}, ${ring ? 'screws' : 'bolts'} between the rings`;
    assert(m.seams.screws > 0 && m.seams.bolts[4] > 0, label);
    solidScope(() => {
      const petals = m.instances
          .filter((i) => i.part.kind === 'panel')
          .map((i) => solid(i.part.mesh).transform((q) => rz(q, i.a))),
        fasteners = m.instances
          .filter((i) => i.part.kind === 'screw')
          .map((i) => solid(i.part.mesh).transform(([x, y, z]) => localPoint(i, [x, y, z - 0.02])));
      // a bolt with its head on one side and its nut on the other, each on a washer, once for the two petals it joins
      for (const i of m.instances)
        for (const f of i.part.spec?.flanges ?? [])
          if (f.joint === 0 && f.male)
            for (const k of f.stations.keys()) {
              const F = stationFrame(f, k),
                rod = (a, b, r) => cylinder(rz(F(a, 0, 0), i.a), rz(F(b, 0, 0), i.a), r, 24);
              fasteners.push(
                rod(-9.1, 9.8, 2)
                  .union(rod(5.02, 9.8, 4))
                  .union(rod(-9.1, -5.02, 4)),
              );
            }
      assert.equal(fasteners.length, m.seams.screws + m.seams.bolts[4], label);
      const boxes = [...petals, ...fasteners].map((s) => [s, s.raw.boundingBox()]),
        near = (a, b) => [0, 1, 2].every((k) => a.min[k] <= b.max[k] && b.min[k] <= a.max[k]);
      for (const [n, [s, box]] of boxes.slice(petals.length).entries())
        for (const [j, [other, there]] of boxes.entries()) {
          if (j >= petals.length + n || !near(box, there)) continue;
          const v = s.intersect(other).raw.volume();
          assert(
            v < 0.1,
            `${label}: ${v.toFixed(2)} mm³ of fastener ${n + 1} in ${j < petals.length ? 'a petal' : 'another'}`,
          );
        }
    });
    console.log('PASS screws and bolts clear each other:', label);
  }
// A clamped hub holds all petals at once: choices for single petals or mount holes are left out, and nothing lists them.
{
  const p = { ...defaults, resolution: 10, packPlates: 0, connections: { roots: { 0: 1 }, mounts: { 1: 0 } } },
    m = build(p),
    plain = build({ ...p, connections: undefined });
  assert.deepEqual(
    connectionCatalog(m).map((j) => j.family),
    Array(m.layout.n).fill('radial'),
  );
  assert.equal(m.p.connections, undefined);
  assert.deepEqual(
    m.parts.map((x) => [x.id, x.qty]),
    plain.parts.map((x) => [x.id, x.qty]),
    'every petal stays the same part',
  );
  const seams = build({ ...p, connections: { ...p.connections, families: { radial: { seamJoint: 0 } } } });
  assert.deepEqual(seams.p.connections, { families: { radial: { seamJoint: 0 } } });
  assert.equal(seams.seams.screws, 0);
  assert(!seams.parts.some((x) => x.kind === 'screw'));
  console.log('PASS a clamped hub has no joints of its own');
}
assert.doesNotThrow(() => validate({ ...defaults, connections: { families: { radial: { seamJoint: 5 } } } }));
for (const seamJoint of [1, 2, 3, 4, 8])
  assert.throws(() => validate({ ...defaults, connections: { families: { ring: { seamJoint } } } }));
assert.throws(() => validate({ ...defaults, connections: { joints: { x: { seamBolt: 5 } } } }));
console.log('PASS connection input validation');
