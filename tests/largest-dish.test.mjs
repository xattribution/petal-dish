// The largest dish on a number of plates.
import assert from 'node:assert/strict';
import { build, largestDish } from '../src/dish/geometry.js';
// Largest dish on a number of plates: the answer is built for real and fits; too few plates for the accessories fails.
{
  // coarse meshes: the search builds many dishes
  const steps = [],
    bare = { rimSupport: 0, resolution: 10 };
  // Without the rim support the default 400 mm dish nests onto three plates, one of them for the two halves of the hub; with
  // it each nested petal sits 4 mm further on.
  const r = largestDish(bare, 3, [], (t) => steps.push(t));
  assert(r.diameter >= 400 && r.plates <= 3, `3 plates on 220 mm beds: ${JSON.stringify(r)}`);
  assert(steps.length > 3);
  const m = build({ diameter: r.diameter, sectors: r.sectors, rows: r.rows, ...bare });
  assert(m.plates.length <= 3);
  const rs = largestDish({ resolution: 10 }, 3);
  assert(
    rs.diameter >= 300 && rs.diameter <= r.diameter && rs.plates <= 3,
    `with the rim support: ${JSON.stringify(rs)}`,
  );
  assert(build({ diameter: rs.diameter, sectors: rs.sectors, rows: rs.rows, resolution: 10 }).plates.length <= 3);
  // Two plates hold a 400 mm dish with bolts and the screwed hub, and no dish at all with the clamped one: there is no
  // room left for its cap. The search says so rather than offer a dish that takes three.
  const old = largestDish({ ...bare, seamJoint: 0, seamBolt: 3, hubClamp: 0 }, 2);
  assert(old.diameter >= 400 && old.plates <= 2, JSON.stringify(old));
  assert.throws(() => largestDish(bare, 2), /No dish of 260 mm or more fits 2 plates/);
  assert.equal(build({ ...bare, diameter: 260 }).plates.length, 3);
  // The screws of a dish in PLA take a plate of their own, and how many there are depends on the layout: the answer is no
  // smaller than what the app builds.
  {
    const screws = { seamJoint: 5, filament: 3, resolution: 10 },
      extras = build(screws).parts.filter((x) => x.kind !== 'panel' && x.kind !== 'hub'),
      c = largestDish(screws, 6, extras),
      next = build({ ...screws, diameter: c.diameter + 5 });
    assert(extras.some((x) => x.kind === 'screw'));
    assert(
      c.plates <= 6 && next.plates.length > 6,
      `own screws on 6 plates: ${JSON.stringify(c)}, ${next.plates.length} next`,
    );
    console.log(
      'PASS largest dish with screws of another plastic on 6 plates:',
      c.diameter,
      'mm,',
      c.sectors,
      'petals ×',
      c.rows,
    );
  }
  // A design that needs more than the smallest dish, and one whose parts on screen are far larger than the answer's.
  {
    const two = { feedMode: 2, diameter: 500, resolution: 10, bedX: 300, bedY: 300, bedZ: 330 },
      parts = (o) => build(o).parts.filter((x) => x.kind !== 'panel' && x.kind !== 'hub'),
      c = largestDish(two, 3, parts(two)),
      legs = { feedMode: 1, mountMode: 1, mountBase: 1, resolution: 10, bedX: 325, bedY: 320, bedZ: 325 },
      l = largestDish(legs, 3, parts({ ...legs, diameter: 1200 }));
    // the legs of the second reflector take room on the plates too; 5 mm more does not fit
    assert(c.diameter >= 450 && c.plates <= 3, JSON.stringify(c));
    assert(build({ ...two, diameter: c.diameter + 5 }).plates.length > 3, `${c.diameter + 5} mm fits as well`);
    assert(l.plates <= 3, JSON.stringify(l));
    console.log(
      'PASS largest dish with a second reflector',
      c.diameter,
      'mm, and from a 1200 mm design',
      l.diameter,
      'mm',
    );
  }
  // The estimates count a plate too many here: a real build of the next size decides.
  {
    const bed = { bedX: 256, bedY: 256, bedZ: 256, resolution: 10 },
      c = largestDish(bed, 2),
      next = build({ ...bed, diameter: c.diameter + 5 });
    assert(
      c.diameter >= 335 && c.plates <= 2 && next.plates.length > 2,
      `2 plates on 256 mm beds: ${JSON.stringify(c)}, ${next.plates.length} next`,
    );
    console.log('PASS largest dish on 2 plates of 256 mm:', c.diameter, 'mm');
  }
  // It is about plates also when every part is to be printed by itself.
  assert.throws(() => largestDish({ mountMode: 1, packPlates: 0, resolution: 10 }, 1), /accessories alone take/);
  const mounted = build({ mountMode: 1 });
  assert.throws(
    () =>
      largestDish(
        { mountMode: 1 },
        2,
        mounted.parts.filter((p) => p.kind === 'mount'),
      ),
    /accessories alone take/,
  );
  console.log(
    'PASS largest dish on 3 plates of 220 mm:',
    r.diameter,
    'mm,',
    r.sectors,
    'petals ×',
    r.rows,
    'ring(s); with the rim support',
    rs.diameter,
    'mm',
  );
}
// The dish on screen counts: where it fits, the answer is that size or more, also when the smallest sizes cannot be built.
for (const [c, plates] of [
  [{ bedX: 325, bedY: 320, bedZ: 325, feedMode: 3, frequencyGHz: 10 }, 3],
  [{ hubClamp: 0, seamJoint: 0 }, 3],
]) {
  const p = { diameter: 400, resolution: 10, ...c },
    shown = build(p),
    extras = shown.parts.filter((x) => x.kind !== 'panel' && x.kind !== 'hub');
  const r = largestDish(p, plates, extras);
  assert(r.plates <= plates && (r.diameter >= 400 || shown.plates.length > plates), JSON.stringify([c, r]));
  // asked again with the answer on screen, it is not smaller
  const again = largestDish({ ...p, diameter: r.diameter, sectors: r.sectors, rows: r.rows }, plates, extras);
  assert(again.diameter >= r.diameter, JSON.stringify([c, r, again]));
  console.log('PASS from the dish on screen', JSON.stringify(c), JSON.stringify(r));
}
// A printer that is too small for any dish is named as the cause, not the number of plates.
assert.throws(
  () => largestDish({ bedX: 140, bedY: 140, bedZ: 60, resolution: 10 }, 40),
  (e) => /This printer has/.test(e.message),
);
