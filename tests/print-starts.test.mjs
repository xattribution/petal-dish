// No floating starts in the side print: every island of every layer (0.3 mm first layer, 0.24 mm after) touches the
// layer below. What stands on the upper flange, whose wall faces down, must grow out of it: seats, bosses, noses and lands.
import assert from 'node:assert/strict';
import { build, defaults } from '../src/dish/geometry.js';
import { solid, solidScope } from '../src/core/solid.js';
const floating = (mesh) =>
  solidScope(() => {
    const man = solid(mesh).raw,
      top = man.boundingBox().max[2],
      out = [];
    let prev = null;
    for (let z = 0.15; z < top; z = z < 0.3 ? 0.42 : z + 0.24) {
      const cs = man.slice(z);
      if (prev)
        for (const isl of cs.decompose()) {
          const a = isl.area();
          if (a > 1e-3 && isl.intersect(prev).area() < 0.02 * a + 1e-3)
            out.push({ z: +z.toFixed(2), a: +a.toFixed(3) });
        }
      prev = cs;
    }
    return out;
  });
for (const c of [
  { diameter: 600, sectors: 8, bedX: 325, bedY: 320, bedZ: 320 },
  { diameter: 600, sectors: 12, seamJoint: 0, bedX: 300, bedY: 300, bedZ: 330 },
  {},
  { sectors: 6, fd: 0.25 },
  { sectors: 10 },
  { sectors: 14 },
  { sectors: 16 },
  { diameter: 600, sectors: 16, rows: 1, fd: 0.25, bedX: 350, bedY: 350, bedZ: 350 },
  { diameter: 600, sectors: 12, rows: 2, fd: 0.25, bedX: 300, bedY: 300, bedZ: 330 },
  { diameter: 700, sectors: 8, rows: 2, staggerRings: 0, bedX: 325, bedY: 320, bedZ: 325 },
]) {
  const m = build({ ...defaults, ...c });
  for (const p of m.parts.filter((p) => p.kind === 'panel')) {
    const f = floating(p.output);
    assert.equal(f.length, 0, `${JSON.stringify(c)} ${p.id}: floating starts ${JSON.stringify(f.slice(0, 5))}`);
  }
  console.log('PASS no floating starts', JSON.stringify(c), `${m.layout.n} petals`);
}
