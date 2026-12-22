// The geared elevation drive: every pair of mount parts is clear through the whole travel on either side, the stops act
// where they should, the knob has the play it was given, and the parts are closed, single bodies that fit small printers.
import assert from 'node:assert/strict';
import { build } from '../src/build.js';
import { mountParts, mountHardware, mountGuide, mountBolts } from '../src/mount/mount.js';
import { mountMesh } from '../src/mount/mount-fasteners.js';
import { DRIVE as D, degreesPerTurn, leadAngle, wormAngle, wormPlace } from '../src/mount/drive.js';
import { configOf, encodeConfig, readConfig, resolveConfig } from '../src/core/config.js';
import { cylinder, solid } from '../src/core/solid.js';
import { apply, rx, rad } from '../src/core/scene.js';
import { defaults } from '../src/core/params.js';

const near = (a, b, tolerance, what) => assert(Math.abs(a - b) <= tolerance, `${what}: ${a} against ${b}`);

// --- the numbers the manual, the scales and the page rely on
assert.equal(degreesPerTurn, 5);
near(leadAngle, 5.24, 0.02, 'lead angle');
// a printed pair on grease has a friction coefficient of 0.12 or more (6.8°), so the dish cannot turn the worm
assert(leadAngle < (Math.atan(0.12) * 180) / Math.PI, 'self-locking');

for (const left of [false, true]) {
  const p = { ...defaults, mountMode: 1, mountSides: left ? 1 : 0 },
    mesh = Object.fromEntries(mountParts(p).map(([name, variant]) => [name, mountMesh(variant, p)])),
    // relative to the elevation axis
    model = (name) => (q) => {
      const v = apply(mesh[name].toModel, q);
      return mesh[name].frame === 'world' ? [v[0], v[1], v[2] - 94] : v;
    },
    S = Object.fromEntries(Object.keys(mesh).map((k) => [k, solid(mesh[k]).transform(model(k))]));
  for (const [name, s] of Object.entries(S)) {
    assert.equal(s.raw.decompose().length, 1, name + ' is one body');
    assert(s.raw.volume() > 5000, name + ' is solid');
  }
  const swing = (name, el) => S[name].transform((q) => rx(q, rad(el))),
    knob = (el, free = 0) => {
      const place = wormPlace(el, left),
        c = Math.cos(rad(free)),
        s = Math.sin(rad(free));
      return S.worm.transform(([x, y, z]) => place([c * x - s * y, s * x + c * y, z]));
    },
    overlap = (a, b) => a.intersect(b).raw.volume(),
    side = left ? 'left' : 'right';
  // hardware that shares the space: the pivot's washer and nut outside the upright, the drive bolt under the housing
  const sx = left ? -1 : 1,
    pivotNut = cylinder([sx * 60, 0, 0], [sx * 72, 0, 0], 15, 48),
    driveHead = cylinder([sx * D.x, -D.center, D.block.z[0] - 7], [sx * D.x, -D.center, D.block.z[0]], 6.5, 32);
  for (const el of [-1.4, 0, 0.7, 12.3, 27.5, 45, 58.1, 71.9, 89.2, 90, 91.4]) {
    const cheek = swing('cheek', el),
      cradle = swing('cradle', el),
      worm = knob(el);
    for (const [what, a, b] of [
      ['gear and worm', cheek, worm],
      ['gear and housing', cheek, S.housing],
      ['cheek and upright', cheek, S.upright],
      ['cheek and yoke', cheek, S.yoke],
      ['cradle and worm', cradle, worm],
      ['cradle and housing', cradle, S.housing],
      ['cradle and upright', cradle, S.upright],
      ['cheek and drive bolt', cheek, driveHead],
    ])
      assert(overlap(a, b) < 0.01, `${side}, ${el}°: ${what} overlap by ${overlap(a, b).toFixed(3)} mm³`);
  }
  for (const [what, a, b] of [
    ['worm and housing', knob(10), S.housing],
    ['worm and upright', knob(10), S.upright],
    ['housing and upright', S.housing, S.upright],
    ['housing and yoke', S.housing, S.yoke],
    ['housing and pivot nut', S.housing, pivotNut],
    ['drive bolt and yoke', driveHead, S.yoke],
  ])
    assert(overlap(a, b) < 0.01, `${side}: ${what} overlap`);
  // the stops: clear up to 1.5° beyond the range, solid contact just after
  assert(overlap(swing('cheek', -1.8), S.housing) > 0.5, side + ': lower stop');
  assert(overlap(swing('cheek', 91.8), S.housing) > 0.5, side + ': upper stop');
  // free play of the knob: 5 to 12 degrees of a turn either way, under 0.2° of elevation
  for (const way of [-1, 1]) {
    assert(overlap(swing('cheek', 40), knob(40, way * 5)) < 0.01, side + ': the knob has room to turn');
    assert(overlap(swing('cheek', 40), knob(40, way * 12)) > 0.05, side + ': the flanks meet');
  }
  // seen from above, clockwise raises the dish on both sides
  const at = (el) => wormPlace(el, left)([10, 0, 0]),
    [a, b] = [at(0), at(1)],
    cross = (a[0] - sx * D.x) * (b[1] + D.center) - (a[1] + D.center) * (b[0] - sx * D.x);
  assert(cross < 0, side + ': clockwise raises');
  assert.equal(Math.abs(wormAngle(1)), 72);
}
console.log('PASS drive: clear through -1.4 to 91.4 degrees on both sides, stops, knob play and direction');

// --- in a whole design
const m = build({ mountMode: 1, elevation: 43.5 }),
  q = (item, model = m) => mountHardware(model).find((h) => h.item === item)?.quantity ?? 0;
near(m.mount.drive.turns, 8.7, 1e-9, 'turns');
assert.deepEqual(m.mount.elevationRange, [0, 90]);
for (const [item, n] of [
  ['elevation pivot bolt', 1],
  ['drive bolt', 1],
  ['drive nut', 1],
  ['drive housing screw', 2],
  ['mount heat-set insert', 9],
  ['elevation clamp bolt', 0],
  ['arc lock bolt', 0],
])
  assert.equal(q(item), n, item);
assert.equal(q('arc lock bolt', build({ mountMode: 1, mountArcLock: 1 })), 0, 'the drive replaces the arc lock');
const both = build({ mountMode: 1, mountSides: 2 });
assert.equal(both.parts.filter((x) => /housing|worm/.test(x.id)).length, 2, 'one drive on a two-sided mount');
assert.equal(q('elevation pivot bolt', both), 2);
const text = mountGuide(m);
for (const t of ['8.7 knob turns above 0°', 'clockwise raises the dish', 'M6 × 80', 'Elevation drive, last'])
  assert(text.includes(t), 'guide: ' + t);
assert(!/wing nut|not geared/.test(text), 'no friction clamp wording with the drive');
// the housing screws start in the insert and stop short of the pilot's end; the drive bolt passes its lock nut
for (const jointBolt of [3, 4, 5]) {
  const B = mountBolts({ ...defaults, mountMode: 1, jointBolt }),
    into = B.drive.housing - (D.ear.x[1] - D.ear.x[0]) - 1;
  assert(into >= B.joint.insert && into <= D.screws.depth - 0.5, `M${jointBolt} housing screw: ${into} mm in`);
}
// the dish, its seam hardware and the feed clear the knob and the housing with the dish straight up
for (const cfg of [
  { diameter: 260, elevation: 90 },
  { diameter: 500, bedX: 300, bedY: 300, bedZ: 330, seamJoint: 3, feedMode: 1, elevation: 90 },
  { diameter: 500, bedX: 300, bedY: 300, bedZ: 330, seamJoint: 1, fd: 0.7, elevation: 90, mountSides: 1 },
])
  assert(build({ mountMode: 1, ...cfg }).mount.maxOverlap < 0.1);
for (const elevation of [-5, 95])
  assert.throws(() => build({ mountMode: 1, elevation }), /elevation must be between 0 and 90/);
// a code made before the drive existed still gives the friction clamp
const old = configOf({ ...defaults, mountMode: 1, mountDrive: 0, elevation: -5 });
assert(!('mountDrive' in old.p), 'the friction clamp is the baseline, as before the drive');
assert.equal(resolveConfig(readConfig(encodeConfig(old))).params.mountDrive, 0);
console.log('PASS drive in a design: hardware, guide, bolt lengths, clearance straight up, limits and old codes');
