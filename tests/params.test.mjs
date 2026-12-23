// The settings table (PARAMS): every entry is complete, what is derived from it agrees with it, and validate() names the
// setting, says the range in plain words and suggests a value that works.
import assert from 'node:assert/strict';
import {
  PARAMS,
  defaults,
  limits,
  isAllowed,
  allowedText,
  applies,
  reaches,
  settled,
  validate,
} from '../src/core/params.js';
import { BASE, AIM } from '../src/core/config.js';
import { memoKey, DISH_IGNORES, FEED_IGNORES, MOUNT_MESH_IGNORES } from '../src/core/memo-keys.js';
import { SettingError, errorToData, errorFromData } from '../src/core/setting-error.js';

const TARGETS = ['dish', 'feed', 'mount', 'seams', 'pose', 'plates', 'text'],
  TABS = ['dish', 'joints', 'feed', 'mount', 'printing'],
  UNITS = [undefined, 'mm', '%', '°', 'g', 'GHz', 'wavelengths', 'M'];
const refusal = (p) => {
  try {
    validate(p);
  } catch (e) {
    return e;
  }
  return null;
};

assert.deepEqual(Object.keys(defaults), Object.keys(PARAMS));
assert.deepEqual(Object.keys(limits), Object.keys(PARAMS));
validate(defaults);
for (const [k, s] of Object.entries(PARAMS)) {
  assert(isAllowed(k, s.def), `${k}: the default is allowed`);
  assert.equal(defaults[k], s.def);
  assert(s.values ? s.min === undefined && s.max === undefined : s.min < s.max, `${k}: a range or a list`);
  assert(s.label && !/[·→!]/.test(s.label), `${k}: label`);
  assert(TABS.includes(s.tab), `${k}: tab ${s.tab}`);
  assert(UNITS.includes(s.unit), `${k}: unit ${s.unit}`);
  assert(s.affects.length && s.affects.every((t) => TARGETS.includes(t)), `${k}: affects`);
  for (const mesh of Object.keys(s.only ?? {})) assert(s.affects.includes(mesh), `${k}: only.${mesh} is in affects`);
  assert.equal(typeof applies(k, defaults), 'boolean', `${k}: when gives true or false`);
  // both ends are allowed, the first value past them is not, and the refusal says so
  const [low, high] = limits[k];
  assert(isAllowed(k, low) && isAllowed(k, high), `${k}: ends`);
  for (const v of [low - 0.01, high + 0.01, NaN, Infinity, undefined, null, String(s.def)]) {
    assert(!isAllowed(k, v), `${k}: ${v} is refused`);
    const e = refusal({ ...defaults, [k]: v });
    assert(e instanceof SettingError, `${k} ${v}`);
    assert.equal(e.field, k);
    assert.equal(e.message, allowedText(k));
    assert(isAllowed(k, e.suggestion[k]), `${k}: the suggestion is allowed`);
  }
  // options and counts take whole numbers only
  if (s.whole || s.values) assert(!isAllowed(k, (s.values?.[0] ?? s.min) + 0.5), `${k}: whole numbers`);
}
// The sentences.
for (const [k, text] of [
  ['diameter', 'Dish diameter must be 260 to 1200 mm.'],
  ['elevation', 'Elevation must be -10 to 100°.'],
  ['seamBolt', 'Seam bolt size must be M3 or M4.'],
  ['feedLegs', 'Number of legs must be 3 or 4, or 0 for automatic.'],
  ['rows', 'Rings must be a whole number from 1 to 8, or 0 for automatic.'],
])
  assert.equal(allowedText(k), text);
// 0 means automatic, and nothing between 0 and the range is accepted.
assert(isAllowed('feedLegs', 0) && !isAllowed('feedLegs', 2) && isAllowed('feedLegs', 3));
assert(isAllowed('sectors', 0) && !isAllowed('sectors', 4) && !isAllowed('sectors', 7) && isAllowed('sectors', 6));
assert(isAllowed('legBolt', 0) && !isAllowed('legBolt', 2));
// The nearest accepted value is suggested; the default when what was given is not a number.
assert.deepEqual(refusal({ ...defaults, diameter: 5000 }).suggestion, { diameter: 1200 });
assert.deepEqual(refusal({ ...defaults, sectors: 15 }).suggestion, { sectors: 14 });
assert.deepEqual(refusal({ ...defaults, diameter: NaN }).suggestion, { diameter: defaults.diameter });

// Rules between settings name one setting and suggest a change that is accepted.
for (const [change, field] of [
  [{ feedMode: 1, sectors: 10 }, 'sectors'],
  [{ feedMode: 1, sectors: 8, feedLegs: 3 }, 'feedLegs'],
  [{ mountMode: 1, mountDrive: 1, elevation: 95 }, 'elevation'],
  [{ mountMode: 1, mountDrive: 1, elevation: -5 }, 'elevation'],
  [{ mountMode: 1, mountDrive: 0, elevation: -12 }, 'elevation'],
  [{ seamJoint: 3 }, 'seamJoint'],
]) {
  const p = { ...defaults, ...change },
    e = refusal(p);
  assert.equal(e?.field, field, JSON.stringify(change));
  validate({ ...p, ...e.suggestion });
}
// So does an aim that is out of the table's range as well: the mount's own stop, not the end of the table that the mount
// would refuse next.
for (const [mount, elevation, stop] of [
  [{ mountDrive: 1 }, 200, 90],
  [{ mountDrive: 1 }, 95, 90],
  [{ mountDrive: 1 }, -50, 0],
  [{ mountDrive: 0 }, -50, -10],
  [{ mountDrive: 0 }, 200, 100],
]) {
  const p = { ...defaults, mountMode: 1, ...mount, elevation },
    e = refusal(p);
  assert.deepEqual(e.suggestion, { elevation: stop }, `${JSON.stringify(mount)} at ${elevation}`);
  validate({ ...p, ...e.suggestion });
}

// Errors cross from the engine to the page as data.
{
  const e = errorFromData(errorToData(new SettingError('Too wide.', 'diameter', { diameter: 400 })));
  assert(e instanceof SettingError);
  assert.deepEqual([e.message, e.field, e.suggestion], ['Too wide.', 'diameter', { diameter: 400 }]);
  assert(!(errorFromData(errorToData(Error('Other'))) instanceof SettingError));
}

// BASE has every setting at a value that is still accepted (old codes load through it).
assert.deepEqual(
  Object.keys(PARAMS).filter((k) => !(k in BASE)),
  [],
  'settings missing from BASE',
);
for (const k in PARAMS) assert(isAllowed(k, BASE[k]), `BASE.${k} is allowed`);
// The aim is what changes only where things point: it is not part of a design's ID.
assert.deepEqual(
  [...AIM].sort(),
  Object.keys(PARAMS)
    .filter((k) => PARAMS[k].affects.join() === 'pose')
    .sort(),
);

// Memo keys follow the table: a setting is in a key exactly when it can reach that mesh in this design.
const FEED = { ...defaults, feedMode: 1, mountMode: 1 };
for (const [ignored, mesh] of [
  [DISH_IGNORES, 'dish'],
  [FEED_IGNORES, 'feed'],
  [MOUNT_MESH_IGNORES, 'mount'],
])
  for (const p of [defaults, FEED])
    for (const k in PARAMS)
      assert.equal(
        memoKey({ ...p, [k]: 'changed' }, ignored) !== memoKey({ ...p, [k]: 'other' }, ignored),
        reaches(k, mesh, { ...p, [k]: 'changed' }),
        `${mesh} key and ${k}`,
      );
const same = (ignored, p, change) => memoKey(p, ignored) === memoKey({ ...p, ...change }, ignored);
// what must not cost a rebuild
assert(same(DISH_IGNORES, defaults, { frequencyGHz: 10, ribHeight: 4, screwPlay: 0.5 }));
assert(same(DISH_IGNORES, FEED, { frequencyGHz: 10, feedPayload: 300, mountSides: 1, elevation: 60 }));
// of the feed only its presence and its number of legs reach the dish, and only which petal counts are possible
assert(same(DISH_IGNORES, FEED, { phaseOffset: -80, feedOuter: 30, feedCollar: 0, polarizer: 1 }));
assert(!same(DISH_IGNORES, defaults, { feedMode: 1 }) && !same(DISH_IGNORES, FEED, { feedLegs: 3 }));
assert(same(FEED_IGNORES, FEED, { feedPayload: 300 }), 'the weight only enters the figures');
assert(same(DISH_IGNORES, { ...defaults, segmentGoal: 0 }, { plateGap: 12 }));
assert(same(FEED_IGNORES, FEED, { ribs: 3, plateGap: 12, rimLip: 2 }));
assert(!same(FEED_IGNORES, FEED, { bedX: 300 }), 'the printer decides whether a leg is cut');
assert(same(MOUNT_MESH_IGNORES, FEED, { feedMode: 0, sectors: 8, elevation: 60, legDiameter: 12 }));
// and what must
assert(!same(DISH_IGNORES, { ...defaults, segmentGoal: 1 }, { plateGap: 12 }), 'the packer picks the segmentation');
assert(!same(DISH_IGNORES, { ...defaults, ribs: 1 }, { ribHeight: 4 }));
assert(!same(DISH_IGNORES, defaults, { connections: { families: { ring: { seamJoint: 0 } } } }));
assert(!same(DISH_IGNORES, defaults, { aSettingNobodyListed: 1 }), 'unknown settings count');
// A clamped hub leaves its screws' settings out of the keys; with a screwed one they are in.
const screwed = { ...defaults, hubClamp: 0 };
for (const change of [{ hubFloat: 0.3 }, { rootThrough: 1 }, { mountThrough: 0 }, { hubFlat: 0 }])
  assert(
    same(DISH_IGNORES, defaults, change) && !same(DISH_IGNORES, screwed, change),
    `${Object.keys(change)} belongs to the screwed hub`,
  );
assert(!same(DISH_IGNORES, defaults, { hubClamp: 0 }) && !same(FEED_IGNORES, FEED, { hubClamp: 0 }));
assert(same(DISH_IGNORES, defaults, { printSelection: { feed: false } }));
// A clamped hub decides these for itself, whatever a design says about them; a screwed one leaves them alone.
{
  const own = { rootThrough: 1, mountThrough: 0, hubFlat: 0, hubFloat: 0.2, rootSeat: 1 },
    connections = { families: { ring: { seamJoint: 0 } }, roots: { 0: 0 }, mounts: { 1: 1 } },
    p = { ...defaults, ...own, connections };
  assert.equal(settled({ ...p, hubClamp: 0 }).connections, connections);
  const q = settled(p);
  assert.deepEqual(
    Object.keys(own).map((k) => q[k]),
    [0, 1, 1, 0, 0],
  );
  assert.deepEqual(q.connections, { families: connections.families }, 'the choices for single seams stay');
  assert(!('connections' in settled({ ...p, connections: { roots: { 0: 1 } } })), 'nothing is left of the hub');
  assert.deepEqual(connections.roots, { 0: 0 }, 'what was given is not changed');
  // a choice for single joints that repeats the general one is none
  const repeated = { families: { ring: { seamJoint: p.seamJoint } }, roots: { 0: 1 }, mounts: { 1: 1 } };
  assert.deepEqual(settled({ ...p, hubClamp: 0, connections: repeated }).connections, { mounts: { 1: 1 } });
}
// Behind the hub nothing printed holds the feed: its length and its turn do nothing there, so they are not offered.
for (const k of ['phaseOffset', 'phaseUnits', 'feedSkew', 'feedCollar'])
  assert.deepEqual(
    [0, 1, 2, 3, 4].filter((feedMode) => applies(k, { ...defaults, feedMode })),
    [1, 3, 4],
    k,
  );
// Joints that are gone cannot be set: their numbers are refused, one by one too.
for (const seamJoint of [1, 2, 3, 4]) {
  assert.equal(refusal({ ...defaults, seamJoint })?.field, 'seamJoint');
  assert(refusal({ ...defaults, connections: { families: { ring: { seamJoint } } } }));
}
console.log(`PASS ${Object.keys(PARAMS).length} settings`);
