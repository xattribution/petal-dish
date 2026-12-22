import assert from 'node:assert/strict';
import { build, defaults, hardwareSchedule, validate, volume } from '../src/dish/geometry.js';
import { connectionCatalog } from '../src/core/connections.js';
import { localPoint } from '../src/core/scene.js';
import { solid, solidScope } from '../src/core/solid.js';
import { manifest, kit } from '../src/export/exports.js';
import { unzip } from '../src/export/zip.js';
for (const staggerRings of [0, 1]) {
  const parameters = { ...defaults, diameter: 700, resolution: 10, staggerRings, packPlates: 1 },
    base = build(parameters),
    catalog = connectionCatalog(base),
    target = catalog.find((j) => j.family === 'radial');
  assert(catalog.filter((j) => j.family === 'radial' || j.family === 'ring').every((j) => j.parts.length === 2));
  const m = build({
      ...parameters,
      connections: {
        families: { ring: { seamJoint: 1 } },
        joints: { [target.id]: { seamJoint: 2, seamBolt: 4 } },
        roots: { 0: 1 },
        mounts: { 1: 0 },
      },
      printSelection: { clip: false },
    }),
    changed = connectionCatalog(m);
  const joint = changed.find((j) => j.id === target.id);
  assert.equal(joint.method, 2);
  assert.equal(joint.size, 4);
  assert.equal(joint.parts.length, 2);
  assert(changed.filter((j) => j.family === 'ring').every((j) => j.method === 1));
  assert(changed.filter((j) => j.family === 'root' && j.index !== 0).every((j) => j.method === 0));
  assert.equal(changed.find((j) => j.id === 'root:0').method, 1);
  assert(m.parts.filter((p) => p.row === 0).length > 1);
  assert(m.parts.every((p) => volume(p.mesh) > 0));
  assert(m.plates.every((p) => p.placements.every((q) => q.part.kind !== 'clip')));
  const schedule = hardwareSchedule(m);
  assert.equal(
    schedule.filter((h) => h.item === 'root screw').reduce((n, h) => n + h.quantity, 0),
    m.layout.n,
  );
  assert.equal(schedule.find((h) => h.item === 'root nut').quantity, 1);
  assert.equal(
    schedule.filter((h) => h.item === 'external mount screw').reduce((n, h) => n + h.quantity, 0),
    4,
  );
  assert.equal(manifest(m).connections.length, changed.length);
  const data = await kit(m).arrayBuffer(),
    view = new DataView(data),
    names = [];
  let offset = 0;
  while (view.getUint32(offset, true) === 0x04034b50) {
    const n = view.getUint16(offset + 26, true),
      extra = view.getUint16(offset + 28, true),
      size = view.getUint32(offset + 18, true);
    names.push(new TextDecoder().decode(data.slice(offset + 30, offset + 30 + n)));
    offset += 30 + n + extra + size;
  }
  assert(names.includes('CONNECTIONS.csv'));
  assert(!names.some((n) => n.startsWith('seam-clip_qty-')));
  assert(names.some((n) => n.includes('seam-clip-fit-')));
  console.log(
    'PASS paired mixed seams, individual overrides, root/mount hardware, print exclusion and export map',
    staggerRings,
  );
}
// One overridden joint on a 600 mm lever dish: the two halves of a station, computed from different petal variants,
// can land either side of a 0.1 mm rounding boundary; pairing must still match them (UI review bug B1).
{
  const parameters = { ...defaults, diameter: 600, bedX: 300, bedY: 300, bedZ: 330, seamJoint: 3 },
    id = connectionCatalog(build(parameters)).find((j) => j.family === 'radial').id;
  for (const seamJoint of [0, 1, 2]) {
    const m = build({ ...parameters, connections: { joints: { [id]: { seamJoint } } } });
    assert.equal(connectionCatalog(m).find((j) => j.id === id).method, seamJoint);
  }
  console.log('PASS single-joint overrides on a 600 mm lever dish pair every station');
}
// Wedge keys as overrides: the ring family and one radial joint; both sides of each joint match, one set per station.
{
  const parameters = { ...defaults, diameter: 700, resolution: 10 },
    base = build(parameters),
    target = connectionCatalog(base).find((j) => j.family === 'radial');
  const m = build({
      ...parameters,
      connections: { families: { ring: { seamJoint: 4 } }, joints: { [target.id]: { seamJoint: 4 } } },
    }),
    catalog = connectionCatalog(m),
    wedgeJoints = catalog.filter((j) => j.method === 4);
  assert(catalog.filter((j) => j.family === 'ring').every((j) => j.method === 4));
  assert.equal(catalog.find((j) => j.id === target.id).method, 4);
  assert(catalog.filter((j) => j.family === 'radial' && j.id !== target.id).every((j) => j.method === 0));
  const stations = wedgeJoints.reduce((n, j) => n + j.stations, 0),
    c = m.connectionCounts,
    key = m.parts.find((p) => p.id === 'wedge-key-key');
  assert.equal(c.wedge + c.thumb, stations);
  assert.equal(key.installed, c.wedge);
  assert.equal(key.qty, c.wedge + Math.max(2, Math.ceil(c.wedge / 10)));
  assert.equal(m.instances.filter((i) => i.part === key).length, c.wedge);
  const schedule = hardwareSchedule(m);
  assert.equal(schedule.find((h) => h.item === 'wedge key set').quantity, key.qty);
  assert.equal(schedule.find((h) => h.item === 'seam screw').quantity, c.bolts[3]);
  const man = manifest(m);
  assert.equal(man.wedge_keys.installed, c.wedge);
  assert(man.connections.some((j) => j.method === 4));
  const names = Object.keys(await unzip(kit(m)));
  assert(names.some((n) => n.startsWith('wedge-key-wedge_qty-')));
  assert(names.includes('FIT_TEST/wedge-taper-1to12.stl'));
  assert(names.some((n) => n.startsWith('FIT_TEST/seam-4-M3-strip-A')));
  assert.doesNotThrow(() => validate({ ...defaults, connections: { families: { radial: { seamJoint: 4 } } } }));
  assert.throws(() => validate({ ...defaults, connections: { families: { radial: { seamJoint: 5 } } } }));
  console.log('PASS wedge keys as family and joint overrides', c);
}
// Where rings meet, the sets of neighboring seams stand close together: none may reach into another, and every station has
// a set or a thumb screw. With aligned rings two stations share each corner, and one of the two stays open.
for (const [c, open] of [
  [{ diameter: 700 }, 0],
  [{ diameter: 850 }, 0],
  [{ diameter: 500, sectors: 8, rows: 3 }, 0],
  [{ diameter: 700, staggerRings: 0 }, 8],
]) {
  const m = build({ ...defaults, seamJoint: 4, packPlates: 0, ...c }),
    w = m.wedgeCounts,
    label = JSON.stringify(c),
    placed = (id) => m.instances.filter((i) => i.part.id === 'wedge-key-' + id).length;
  assert.deepEqual([placed('key'), placed('wedge')], [w.installed, w.installed], label);
  assert.deepEqual([placed('keeper'), placed('thumb-nut')], [w.thumb, w.thumb], label);
  assert.equal(w.installed + w.thumb + w.open, w.stations, label);
  assert.equal(w.open, open, label + ': stations with nothing in them');
  solidScope(() => {
    const sets = m.instances
      .filter((i) => i.part.kind === 'wedge')
      .map((i) => {
        const s = solid(i.part.mesh).transform((q) => localPoint(i, q));
        return { id: i.part.id, s, box: s.raw.boundingBox() };
      });
    for (const [k, a] of sets.entries())
      for (const b of sets.slice(k + 1)) {
        if (a.box.min.some((x, j) => x > b.box.max[j]) || a.box.max.some((x, j) => x < b.box.min[j])) continue;
        const v = a.s.intersect(b.s).raw.volume();
        assert(v < 0.05, `${label}: ${a.id} and ${b.id} overlap by ${v.toFixed(2)} mm³`);
      }
  });
  console.log('PASS wedge keys and thumb screws clear each other', label, w);
}
assert.throws(() => validate({ ...defaults, connections: { families: { ring: { seamJoint: 8 } } } }));
assert.throws(() => validate({ ...defaults, connections: { joints: { x: { seamBolt: 5 } } } }));
assert.throws(
  () => validate({ ...defaults, clipDetent: 2, connections: { families: { ring: { seamJoint: 1 } } } }),
  /strain/,
);
console.log('PASS connection input validation');
// A wedge seam beside a corner where four petals meet can have room for neither fastener; the app has to say so.
{
  const m = build({ ...defaults, diameter: 700, seamJoint: 4, staggerRings: 0, packPlates: 0 }),
    told = m.warnings.filter((w) => /no room for a wedge key/.test(w));
  assert.equal(told.length, m.wedgeCounts.open ? 1 : 0, `${m.wedgeCounts.open} open stations`);
  assert(m.wedgeCounts.open > 0, 'this layout has open stations');
  console.log('PASS open wedge stations are named');
}
