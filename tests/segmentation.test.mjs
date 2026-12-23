// Automatic petals and rings: the default weighs plates against pieces, so twice the pieces have to halve the plates, and
// 8 petals come before 6; a setting that no layout can satisfy is refused with what stands in the way and a change that works.
// Also m.warnings: designs that build but are hard to print.
import assert from 'node:assert/strict';
import { build, defaults, estimatePlates, plan } from '../src/dish/geometry.js';
import { SettingError } from '../src/core/setting-error.js';
assert.equal(defaults.segmentGoal, 1);
const plates = (c) => build({ ...defaults, ...c }).plates.length;
// The layouts that compete, each built for real: none has a smaller product of plates and pieces than the one chosen (6
// petals count as 9, so 8 win a tie, and from 10 petals on a tenth more), and none with as many pieces or fewer takes
// fewer plates.
const effort = (n, rows) => (n === 6 ? 9 : n < 10 ? n : 1.1 * n) * rows;
for (const [c, rivals] of [
  [{}, ['6x1', '8x1', '10x1', '8x2']],
  [{ diameter: 500, bedX: 325, bedY: 320, bedZ: 325 }, ['6x1', '8x1', '10x1', '8x2']],
  [{ diameter: 500 }, ['6x1', '6x2', '8x2', '10x1']],
  [{ diameter: 600 }, ['8x2', '12x2']],
  [{ rimSupport: 0 }, ['6x1', '8x1', '8x2']],
]) {
  const chosen = plan({ ...defaults, ...c }),
    mine = plates(c),
    counts = Object.fromEntries(
      rivals.map((x) => {
        const [sectors, rows] = x.split('x').map(Number);
        return [x, plates({ ...c, sectors, rows })];
      }),
    ),
    name = `${chosen.n}x${chosen.rows}`,
    label = `${JSON.stringify(c)}: ${name} on ${mine}, ${JSON.stringify(counts)}`;
  for (const [x, count] of Object.entries(counts)) {
    const [n, rows] = x.split('x').map(Number);
    assert(mine * effort(chosen.n, chosen.rows) <= count * effort(n, rows), `${label}: ${x} is better`);
    if (n * rows <= chosen.n * chosen.rows && effort(n, rows) <= effort(chosen.n, chosen.rows))
      assert(mine <= count, `${label}: ${x} takes fewer plates`);
  }
  if (chosen.rows === 1 && counts['8x1'] === mine) assert.equal(chosen.n, 8, label);
  console.log('PASS plates against pieces', label);
}
// Largest petals (the other choice) still takes the fewest pieces, and fixed counts are left alone.
assert.deepEqual(plan({ ...defaults, segmentGoal: 0 }), { n: 6, rows: 1 });
assert.deepEqual(plan({ ...defaults, sectors: 12, rows: 1 }), { n: 12, rows: 1 });
assert.equal(plan({ ...defaults, sectors: 6 }).n, 6);
assert.equal(plan({ ...defaults, diameter: 700, rows: 2 }).rows, 2);
assert.equal(estimatePlates(defaults, 8, []), 1, 'the hub alone takes one plate');
const refused = (c) => {
  try {
    plan({ ...defaults, ...c });
  } catch (e) {
    assert(e instanceof SettingError, `${JSON.stringify(c)}: ${e.stack}`);
    return e;
  }
  assert.fail(JSON.stringify(c) + ' builds');
};
for (const [c, field, text] of [
  // too many rings: no print volume helps, so the message must not ask for one
  [{ diameter: 500, rows: 8 }, 'rows', /^8 rings are too many for a 500 mm dish: each would be 26 mm deep.*66 mm/],
  [{ diameter: 420, rows: 2, sectors: 16 }, 'rows', /seam between two rings is 25 mm wide.*36 mm/],
  [{ diameter: 600, rows: 1 }, 'rows', /petal is \d+ mm long, \d+ mm deep and \d+ mm high.*204 × 204 × 248 mm/],
  [{ diameter: 1200, rows: 1, sectors: 8 }, 'rows', /a seam is 555 mm long.*288 mm/],
  [{ diameter: 500, sectors: 6, bedZ: 200 }, 'sectors', /217 mm high/],
  // no room between a petal's two flanges to put in a printed screw; then none between two screws
  [{ diameter: 260, sectors: 16 }, 'sectors', /printed screw can only be put in from 138 mm off the middle/],
  [{ diameter: 340, sectors: 16 }, 'sectors', /printed screw can only be put in from 137 mm off the middle/],
  // nor beside the socket of a rod
  [{ diameter: 300, sectors: 12, feedMode: 1 }, 'sectors', /petals they stand on must be wide enough/],
  [{ diameter: 800, bedX: 150, bedY: 150, bedZ: 150 }, 'diameter', /Use a larger print volume, or a \d+ mm dish\./],
  // 16 low petals carry four rods; beside printed screws they are too narrow for any
  [{ feedMode: 1, feedLegs: 3, bedZ: 100, seamJoint: 0 }, 'feedLegs', /3 rods.*Set the rod count to Automatic/],
]) {
  const e = refused(c);
  assert.equal(e.field, field, e.message);
  assert.match(e.message, text);
  if (field === 'rows' && c.rows > 1) assert(!/print volume/.test(e.message), e.message);
  // the suggested change leads to a layout
  assert(plan({ ...defaults, ...c, ...e.suggestion }).n, JSON.stringify(e.suggestion));
  console.log('PASS refused', JSON.stringify(c), JSON.stringify(e.suggestion), e.message);
}
{
  const e = refused({ feedMode: 1, feedLegs: 3, bedZ: 100 });
  assert.deepEqual([e.field, e.suggestion], ['feedMode', null], e.message);
  assert.match(e.message, /wide enough\. Use a larger print volume or a smaller dish\.$/);
}
// bolts need no such room
assert.equal(plan({ ...defaults, diameter: 260, sectors: 16, seamJoint: 0 }).n, 16);
assert.equal(plan({ ...defaults, diameter: 300, sectors: 12, seamJoint: 0, feedMode: 1 }).n, 12);
// Warnings
const warned = (c) => build({ ...defaults, packPlates: 0, ...c }).warnings;
assert.deepEqual(warned({}), []);
assert.deepEqual(warned({ sectors: 6 }), []);
for (const sectors of [8, 10, 12, 16])
  for (const seamJoint of [0, 5]) assert.deepEqual(warned({ sectors, seamJoint }), [], `${sectors} petals`);
assert.deepEqual(warned({ sectors: 8, rimSupport: 0 }), []);
assert.match(warned({ sectors: 6, rimSupport: 0 }).join(), /^Without the rim support, petal 1 can tip over/);
assert.match(warned({ sectors: 8, rows: 2, diameter: 600, rimSupport: 0 }).join(), /petal 2 can tip over/);
console.log('PASS warnings for petals that do not stand by themselves');
