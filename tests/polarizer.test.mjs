// The polarizers and the parts that hold a feed at an angle: which mark gives which signal, sizes, printed parts, room to
// turn, and the memo. RF figures here are calculations checked against calculations; nothing was measured.
import assert from 'node:assert/strict';
import { defaults, validate, stockLength, FASTENER } from '../src/core/params.js';
import { patch, printMesh, bounds, volume } from '../src/core/mesh.js';
import { build } from '../src/build.js';
import { solid, solidScope, cylinder, box, prism } from '../src/core/solid.js';
import { rz, rad } from '../src/core/scene.js';
import {
  appendFeedParts,
  discGeometry,
  feedGeometry,
  feedGuide,
  feedHardware,
  feedManifest,
  gregorianGeometry,
  mastGeometry,
  rodCSV,
} from '../src/feed/feed.js';
import { mastBodies } from '../src/feed/feed-solids.js';
import { secondaryScrew } from '../src/feed/feed-text.js';
import { engraving, onFace } from '../src/feed/engrave.js';
import { DISC } from '../src/feed/disc-solids.js';
import {
  polarizerMark,
  cartridgeDimensions,
  discDimensions,
  stripWidth,
  polarizerBand,
  axialRatioAt,
  axialRatioCost,
  linearSkew,
  SETTINGS,
  MARKS,
} from '../src/feed/polarization.js';
import { rfSummary, gainAt, apertureFor, halfAngleFor, holeFraction, blockageLoss } from '../src/feed/rf.js';
import { besselJ, feedLength, offsetForFeedLength } from '../src/feed/optics.js';
const near = (a, b, tolerance, what) => assert(Math.abs(a - b) <= tolerance, `${what}: ${a}, expected ${b}`);

// 1. Handedness, from field vectors rather than from the table of marks. x and y are fixed, seen from in front of the
// dish; a wave that comes from the sky with a time factor exp(jwt) is right-hand circular when Ey leads Ex. Complex
// numbers are [re, im].
{
  const mul = ([a, b], [c, d]) => [a * c - b * d, a * d + b * c],
    add = ([a, b], [c, d]) => [a + c, b + d],
    scale = (k, [a, b]) => [k * a, k * b],
    j = [0, 1],
    minusJ = [0, -1];
  // Multiply the component along the direction `degrees` by `along`, the other by `across`.
  const plate = ([x, y], degrees, along, across) => {
    const c = Math.cos(rad(degrees)),
      s = Math.sin(rad(degrees)),
      u = mul(along, add(scale(c, x), scale(s, y))),
      v = mul(across, add(scale(-s, x), scale(c, y)));
    return [add(scale(c, u), scale(-s, v)), add(scale(s, u), scale(c, v))];
  };
  const k = Math.SQRT1_2,
    waves = { RHCP: [[k, 0], [0, k]], LHCP: [[k, 0], [0, -k]], linear: [[1, 0], [0, 0]] }, // prettier-ignore
    mirror = ([x, y]) => [scale(-1, x), scale(-1, y)],
    received = (layout, setting, wave) => {
      let e = mirror(waves[wave]); // the main dish
      if (layout === 'gregorian' || layout === 'cassegrain') e = mirror(e);
      // The strips act as an inductance: what is parallel to them comes back a quarter turn ahead. The slab delays what
      // is parallel to it.
      e =
        layout === 'disc'
          ? plate(e, polarizerMark(layout, 'strips', setting).front, scale(-1, j), [-1, 0])
          : plate(e, polarizerMark(layout, 'cartridge', setting).front, minusJ, [1, 0]);
      return Math.hypot(...e[0]) ** 2; // the probe lies along x
    };
  for (const layout of ['prime', 'cassegrain', 'gregorian', 'disc']) {
    near(received(layout, 'RHCP', 'RHCP'), 1, 1e-12, layout + ' RH mark, right hand');
    near(received(layout, 'RHCP', 'LHCP'), 0, 1e-12, layout + ' RH mark, left hand');
    near(received(layout, 'LHCP', 'LHCP'), 1, 1e-12, layout + ' LH mark, left hand');
    near(received(layout, 'LHCP', 'RHCP'), 0, 1e-12, layout + ' LH mark, right hand');
    near(received(layout, 'linear', 'linear'), 1, 1e-12, layout + ' LIN mark, linear');
    near(received(layout, 'linear', 'LHCP'), 0.5, 1e-12, layout + ' LIN mark, circular');
  }
  // the same cartridge seen in its own mouth needs opposite marks at prime focus and in a collector
  assert.equal(
    polarizerMark('prime', 'cartridge', 'RHCP').mouth,
    -polarizerMark('gregorian', 'cartridge', 'RHCP').mouth,
  );
  assert.throws(() => polarizerMark('offset', 'strips', 'LHCP'), /layout/);
}
console.log('PASS LH, RH and LIN marks in every layout, from field vectors');

// 2. Sizes against numerical solutions: bore, frequency, slab, notch, and the straight part that makes 90 degrees.
// Solved with finite elements for the section as printed: slab, 0.8 mm sleeve and 0.15 mm of air around it. The solver
// agrees with the exact constants of an empty, a filled and a lined round guide within 0.06%.
for (const [bore, GHz, slab, notch, straight] of [
  [35, 7.1, 4.4, 20, 34.8],
  [28.5, 7.5, 3.2, 18, 34.5],
  [24, 9, 3, 16, 25.9],
  [20, 11.7, 2.4, 12, 23.2],
  [17.475, 11.7, 2.4, 13, 17.5],
  [16, 14, 2, 11, 18.1],
  [15.088, 14, 2, 11, 16.4],
  [13, 18, 1.6, 8, 16.1],
  [12, 20.8, 1.4, 7, 15.5],
  [12, 18, 1.4, 8, 16.5],
  [12, 16.7, 1.4, 9, 15.9],
]) {
  const d = cartridgeDimensions({ bore, GHz, slab, notch });
  near(d.straight, straight, 0.65, `cartridge ${bore} mm`);
  near(d.sleeveOuter, bore - 0.3, 1e-9, 'sleeve');
  const { band } = polarizerBand('cartridge', cartridgeDimensions({ bore, GHz }), GHz);
  assert(band[0] < GHz && band[1] > 1.1 * GHz && band[0] >= (175.7 / bore) * 1.12 - 1e-9);
}
// more permittive plastic needs a shorter slab
assert(cartridgeDimensions({ bore: 20, GHz: 11.7, er: 3 }).total < cartridgeDimensions({ bore: 20, GHz: 11.7 }).total);
for (const [feedRadius, across, h] of [
  [12, 98, 26.6],
  [15, 109, 29.5],
  [20, 125, 33.8],
  [25, 138, 37.5],
  [28, 146, 39.6],
]) {
  const d = discDimensions({ diameter: 500, fd: 0.42, GHz: 12.2, clear: [[feedRadius, 0]] });
  near(2 * d.radius, across, 0.6, 'disc diameter');
  near(d.h, h, 0.1, 'disc height');
  near(d.faceZ, 210 - d.h, 1e-9, 'disc face');
  near(d.feedZ, 210 - 2 * d.h, 1e-9, 'feed phase center');
}
for (const [GHz, strip, plastic, lo3, hi3, lo1, hi1] of [
  [7.5, 4, 3.6, 6.61, 8.23, 7.24, 7.74],
  [10.7, 3, 2.49, 9.46, 11.71, 10.34, 11.04],
  [11.7, 3, 2.23, 10.4, 12.75, 11.32, 12.05],
  [12.2, 3, 2.12, 10.87, 13.27, 11.82, 12.55],
  [14.5, 2.5, 1.78, 12.91, 15.78, 14.04, 14.92],
]) {
  const d = discDimensions({ diameter: 500, fd: 0.42, GHz, strip, clear: [[12, 0]] });
  assert.equal(d.pitch, 2 * strip);
  near(d.plastic, plastic, 0.015, `plastic at ${GHz} GHz`);
  for (const [x, y] of [
    [d.band3[0], lo3],
    [d.band3[1], hi3],
    [d.band1[0], lo1],
    [d.band1[1], hi1],
  ])
    near(x, y, 0.012, `band at ${GHz} GHz`);
  near(axialRatioAt('strips', d, GHz, d.band3[1]), 3, 1e-6, 'axial ratio at the band edge');
}
assert.equal(discDimensions({ diameter: 500, fd: 0.42, GHz: 7.5, clear: [[12, 0]] }).strip, 4);
// a tape for every frequency the refusal names
for (let GHz = 3; GHz <= 30.001; GHz += 0.01) assert(stripWidth(GHz), `tape at ${GHz.toFixed(2)} GHz`);
for (const GHz of [2.9, 30.3]) assert.equal(stripWidth(GHz), undefined, `no tape at ${GHz} GHz`);
near(axialRatioCost(3).loss, 0.125, 0.001, '3 dB axial ratio');
near(axialRatioCost(1).otherHand, -24.8, 0.1, 'other hand at 1 dB');
near(linearSkew(10).loss, 0.133, 0.001, '10 degrees of skew');
near(linearSkew(5).crossPolar, -21.2, 0.1, 'cross polarization at 5 degrees');
console.log('PASS cartridge and disc sizes against the solved presets');

// 3. Refusals name the setting and what would work.
{
  const prime = { ...defaults, feedMode: 1, polarizer: 1, frequencyGHz: 11.7 },
    refuses = (p, message, field) =>
      assert.throws(
        () => validate(p),
        (e) => message.test(e.message) && e.field === field,
      );
  validate(prime);
  validate({ ...prime, polarizer: 0, frequencyGHz: 0 });
  refuses({ ...prime, frequencyGHz: 0 }, /Enter the frequency/, 'frequencyGHz');
  refuses(
    { ...prime, frequencyGHz: 7.5 },
    /^A polarizer cartridge for 7\.5 GHz needs a throat 26\.7 to 33\.3 mm across inside; this one is 20 mm\. Use a feed with that throat, or the polarizer disc\.$/,
    'throatDiameter',
  );
  refuses({ ...prime, throatDiameter: 17, frequencyGHz: 11.7 }, /17\.1 to 21\.4 mm/, 'throatDiameter');
  refuses({ ...prime, feedOuter: 21 }, /21 mm across outside cannot have a 20 mm throat/, 'feedOuter');
  refuses({ ...prime, feedMode: 4, frequencyGHz: 0 }, /Enter the frequency/, 'frequencyGHz');
  refuses({ ...prime, feedMode: 4, frequencyGHz: 2.4 }, /3 to 30 GHz/, 'frequencyGHz');
  validate({ ...prime, feedMode: 4, frequencyGHz: 7.5 });
  validate({ ...prime, feedMode: 4, frequencyGHz: 30 });
  refuses({ ...prime, feedMode: 4, frequencyGHz: 30.5 }, /3 to 30 GHz/, 'frequencyGHz');
  // a socket ring far enough in that no rod gets past the disc
  assert.throws(
    () =>
      feedGeometry(
        validate({
          ...defaults,
          ...{ feedMode: 4, diameter: 1139, fd: 0.35, sectors: 8, rows: 7, staggerRings: 0, resolution: 10 },
          ...{ feedOuter: 54, phaseOffset: 80, frequencyGHz: 6.8, rodDiameter: 12.7, bedX: 500, bedY: 500, bedZ: 500 },
        }),
        { n: 8, rows: 7 },
      ),
    (e) => /^The disc would hide the rods/.test(e.message) && e.field === 'feedOuter',
  );
}
console.log('PASS refusals outside the calculated range');

// 4. The parts. Built on a stand-in layout, without the petals.
function closed(mesh, name) {
  const edges = new Map();
  for (const f of mesh.f)
    for (let i = 0; i < 3; i++) {
      const a = f[i],
        b = f[(i + 1) % 3],
        k = Math.min(a, b) + ':' + Math.max(a, b),
        s = edges.get(k) || [0, 0];
      s[0]++;
      s[1] += a < b ? 1 : -1;
      edges.set(k, s);
    }
  for (const [n, w] of edges.values()) assert(n === 2 && w === 0, name + ' open edge');
  assert(volume(mesh) > 0, name + ' volume');
}
// Connected groups of the triangles that `pick` accepts, joined over shared edges.
function groups(mesh, tris, pick) {
  const parent = tris.map((_, i) => i),
    root = (i) => {
      while (parent[i] !== i) i = parent[i] = parent[parent[i]];
      return i;
    },
    edges = new Map(),
    out = new Map();
  tris.forEach((t, i) => {
    if (!pick(t)) return;
    for (let k = 0; k < 3; k++) {
      const a = t.f[k],
        b = t.f[(k + 1) % 3],
        key = a < b ? a + ':' + b : b + ':' + a;
      if (edges.has(key)) parent[root(i)] = root(edges.get(key));
      else edges.set(key, i);
    }
  });
  tris.forEach((t, i) => {
    if (!pick(t)) return;
    const r = root(i);
    if (!out.has(r)) out.set(r, []);
    out.get(r).push(t);
  });
  return [...out.values()];
}
// The rules of scripts/check-printability.py, without its special cases for noise: a downward face steeper than 45
// degrees needs support unless it is a flat bridge up to 10 mm, a first-layer ledge or within 60 degrees of upright.
function printability(mesh) {
  const cos = (d) => Math.cos(rad(d)),
    bed = bounds(mesh).min[2],
    tris = mesh.f.map((f) => {
      const [a, b, c] = f.map((i) => mesh.v[i]),
        u = b.map((x, k) => x - a[k]),
        v = c.map((x, k) => x - a[k]),
        n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
        l = Math.hypot(...n);
      return { f, nz: n[2] / l, area: l / 2, z: (a[2] + b[2] + c[2]) / 3 };
    }),
    area = (list) => list.reduce((s, t) => s + t.area, 0);
  const steep = groups(mesh, tris, (t) => t.nz < -(cos(45) + 0.01) && t.z > bed + 0.05)
    .filter((g) => area(g) >= 0.05)
    .map((g) => {
      const box = bounds({ v: g.flatMap((t) => t.f.map((i) => mesh.v[i])), f: [] }),
        big = g.filter((t) => t.area >= 0.005),
        nz = (big.length ? big : g).map((t) => t.nz);
      return {
        box,
        fine:
          (nz.every((x) => x <= -cos(20)) && Math.min(box.size[0], box.size[1]) <= 10) ||
          box.max[2] <= bed + 0.3 ||
          Math.min(...nz) >= -cos(30) - 1e-3,
      };
    });
  return {
    bodies: groups(mesh, tris, () => true).length,
    bed: area(tris.filter((t) => t.nz < -0.99 && t.z < bed + 0.01)),
    unsupported: steep.filter((g) => !g.fine).map((g) => g.box),
  };
}
const feedParts = (settings, layout = { n: 8, rows: 1 }) => {
  const m = { p: validate({ ...defaults, diameter: 500, ...settings }), layout, parts: [], instances: [], focal: 210 };
  solidScope(() => appendFeedParts(m, { patch, printMesh, bounds }));
  return m;
};
const TURNING = ['feed-disc', 'feed-index-plate', 'feed-pointer', 'feed-index-ring', 'feed-cartridge'];
const CONFIGS = {
  'prime focus, cartridge and collar': [
    { feedMode: 1, polarizer: 1, frequencyGHz: 11.7 },
    ['feed-puck', 'feed-collar', 'feed-pointer', 'feed-index-ring', 'feed-cartridge'],
  ],
  'prime focus, wide feed on thick steep rods': [
    { feedMode: 1, fd: 0.8, feedOuter: 60, rodDiameter: 12.7, feedSkew: -35 },
    ['feed-puck', 'feed-collar', 'feed-pointer'],
  ],
  'prime focus, small feed, no collar': [
    { feedMode: 1, polarizer: 1, frequencyGHz: 18, throatDiameter: 12, feedOuter: 16, feedCollar: 0 },
    ['feed-puck', 'feed-index-ring', 'feed-cartridge'],
  ],
  'collector, cartridge': [
    { feedMode: 3, polarizer: 1, frequencyGHz: 12.2 },
    ['feed-bowl', 'feed-mast-foot', 'feed-insert-cup', 'feed-index-ring', 'feed-cartridge'],
  ],
  'polarizer disc': [
    { feedMode: 4, frequencyGHz: 12.2 },
    ['feed-puck', 'feed-disc', 'feed-index-plate', 'feed-mast-foot', 'feed-insert-cup'],
  ],
  'polarizer disc, small feed, three rods': [
    { feedMode: 4, frequencyGHz: 14.5, feedOuter: 24, diameter: 400, feedLegs: 3, layout: { n: 6, rows: 1 } },
    ['feed-puck', 'feed-disc', 'feed-index-plate', 'feed-mast-foot', 'feed-insert-cup'],
  ],
};
const built = [];
for (const [name, [{ layout, ...settings }, ids]] of Object.entries(CONFIGS)) {
  const m = feedParts({ polarization: 1, ...settings }, layout),
    g = m.feed;
  built.push(m);
  assert.deepEqual(
    m.parts.map((q) => q.id),
    ids,
    name,
  );
  for (const q of m.parts) {
    closed(q.mesh, q.id);
    closed(q.output, q.id + ' output');
    near(bounds(q.output).min[2], 0, 1e-6, q.id + ' on the bed');
    const { bodies, bed, unsupported } = printability(q.output);
    assert.equal(bodies, 1, `${name}: ${q.id} is one body`);
    assert(bed > 100, `${name}: ${q.id} stands on ${bed.toFixed(0)} mm2`);
    // The carrier's rod sockets, within 26 mm of the bed, needed a look in the slicer before there was a stem on it.
    const left = unsupported.filter((b) => q.id !== 'feed-puck' || b.max[2] > 26);
    assert.equal(left.length, 0, `${name}: ${q.id} needs support at ${JSON.stringify(left[0])}`);
  }
  // Nothing that turns touches anything that does not, at any angle. The springs are pushed aside between two clicks.
  solidScope(() => {
    const all = m.instances.map((i) => ({ id: i.part.id, s: solid(i.part.mesh), a: i.a })),
      at = ({ s, a }, more = 0) => s.transform((q) => rz(q, a + more)),
      overlap = (a, b) => a.intersect(b).raw.volume(),
      rods = g.legs.map((l) => cylinder(l.lowerRodEnd, l.upperRodEnd, g.rodDiameter / 2, 24)),
      still = all.filter((q) => !TURNING.includes(q.id)).map((q) => [q.id, at(q)]);
    if (g.mast) still.push(['mast tube', cylinder(g.mast.lower, g.mast.upper, g.mast.diameter / 2, 24)]);
    rods.forEach((r, i) => still.push(['rod ' + (i + 1), r]));
    for (const q of all.filter((x) => TURNING.includes(x.id)))
      for (let k = 0; k < 16; k++) {
        const turned = at(q, (k * Math.PI) / 8);
        for (const [other, s] of still) {
          const spring = q.id === 'feed-index-plate' && other === 'feed-puck' && k % 2;
          assert(
            overlap(turned, s) < (spring ? 16 : 0.01),
            `${name}: ${q.id} turned ${22.5 * k} degrees meets ${other}`,
          );
        }
      }
    const pick = (id) => all.find((q) => q.id === id),
      cartridge = pick('feed-cartridge'),
      ring = pick('feed-index-ring');
    if (cartridge)
      for (let k = 0; k < 16; k++) {
        const v = overlap(at({ ...cartridge, a: ring.a }, (k * Math.PI) / 8), at(ring));
        assert(k % 2 ? v > 1 && v < 12 : v < 0.01, `${name}: cartridge in its ring at ${22.5 * k} degrees: ${v} mm3`);
      }
    const plate = pick('feed-index-plate');
    if (plate)
      assert(overlap(at(plate, Math.PI / 8), at(pick('feed-puck'))) > 2, 'the springs hold between two clicks');
  });
  console.log('PASS', name, m.parts.length, 'parts: closed, printable, free to turn');
}

// The mast's printed parts alone, in their own frames.
const mastParts = (settings) => {
  const p = validate({ ...defaults, ...settings }),
    disc = p.feedMode === 4,
    t = mastGeometry(
      p,
      (disc ? discGeometry(p) : gregorianGeometry(p)).cupRim,
      disc ? p.feedOuter : p.collectorDiameter,
      8,
    );
  return { p, t, ...mastBodies(p, t), name: JSON.stringify(settings) };
};
// The cup on the mast, narrow to wide: the tube goes in from below, and the insert, the iron and the set screw from the
// side. What the flare covers is opened, and the wall around the insert stays whole.
for (const settings of [
  ...[40, 44, 50, 59, 60].map((feedOuter) => ({ feedMode: 4, diameter: 700, frequencyGHz: 12.2, feedOuter })),
  ...[45, 60].map((collectorDiameter) => ({ feedMode: 3, diameter: 800, collectorAngle: 30, collectorDiameter })),
  { feedMode: 3, diameter: 800, collectorAngle: 30, collectorDiameter: 60, mastDiameter: 6 },
  { feedMode: 3, diameter: 800, collectorAngle: 30, collectorDiameter: 60, mastDiameter: 25.4 },
  { feedMode: 3, diameter: 1000, collectorAngle: 20, collectorDiameter: 120 },
])
  solidScope(() => {
    const { t, cup, name } = mastParts(settings),
      mesh = cup.mesh(),
      { bodies, bed, unsupported } = printability(mesh),
      face = t.bore + 6.5, // of the rib the insert goes into
      share = (s) => s.intersect(cup).raw.volume() / s.raw.volume(),
      across = (r, y0, y1) => cylinder([0, y0, -t.cupScrew], [0, y1, -t.cupScrew], r, 32);
    closed(mesh, name);
    assert(bodies === 1 && bed > 90 && !unsupported.length, `${name}: ${bodies} bodies on ${bed.toFixed(0)} mm2`);
    assert(t.tubeTop + bounds(mesh).min[2] > t.footSocketTop + 4.9, name + ': the cup clears the foot');
    assert(share(cylinder([0, 0, -90], [0, 0, 0], t.diameter / 2, 64)) < 1e-6, name + ': tube');
    assert(share(across(1.6, t.bore - 0.5, 90)) < 1e-6, name + ': set screw');
    assert(share(across(2, t.bore + 1.6, 90)) < 1e-6, name + ': insert');
    assert(share(across(2.7, face + 0.1, 90)) < 1e-3, name + ': iron');
    const wall = across(3.8, t.bore + 1.6, face - 0.1).subtract(across(3.2, 0, 90));
    assert(share(wall) > 0.999, name + ': wall around the insert');
    // the opening through the flare is short enough for the iron and the key
    assert(t.cupRadius - t.cupScrew - face < 2, name + ': the insert is within reach');
  });
// A cup too low for a tube stands on a pedestal. Nothing of it reaches below its flange, and the four mount nuts have
// their room on top; where a wide cup would cover them the design is refused.
for (const settings of [
  { diameter: 400, fd: 0.36, collectorAngle: 20, collectorDiameter: 50 },
  { diameter: 400, fd: 0.33, collectorAngle: 20, collectorDiameter: 45, mastDiameter: 6 },
  { diameter: 800, fd: 0.28, collectorAngle: 20, collectorDiameter: 80, mastDiameter: 6 },
])
  solidScope(() => {
    const { p, t, foot, cup, name } = mastParts({ feedMode: 3, ...settings }),
      F = FASTENER[p.mountBolt],
      at = 30 * Math.SQRT1_2,
      over = (r, h) =>
        cylinder([at, at, t.flange + 0.01], [at, at, t.flange + h], r, 32)
          .intersect(foot)
          .raw.volume(),
      { bodies, unsupported } = printability(foot.mesh());
    assert(!t.tube && cup === null && bodies === 1 && !unsupported.length, name);
    near(bounds(foot.mesh()).min[2], 0, 1e-6, name + ' stands on its flange');
    assert(over(F.washer / 2, 1 + F.nutH) < 1e-6, name + ' washer and nut');
    assert(over(p.mountBolt / 2, 1 + F.nutH + 6.5) < 1e-6, name + ' screw end');
  });
for (const settings of [
  { diameter: 600, fd: 0.28, collectorDiameter: 80 },
  { diameter: 500, fd: 0.33, collectorDiameter: 80 },
  { diameter: 400, fd: 0.28, collectorDiameter: 60, collectorAngle: 40 },
])
  assert.throws(
    () => solidScope(() => mastParts({ feedMode: 3, ...settings })),
    (e) => /cover the mount nuts/.test(e.message) && e.field === 'collectorAngle',
  );
// Without the collar the rods still pass outside the index ring, at the least feed length and at any longer one.
for (const [settings, layout] of [
  [
    { diameter: 400, fd: 0.8 },
    { n: 6, rows: 1 },
  ],
  [
    { diameter: 300, fd: 0.7, rodDiameter: 0 },
    { n: 6, rows: 1 },
  ],
])
  for (const length of [0, 54, 60, 70, 90]) {
    const m = feedParts(
        {
          ...settings,
          feedMode: 1,
          polarizer: 1,
          frequencyGHz: 11.7,
          feedOuter: 60,
          feedCollar: 0,
          phaseOffset: -length,
        },
        layout,
      ),
      ring = m.instances.find((q) => q.part.id === 'feed-index-ring');
    solidScope(() => {
      const s = solid(ring.part.mesh).transform((q) => rz(q, ring.a));
      for (const l of m.feed.legs)
        assert(
          cylinder(l.lowerRodEnd, l.upperRodEnd, m.feed.rodDiameter / 2, 32)
            .intersect(s)
            .raw.volume() < 1e-6,
          `a rod runs through the index ring, ${JSON.stringify(settings)}, feed ${length} mm`,
        );
    });
  }
console.log('PASS wide cups, pedestals and rods past the index ring');

// The length the page asks for is enough: entered, it raises no warning, and no printed parts meet. A wide feed without the
// collar stands below the sleeves for the rods.
for (const settings of [
  { diameter: 400 },
  { diameter: 500, polarizer: 1 },
  { diameter: 500, fd: 0.6 },
  { diameter: 300, fd: 0.8, feedOuter: 60 },
  { diameter: 500, polarizer: 1, feedCollar: 0, frequencyGHz: 6, throatDiameter: 35, feedOuter: 37, rodDiameter: 6.35 },
  { diameter: 600, fd: 0.75, polarizer: 1, feedCollar: 0, frequencyGHz: 6, throatDiameter: 35, feedOuter: 37 },
]) {
  const at = (length) =>
      build({
        packPlates: 0,
        resolution: 10,
        feedMode: 1,
        frequencyGHz: 12.2,
        rodDiameter: 0,
        ...settings,
        phaseOffset: -length,
      }),
    short = (m) => m.feed.warnings.map((w) => w.match(/at least (\d+) mm below the carrier/)?.[1]).find(Boolean),
    named = Number(short(at(1))),
    m = at(named),
    label = JSON.stringify(settings);
  assert(named > 1, label);
  assert.equal(short(m), undefined, `${label}: ${named} mm is enough`);
  if (settings.feedCollar !== 0) assert.equal(at(0).feed.collar.minLength, named, `${label}: the guide names the same`);
  solidScope(() => {
    const posed = m.instances
      .filter((q) => /^feed-(puck|collar|pointer|index-ring|cartridge)$/.test(q.part.id))
      .map((q) => [q.part.id, solid(q.part.mesh).transform((v) => rz(v, q.a))]);
    assert(posed.length > 1, label);
    posed.forEach(([a, s], i) =>
      posed.slice(i + 1).forEach(([b, t]) => {
        const shared = s.intersect(t).raw.volume();
        assert(shared < 0.5, `${label}, ${named} mm: ${a} and ${b} share ${shared.toFixed(1)} mm³`);
      }),
    );
  });
}
console.log('PASS the shortest feed the page names is long enough');

// 5. One kit for every signal: the same meshes, only turned, and straight from the memo.
for (const settings of [
  { feedMode: 1, polarizer: 1, frequencyGHz: 11.7 },
  { feedMode: 3, polarizer: 1, frequencyGHz: 12.2 },
  { feedMode: 4, frequencyGHz: 12.2 },
]) {
  const first = feedParts({ ...settings, polarization: 0, feedSkew: 0 }),
    text = (m) => JSON.stringify(m.parts.map((q) => q.output)),
    printed = text(first);
  const angle = (m, id) => {
    const a = m.instances.find((i) => i.part.id === id).a;
    return (((a * 180) / Math.PI) % 360) + (a < 0 ? 360 : 0);
  };
  for (const change of [
    { polarization: 1 },
    { polarization: 2 },
    { feedSkew: 30 },
    { polarization: 1, feedSkew: 30 },
  ]) {
    const m = feedParts({ ...settings, polarization: 0, feedSkew: 0, ...change });
    m.parts.forEach((q, i) => assert(q.mesh === first.parts[i].mesh, `${q.id} came from the memo`));
    assert.equal(m.feed.polarizer.setting, SETTINGS[change.polarization ?? 0]);
    const kind = settings.feedMode === 4 ? 'strips' : 'cartridge',
      part = kind === 'strips' ? 'feed-disc' : 'feed-cartridge',
      layout = { 1: 'prime', 3: 'gregorian', 4: 'disc' }[settings.feedMode],
      // a circular signal has no angle of its own
      probe = change.polarization ? 0 : (change.feedSkew ?? 0),
      want = probe + polarizerMark(layout, kind, SETTINGS[change.polarization ?? 0]).front;
    near((angle(m, part) - want + 720) % 180, 0, 1e-9, 'pose');
  }
  // the same from scratch, after another design has taken the memo's place
  feedParts({ feedMode: 1, feedCollar: 0 });
  for (const polarization of [1, 2]) {
    const again = feedParts({ ...settings, polarization });
    assert(again.parts[1].mesh !== first.parts[1].mesh || polarization === 2);
    assert.equal(text(again), printed, 'LH and RH print the same');
  }
}
// The strips lie at the marked angle to the probe, and the letters at the pointer name the signal.
solidScope(() => {
  const letters = Object.fromEntries(
    Object.values(MARKS).map((t) => [
      t,
      engraving(t, DISC.letters.height, onFace(DISC.letters.foot, 0, 10))
        .trim([0, 0, -1], -10)
        .raw.volume(),
    ]),
  );
  for (const [i, setting] of SETTINGS.entries()) {
    const m = feedParts({ feedMode: 4, frequencyGHz: 12.2, polarization: i }),
      find = (id) => m.instances.find((q) => q.part.id === id),
      disc = find('feed-disc'),
      zero = rad(m.feed.collar.zeroAzimuth);
    // the longest edge on the underside of the ridges
    let best = [0, 0];
    const low = bounds(disc.part.mesh).min[2];
    for (const f of disc.part.mesh.f)
      for (let k = 0; k < 3; k++) {
        const [a, b] = [disc.part.mesh.v[f[k]], disc.part.mesh.v[f[(k + 1) % 3]]];
        const d = [b[0] - a[0], b[1] - a[1]];
        if (a[2] < low + 0.01 && b[2] < low + 0.01 && Math.abs(d[1]) < 1e-3 && Math.hypot(...d) > Math.hypot(...best))
          best = d;
      }
    const along = Math.atan2(best[1], best[0]) + disc.a - zero;
    near(Math.abs(Math.sin(along - rad({ linear: 0, LHCP: 45, RHCP: -45 }[setting]))), 0, 1e-6, setting + ' strips');
    const plate = find('feed-index-plate'),
      top = m.feed.disc.backZ,
      s = solid(plate.part.mesh).transform((q) => rz(q, plate.a - zero)),
      half = 4.9,
      window = prism([[27, -half], [33.2, -half], [33.2, half], [27, half]], top - 0.55, top); // prettier-ignore
    near(
      window.raw.volume() - window.intersect(s).raw.volume(),
      letters[MARKS[setting]],
      0.02,
      setting + ' letters at the pointer',
    );
  }
});
// The slab of the cartridge, likewise.
for (const [settings, angles] of [
  [
    { feedMode: 1, frequencyGHz: 11.7 },
    { linear: 90, LHCP: -45, RHCP: 45 },
  ],
  [
    { feedMode: 3, frequencyGHz: 11.7 },
    { linear: 90, LHCP: -45, RHCP: 45 },
  ],
])
  for (const [i, setting] of SETTINGS.entries())
    solidScope(() => {
      const m = feedParts({ ...settings, polarizer: 1, polarization: i }),
        q = m.instances.find((x) => x.part.id === 'feed-cartridge'),
        zero = rad(m.feed.collar.zeroAzimuth),
        { min, max } = bounds(q.part.mesh),
        s = solid(q.part.mesh).transform((v) => rz(v, q.a - zero - rad(angles[setting]))),
        z = (min[2] + max[2]) / 2;
      near(box([5, 0, z], [1, 0.5, 1]).intersect(s).raw.volume(), 4, 1e-3, setting + ' slab along its mark');
      near(box([0, 5, z], [0.5, 1, 1]).intersect(s).raw.volume(), 0, 1e-9, setting + ' nothing across it');
    });
console.log('PASS one kit for every signal, turned to the right mark, from the memo');

// 6. RF estimates against the reviewed runs.
{
  const p = { ...defaults, diameter: 500, frequencyGHz: 12.2 },
    prime = rfSummary({ ...p, feedMode: 1 });
  near(prime.wavelength, 24.573, 0.001, 'wavelength');
  near(prime.beamwidth, 3.44, 0.01, 'beamwidth');
  near(prime.gain, 34.37, 0.02, 'prime focus gain');
  near(prime.rimAngle, 61.53, 0.01, 'rim angle');
  near(prime.surfaceTolerance, 0.614, 0.001, 'surface');
  assert(prime.feedAperture[0] > 21.5 && prime.feedAperture[1] < 25);
  assert(prime.feeds.every((f) => f.estimate) && prime.estimate);
  near(prime.feeds[2].efficiency, 0.465, 0.0005, 'LNB for an offset dish');
  near(rfSummary({ ...p, feedMode: 1, polarizer: 1 }).efficiency, 0.637, 0.01, 'prime focus with a cartridge');
  for (const [GHz, efficiency] of [
    [10.7, 0.232],
    [12.2, 0.294],
    [14.5, 0.389],
  ])
    // prettier-ignore
    near(rfSummary({ ...p, feedMode: 3, frequencyGHz: GHz }).efficiency, efficiency, 0.012, `30 mm insert at ${GHz} GHz`);
  const mismatch = rfSummary({ ...p, feedMode: 3 }).warnings.find((w) => /do not match/.test(w));
  assert(mismatch.includes('57 mm across'), mismatch);
  const fits = rfSummary({ ...p, feedMode: 3, collectorDiameter: 57 });
  assert(!fits.warnings.some((w) => /do not match/.test(w)));
  near(fits.efficiency, 0.525, 0.005, 'matched insert');
  near(holeFraction(15, 24.573, 13), 0.17, 0.003, 'share through the hub hole');
  near(apertureFor(13) * 24.573, 109, 1.5, 'Cassegrain horn');
  for (const waves of [0.75, 1, 1.5, 2.5, 4]) near(apertureFor(halfAngleFor(waves)), waves, 1e-9, 'aperture and angle');
  near(blockageLoss(0.25), 1.06, 1e-9, 'blockage');
  near(besselJ(0, 2.404825557695773), 0, 1e-12, 'zero of J0');
  near(besselJ(1, 1), 0.4400505857449335, 1e-12, 'J1(1)');
  const g = [10, 11, 12.2, 13].map((f) => gainAt({ ...p, feedMode: 1 }, f));
  assert(g.every((x, i) => !i || x > g[i - 1]) && Math.abs(g[2] - prime.gain) < 1e-9);
  // far outside its band a polarizer costs gain; without a frequency there is nothing to say
  const strip = { ...p, feedMode: 4, polarization: 1 };
  assert(gainAt(strip, 14.5) - gainAt(strip, 12.2) < 20 * Math.log10(14.5 / 12.2) - 0.1);
  assert.equal(rfSummary({ ...p, feedMode: 1, frequencyGHz: 0 }).gain, null);
  assert.equal(gainAt(p, 0), null);
  assert.equal(offsetForFeedLength(feedLength({ ...p, feedMode: 1, phaseOffset: -82 })), -82);
}
console.log('PASS RF estimates against the reviewed figures');

// 7. What reaches the page and the kit.
for (const m of built) {
  structuredClone(m.feed);
  const guide = feedGuide(m),
    circular = Boolean(m.feed.polarizer);
  assert(!/undefined|NaN|\bnull\b/.test(guide + JSON.stringify(feedHardware(m)) + rodCSV(m)), 'no holes in the text');
  assert(/calculated estimates/.test(guide) || !m.p.frequencyGHz);
  assert(/Turning the round main dish on its axis changes nothing/.test(guide));
  if (circular)
    assert(
      /more than 10 dB stronger/.test(guide) && /\*\*LH\*\*/.test(guide) && /Nothing here was measured/.test(guide),
    );
  const f = feedManifest(m);
  assert.equal(f.revision, 8);
  assert.equal(Boolean(f.polarizer), circular);
  JSON.stringify(f);
}
{
  const m = feedParts({ feedMode: 1 });
  assert(m.feed.provisional && rodCSV(m).includes('provisional') && feedGuide(m).includes('PROVISIONAL'));
  const set = feedParts({ feedMode: 1, phaseOffset: -80 });
  assert(!set.feed.provisional && !rodCSV(set).includes('provisional'));
  assert.equal(set.feed.collar.kind, 'collar');
  const bare = feedParts({ feedMode: 1, feedCollar: 0 });
  assert.equal(bare.feed.collar, null);
  assert.equal(bare.feed.polarizer, null);
  assert.deepEqual(
    bare.parts.map((q) => q.id),
    ['feed-puck'],
  );
}
// Every screw in the lists has a stock length, and the secondary's goes 5 mm into its insert.
for (const settings of [
  { feedMode: 2 },
  { feedMode: 2, diameter: 600, fd: 0.6 },
  { feedMode: 2, diameter: 1000, rodDiameter: 0 },
  { feedMode: 3, rodDiameter: 12 },
  { feedMode: 3, rodDiameter: 12.7 },
]) {
  const p = validate({ ...defaults, ...settings }),
    feed = feedGeometry(p, { n: 8, rows: p.diameter > 500 ? 2 : 1 }),
    rows = feedHardware({ p, feed: { ...feed, collar: null, polarizer: null } });
  for (const { item, spec } of rows) {
    const length = +(/^M\d × (\d+)/.exec(spec)?.[1] ?? 0);
    if (length) assert.equal(stockLength(length), length, `${item} ${spec}`);
  }
  if (feed.secondary) {
    const { length, washers } = secondaryScrew(feed);
    assert.equal(length - washers - (feed.stemHeight + 16), 5);
    assert.equal(rows.find((r) => r.item === 'M4 washer').quantity, washers);
  }
}
console.log('PASS guide, hardware, manifest and provisional cuts');
