// The kit as a whole: 3MF plates, estimates, shopping list, fastener texts, drive test and progress.
import assert from 'node:assert/strict';
import { inflateSync } from 'node:zlib';
import { build, defaults } from '../src/dish/geometry.js';
import { kit, manifest, guide, hardwareCSV } from '../src/export/exports.js';
import { unzip } from '../src/export/zip.js';
import { gapOf } from '../src/export/pack.js';
import { printSettings, wallsToFill, measure } from '../src/export/print-settings.js';
import { plainName } from '../src/export/threemf.js';
import { estimateModel, partEstimate, plateEstimate } from '../src/export/estimate.js';
import { FILAMENTS, filamentOf } from '../src/export/filament.js';
import { hardwareRows, shoppingList, KINDS } from '../src/export/hardware-list.js';
import { hardwareSchedule } from '../src/dish/hardware.js';
import { mountHardware } from '../src/mount/mount.js';
import { feedHardware } from '../src/feed/feed.js';
import { driveCoupon } from '../src/export/drive-test.js';
import { bounds, volume } from '../src/core/mesh.js';

const text = (data) => (typeof data === 'string' ? data : new TextDecoder().decode(data));
const attributes = (s) => Object.fromEntries([...s.matchAll(/([\w:]+)="([^"]*)"/g)].map((q) => [q[1], q[2]]));
const steps = [],
  // 6 petals: those stand tall enough for a brim
  m = build({ ...defaults, diameter: 300, sectors: 6, feedMode: 1, mountMode: 1 }),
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
  { seamJoint: 0, mountMode: 1, mountSides: 2, mountDrive: 0 },
  { seamJoint: 5, feedMode: 3, frequencyGHz: 24 },
  {
    ...{ feedMode: 2, frequencyGHz: 24, hubClamp: 0, mountThrough: 1 },
    connections: { families: { ring: { seamJoint: 0, seamBolt: 3 } }, roots: { 1: 1 }, mounts: { 0: 0 } },
  },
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
    assert(
      rows.some((x) => x.item === r.item && x.spec === r.spec && x.quantity === r.quantity),
      `${what}: ${r.item} ${r.spec}`,
    );
  assert(
    !list.some((e) => e.uses.some((u) => u.item === 'printed seam screw')),
    what + ': nobody buys what the kit prints',
  );
  assert.equal(count(list), count(rows), what + ': totals');
  assert.equal(new Set(list.map((e) => e.kind + e.spec)).size, list.length, what + ': each specification once');
  for (const e of list)
    if (typeof e.quantity === 'number') assert.equal(count(e.uses), e.quantity, `${what}: ${e.spec}`);
  const order = list.map((e) => KINDS.indexOf(e.kind));
  assert.deepEqual(order, [...order].sort(), what + ': grouped');
  assert(!list.some((e) => /\brods?\b/.test(e.spec)), what + ': no rods to buy');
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
      seamJoint: 0,
      seamBolt: 3,
      hubClamp: 0,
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
  // all screws replaced by bolts: no printed screw is described
  const q = build({
      ...defaults,
      diameter: 300,
      resolution: 10,
      seamJoint: 5,
      connections: { families: { radial: { seamJoint: 0 } } },
    }),
    f = await unzip(kit(q));
  for (const n of ['README.md', 'ASSEMBLY.md', 'FIT_TEST/README.md'])
    assert(!/printed (seam )?screw|seam-screw/i.test(text(f[n])), n + ' speaks of printed screws');
  assert(!Object.keys(f).some((n) => /seam-screw|screw-key|M4-bush/.test(n)));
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
// Which plastic a part prints in is said in one place, whatever the filament of the dish.
{
  const names = (part) => [0, 1, 2, 3].map((filament) => filamentOf(part, { filament }).name);
  assert.deepEqual(names({ kind: 'panel' }), ['ASA', 'PETG', 'PCTG', 'PLA']);
  for (const kind of ['hub', 'feed', 'mount']) assert.deepEqual(names({ kind }), names({ kind: 'panel' }), kind);
  assert.deepEqual(names({ kind: 'screw' }), ['ASA', 'PETG', 'PCTG', 'PETG'], 'no screws in PLA');
}
// Everything a kit says agrees with what is in it: the plastics, the files it names, and what its plates set.
// Each stream is as long as its /Length says: its last byte may look like the start of the line break after it.
const pdfText = (data) => {
  const pdf = Buffer.from(data).toString('latin1');
  return [...pdf.matchAll(/<<([^>]*FlateDecode[^>]*)>>\s*stream\r?\n/g)]
    .map((q) => {
      const start = q.index + q[0].length,
        end = start + Number(q[1].match(/\/Length (\d+)/)[1]);
      assert.match(pdf.slice(end, end + 12), /^\r?\nendstream/);
      return inflateSync(Buffer.from(pdf.slice(start, end), 'latin1')).toString('latin1');
    })
    .join('\n');
};
const petals = { diameter: 400, resolution: 10, rows: 2, sectors: 10 };
for (const [name, o, check] of [
  [
    'printed screws and a thick shell',
    { ...petals, seamJoint: 5, thickness: 5.5, mountMode: 1 },
    ({ q, g }) => {
      const brims = q.parts.filter((x) => x.kind === 'panel').map((x) => printSettings(x, q.p).brim);
      assert(brims.includes(0) && brims.some(Boolean), 'one ring of petals needs a brim and the other does not');
      assert.match(g, /The 3MF plates set a 6 mm brim on the tall petals \(see the table in README\.md\)/);
      assert.match(g, /7 walls of 0\.45 mm on the petals.*the 3MF plates already set these walls/);
      assert.match(g, /Print the screws lying on their flat side, solid, in ASA/);
    },
  ],
  [
    'screws and bolts, dish in PLA, mount left out',
    {
      ...petals,
      sectors: 8,
      filament: 3,
      mountMode: 1,
      printSelection: { mount: false },
      connections: { families: { radial: { seamJoint: 5 }, ring: { seamJoint: 0 } } },
    },
    ({ q, g, f, readme, x }) => {
      assert.match(g, /Start with the strips A and B of every kind of seam in FIT_TEST/);
      assert(Object.keys(f).filter((n) => /^FIT_TEST\/seam-.*-strip-[AB]\.stl$/.test(n)).length >= 4);
      assert.match(g, /Print the screws lying on their flat side, solid, in PETG/);
      assert.match(g, /Seams with plain holes take bolts and nuts/);
      assert(!/drive-gear-slice/.test(readme) && !Object.keys(f).some((n) => /drive-/.test(n)), 'no drive test');
      assert.match(readme, /reading its elevation scale/, 'the mount itself has the drive');
      const screw = q.parts.find((part) => part.kind === 'screw'),
        listed = x.parts.find((part) => part.file.startsWith('seam-screw'));
      assert(Math.abs(listed.volume_cm3 - volume(screw.output) / 1000) < 1e-6, 'the volume of a screw as printed');
      assert.deepEqual([listed.installed, listed.spares], [q.seams.screws, listed.quantity - q.seams.screws]);
      const cheek = q.parts.find((part) => part.id === 'mount-cheek'),
        worn = x.parts.find((part) => part.file.startsWith('mount-cheek'));
      assert(Math.abs(worn.volume_cm3 - volume(cheek.mesh) / 1000) < 1e-6);
    },
  ],
  [
    'polarizer disc on a mast',
    {
      diameter: 500,
      resolution: 10,
      feedMode: 4,
      frequencyGHz: 12.2,
      hubClamp: 0,
      mountMode: 1,
      bedX: 300,
      bedY: 300,
    },
    async ({ q, g, f, readme, pdf }) => {
      const disc = q.parts.find((part) => part.id === 'feed-disc'),
        layer = q.feed.disc.layer.toFixed(3),
        at = q.plates.findIndex((plate) => plate.placements.some((z) => z.part === disc)),
        inner = await unzip(new Blob([f[`PACKED/plate-${at + 1}.3mf`]])),
        object = (file) =>
          text(inner[file]).match(
            RegExp(`<object id="\\d+"[^>]*><metadata[^>]*value="Polarizer disc"/>.*?</object>`),
          )[0];
      // solid, without the gaps of a gyroid, and in layers of its own height
      const prusa = object('Metadata/Slic3r_PE_model.config'),
        bambu = object('Metadata/model_settings.config');
      for (const [key, value] of [
        ['fill_density', '100%'],
        ['fill_pattern', 'rectilinear'],
        ['layer_height', layer],
      ])
        assert(prusa.includes(`key="${key}" value="${value}"`), `${key} ${value}`);
      for (const [key, value] of [
        ['sparse_infill_density', '100%'],
        ['sparse_infill_pattern', 'zig-zag'],
        ['layer_height', layer],
      ])
        assert(bambu.includes(`key="${key}" value="${value}"`), `${key} ${value}`);
      assert.equal(text(inner['Metadata/Slic3r_PE_model.config']).match(/layer_height/g).length, 1, 'the disc alone');
      assert.match(readme, /\| (feed-leg, )?feed-disc \| ASA \| 4 \| 100% \|/);
      assert(readme.includes(`feed-disc takes ${layer} mm layers`) && pdf.includes(`${layer} mm layers`));
      assert(text(f['FEED-SUPPORT.md']).includes(`layer height to ${layer} mm`), 'the feed guide says the same');
      assert.equal(
        printSettings(
          q.parts.find((part) => part.id === 'mount-worm'),
          q.p,
        ).infill,
        100,
      );
      const buy = text(f['SHOPPING-LIST.csv']);
      assert(/"M3 × 6 button head screw","2"/.test(buy) && !/M3 × 6 socket/.test(buy), 'a button head stays one');
      // the hub bolts clamp the mast foot, so no text may send their nuts into the seats under it
      assert.match(
        g,
        /washers and nuts sit on top of the foot, and the Ø10 mm seats in the hub front under it stay empty/,
      );
      assert(!/front seats|seats 5 mm deep in the hub front for the washers/.test(g), 'one place for the nuts');
      assert(
        pdf.includes('Legs / feed placement') && pdf.includes(`${q.feed.legCount} printed legs, a crown and a cap`),
      );
    },
  ],
  [
    'no packed plates',
    { diameter: 300, sectors: 6, resolution: 10, packPlates: 0, rimSupport: 0 },
    ({ g, f }) => {
      assert(!Object.keys(f).some((n) => /3mf$/.test(n)));
      assert.match(g, /set these walls in your slicer/);
      assert.match(g, /Give the petals a 6 mm brim in your slicer/);
      assert(!/3MF/.test(g), 'nothing is said to be set in files that are not there');
    },
  ],
]) {
  const q = build({ ...defaults, ...o }),
    f = await unzip(kit(q)),
    [readme, g, buy] = ['README.md', 'ASSEMBLY.md', 'SHOPPING-LIST.csv'].map((n) => text(f[n])),
    x = JSON.parse(text(f['parameters.json'])),
    pdf = pdfText(f['ASSEMBLY.pdf']),
    printed = q.parts.filter((part) => part.printIncluded !== false),
    plastic = (part) => filamentOf(part, q.p).name,
    plastics = [...new Set(printed.map(plastic))];
  // plates of one plastic, named on the plate in every list
  for (const [i, plate] of q.plates.entries()) {
    const here = new Set(plate.placements.map((z) => plastic(z.part)));
    assert.equal(here.size, 1, `${name}: plate ${i + 1} holds ${[...here]}`);
    assert.match(
      readme,
      RegExp(`^\\| ${i + 1} \\|.* \\d+ g ${[...here][0]} \\|`, 'm'),
      `${name}: plate ${i + 1} in README`,
    );
    assert(pdf.includes(`(Plate ${i + 1}, ${[...here][0]})`), `${name}: plate ${i + 1} in the PDF`);
  }
  for (const part of printed) {
    const row = readme.split('\n').find(
      (r) =>
        r.startsWith('|') &&
        r
          .split('|')[1]
          .split(',')
          .some((id) => id.trim() === part.id),
    );
    assert.equal(row.split('|')[2].trim(), plastic(part), `${name}: ${part.id} in README`);
    assert.equal(x.parts.find((z) => z.file.startsWith(part.id + '_qty')).material, plastic(part), part.id);
  }
  assert.deepEqual(
    [...buy.matchAll(/^"filament","(.*?) filament"/gm)].map((r) => r[1]).sort(),
    [...plastics].sort(),
    name + ': filaments to buy',
  );
  // every file a text names is in the kit; the one document that is not says where it is
  const files = Object.keys(f),
    base = files.map((n) => n.split('/').at(-1));
  for (const n of files.filter((n) => /\.(md|csv)$/.test(n)))
    for (const [word] of text(f[n])
      .replaceAll('docs/PRINTING-LARGE-PETALS.md in the PETAL repository', '')
      .matchAll(/[\w./*-]*\w\.(?:stl|3mf|md|csv|pdf|scad|json)\b/g))
      assert(files.includes(word) || base.includes(word) || word === '*_qty-N.stl', `${name}: ${n} names ${word}`);
  await check({ q, g, f, readme, x, pdf });
  console.log('PASS kit agrees with itself:', name, plastics.join(', '));
}
// A slicer's object names are plain ASCII for every part there is.
{
  const { parts } = build({ ...defaults, diameter: 300, resolution: 10, feedMode: 1, mountMode: 1 });
  for (const part of parts) assert.match(plainName(part), /^[\x20-\x7e]+$/, part.id);
  for (const [id, name] of [
    ['hub-cap', 'Hub cap'],
    ['seam-screw', 'Seam screw'],
    ['screw-key', 'Screw key'],
  ])
    assert.equal(plainName(parts.find((part) => part.id === id)), name);
  assert.equal(plainName({ name: 'Rod · Ø12 lock-nut' }), 'Rod D12 lock nut');
}
console.log('PASS plastics, plain names');
