// The exploded view pulls the parts apart without putting one inside another, at a few places of its slider (0.65 is where
// it stands when the view opens, 1 is what the manual draws).
import assert from 'node:assert/strict';
import { build } from '../src/build.js';
import { bounds } from '../src/core/mesh.js';
import { scenePoint } from '../src/core/scene.js';
import { solid, solidScope } from '../src/core/solid.js';
const big = { bedX: 325, bedY: 320, bedZ: 325 };
for (const [name, p] of Object.entries({
  'turning disc on a geared mount': {
    ...big,
    diameter: 500,
    feedMode: 4,
    frequencyGHz: 12.2,
    mountMode: 1,
    elevation: 45,
  },
  // with an arm on either side
  'collector on a tripod': { feedMode: 3, frequencyGHz: 24, mountMode: 1, mountBase: 2, mountSides: 2, elevation: 20 },
  // its legs come in pieces
  'two rings with a feed at the focus': {
    ...{ diameter: 600, rows: 2, sectors: 8, feedMode: 1, frequencyGHz: 12.2, phaseOffset: -80, polarizer: 1 },
    ...{ mountMode: 1, elevation: 90 },
  },
})) {
  const m = build({ resolution: 10, packPlates: 0, rimSupport: 0, ...p });
  for (const apart of [0.3, 0.65, 1, 1.5])
    solidScope(() => {
      const parts = m.instances.map((i) => {
          const mesh = { v: i.part.mesh.v.map((q) => scenePoint(m, i, q, apart)), f: i.part.mesh.f };
          return { id: i.part.id, mesh, box: bounds(mesh) };
        }),
        near = (a, b) => [0, 1, 2].every((k) => a.min[k] < b.max[k] && b.min[k] < a.max[k]),
        body = (x) => (x.solid ??= solid(x.mesh));
      parts.forEach((a, n) => {
        for (const b of parts.slice(n + 1)) {
          if (!near(a.box, b.box)) continue;
          const v = body(a).intersect(body(b)).raw.volume();
          assert(v < 1, `${name}, ${apart} apart: ${Math.round(v)} mm³ of ${a.id} inside ${b.id}`);
        }
      });
    });
  console.log(`PASS nothing overlaps in the exploded view: ${name}, ${m.instances.length} parts`);
}
