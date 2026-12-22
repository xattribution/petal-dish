// What the rods carry, and what the app tells the person about it.
import assert from 'node:assert/strict';
import { build } from '../src/build.js';
const big = { bedX: 325, bedY: 320, bedZ: 325, packPlates: 0, rimSupport: 0 };
const volume = ({ v, f }) => {
  let sum = 0;
  for (const [a, b, c] of f) {
    const [p, q, r] = [v[a], v[b], v[c]];
    sum += p[0] * (q[1] * r[2] - q[2] * r[1]) - p[1] * (q[0] * r[2] - q[2] * r[0]) + p[2] * (q[0] * r[1] - q[1] * r[0]);
  }
  return Math.abs(sum / 6);
};
// The estimate the rod is chosen by is never below the solid weight of what hangs on the rods, nor far above it.
const HUNG = ['feed-puck', 'feed-disc', 'feed-index-plate', 'feed-bowl', 'secondary-reflector'];
for (const [name, p] of Object.entries({
  secondary400: { feedMode: 2 },
  secondary900: { ...big, diameter: 900, feedMode: 2, frequencyGHz: 12 },
  bowl400: { feedMode: 3 },
  bowl900: { ...big, diameter: 900, feedMode: 3, frequencyGHz: 8 },
  disc500: { ...big, diameter: 500, feedMode: 4, frequencyGHz: 12.2 },
  slimDisc: { ...big, diameter: 500, feedMode: 4, frequencyGHz: 12.2, feedOuter: 24 },
  disc800: { ...big, diameter: 800, feedMode: 4, frequencyGHz: 10.7 },
})) {
  const m = build({ ...p, packPlates: 0, rodDiameter: 0 }),
    solid = m.parts.filter((q) => HUNG.includes(q.id)).reduce((s, q) => s + volume(q.mesh) * 1.27e-3, 0);
  assert(
    m.feed.rodLoad >= solid && m.feed.rodLoad < 1.4 * solid,
    `${name}: estimated ${m.feed.rodLoad.toFixed(0)} g, solid ${solid.toFixed(0)} g`,
  );
  // a rod PETAL chose earns a warning about bending only when it is the thickest there is
  assert(m.feed.rodDiameter === 12.7 || !m.feed.warnings.some((w) => /bend/.test(w)), name);
  assert(m.feed.notes.some((w) => /^Prototype/.test(w)) && !m.feed.warnings.some((w) => /^Prototype/.test(w)), name);
}
// At prime focus the rods carry the entered weight, and a rod that is too thin for it is named.
const thin = build({ ...big, diameter: 500, feedMode: 1, feedPayload: 800, rodDiameter: 4 }).feed;
assert.equal(thin.rodLoad, 800);
assert.match(thin.warnings.join('\n'), /4 mm rods may bend [\d.]+ mm under 800 g/);
assert.match(thin.warnings.join('\n'), /feed length below the carrier is not entered/);
console.log('PASS rod loads are estimated on the safe side, and advice is kept apart from warnings');
