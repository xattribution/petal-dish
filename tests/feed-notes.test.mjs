// What the legs carry, how firmly they hold it, and what the app tells the person about it.
import assert from 'node:assert/strict';
import { build } from '../src/build.js';
import { volume } from '../src/core/mesh.js';
const big = { bedX: 325, bedY: 320, bedZ: 325, packPlates: 0, rimSupport: 0 };
// The load is the solid weight of everything that hangs on the legs.
const HUNG = ['feed-crown', 'feed-cap', 'feed-disc', 'feed-index-plate', 'feed-bowl', 'secondary-reflector'];
for (const [name, p] of Object.entries({
  secondary400: { feedMode: 2 },
  secondary900: { ...big, diameter: 900, feedMode: 2, frequencyGHz: 12 },
  bowl400: { feedMode: 3 },
  bowl900: { ...big, diameter: 900, feedMode: 3, frequencyGHz: 8 },
  disc500: { ...big, diameter: 500, feedMode: 4, frequencyGHz: 12.2 },
  slimDisc: { ...big, diameter: 500, feedMode: 4, frequencyGHz: 12.2, feedOuter: 24 },
  disc800: { ...big, diameter: 800, feedMode: 4, frequencyGHz: 10.7 },
})) {
  const m = build({ ...p, packPlates: 0 }),
    solid = m.parts.filter((q) => HUNG.includes(q.id)).reduce((s, q) => s + volume(q.mesh) * 1.27e-3, 0);
  assert(Math.abs(m.feed.load - solid) < 0.5, `${name}: ${m.feed.load.toFixed(0)} g, solid ${solid.toFixed(0)} g`);
  assert(m.feed.movement > 0 && m.feed.movement < 0.4, `${name}: ${m.feed.movement} mm`);
  assert(m.feed.notes.some((w) => /^Prototype/.test(w)) && !m.feed.warnings.some((w) => /^Prototype/.test(w)), name);
  // the next build takes the parts from the memo and must know the same load
  assert.equal(build({ ...p, packPlates: 0, elevation: 20 }).feed.load, m.feed.load);
}
// The simple stiffness formula against the frame models it stands for (N/mm, hinged feet, legs for a disc or bowl).
const near = (a, b, share, what) => assert(Math.abs(a / b - 1) < share, `${what}: ${a.toFixed(1)}, frame model ${b}`);
for (const [diameter, side, axis, buckling] of [
  [500, 40, 49, 32],
  [800, 48, 35, null],
  [1200, 40, 27, null],
]) {
  const { stiffness } = build({
    ...big,
    bedX: 700,
    bedY: 700,
    bedZ: 700,
    diameter,
    sectors: 8,
    feedMode: 4,
    frequencyGHz: 12.2,
    resolution: 10,
  }).feed;
  near(stiffness.side, side, 0.3, `${diameter} mm sideways`);
  near(stiffness.axis, axis, 0.35, `${diameter} mm along the axis`);
  if (buckling) near(stiffness.buckling, buckling, 0.15, `${diameter} mm buckling`);
}
// At prime focus the legs carry the entered weight, and a design whose legs lie flat is told so.
const flat = build({ ...big, diameter: 500, fd: 0.25, feedMode: 1, feedPayload: 800, frequencyGHz: 12.2 }).feed;
assert(flat.leg.angle < 5 && flat.load > 800);
assert.match(flat.warnings.join('\n'), /legs may let the feed move [\d.]+ mm .* lie almost flat/);
assert.match(flat.warnings.join('\n'), /feed length below the crown is not entered/);
// A circular signal and a linear feed: the advice names a polarizer only where the page offers one.
for (const [feedMode, advice] of [
  [1, /alike\. Add a polarizer, or use a feed made for that hand\./],
  [2, /alike\. Use a feed made for that hand\./],
  [3, /alike\. Add a polarizer, or use a feed made for that hand\./],
])
  assert.match(build({ feedMode, frequencyGHz: 24, polarization: 1, packPlates: 0 }).feed.warnings.join('\n'), advice);
console.log('PASS the legs know their load, and advice is kept apart from warnings');
