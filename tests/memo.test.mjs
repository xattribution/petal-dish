// A warm build equals a cold build. Between two builds the dish, feed and mount keep the meshes whose memo key did not
// change (core/memo-keys.js); this test changes settings that the settings table says cannot reach a mesh, and compares
// what the memo served with a build that had no memo. Every setting is changed at least once.
// Settings with the same reach are changed together, because a build takes seconds; when a group fails, its settings
// are tried one by one to name the culprit. MEMO_EACH=1 tries every setting on its own from the start (minutes).
// Settings that switch others on or off come after the rest, or they would hide them.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { build, defaults } from '../src/dish/geometry.js';
import { PARAMS, applies, reaches, validate } from '../src/core/params.js';

const EACH = Boolean(process.env.MEMO_EACH),
  MESHES = ['dish', 'feed', 'mount'];
// Walks: a design, and the settings to try on it (all when left out). memo-2 and memo-3 run the other shards, so that
// each file stays under a minute.
const tabs = (...names) => Object.keys(PARAMS).filter((k) => names.includes(PARAMS[k].tab));
const WALKS = {
  full: {
    p: {
      ...{ feedMode: 1, frequencyGHz: 10, mountMode: 1, ribs: 3, packPlates: 1 },
      ...{ seamJoint: 5, connections: { families: { ring: { seamJoint: 0 } } }, hubClamp: 0, rootThrough: 1 },
    },
  },
  // the same without what the walk above ends with switched on: everything inert must stay inert
  bare: {
    p: { rimBand: 0, rimSupport: 0, packPlates: 0, hubClamp: 0, mountThrough: 0, seamJoint: 0 },
  },
  tripod: {
    p: {
      feedMode: 2,
      frequencyGHz: 24,
      mountMode: 1,
      mountBase: 2,
      mountDrive: 0,
      rearStyle: 1,
      packPlates: 0,
      rimSupport: 0,
      seamJoint: 5,
    },
    only: tabs('feed', 'mount'),
  },
  // what the walks above can only try together with a setting that makes it reach the petals
  prime: {
    p: { feedMode: 1, frequencyGHz: 10, segmentGoal: 0, packPlates: 1, rimSupport: 0, hubClamp: 0, rootThrough: 1 },
    only: ['frequencyGHz', 'feedPayload', 'plateGap', 'phaseUnits', 'insertDiameter'],
  },
  stand: {
    p: { mountMode: 1, mountBase: 0, packPlates: 0, rimSupport: 0 },
    only: tabs('mount'),
  },
  collector: {
    p: { feedMode: 3, frequencyGHz: 10, autoSecondary: 0, bowlDiameter: 76, packPlates: 0, rimSupport: 0 },
    only: tabs('feed'),
  },
};
const SHARDS = [['full'], ['bare', 'tripod', 'stand'], ['prime', 'collector']];
const SMALL = { diameter: 260, resolution: 10 };

// Everything a build returns, except its settings: one hash per part and per other entry of the model.
const hash = (x) => {
  const h = createHash('sha1'),
    walk = (v) => {
      if (ArrayBuffer.isView(v))
        h.update(v.constructor.name).update(new Uint8Array(v.buffer, v.byteOffset, v.byteLength));
      else if (v && typeof v === 'object') {
        h.update(Array.isArray(v) ? '[' : '{');
        for (const k of Object.keys(v).sort()) {
          if (typeof v[k] === 'function' || v[k] === undefined) continue;
          h.update(k + ':');
          walk(v[k]);
        }
        h.update('}');
      } else h.update(typeof v + String(v) + ';');
    };
  walk(x);
  return h.digest('hex').slice(0, 12);
};
const digest = (m) => ({
  ...Object.fromEntries(m.parts.map((part) => ['part ' + part.id, hash({ ...part, p: null })])),
  ...Object.fromEntries(
    Object.keys(m)
      .filter((k) => !['p', 'parts', 'plates'].includes(k) && typeof m[k] !== 'function')
      .map((k) => [k, hash(m[k])]),
  ),
  plates: hash(
    m.plates.map((plate) => plate.placements.map(({ part, copy, x, y, yaw }) => [part.id, copy, x, y, yaw])),
  ),
});
let tag = 0;
// An entry of p that is not in the table is part of every memo key, so a new tag makes every memo miss.
const cold = () => ({ coldTag: ++tag });

// Another value of setting k for design p, near the present one so that the build stays possible.
const NEAR = {
  diameter: 4,
  fd: 0.02,
  resolution: -1,
  thickness: 0.2,
  bedX: 20,
  bedY: 20,
  bedZ: 20,
  margin: 1,
  frequencyGHz: 0.5,
  phaseOffset: 0.3,
  collectorDiameter: 1,
  collectorAngle: 1,
  bowlDiameter: 1,
};
function others(k, p) {
  const s = PARAMS[k];
  if (s.values) return [...s.values, ...(s.zero ? [0] : [])].filter((v) => v !== p[k]);
  const near = (d) => {
    const v = p[k] + d;
    return s.whole ? Math.round(v) : Number(v.toFixed(6));
  };
  const step = NEAR[k] ?? (s.whole ? 1 : (s.max - s.min) / 12);
  return [near(step), near(-step)].filter((v) => v >= s.min && v <= s.max);
}
const valid = (p) => {
  try {
    validate(p);
    return true;
  } catch {
    return false;
  }
};
const ungated = (k, p, v) =>
  !['feedMode', 'polarizer'].includes(k) &&
  Object.keys(PARAMS).every((j) => j === k || applies(j, p) === applies(j, { ...p, [k]: v }));

const tried = new Set();
let builds = 0;
const make = (p) => {
  builds++;
  return build(p);
};
function walk(name, { p: start, only }) {
  let p = { ...defaults, ...SMALL, ...start, ...cold() };
  make(p);
  const left = new Set(only ?? Object.keys(PARAMS));
  // Builds p with the changes: first from the memos of p, then from nothing. The second build is the next start.
  const step = (changes) => {
    const q = { ...p, ...changes };
    let warm;
    try {
      warm = make(q);
    } catch (error) {
      return { error };
    }
    const a = digest(warm),
      next = { ...q, ...cold() },
      b = digest(make(next)),
      wrong = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => a[k] !== b[k]);
    p = next;
    return { wrong };
  };
  const names = (changes) =>
    Object.entries(changes)
      .map(([k, v]) => `${k} ${v}`)
      .join(', ');
  const attempt = (changes) => {
    const keys = Object.keys(changes),
      from = p,
      { error, wrong } = step(changes);
    if (!error && !wrong.length) {
      for (const k of keys) {
        tried.add(k);
        left.delete(k);
      }
      return;
    }
    if (keys.length === 1) {
      assert(!wrong, `${name}: changing ${names(changes)} left a stale result in ${wrong?.join(', ')}`);
      // this value does not build here: another one, or another walk
      const more = others(keys[0], p).filter((v) => v !== changes[keys[0]] && valid({ ...p, [keys[0]]: v }));
      for (const v of more) {
        const again = step({ [keys[0]]: v });
        if (again.error) continue;
        assert(
          !again.wrong.length,
          `${name}: changing ${keys[0]} to ${v} left a stale result in ${again.wrong.join(', ')}`,
        );
        tried.add(keys[0]);
        break;
      }
      left.delete(keys[0]);
      make(p);
      return;
    }
    // back to where this group began, then each half
    p = { ...from, ...cold() };
    make(p);
    const half = Math.ceil(keys.length / 2);
    for (const part of [keys.slice(0, half), keys.slice(half)])
      attempt(Object.fromEntries(part.map((k) => [k, changes[k]])));
    assert(!wrong, `${name}: changing ${names(changes)} together left a stale result in ${wrong?.join(', ')}`);
  };
  for (const gates of [false, true])
    for (;;) {
      // The next group: settings that reach the same meshes here, and the largest such group first.
      const groups = {};
      for (const k of left) {
        const v = others(k, p).find((x) => valid({ ...p, [k]: x }) && (gates || ungated(k, p, x)));
        if (v === undefined) continue;
        const reach = MESHES.filter((mesh) => reaches(k, mesh, p) || reaches(k, mesh, { ...p, [k]: v })).join('+');
        (groups[reach] ??= {})[k] = v;
      }
      // What reaches all three is built anew by both, so there is nothing to compare; one step covers those as a group.
      const next = Object.values(groups).sort((a, b) => Object.keys(b).length - Object.keys(a).length)[0];
      if (!next) break;
      const picked = {};
      for (const [k, v] of Object.entries(next)) {
        if (valid({ ...p, ...picked, [k]: v })) picked[k] = v;
        if (EACH) break;
      }
      attempt(picked);
    }
}

const shard = Number(process.env.MEMO_SHARD || 1);
for (const name of SHARDS[shard - 1]) {
  const t = Date.now(),
    had = tried.size,
    n = builds;
  walk(name, WALKS[name]);
  console.log(
    `PASS ${name}: ${tried.size - had} more settings, ${builds - n} builds, ${((Date.now() - t) / 1000).toFixed(1)} s`,
  );
}
// The first walk alone must have changed every setting in the table; the others change most of them again elsewhere.
if (shard === 1)
  assert.deepEqual(
    Object.keys(PARAMS).filter((k) => !tried.has(k)),
    [],
    'settings no walk could change',
  );
