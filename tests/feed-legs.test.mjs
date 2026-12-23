// The printed legs that carry a feed or a second reflector: every petal of a ring stays the same part, the parts fit on
// the dish and on each other, each is one body that prints without support, the hook goes on, and nothing meets the mount.
import assert from 'node:assert/strict';
import { build } from '../src/build.js';
import { defaults, validate, FASTENER } from '../src/core/params.js';
import { bounds, volume, zAt } from '../src/core/mesh.js';
import { SettingError } from '../src/core/setting-error.js';
import { solid, solidScope, box, cylinder } from '../src/core/solid.js';
import { localPoint, scenePoint, aimMotion } from '../src/core/scene.js';
import { rimSection } from '../src/dish/stiffeners.js';
import { feedGeometry } from '../src/feed/feed.js';
import { legProfile, legPieces, sleeveBody, sleevePlace, standing, JOINT } from '../src/feed/rim-leg.js';
import { mastBodies, keyTurn, MAST } from '../src/feed/mast.js';
import { guide } from '../src/export/guide.js';
import { FOOT, legSize, legCount, LEG_RIM } from '../src/feed/leg-size.js';
import { PRESETS } from '../src/app/presets.js';
import { BASE, configOf, resolveConfig, RETIRED, OLD_RIM } from '../src/core/config.js';
import { closed, printability } from './solids.mjs';

const quick = { ...defaults, packPlates: 0, rimSupport: 0 };
const bed = (s, z = s) => ({ bedX: s, bedY: s, bedZ: z });
const panels = (m) => m.parts.filter((q) => q.kind === 'panel');
const same = (a, b) =>
  a.f.length === b.f.length && a.v.length === b.v.length && a.v.every((q, i) => q.every((x, k) => x === b.v[i][k]));

// 1. One kind of petal per ring, the same with and without a feed, and no hole in the reflecting face.
for (const settings of [
  { diameter: 500, sectors: 8, rows: 1, ...bed(325), ribs: 3 },
  { diameter: 700, sectors: 12, rows: 2, ...bed(300) },
]) {
  const bare = build({ ...quick, ...settings });
  build({ ...quick, diameter: 400 }); // take the memo's place, so that the next petals are made anew
  for (const feedMode of [1, 4]) {
    const m = build({ ...quick, ...settings, feedMode, frequencyGHz: 12.2 });
    assert.equal(panels(m).length, m.layout.rows, 'one part per ring');
    panels(m).forEach((q, i) => {
      assert.equal(q.qty, m.layout.n);
      assert(same(q.mesh, panels(bare)[i].mesh), `${q.id} is the same part with feed ${feedMode}`);
    });
  }
  // rays along the axis onto every petal: the highest surface is the paraboloid, everywhere inside the front lip
  const p = bare.p,
    R = p.diameter / 2;
  for (const { mesh, id, row } of panels(bare)) {
    const outer = row === bare.layout.rows - 1,
      tris = mesh.f.map((t) => t.map((i) => mesh.v[i])),
      h = Math.PI / bare.layout.n,
      { a, b } = bare.parts.find((q) => q.id === id).spec,
      from = Math.max(66, a / Math.cos(h) + 2),
      to = outer ? R - 3.4 : b - 2;
    let rays = 0;
    for (let r = from; r < to; r += 2.7)
      for (const k of [-0.8, -0.5, -0.2, 0, 0.03, 0.2, 0.5, 0.8]) {
        const x = r * Math.cos(k * h),
          y = r * Math.sin(k * h);
        let top = -Infinity;
        for (const [A, B, C] of tris) {
          const d = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]);
          if (Math.abs(d) < 1e-9) continue;
          const u = ((x - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (y - A[1])) / d,
            v = ((B[0] - A[0]) * (y - A[1]) - (x - A[0]) * (B[1] - A[1])) / d;
          if (u < -1e-9 || v < -1e-9 || u + v > 1 + 1e-9) continue;
          top = Math.max(top, A[2] + u * (B[2] - A[2]) + v * (C[2] - A[2]));
        }
        assert(Math.abs(top - zAt(r, p)) < 0.06, `${id}: the face at r ${r.toFixed(1)} is ${top}, not ${zAt(r, p)}`);
        rays++;
      }
    assert(rays > 100, id);
    if (!outer) continue;
    // the gap: the lip stands on both sides of the middle of the rim and is gone in it, down to the reflecting face
    solidScope(() => {
      const s = solid(mesh),
        lip = (y) => {
          const z = zAt(R - 1.5, p);
          return s.intersect(box([R - 1.5, y, z + 0.5], [0.2, 0.2, 0.3])).raw.volume();
        },
        half = legSize(p.diameter).thick / 2;
      assert(lip(0) < 1e-9 && lip(half) < 1e-9 && lip(-half) < 1e-9, `${id}: gap`);
      assert(lip(half + 3) > 0.05 && lip(-half - 3) > 0.05, `${id}: lip beside the gap`);
    });
  }
}
console.log('PASS one petal per ring, the same with and without a feed, and a whole reflecting face');

// 2. The parts on the dish and on each other, and each part by itself.
const FITS = [
  { diameter: 500, sectors: 8, rows: 1, feedMode: 1, phaseOffset: -60, ...bed(325) },
  { diameter: 500, sectors: 8, rows: 1, feedMode: 4, ...bed(325) },
  { diameter: 500, sectors: 6, rows: 1, fd: 0.3, feedMode: 3, ...bed(325) },
  { diameter: 500, sectors: 12, rows: 1, fd: 0.6, feedMode: 2, ...bed(325) },
  { diameter: 500, sectors: 8, rows: 1, fd: 0.6, collectorAngle: 20, feedMode: 3, ...bed(256) },
  { diameter: 260, sectors: 16, rows: 1, seamJoint: 0, feedMode: 1, phaseOffset: -50, ...bed(220, 250) },
  { diameter: 300, sectors: 6, rows: 1, fd: 0.6, feedMode: 1, feedOuter: 60, phaseOffset: -90, ...bed(220, 250) },
  { diameter: 700, sectors: 8, rows: 2, feedMode: 4, ...bed(220, 250) },
  { diameter: 800, sectors: 16, rows: 2, fd: 0.3, feedMode: 1, feedCollar: 0, ...bed(300) },
  { diameter: 800, sectors: 12, rows: 2, staggerRings: 0, feedMode: 3, collectorDiameter: 57, ...bed(256) },
  { diameter: 1200, sectors: 16, rows: 3, feedMode: 4, ...bed(325) },
  { diameter: 1200, sectors: 12, rows: 2, fd: 0.6, collectorAngle: 20, feedMode: 3, ...bed(325) },
];
for (const settings of FITS) {
  const m = build({ ...quick, frequencyGHz: 12.2, ...settings }),
    { p, layout, feed: g } = m,
    name = JSON.stringify(settings),
    feed = m.parts.filter((q) => q.kind === 'feed'),
    count = legCount(p, layout.n);
  assert.equal(g.legs.length, count, name);
  for (const q of feed) {
    closed(q.mesh, `${name} ${q.id}`);
    closed(q.output, `${name} ${q.id} output`);
    assert(Math.abs(bounds(q.output).min[2]) < 1e-6, `${q.id} on the bed`);
    const { bodies, bed: foot, unsupported } = printability(q.output);
    assert.equal(bodies, 1, `${name}: ${q.id} is one body`);
    assert.equal(printability(q.mesh).bodies, 1, `${name}: ${q.id} is one body on the dish`);
    assert(foot > 80, `${name}: ${q.id} stands on ${foot.toFixed(0)} mm2`);
    assert.equal(unsupported.length, 0, `${name}: ${q.id} needs support at ${JSON.stringify(unsupported[0])}`);
    assert(q.dim[0] <= p.bedX - 2 * p.margin + 1e-6 && q.dim[1] <= p.bedY - 2 * p.margin + 1e-6, `${q.id} on the bed`);
  }
  const legs = feed.filter((q) => /^feed-leg/.test(q.id));
  assert.equal(
    legs.reduce((s, q) => s + q.qty, 0),
    count * (g.leg.pieces === 1 ? 1 : 2 * g.leg.pieces - 1),
  );
  // straightened out, the free leg is the same leg: pressing its tip down takes no plastic away
  for (const q of legs) {
    const a = volume(q.mesh),
      b = volume(q.output);
    assert(Math.abs(a / b - 1) < 0.02, `${name}: ${q.id} ${a.toFixed(0)} mm3 seated, ${b.toFixed(0)} free`);
  }
  let worst = [0, ''];
  solidScope(() => {
    const all = m.instances.map((i) => {
      const s = solid(i.part.mesh).transform((q) => localPoint(i, q)),
        { min, max } = s.raw.boundingBox(),
        [o, x, y, z] = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]].map((q) => localPoint(i, q)), // prettier-ignore
        [u, v, w] = [x, y, z].map((q) => q.map((c, k) => c - o[k]));
      assert(
        u[0] * (v[1] * w[2] - v[2] * w[1]) - u[1] * (v[0] * w[2] - v[2] * w[0]) + u[2] * (v[0] * w[1] - v[1] * w[0]) >
          0.99,
        `${name}: ${i.part.id} is turned into place, not mirrored`,
      );
      return { id: i.part.id, kind: i.part.kind, s, min, max };
    });
    all.forEach((a, i) => {
      if (a.kind !== 'feed') return;
      all.forEach((b, j) => {
        if (b.kind === 'feed' && j <= i) return;
        if (a.min.some((x, k) => x > b.max[k]) || a.max.some((x, k) => x < b.min[k])) return;
        const v = a.s.intersect(b.s).raw.volume();
        if (v > worst[0]) worst = [v, `${a.id} and ${b.id}`];
        assert(v < 0.3, `${name}: ${a.id} and ${b.id} share ${v.toFixed(2)} mm3`);
      });
    });
  });
  // the blade stays out of the wave's way: above the ray from the rim to the focus
  const seated = legProfile(p, g.crownFace, g.crownRadius),
    F = p.diameter * p.fd,
    R = p.diameter / 2;
  if (g.crownFace >= F)
    for (let r = g.crownRadius + 6; r < R - FOOT.jaw; r += 5) {
      const ray = F - ((F - zAt(R, p)) * r) / R;
      assert(seated.lowerEdge(r) > ray + FOOT.ray - 0.01, `${name}: the blade at ${r} mm meets the ray to the focus`);
    }
  console.log(
    'PASS',
    name,
    `${layout.n} x ${layout.rows}, ${g.leg.pieces} pieces, crown ${g.crownRadius}, worst overlap ${worst[0].toFixed(2)} mm3 (${worst[1]})`,
  );
}

// 3. The way in: from its seat, a free leg can tilt outward by at most `most` degrees and come away without cutting into
// the rim. A search over tilt and position in the leg's plane; either outline may give way by GIVE, less than the play a print has anyway.
const GIVE = 0.15;
function inside(poly, [x, y]) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[i],
      [bx, by] = poly[j];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) c = !c;
  }
  return c;
}
const depth = (poly, q) => {
  let d = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i],
      b = poly[(i + 1) % poly.length],
      u = [b[0] - a[0], b[1] - a[1]],
      t = Math.max(0, Math.min(1, ((q[0] - a[0]) * u[0] + (q[1] - a[1]) * u[1]) / (u[0] ** 2 + u[1] ** 2)));
    d = Math.min(d, Math.hypot(q[0] - a[0] - t * u[0], q[1] - a[1] - t * u[1]));
  }
  return d;
};
const dense = (poly, step) =>
  poly.flatMap((a, i) => {
    const b = poly[(i + 1) % poly.length],
      n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    return Array.from({ length: n }, (_, k) => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  });
function wayOut(p, most) {
  const m = rimSection(p),
    { R, front } = m,
    drop = (r) => front(r) - p.thickness * Math.hypot(1, r / (2 * p.diameter * p.fd)),
    arc = (radius) =>
      [0, 11.25, 22.5, 33.75, 45].map((d) => {
        const a = (d * Math.PI) / 180;
        return [m.bend[0] + radius * Math.cos(a), m.bend[1] - radius * Math.sin(a)];
      }),
    shell = Array.from({ length: 13 }, (_, i) => R - 60 + 5 * i),
    rim = [
      ...shell.map((r) => [r, front(r)]),
      ...arc(m.bendRadius),
      m.outer,
      m.inner,
      ...arc(m.bendRadius - 3).reverse(),
      [R - 3, drop(R - 3) - 4],
      ...shell
        .filter((r) => r < R - 7)
        .reverse()
        .map((r) => [r, drop(r)]),
    ],
    leg = legProfile(p, p.diameter * p.fd, 28, true).points,
    near = (list, r) => list.filter((q) => q[0] > r),
    legDots = near(dense(leg, 0.8), R - 45),
    rimDots = near(dense(rim, 0.8), R - 40),
    pivot = [R, front(R)],
    TILT = 0.5,
    STEP = 0.2;
  const hits = ([a, i, j]) => {
    const t = (-a * TILT * Math.PI) / 180,
      c = Math.cos(t),
      s = Math.sin(t),
      dx = i * STEP,
      dy = j * STEP,
      go = ([x, y]) => [
        pivot[0] + c * (x - pivot[0]) - s * (y - pivot[1]) + dx,
        pivot[1] + s * (x - pivot[0]) + c * (y - pivot[1]) + dy,
      ],
      back = ([x, y]) => {
        const u = x - dx - pivot[0],
          v = y - dy - pivot[1];
        return [pivot[0] + c * u + s * v, pivot[1] - s * u + c * v];
      };
    for (const q of legDots) {
      const w = go(q);
      if (inside(rim, w) && depth(rim, w) > GIVE) return true;
    }
    for (const q of rimDots) {
      const w = back(q);
      if (inside(leg, w) && depth(leg, w) > GIVE) return true;
    }
    return false;
  };
  // Always on from the place that has come furthest out, or tilted furthest until then; every place is tried in the end.
  const seen = new Set(['0,0,0']),
    open = [];
  const push = (at) => {
    const rank = Math.max(0, Math.round(3 * at[1] + at[0]) + 200);
    (open[rank] ??= []).push(at);
  };
  assert(!hits([0, 0, 0]), 'the seat itself');
  push([0, 0, 0]);
  for (;;) {
    while (open.length && !open.at(-1)?.length) open.pop();
    if (!open.length) return false;
    const at = open.at(-1).pop();
    if (at[1] * STEP > 14) return true;
    for (const [d, s] of [
      [2, 1],
      [2, -1],
      [0, -1],
      [1, -1],
      [0, 1],
      [1, 1],
    ]) {
      const next = [...at];
      next[d] += s;
      const key = next.join();
      if (seen.has(key) || next[0] < -2 || next[0] * TILT > most || Math.abs(next[1]) > 75 || Math.abs(next[2]) > 60)
        continue;
      seen.add(key);
      if (!hits(next)) push(next);
    }
  }
}
for (const [most, settings] of [
  [15, { diameter: 500 }],
  [15, { diameter: 260, fd: 0.25 }],
  [15, { diameter: 1200, fd: 0.6 }],
  [15, { diameter: 800, fd: 0.8, rimDepth: 30, thickness: 6 }],
  [20, { diameter: 500, rimDepth: LEG_RIM.depth, thickness: 1.6 }],
  [30, { diameter: 500, fd: 0.25, rimDepth: LEG_RIM.depth }],
]) {
  assert(wayOut({ ...defaults, ...settings }, most), `no way out within ${most} degrees: ${JSON.stringify(settings)}`);
  console.log('PASS the hook swings out within', most, 'degrees', JSON.stringify(settings));
}

// 4. On a mount the legs clear its parts at every elevation, and they count for how high the mount has to stand.
for (const [settings, bare] of [
  [{ diameter: 260, sectors: 8, feedMode: 1, mountBase: 1 }],
  [{ diameter: 300, sectors: 6, feedMode: 2, frequencyGHz: 20, mountBase: 2, mountSides: 2 }],
  [{ diameter: 500, sectors: 8, feedMode: 4, frequencyGHz: 12.2, mountBase: 2, ...bed(325) }],
  [{ diameter: 1000, fd: 0.3, sectors: 12, feedMode: 1, mountBase: 1, ...bed(325) }],
].map(([s]) => [s, { ...s, feedMode: 0 }])) {
  const m = build({ ...quick, resolution: 10, ...settings, mountMode: 1, elevation: 40 }),
    plain = build({ ...quick, resolution: 10, ...bare, sectors: m.layout.n, rows: m.layout.rows, mountMode: 1 }),
    name = JSON.stringify(settings);
  solidScope(() => {
    const mount = m.instances
        .filter((i) => i.part.kind === 'mount')
        .map((i) => [i, solid(i.part.mesh).transform((q) => scenePoint(m, i, q))]),
      legs = m.instances
        .filter((i) => /^feed-leg/.test(i.part.id))
        .map((i) => [i, solid(i.part.mesh).transform((q) => localPoint(i, q))]);
    for (let elevation = 0; elevation <= 90; elevation += 5) {
      const to = { elevation, azimuth: 0 },
        posed = { ...m, p: { ...m.p, ...to } },
        still = mount.map(([i, s]) => [i.part.id, s.transform(aimMotion(m, i.part, to))]);
      for (const [, s] of legs) {
        const leg = s.transform((q) => scenePoint(posed, { part: { kind: 'feed' }, a: 0 }, q));
        for (const [id, t] of still)
          assert(leg.intersect(t).raw.volume() < 1e-6, `${name}: a leg meets ${id} at ${elevation} degrees`);
      }
    }
  });
  const reach = m.feed.leg.reach;
  assert(Math.abs(reach.out - 14) < 0.01 && Math.abs(reach.behind - 12.1) < 0.2, name);
  // one leg may point straight down when the dish looks at the horizon
  const down = m.feed.legs.some((l) => Math.sin(l.angle) < -0.999);
  assert(
    m.mount.sweepStandClearance >= plain.mount.sweepStandClearance + (down ? 5 : 0) - 1e-6,
    `${name}: the sweep counts the legs: ${m.mount.sweepStandClearance} against ${plain.mount.sweepStandClearance}`,
  );
  if (m.mount.tripod) assert(m.mount.tripod.minLegLength >= plain.mount.tripod.minLegLength, name);
  console.log('PASS the legs clear the mount from 0 to 90 degrees', name);
}

// 5. Every starting design and every size builds legs for the common printers, or says what to change.
const VOLUMES = [bed(220, 250), bed(256), bed(300), { bedX: 325, bedY: 320, bedZ: 325 }];
let kits = 0;
for (const volume of VOLUMES) {
  for (const preset of PRESETS.filter((x) => x.p.feedMode)) {
    const m = build({ ...defaults, ...preset.p, ...volume });
    assert(m.plates.length && m.feed.leg.pieces >= 1, preset.id);
    kits++;
  }
  for (const feedMode of [1, 2, 3, 4])
    for (const fd of [0.3, 0.42, 0.6])
      for (let diameter = 260; diameter <= 1200; diameter += 94) {
        const p = {
          ...defaults,
          ...volume,
          diameter,
          fd,
          feedMode,
          frequencyGHz: 12.2,
          collectorAngle: fd > 0.5 ? 20 : 25,
        };
        try {
          validate(p);
          const g = feedGeometry(p, { n: 8, rows: diameter > 500 ? 2 : 1 });
          assert(g.leg.pieces <= 6 && g.crownRadius >= 28 && g.crownRadius <= 40);
          assert(g.leg.pieces === 1 || g.crownRadius === 28, 'a cut leg does not need the larger crown');
          kits++;
        } catch (e) {
          assert(e instanceof SettingError && e.field in defaults, e.stack);
          // the optics may be impossible at this size; the legs and the mast never are
          assert.match(
            e.message,
            /exceeds|bowl, over|disc, over|inside the hub|cover the mount bolts/,
            `${diameter} ${fd}`,
          );
        }
      }
}
assert(kits > 330, `${kits} kits`);
assert.throws(
  () => feedGeometry({ ...defaults, diameter: 1200, fd: 0.8, feedMode: 1, ...bed(140, 60) }, { n: 8, rows: 2 }),
  (e) => e instanceof SettingError && e.field === 'bedX' && /legs/.test(e.message),
);
console.log('PASS', kits, 'kits for four printers');

// 6. A rim without a hold is refused with the rim to use, and old designs get it on loading.
for (const [rim, suggestion] of [
  [{ rimBand: 0 }, { rimBand: 3 }],
  [
    { rimBand: 2, rimLip: 0 },
    { rimBand: 3, rimLip: 1 },
  ],
  [{ rimLip: 0.7 }, { rimLip: 1 }],
  [{ rimDepth: 6 }, { rimDepth: 14 }],
])
  assert.throws(
    () => validate({ ...defaults, feedMode: 1, ...rim }),
    (e) => {
      assert(e instanceof SettingError);
      assert.deepEqual(e.suggestion, suggestion);
      assert.equal(e.field, Object.keys(suggestion)[0]);
      validate({ ...defaults, feedMode: 1, ...rim, ...e.suggestion });
      return /hook over the rim/.test(e.message);
    },
  );
validate({ ...defaults, rimBand: 0 });
{
  // a code of an earlier version: no band, no lip, rods and a tube
  const old = {
      p: { diameter: 500, feedMode: 4, frequencyGHz: 12.2, rodDiameter: 8, rodClearance: 0.4, mastDiameter: 20 },
    },
    { params, replaced, unknown } = resolveConfig(old);
  assert.deepEqual([params.rimBand, params.rimLip, params.rimDepth], [3, 1, BASE.rimDepth]);
  assert.deepEqual(replaced, [OLD_RIM]);
  assert.deepEqual(unknown, []);
  assert(!('rodDiameter' in params) && !('mastDiameter' in params));
  assert(RETIRED.includes('rodDiameter') && BASE.rodDiameter === 6.35 && BASE.mastDiameter === 16);
  // without a feed the old rim stays, and a design of this version is not touched
  assert.equal(resolveConfig({ p: { diameter: 500 } }).params.rimBand, 0);
  assert.deepEqual(resolveConfig(configOf({ ...defaults, feedMode: 1 })).replaced, []);
}
console.log('PASS rims the legs can hold on to, and designs from before them');

// 9. Legs in pieces can be put together: each sleeve goes onto the outer piece of its joint from the joint's end, far
// enough to hook the pieces together, comes back over both without touching, and wedges a few millimeters past its place.
for (const settings of [
  { feedMode: 1, phaseOffset: -85 },
  { diameter: 500, feedMode: 4, frequencyGHz: 12.2, feedOuter: 40 },
  { diameter: 500, feedMode: 3 },
  { diameter: 400, fd: 0.8, feedMode: 1, phaseOffset: -85 },
  { diameter: 1000, feedMode: 1, phaseOffset: -85 },
  { diameter: 1200, feedMode: 3 },
]) {
  const p = validate({ ...quick, ...settings }),
    { layout } = build({ ...p, resolution: 10 }),
    g = feedGeometry(p, layout),
    { places } = g.leg;
  assert(places.length, JSON.stringify(settings) + ' cuts its legs');
  for (const bent of [true, false])
    solidScope(() => {
      const profile = legProfile(p, g.crownFace, g.crownRadius, bent),
        pieces = legPieces(profile, places).map((s) => s.transform(standing(profile.size))),
        sleeve = sleeveBody(profile.size, places);
      places.forEach((f, i) => {
        const meets = (d, ...others) => {
            const s = sleeve.transform(([x, y, z]) => [x, y, z + d]).transform(sleevePlace(profile, f));
            return others.reduce((sum, q) => sum + s.intersect(q).raw.volume(), 0);
          },
          free = JOINT.sleeve / 2 + 14; // here it is clear of the hook
        for (let d = -JOINT.sleeve / 2 - 1; d <= free; d += 2)
          assert(meets(d, pieces[i + 1]) < 0.01, `${JSON.stringify(settings)} joint ${i + 1}: on, at ${d}`);
        for (let d = free; d >= 0; d -= 2)
          assert(
            meets(d, pieces[i], pieces[i + 1]) < 0.01,
            `${JSON.stringify(settings)} joint ${i + 1}: back, at ${d}`,
          );
        assert(meets(-5, pieces[i]) > 1, `${JSON.stringify(settings)} joint ${i + 1}: it wedges`);
      });
    });
  console.log('PASS the sleeves of a leg in', places.length + 1, 'pieces go on', JSON.stringify(settings));
}

// 10. On a clamped hub the mast goes over the heads and washers of the four bolts, turns clockwise and stops on their
// shanks, with the washers on its foot. The hub's front shows where the first leg and the zero of the scales belong.
for (const mountBolt of [3, 4, 5])
  solidScope(() => {
    const p = validate({ ...quick, diameter: 500, feedMode: 4, frequencyGHz: 12.2, feedOuter: 40, mountBolt }),
      m = build({ ...p, resolution: 10 }),
      [foot] = mastBodies(p, feedGeometry(p, m.layout).mast),
      { washer } = FASTENER[mountBolt],
      turned = (a) =>
        foot.transform(([x, y, z]) => [Math.cos(a) * x - Math.sin(a) * y, Math.sin(a) * x + Math.cos(a) * y, z]),
      bolts = (r, z0, z1) =>
        [1, 3, 5, 7].map((k) => {
          const [x, y] = [30 * Math.cos((k * Math.PI) / 4), 30 * Math.sin((k * Math.PI) / 4)];
          return cylinder([x, y, z0], [x, y, z1], r, 48);
        }),
      meets = (s, list) => list.reduce((sum, q) => sum + s.intersect(q).raw.volume(), 0),
      whole = keyTurn(p),
      high = MAST.flange + 6;
    assert(meets(turned(whole), bolts(washer / 2 + 0.3, -1, high)) < 0.01, `M${mountBolt}: the heads pass`);
    for (let a = whole; a >= 0; a -= whole / 12)
      assert(meets(turned(a), bolts(mountBolt / 2, -1, high)) < 0.01, `M${mountBolt}: free to turn`);
    assert(meets(turned(-0.05), bolts(mountBolt / 2, -1, high)) > 1, `M${mountBolt}: it stops`);
    const under = meets(foot, bolts(washer / 2, MAST.flange - 0.1, MAST.flange)) / 0.1,
      ring = 4 * Math.PI * ((washer / 2) ** 2 - (mountBolt / 2) ** 2);
    assert(under > 0.6 * ring, `M${mountBolt}: the washers bear on ${((100 * under) / ring).toFixed(0)}%`);
    const cap = m.parts.find((q) => q.id === 'hub-cap'),
      top = bounds(cap.mesh).max[2],
      at = ([x, y]) =>
        solid(cap.mesh)
          .intersect(box([x, y, top - 0.25], [0.5, 0.3, 0.2]))
          .raw.volume();
    assert(at([42, 0]) < 0.05 && at([0, 42]) > 0.2, 'one notch, along the x axis');
    const text = guide(m);
    assert.match(text, /first leg goes on the petal that the small notch in the front of the hub points at/);
    assert.match(text, /Turn the mast clockwise until the bolts stop it: the 0 then faces the same way as the notch/);
    console.log(`PASS the mast goes over M${mountBolt} bolts and turns to its stop`);
  });
