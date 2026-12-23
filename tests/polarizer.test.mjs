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
} from '../src/feed/feed.js';
import { mastBodies } from '../src/feed/mast.js';
import { hangScrew, POCKET } from '../src/feed/crown.js';
import { pivotScrew } from '../src/feed/feed-text.js';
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
import { closed, printability } from './solids.mjs';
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
}
console.log('PASS refusals outside the calculated range');

// 4. The parts. Built on a stand-in layout, without the petals.
const feedParts = (settings, layout = { n: 8, rows: 1 }) => {
  const m = {
    p: validate({ ...defaults, diameter: 500, bedX: 300, bedY: 300, bedZ: 300, ...settings }),
    layout,
    parts: [],
    instances: [],
    focal: 210,
  };
  solidScope(() => appendFeedParts(m, { patch, printMesh, bounds }));
  return m;
};
const TURNING = ['feed-disc', 'feed-index-plate', 'feed-pointer', 'feed-index-ring', 'feed-cartridge'];
const CONFIGS = {
  'prime focus, cartridge and collar': [
    { feedMode: 1, polarizer: 1, frequencyGHz: 11.7 },
    ['feed-leg', 'feed-crown', 'feed-cap', 'feed-pointer', 'feed-index-ring', 'feed-cartridge'],
  ],
  'prime focus, wide feed between steep legs': [
    { feedMode: 1, fd: 0.8, feedOuter: 60, feedSkew: -35, bedX: 400, bedY: 400 },
    ['feed-leg', 'feed-crown', 'feed-cap', 'feed-pointer'],
  ],
  'prime focus, wide feed, legs cut in two': [
    { feedMode: 1, fd: 0.6, feedOuter: 60, phaseOffset: -100 },
    ['feed-leg-hook', 'feed-leg-tip', 'feed-leg-sleeve', 'feed-crown', 'feed-cap', 'feed-pointer'],
  ],
  'prime focus, small feed, no collar': [
    { feedMode: 1, polarizer: 1, frequencyGHz: 18, throatDiameter: 12, feedOuter: 16, feedCollar: 0 },
    ['feed-leg', 'feed-crown', 'feed-cap', 'feed-index-ring', 'feed-cartridge'],
  ],
  'collector, cartridge': [
    { feedMode: 3, polarizer: 1, frequencyGHz: 12.2 },
    ['feed-leg', 'feed-crown', 'feed-cap', 'feed-bowl', 'feed-mast', 'feed-index-ring', 'feed-cartridge'],
  ],
  'polarizer disc': [
    { feedMode: 4, frequencyGHz: 12.2 },
    ['feed-leg', 'feed-crown', 'feed-cap', 'feed-disc', 'feed-index-plate', 'feed-mast'],
  ],
  'polarizer disc, small feed, three legs': [
    { feedMode: 4, frequencyGHz: 14.5, feedOuter: 24, diameter: 400, feedLegs: 3, layout: { n: 6, rows: 1 } },
    ['feed-leg', 'feed-crown', 'feed-cap', 'feed-disc', 'feed-index-plate', 'feed-mast'],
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
    assert.equal(unsupported.length, 0, `${name}: ${q.id} needs support at ${JSON.stringify(unsupported[0])}`);
  }
  // Nothing that turns touches anything that does not, at any angle. The springs are pushed aside between two clicks.
  solidScope(() => {
    const all = m.instances.map((i) => ({ id: i.part.id, s: solid(i.part.mesh), a: i.a })),
      at = ({ s, a }, more = 0) => s.transform((q) => rz(q, a + more)),
      overlap = (a, b) => a.intersect(b).raw.volume(),
      still = all.filter((q) => !TURNING.includes(q.id)).map((q) => [q.id, at(q)]);
    assert.equal(still.filter(([id]) => /^feed-leg(-tip)?$/.test(id)).length, g.legCount);
    for (const q of all.filter((x) => TURNING.includes(x.id)))
      for (let k = 0; k < 16; k++) {
        const turned = at(q, (k * Math.PI) / 8);
        for (const [other, s] of still) {
          const spring = q.id === 'feed-index-plate' && other === 'feed-crown' && k % 2;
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
      assert(overlap(at(plate, Math.PI / 8), at(pick('feed-crown'))) > 2, 'the springs hold between two clicks');
  });
  console.log('PASS', name, m.parts.length, 'parts: closed, printable, free to turn');
}

// The mast alone: one print from the hub to the cup, or pieces that screw together.
const mastParts = (settings) => {
  const p = validate({ ...defaults, ...settings }),
    disc = p.feedMode === 4,
    q = disc ? discGeometry(p) : gregorianGeometry(p),
    t = mastGeometry(p, q.cupRim, disc ? p.feedOuter : p.collectorDiameter, 8, q.shadowAngle);
  return { p, q, t, pieces: mastBodies(p, t), name: JSON.stringify(settings) };
};
const tall = { bedZ: 400 };
for (const settings of [
  ...[16, 24, 40, 50, 60].map((feedOuter) => ({ ...tall, feedMode: 4, diameter: 700, frequencyGHz: 12.2, feedOuter })),
  ...[8, 20, 45, 60].map((collectorDiameter) => ({
    ...tall,
    feedMode: 3,
    diameter: 800,
    collectorAngle: 30,
    collectorDiameter,
  })),
  { ...tall, feedMode: 3, diameter: 1000, collectorAngle: 20, collectorDiameter: 120 },
  { ...tall, feedMode: 3, diameter: 400, feedCollar: 0 },
  // cut for a printer that is too low, into two, three and more pieces
  { feedMode: 4, diameter: 1000, frequencyGHz: 12.2, bedZ: 200 },
  { feedMode: 3, diameter: 1200, fd: 0.6, collectorAngle: 20, bedZ: 256 },
  { feedMode: 3, diameter: 1200, fd: 0.6, collectorAngle: 20, bedZ: 140, collectorDiameter: 16 },
])
  solidScope(() => {
    const { p, q, t, pieces, name } = mastParts(settings),
      focus = p.diameter * p.fd,
      whole = pieces.reduce((a, b) => a.union(b)),
      share = (s) => s.intersect(whole).raw.volume() / s.raw.volume();
    assert.equal(pieces.length, t.joints.length + 1, name);
    assert.equal(pieces.length === 1, t.height <= p.bedZ - 2, `${name}: cut only when it has to be`);
    pieces.forEach((s, i) => {
      const mesh = printMesh(s.mesh()),
        { bodies, bed, unsupported } = printability(mesh);
      closed(mesh, name);
      assert(bodies === 1 && bed > 300, `${name}: piece ${i + 1} is ${bodies} bodies on ${bed.toFixed(0)} mm2`);
      assert(!unsupported.length, `${name}: piece ${i + 1} needs support at ${JSON.stringify(unsupported[0])}`);
      assert(bounds(mesh).size[2] <= p.bedZ - 2 + 1e-6, `${name}: piece ${i + 1} is ${bounds(mesh).size[2]} mm tall`);
      if (i) assert(s.intersect(pieces[i - 1]).raw.volume() < 0.3, `${name}: the thread of joint ${i} has its play`);
    });
    near(bounds(whole.mesh()).min[2], 0, 1e-6, name + ' stands on its foot');
    near(bounds(whole.mesh()).max[2], t.cupRim - t.footZ, 1e-3, name + ' reaches the rim of the cup');
    // the cable gets through, and the feed into its cup
    assert(share(cylinder([0, 0, -1], [0, 0, t.height], t.cable - 0.05, 32)) < 1e-6, name + ': cable');
    assert(share(cylinder([0, 0, t.floor + 3.01], [0, 0, t.height + 1], t.cupBore - 0.1, 64)) < 1e-6, name + ': feed');
    // what is wider than the cup stays in the dark cone below the focus, down to the hub
    const dark = Math.tan(rad(q.shadowAngle));
    for (const [x, y, z] of whole.mesh().v) {
      const r = Math.hypot(x, y);
      if (z > t.flange + 5 && z < t.floor && r > t.cupRadius + 0.1)
        assert(r < (focus - z - t.footZ) * dark, `${name}: ${r.toFixed(1)} mm at ${z.toFixed(0)} stands in the light`);
    }
    // the four mount bolts: a washer, a nut and the end of the screw on top of the foot
    const F = FASTENER[p.mountBolt],
      at = 30 * Math.SQRT1_2,
      over = (r, h) => share(cylinder([at, at, t.flange + 0.01], [at, at, t.flange + h], r, 32));
    assert(over(F.washer / 2, 1 + F.nutH) < 1e-6 && over(p.mountBolt / 2, 1 + F.nutH + 6.5) < 1e-6, name + ' nuts');
    if (p.feedCollar) {
      // the set screw of the cup, its insert and the iron
      const z = t.height - 5,
        across = (r, y0, y1) => cylinder([-y0, 0, z], [-y1, 0, z], r, 32);
      assert(share(across(1.6, t.cupBore - 0.5, 90)) < 1e-6 && share(across(2, t.cupBore + 1.6, 90)) < 1e-6, name);
    }
  });
// The joint closes: turned back by one lead, the upper piece stands one lead higher, and on the way the threads never meet
// by more than their play.
solidScope(() => {
  const { t, pieces } = mastParts({ feedMode: 4, diameter: 1000, frequencyGHz: 12.2, bedZ: 200 });
  for (const turns of [0.25, 0.5, 1, 1.75]) {
    const up = pieces[1].transform((v) => rz([v[0], v[1], v[2] + 5.6 * turns], 2 * Math.PI * turns));
    assert(up.intersect(pieces[0]).raw.volume() < 0.3, `joint opened ${turns} turns`);
  }
  assert(t.joints.length === 1);
});
// Where a wide cup would cover the mount bolts the design is refused.
for (const settings of [
  { diameter: 600, fd: 0.28, collectorDiameter: 80 },
  { diameter: 500, fd: 0.33, collectorDiameter: 80 },
  { diameter: 400, fd: 0.28, collectorDiameter: 60, collectorAngle: 40 },
])
  assert.throws(
    () => solidScope(() => mastParts({ feedMode: 3, ...settings })),
    (e) => /cover the mount bolts/.test(e.message) && e.field === 'collectorAngle',
  );
// Without the collar the legs still pass outside the index ring, at the least feed length and at any longer one.
for (const settings of [
  { diameter: 400, fd: 0.8 },
  { diameter: 300, fd: 0.7 },
])
  for (const length of [0, 54, 70, 90]) {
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
        { n: 6, rows: 1 },
      ),
      ring = m.instances.find((q) => q.part.id === 'feed-index-ring');
    solidScope(() => {
      const s = solid(ring.part.mesh);
      for (let k = 0; k < 8; k++) {
        const turned = s.transform((q) => rz(q, (k * Math.PI) / 8));
        for (const leg of m.instances.filter((q) => /^feed-leg/.test(q.part.id) && !q.matrix))
          assert(
            solid(leg.part.mesh)
              .transform((q) => rz(q, leg.a))
              .intersect(turned)
              .raw.volume() < 1e-6,
            `a leg runs through the index ring, ${JSON.stringify(settings)}, feed ${length} mm`,
          );
      }
    });
  }
console.log('PASS masts, whole and cut, and legs past the index ring');

// The length the page asks for is enough: entered, it raises no warning, and no printed parts meet.
for (const settings of [
  { diameter: 400 },
  { diameter: 500, polarizer: 1 },
  { diameter: 500, fd: 0.6 },
  { diameter: 300, fd: 0.8, feedOuter: 60 },
  { diameter: 500, polarizer: 1, feedCollar: 0, frequencyGHz: 6, throatDiameter: 35, feedOuter: 37 },
  { diameter: 600, fd: 0.75, polarizer: 1, feedCollar: 0, frequencyGHz: 6, throatDiameter: 35, feedOuter: 37 },
]) {
  const at = (length) =>
      build({
        packPlates: 0,
        resolution: 10,
        feedMode: 1,
        frequencyGHz: 12.2,
        ...settings,
        phaseOffset: -length,
      }),
    short = (m) => m.feed.warnings.map((w) => w.match(/at least (\d+) mm below the crown/)?.[1]).find(Boolean),
    named = Number(short(at(1))),
    m = at(named),
    label = JSON.stringify(settings);
  assert(named > 1, label);
  assert.equal(short(m), undefined, `${label}: ${named} mm is enough`);
  if (settings.feedCollar !== 0) assert.equal(at(0).feed.collar.minLength, named, `${label}: the guide names the same`);
  solidScope(() => {
    const posed = m.instances
      .filter((q) => /^feed-(crown|cap|pointer|index-ring|cartridge)$/.test(q.part.id))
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
  assert(!/undefined|NaN|\bnull\b/.test(guide + JSON.stringify(feedHardware(m))), 'no holes in the text');
  assert(/calculated estimates/.test(guide) || !m.p.frequencyGHz);
  assert(/Turning the round main dish on its axis changes nothing/.test(guide));
  if (circular)
    assert(
      /more than 10 dB stronger/.test(guide) && /\*\*LH\*\*/.test(guide) && /Nothing here was measured/.test(guide),
    );
  const f = feedManifest(m);
  assert.equal(f.revision, 9);
  assert.equal(Boolean(f.polarizer), circular);
  JSON.stringify(f);
}
{
  const m = feedParts({ feedMode: 1 });
  assert(m.feed.provisional && feedGuide(m).includes('PROVISIONAL'));
  const set = feedParts({ feedMode: 1, phaseOffset: -80 });
  assert(!set.feed.provisional && !feedGuide(set).includes('PROVISIONAL'));
  assert.equal(set.feed.collar.kind, 'collar');
  const bare = feedParts({ feedMode: 1, feedCollar: 0 });
  assert.equal(bare.feed.collar, null);
  assert.equal(bare.feed.polarizer, null);
  assert.deepEqual(
    bare.parts.map((q) => q.id),
    ['feed-leg', 'feed-crown', 'feed-cap'],
  );
}
// Every screw in the lists has a stock length, and the one that holds a bowl or a secondary goes 5 to 5.7 mm into its insert.
for (const settings of [
  { feedMode: 2 },
  { feedMode: 2, diameter: 600, fd: 0.6 },
  { feedMode: 2, diameter: 1000 },
  { feedMode: 3 },
  { feedMode: 3, fd: 0.6, collectorAngle: 20 },
  { feedMode: 4, diameter: 500, frequencyGHz: 12.2 },
]) {
  const p = validate({ ...defaults, ...settings }),
    feed = feedGeometry(p, { n: 8, rows: p.diameter > 500 ? 2 : 1 }),
    rows = feedHardware({ p, feed: { ...feed, collar: null, polarizer: null } });
  for (const { item, spec } of rows) {
    const length = +(/^M\d × (\d+)/.exec(spec)?.[1] ?? 0);
    if (length) assert.equal(stockLength(length), length, `${item} ${spec}`);
  }
  if (feed.disc) {
    const grip = feed.disc.total + feed.stemHeight - POCKET;
    assert(pivotScrew(feed) >= grip + 7 && pivotScrew(feed) < grip + 7 + 10, 'the pivot bolt passes its lock nut');
  }
}
for (let stem = 0; stem <= 90; stem += 5) {
  if (stem === 5) continue; // never made: too short for the seat of the screw
  const { length, pocket } = hangScrew(stem),
    grip = stem ? stem - pocket : 4;
  for (const washer of [0.8, 1]) {
    const entry = length - washer - grip;
    assert(entry >= 4.9 && entry <= 5.8, `stem ${stem}: M4 x ${length} enters ${entry} mm`);
  }
  assert(!stem || (pocket >= POCKET && grip >= 4), `stem ${stem}: ${grip} mm under the head`);
}
console.log('PASS guide, hardware, manifest and provisional lengths');
