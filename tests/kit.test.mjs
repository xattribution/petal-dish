// The kit as a whole: 3MF plates, estimates, shopping list, fastener texts, drive test and progress.
import assert from 'node:assert/strict';
import { build, defaults } from '../src/dish/geometry.js';
import { kit, manifest, guide, hardwareCSV } from '../src/export/exports.js';
import { unzip } from '../src/export/zip.js';
import { gapOf } from '../src/export/pack.js';
import { printSettings, wallsToFill, measure } from '../src/export/print-settings.js';
import { estimateModel, partEstimate, plateEstimate, FILAMENTS } from '../src/export/estimate.js';
import { hardwareRows, shoppingList, KINDS } from '../src/export/hardware-list.js';
import { hardwareSchedule } from '../src/dish/hardware.js';
import { mountHardware } from '../src/mount/mount.js';
import { feedHardware } from '../src/feed/feed.js';
import { driveCoupon } from '../src/export/drive-test.js';
import { bounds, volume } from '../src/core/mesh.js';

const text = (data) => (typeof data === 'string' ? data : new TextDecoder().decode(data));
const attributes = (s) => Object.fromEntries([...s.matchAll(/([\w:]+)="([^"]*)"/g)].map((q) => [q[1], q[2]]));
const steps = [],
  m = build({ ...defaults, diameter: 300, feedMode: 1, mountMode: 1 }),
  p = m.p,
  files = await unzip(kit(m, (s) => steps.push(s)));

// Every plate is there as STL and 3MF, and a 3MF opened again holds what the packer placed.
{
  const near = (a, b, tolerance, what) => assert(Math.abs(a - b) <= tolerance, `${what}: ${a} against ${b}`);
  let supports = 0;
  for (const [n, plate] of m.plates.entries()) {
    assert(files[`PACKED/plate-${n + 1}.stl`], `STL of plate ${n + 1}`);
    const inner = await unzip(new Blob([files[`PACKED/plate-${n + 1}.3mf`]])),
      model = text(inner['3D/3dmodel.model']),
      prusa = text(inner['Metadata/Slic3r_PE_model.config']),
      orca = text(inner['Metadata/model_settings.config']);
    assert.deepEqual(Object.keys(inner).sort(), [
      '3D/3dmodel.model',
      'Metadata/Slic3r_PE_model.config',
      'Metadata/model_settings.config',
      '[Content_Types].xml',
      '_rels/.rels',
    ]);
    assert.match(model, /<model unit="millimeter"/);
    assert.match(model, /<metadata name="Application">PETAL /, 'says which program wrote it');
    const objects = [...model.matchAll(/<object ([^>]*)>(.*?)<\/object>/gs)].map((q) => ({
        ...attributes(q[1]),
        v: [...q[2].matchAll(/<vertex x="([^"]+)" y="([^"]+)" z="([^"]+)"\/>/g)].map((r) => [+r[1], +r[2], +r[3]]),
        f: [...q[2].matchAll(/<triangle v1="(\d+)" v2="(\d+)" v3="(\d+)"\/>/g)].map((r) => [+r[1], +r[2], +r[3]]),
      })),
      items = [...model.matchAll(/<item ([^>]*)\/>/g)].map((q) => attributes(q[1]));
    assert.equal(objects.length, plate.placements.length, 'one object per copy');
    assert.equal(items.length, objects.length);
    assert.equal(new Set(objects.map((o) => o.name)).size, objects.length, 'every copy has its own name');
    assert(
      objects.every((o) => /^[\x20-\x7e]+$/.test(o.name)),
      'plain names',
    );
    plate.placements.forEach((q, i) => {
      const o = objects[i],
        t = items[i].transform.split(' ').map(Number),
        s = printSettings(q.part, p),
        what = `plate ${n + 1}, ${o.name}`;
      assert.equal(items[i].objectid, o.id, what);
      const placed = {
          v: o.v.map(([x, y, z]) => [
            x * t[0] + y * t[3] + z * t[6] + t[9],
            x * t[1] + y * t[4] + z * t[7] + t[10],
            x * t[2] + y * t[5] + z * t[8] + t[11],
          ]),
          f: o.f,
        },
        box = bounds(placed),
        edges = new Map();
      // on the bed, inside it, and where the packer put it
      near(box.min[2], 0, 1e-3, what + ' stands on the bed');
      assert(box.min[0] > 0 && box.min[1] > 0 && box.max[0] < p.bedX && box.max[1] < p.bedY, what + ' inside the bed');
      const a = (q.yaw * Math.PI) / 180,
        turned = q.part.output.v.map(([x, y]) => [
          Math.cos(a) * x - Math.sin(a) * y + q.x + p.bedX / 2,
          Math.sin(a) * x + Math.cos(a) * y + q.y + p.bedY / 2,
        ]);
      for (const k of [0, 1]) {
        near(box.min[k], Math.min(...turned.map((r) => r[k])), 2e-3, what + ' position');
        near(box.max[k], Math.max(...turned.map((r) => r[k])), 2e-3, what + ' position');
      }
      // watertight, volume by volume, and nothing lost
      for (const face of o.f)
        for (let k = 0; k < 3; k++) {
          const [b, c] = [face[k], face[(k + 1) % 3]],
            key = Math.min(b, c) + ':' + Math.max(b, c),
            e = edges.get(key) ?? [0, 0];
          e[0]++;
          e[1] += b < c ? 1 : -1;
          edges.set(key, e);
        }
      assert(
        [...edges.values()].every(([count, winding]) => count === 2 && winding === 0),
        what + ' is closed',
      );
      near(volume(placed) / volume(q.part.output), 1, 0.002, what + ' volume');
      // the settings, in both dialects
      const own = prusa.match(new RegExp(`<object id="${o.id}" .*?</object>`, 's'))[0],
        other = orca.match(new RegExp(`<object id="${o.id}">.*?</object>`, 's'))[0],
        volumes = [...own.matchAll(/<volume firstid="(\d+)" lastid="(\d+)">/g)].map((r) => [+r[1], +r[2]]);
      assert(
        own.includes(`key="perimeters" value="${s.walls}"`) && other.includes(`key="wall_loops" value="${s.walls}"`),
      );
      assert(own.includes(`key="fill_density" value="${s.infill}%"`));
      assert(other.includes(`key="sparse_infill_density" value="${s.infill}%"`));
      assert(
        own.includes(`key="brim_width" value="${s.brim}"`) && other.includes(`key="brim_width" value="${s.brim}"`),
      );
      // the volumes cover the triangles without a gap; a petal's breakaway support is one of its own
      assert.equal(volumes[0][0], 0);
      assert.equal(volumes.at(-1)[1], o.f.length - 1);
      volumes.slice(1).forEach((r, k) => assert.equal(r[0], volumes[k][1] + 1));
      assert.equal(volumes.length, 1 + (q.part.supportMeshes?.length ?? 0), what);
      if (q.part.supportMeshes?.length) {
        supports++;
        assert.match(own, /value="breakaway support"/);
      }
    });
  }
  assert.equal(supports, m.layout.n, 'every petal carries its support as a separate volume');
  console.log('PASS 3MF plates: objects, names, positions, bed, closed surfaces, settings, support volumes');
}
// Settings: a brim only on tall narrow parts, never wider than the gap; thin shells print as walls.
{
  for (const plateGap of [3, 6, 20])
    for (const part of m.parts) {
      const q = { ...p, plateGap },
        { brim } = printSettings(part, q),
        { height } = measure(part.output);
      assert(brim <= gapOf(q) && brim <= q.margin, `${part.id}: ${brim} mm brim, ${plateGap} mm gap`);
      if (height <= 60) assert.equal(brim, 0, part.id);
    }
  assert(printSettings(m.parts[0], p).brim > 0, 'petals stand on a brim');
  assert.deepEqual([1.2, 2.5, 5].map(wallsToFill), [2, 3, 6]);
}
// Estimates: whole kit = sum of its plates; reused parts cost nothing; density follows the filament.
{
  const e = estimateModel(m),
    sum = (list, key) => list.reduce((s, x) => s + x[key], 0);
  assert.equal(e.plates.length, m.plates.length);
  assert(Math.abs(e.grams - sum(e.plates, 'grams')) < 1e-6 && Math.abs(e.hours - sum(e.plates, 'hours')) < 1e-6);
  m.plates.forEach((plate, i) => {
    const one = plateEstimate(plate, p),
      each = plate.placements.reduce((s, q) => s + partEstimate(q.part, p).grams, 0);
    assert(Math.abs(one.grams - each) < 1e-6 && one.grams === e.plates[i].grams);
    assert(one.hours > 0 && one.height <= p.bedZ);
  });
  const petal = m.parts.find((q) => q.kind === 'panel'),
    grams = (filament) => partEstimate(petal, { ...p, filament }).grams;
  // between a hollow shell and a solid block
  const solid = (volume(petal.output) / 1000) * FILAMENTS[p.filament].density;
  assert(grams(p.filament) > 0.6 * solid && grams(p.filament) <= 1.02 * solid, `${grams(p.filament)} g of ${solid} g`);
  assert.deepEqual(
    FILAMENTS.map((q) => q.density),
    [1.07, 1.27, 1.23, 1.24],
  );
  assert(Math.abs(grams(1) / grams(0) - 1.27 / 1.07) < 1e-6);
  const reused = { ...m, parts: m.parts.map((q) => ({ ...q, printIncluded: q === m.parts[0] ? false : undefined })) };
  const without = estimateModel({ ...reused, plates: [], p: { ...p, packPlates: 0 } });
  assert(without.parts.every((q) => q.id !== m.parts[0].id || q.grams === 0));
  console.log('PASS estimates: plates, parts, filaments, reused parts');
}
// PLATES.csv: one row per copy with the plate's filament, time and tallest part.
{
  const [head, ...rows] = text(files['PLATES.csv'])
    .trim()
    .split('\n')
    .map((r) => r.split(','));
  const at = (name) => head.indexOf(name);
  assert.equal(
    rows.length,
    m.plates.reduce((s, q) => s + q.placements.length, 0),
  );
  for (const name of ['part_grams', 'plate_grams', 'plate_hours', 'plate_height_mm', 'tallest_part'])
    assert(at(name) > 0);
  m.plates.forEach((plate, i) => {
    const mine = rows.filter((r) => +r[at('plate')] === i + 1),
      tallest = m.parts.find((q) => q.id === mine[0][at('tallest_part')]);
    assert(Math.abs(bounds(tallest.output).size[2] - +mine[0][at('plate_height_mm')]) < 0.1);
    const total = mine.reduce((s, r) => s + +r[at('part_grams')], 0);
    assert(Math.abs(total - +mine[0][at('plate_grams')]) <= 0.5 + 0.05 * mine.length);
  });
}
// Everything to buy is on the shopping list, with the totals of the lists it is made from.
for (const o of [
  { feedMode: 1, mountMode: 1 },
  { seamJoint: 2, mountMode: 1, mountSides: 2, mountDrive: 0 },
  { seamJoint: 4, feedMode: 3, frequencyGHz: 24 },
  { feedMode: 2, frequencyGHz: 24, connections: { roots: { 1: 1 }, mounts: { 0: 0 } }, mountThrough: 1 },
]) {
  const q = build({ ...defaults, diameter: 300, resolution: 10, ...o }),
    what = JSON.stringify(o),
    rows = hardwareRows(q),
    list = shoppingList(q),
    count = (rs) => rs.reduce((s, r) => s + (typeof r.quantity === 'number' ? r.quantity : 0), 0),
    bought = (r) => !/^(printed|reuse existing)/.test(r.spec),
    source = [...hardwareSchedule(q), ...mountHardware(q), ...feedHardware(q)].filter(bought);
  assert(rows.every((r) => ['Dish', 'Feed', 'Mount'].includes(r.group) && KINDS.includes(r.kind) && r.spec && r.item));
  for (const r of source)
    if (r.item !== 'optional thumb-screw set')
      assert(
        rows.some((x) => x.item === r.item && x.spec === r.spec && x.quantity === r.quantity),
        `${what}: ${r.item} ${r.spec}`,
      );
  assert.equal(count(list), count(rows), what + ': totals');
  assert.equal(new Set(list.map((e) => e.kind + e.spec)).size, list.length, what + ': each specification once');
  for (const e of list)
    if (typeof e.quantity === 'number') assert.equal(count(e.uses), e.quantity, `${what}: ${e.spec}`);
  const order = list.map((e) => KINDS.indexOf(e.kind));
  assert.deepEqual(order, [...order].sort(), what + ': grouped');
  if (q.feed) assert.equal(count(rows.filter((r) => r.item === 'feed rod')), q.feed.rodCount, what + ': rods');
}
assert.equal(
  text(files['SHOPPING-LIST.csv']).split('\n')[0].replace('\ufeff', ''),
  'kind,specification,quantity,optional,used_for',
);
console.log('PASS shopping list: every item of the hardware lists, merged, grouped, same totals');
// With joint overrides every text names the fasteners that are really there.
{
  const q = build({
      ...defaults,
      diameter: 300,
      resolution: 10,
      seamBolt: 3,
      connections: { families: { radial: { seamBolt: 4 } }, roots: { 1: 1 } },
    }),
    x = manifest(q),
    g = guide(q),
    csv = hardwareCSV(q),
    f = await unzip(kit(q)),
    readme = text(f['README.md']),
    test = text(f['FIT_TEST/README.md']);
  assert.equal(x.seam_bolt, 'M4', 'the size in use, not the default');
  assert(/seam screw"?,"?M4/.test(csv));
  for (const [name, s] of Object.entries({ guide: g, readme, test }))
    assert(!/\bM3\b[^.\n]*seam|seam[^.\n]*\bM3\b/i.test(s.replace(/M3\/M4/g, '')), name + ' speaks of M3 seams');
  assert.match(readme, /Seams: M4 bolts\. Petals to hub: 1 M4 through bolt and \d+ M4 screws into heat-set inserts/);
  assert.match(g, /petal 2/i, 'the guide says which petal takes the through bolt');
}
{
  // all clips replaced by bolts: no clip is described
  const q = build({
      ...defaults,
      diameter: 300,
      resolution: 10,
      seamJoint: 1,
      connections: { families: { radial: { seamJoint: 0 } } },
    }),
    f = await unzip(kit(q));
  assert(!/clip/i.test(text(f['README.md']).replace(/snap-in/g, '')), 'README speaks of clips');
  assert(!Object.keys(f).some((n) => /clip/.test(n)));
}
console.log('PASS manifest, guide, README and test instructions follow the joint overrides');
// README: the reflecting surface comes first, then the order of printing.
{
  const readme = text(files['README.md']),
    order = [
      'Bare plastic does not reflect',
      'FIT_TEST',
      'sector-scale-gauge',
      'drive-worm-stub',
      'One petal alone',
      'PACKED',
    ].map((s) => readme.indexOf(s));
  assert(order.every((i) => i > 0));
  assert.deepEqual(
    order,
    [...order].sort((a, b) => a - b),
  );
  for (const [name, data] of Object.entries(files))
    if (/\.md$/.test(name) && name !== 'FEED-SUPPORT.md') {
      const s = text(data);
      assert(!/undefined|NaN|\[object/.test(s), name);
      assert(!/[→!]|stabilis|aluminium|colour|centre\b/.test(s.replace(/!\[/g, '')), name + ': wording');
    }
}
// Drive test: two small closed pieces, cut from the parts of this kit, only when the kit has the drive.
{
  for (const mountSides of [0, 1]) {
    const q = build({ ...defaults, diameter: 300, resolution: 10, mountMode: 1, mountSides }),
      pieces = driveCoupon(q);
    assert.deepEqual(
      pieces.map((c) => c.id),
      ['drive-gear-slice', 'drive-worm-stub'],
    );
    for (const c of pieces) {
      const { min, size } = bounds(c.output);
      assert(Math.abs(min[2]) < 1e-3 && Math.max(...size) < 50 && volume(c.output) > 1000, c.id);
    }
  }
  assert(files['FIT_TEST/drive-gear-slice.stl'] && files['FIT_TEST/drive-worm-stub.stl']);
  assert.match(text(files['FIT_TEST/README.md']), /drive-worm-stub/);
  assert.deepEqual(driveCoupon(build({ ...defaults, diameter: 300, resolution: 10, mountMode: 1, mountDrive: 0 })), []);
}
// Progress: short texts in order; a kit without a callback, or with something else in its place, is the same kit.
{
  assert(steps.length >= 5 && steps.includes('Drawing the manual') && steps.includes('Packing the kit'));
  assert(steps.every((s) => s.length < 50));
  const same = await unzip(kit(m, ''));
  assert.deepEqual(Object.keys(same), Object.keys(files));
}
console.log('PASS README order and wording, drive test pieces, progress');
