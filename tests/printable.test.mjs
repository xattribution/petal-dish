// What a slicer would lay over nothing (scripts/air.mjs): the check itself on simple shapes, then every part and test
// piece of whole kits. Petals of other designs are in printable-petals.test.mjs.
import assert from 'node:assert/strict';
import { build, defaults } from '../src/dish/geometry.js';
import { connectionCoupon, scaleGauge } from '../src/dish/coupons.js';
import { driveCoupon } from '../src/export/drive-test.js';
import { cylinder, hullPoints, solidScope, subtractAll, unionAll } from '../src/core/solid.js';
import { nothingHangs, overAir } from '../scripts/air.mjs';

solidScope(() => {
  const block = (x0, x1, z0, z1, y1 = 4) =>
      hullPoints([x0, x1].flatMap((x) => [0, y1].flatMap((y) => [z0, z1].map((z) => [x, y, z])))),
    see = (...list) => overAir(unionAll(list).mesh()),
    post = block(0, 4, 0, 20, 20),
    far = block(12, 16, 0, 20, 20);
  // an arm that starts level in mid-air, and one that rises from its post at 45°
  const [arm] = see(post, block(3, 12, 10, 14));
  assert(arm.kind === 'ledge' && arm.size > 7.5 && Math.abs(arm.z - 10.2) < 0.21, JSON.stringify(arm));
  const slope = [0, 4].flatMap((y) => [
    [4, y, 8],
    [4, y, 18],
    [10, y, 14],
    [10, y, 18],
  ]);
  assert.deepEqual(see(post, hullPoints(slope)), []);
  // a shelf wider than it is deep is no bridge, although every spot of it is near the wall
  const [shelf] = see(post, block(3, 9, 10, 14, 20));
  assert(shelf.kind === 'ledge' && shelf.size > 4.5 && shelf.size < 5.5, JSON.stringify(shelf));
  // held on both sides it is one
  const [bridge] = see(post, far, block(3, 13, 10, 14));
  assert(bridge.kind === 'bridge' && bridge.size > 7.5 && bridge.size < 8.5, JSON.stringify(bridge));
  // the ceiling of a pocket with a hole through it: whole around the hole, or opened by a slot first
  const pocket = (...cuts) =>
      overAir(
        subtractAll(cylinder([0, 0, 0], [0, 0, 12], 9, 48), [
          cylinder([0, 0, -1], [0, 0, 5], 4.7, 48),
          cylinder([0, 0, -1], [0, 0, 13], 2.3, 48),
          ...cuts,
        ]).mesh(),
      ),
    step = (x, y, top) => hullPoints([-x, x].flatMap((a) => [-y, y].flatMap((b) => [4, top].map((z) => [a, b, z]))));
  assert.equal(pocket()[0].kind, 'ring');
  assert.deepEqual(
    pocket(step(4.1, 2.3, 5.25), step(2.3, 2.3, 5.5))
      .map((x) => x.kind)
      .filter((k) => k !== 'bridge'),
    [],
  );
  // a point that hangs from a bridge begins as an island too small for any limit on its area
  const tip = hullPoints([
    [8, 2, 6],
    ...[
      [6, 0],
      [10, 0],
      [6, 4],
      [10, 4],
    ].map(([x, y]) => [x, y, 11]),
  ]);
  const [island] = see(post, far, block(3, 13, 10, 14), tip);
  assert(island.kind === 'island' && Math.abs(island.size - 4) < 0.5, JSON.stringify(island));
});
for (const c of [
  { diameter: 500, bedX: 325, bedY: 320, bedZ: 325, feedMode: 4, frequencyGHz: 12.2, feedOuter: 40, mountMode: 1 },
  { diameter: 500, bedX: 325, bedY: 320, bedZ: 325, seamJoint: 0 },
]) {
  const m = build({ ...defaults, packPlates: 0, ...c });
  nothingHangs([...m.parts, ...connectionCoupon(m), scaleGauge(m), ...driveCoupon(m)], c);
}
