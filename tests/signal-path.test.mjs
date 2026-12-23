// The drawn rays obey the reflection law and arrive at the feed, for every kind of second reflector.
import assert from 'node:assert/strict';
import { rayAt } from '../src/app/signal-path.js';
const unit = (a, b) => {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
};
// surface direction halfway between the incoming ray and the way back, from the two legs of a reflection
const normal = (path, i) => {
  const a = unit(path[i], path[i - 1]),
    b = unit(path[i], path[i + 1]);
  return unit([0, 0], [a[0] + b[0], a[1] + b[1]]);
};
const f = 168;
for (const [name, mirror, end] of [
  ['prime focus', null, f],
  ['flat disc', { flat: 120, feed: 72 }, 72],
  ['Cassegrain', { vertex: 140, feed: -30 }, -30],
  ['collector', { vertex: 206.5, feed: 96.8 }, 96.8],
])
  for (const r of [60, 120, 190]) {
    const path = rayAt(r, f, mirror, 400);
    assert.equal(path.length, mirror ? 4 : 3, `${name}: reflections`);
    assert(Math.abs(path.at(-1)[0]) < 1e-9 && Math.abs(path.at(-1)[1] - end) < 1e-9, `${name}: ends at the feed`);
    // off the dish: the normal of z = r²/4f
    const n = normal(path, 1),
      dish = unit([0, 0], [-r / (2 * f), 1]);
    assert(Math.abs(n[0] * dish[0] + n[1] * dish[1] - 1) < 1e-9, `${name}: dish reflection at ${r}`);
    if (!mirror) continue;
    // off the second reflector: its slope from two neighboring rays
    const a = rayAt(r - 0.01, f, mirror, 400)[2],
      b = rayAt(r + 0.01, f, mirror, 400)[2],
      t = unit(a, b),
      m = normal(path, 2);
    assert(Math.abs(t[0] * m[0] + t[1] * m[1]) < 1e-4, `${name}: second reflection at ${r}`);
  }
console.log('PASS signal path: reflection law at the dish and at a flat, hyperbolic or elliptic second reflector.');
