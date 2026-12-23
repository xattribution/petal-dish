// Printed screws and the clamped hub, checked on the assembled dish: what closes must touch, what moves must be free.
//   screws  every screw sits without cutting into a petal, stops when it is driven further, comes out by turning back and
//           has a free way in; the thread is right-handed in every petal, and the shell in front of it stays whole; a plain
//           M4 bolt fits with its two bushes
//   key     it goes on behind every screw, turns with it far enough to be set back, and comes off
//   petals  closed, one body, no overlap, and the last one slides in from outside
//   hub     the cap presses on every petal alike, and a petal comes out once the cap is lifted
//   codes   designs with joints that no longer exist load with printed screws
import assert from 'node:assert/strict';
import { build, defaults, hardwareSchedule } from '../src/dish/geometry.js';
import { rootBottom, mountHole } from '../src/dish/datums.js';
import { BUSH, KEY, KNOB, SCREW, boltBushes, keySolid, screwPlace, screwSolid } from '../src/dish/seam-screw.js';
import { CLAMP } from '../src/dish/hub-clamp.js';
import { rimReach } from '../src/dish/stiffeners.js';
import { FASTENER } from '../src/core/params.js';
import { connectionCatalog } from '../src/core/connections.js';
import { configId, configOf, encodeConfig, readConfig, resolveConfig } from '../src/core/config.js';
import { bounds, zAt } from '../src/core/mesh.js';
import { dishPoint, localPoint, rz, scenePoint } from '../src/core/scene.js';
import { cylinder, prism, solid, solidScope, unionAll } from '../src/core/solid.js';
import { manifest } from '../src/export/exports.js';

const TAU = 2 * Math.PI,
  big = { bedX: 350, bedY: 350, bedZ: 350 },
  huge = { bedX: 420, bedY: 420, bedZ: 420 };
// 6 to 16 petals, one ring and two, offset and in line, flat and deep, with and without a rim band, 400 to 1200 mm
const DESIGNS = [
  {},
  { ...big, diameter: 500, sectors: 6, rows: 1 },
  { ...big, diameter: 600, sectors: 6, rows: 2, staggerRings: 0, fd: 0.25, rimBand: 0 },
  { ...big, diameter: 700, sectors: 8, rows: 2, fd: 0.8 },
  { ...big, diameter: 400, sectors: 10, rows: 1, fd: 0.25 },
  { ...huge, diameter: 1000, sectors: 10, rows: 2, fd: 0.25, rimBand: 2 },
  { ...big, diameter: 600, sectors: 12, rows: 2 },
  { ...big, diameter: 500, sectors: 14, rows: 1, rimBand: 0 },
  { ...big, diameter: 400, sectors: 16, rows: 1, fd: 0.8 },
  { ...big, diameter: 350, sectors: 16, rows: 1 },
  { ...huge, diameter: 1200, sectors: 16, rows: 2, staggerRings: 0 },
  // tall ribs in petals just wide enough for the screws, and on a deep dish, where their sides are wide
  { ...big, diameter: 380, sectors: 12, rows: 1, ribs: 3, ribHeight: 6, ringHeight: 6 },
  { ...big, diameter: 585, sectors: 6, rows: 1, ribs: 2, ringHeight: 6, fd: 0.25 },
  // short petals, where the bosses of the seam between two rings stand beside the way in
  { ...big, diameter: 385, sectors: 6, rows: 2, staggerRings: 0 },
  { ...big, diameter: 400, sectors: 8, rows: 2 },
  { ...big, diameter: 546, sectors: 6, rows: 3, staggerRings: 0, fd: 0.6 },
];
const make = (c) => build({ ...defaults, resolution: 10, packPlates: 0, rimSupport: 0, ...c });
const closed = (mesh, name) => {
  const edges = new Map();
  for (const f of mesh.f)
    for (let i = 0; i < 3; i++) {
      const [a, b] = [f[i], f[(i + 1) % 3]],
        key = Math.min(a, b) + ':' + Math.max(a, b),
        e = edges.get(key) ?? [0, 0];
      e[0]++;
      e[1] += a < b ? 1 : -1;
      edges.set(key, e);
    }
  assert(
    [...edges.values()].every(([n, winding]) => n === 2 && winding === 0),
    name + ' is closed',
  );
  // a rim band may enclose a void: that is a body of negative volume
  const bodies = solid(mesh)
    .raw.decompose()
    .map((b) => {
      const v = b.volume();
      b.delete();
      return v;
    });
  assert.equal(bodies.filter((v) => v > 0).length, 1, name + ' is one body');
};
const boxOf = (s) => s.raw.boundingBox();
const apart = (a, b) => [0, 1, 2].some((k) => a.min[k] > b.max[k] || b.min[k] > a.max[k]);
const common = (a, b) => (apart(boxOf(a), boxOf(b)) ? 0 : a.intersect(b).raw.volume());
// Volume (mm3) that solid s shares with any of the petals.
const hits = (s, petals) => {
  const box = boxOf(s);
  return petals.reduce((sum, p) => sum + (apart(box, p.box) ? 0 : s.intersect(p.s).raw.volume()), 0);
};
const petalsOf = (m) =>
  m.instances
    .filter((i) => i.part.kind === 'panel')
    .map((i) => {
      const s = solid(i.part.mesh).transform((q) => rz(q, i.a));
      return { i, s, box: boxOf(s) };
    });
// The tessellated cones of screw and seat touch along the edges of their facets; this far back they are clear.
const CLEAR = 0.02;

for (const c of DESIGNS) {
  const m = make(c),
    label = JSON.stringify(c),
    { p } = m,
    { n, rows } = m.layout,
    R = p.diameter / 2;
  assert.deepEqual([p.seamJoint, p.hubClamp], [5, 1], 'printed screws and a clamped hub are the default');
  let checked = 0,
    toRim = 0,
    least = 360,
    widest = 0;
  solidScope(() => {
    for (const part of m.parts) closed(part.mesh, `${label} ${part.id}`);
    const petals = petalsOf(m),
      // where every ring is one part, turned by the same angle from petal to petal, one petal and its screws stand for all
      alike = m.parts.filter((x) => x.kind === 'panel').length === rows;
    for (const [k, { i }] of petals.entries())
      if (alike) assert(Math.abs(i.a - petals[k - (k % n)].i.a - ((k % n) * TAU) / n) < 1e-9, label);
    for (const [k, a] of petals.entries())
      if (!alike || k % n === 0)
        for (const [j, b] of petals.entries())
          if (j !== k) assert(common(a.s, b.s) < 0.02, `${label}: ${a.i.part.id} and ${b.i.part.id} overlap`);

    // as many screws as stations, and the same number everywhere it is said
    const part = m.parts.find((x) => x.kind === 'screw'),
      placed = m.instances.filter((i) => i.part === part),
      stations =
        petals.reduce((sum, x) => sum + x.i.part.spec.flanges.reduce((k, f) => k + f.stations.length, 0), 0) / 2;
    assert.deepEqual(m.seams, { screws: stations, bolts: { 3: 0, 4: 0 } }, label);
    assert.deepEqual([placed.length, part.installed, part.qty - part.spares], [stations, stations, stations], label);
    assert.equal(manifest(m).seam_screw.installed, stations);
    assert.equal(hardwareSchedule(m).find((h) => h.item === 'printed seam screw').quantity, part.qty);
    assert(part.spares >= 2 && m.bolts === 0, label);

    // the key is no part of the dish; where the page shows it, it touches nothing
    const [shown] = m.tools;
    assert.deepEqual(
      [m.tools.length, shown.part.id, shown.part.installed, shown.part.qty],
      [1, 'screw-key', 0, 1],
      label,
    );
    assert(!m.instances.some((i) => i.part === shown.part), label);
    assert(
      hits(
        solid(shown.part.mesh).transform((q) => localPoint(shown, q)),
        petals,
      ) < 0.01,
      label + ': the key shown',
    );

    // every screw where the model puts it
    const bush = boltBushes(),
      key = keySolid(),
      body = solid(part.mesh),
      // the screw's room when it only moves: its head and its thread as plain cylinders
      outline = cylinder([0, 0, -SCREW.headHeight], [0, 0, SCREW.rise], SCREW.head, 48).union(
        cylinder([0, 0, 0], [0, 0, SCREW.length], SCREW.outer, 48),
      ),
      seated = placed.map((i) => body.transform(([x, y, z]) => localPoint(i, [x, y, z - CLEAR]))),
      done = new Set();
    for (const [k, s] of seated.entries()) {
      const { a, row, matrix } = placed[k],
        place = JSON.stringify(matrix);
      assert(
        petals.some((x) => x.i.a === a && x.i.part.row === row),
        `${label}: screw ${k + 1} belongs to a petal`,
      );
      if (alike && done.has(place)) continue;
      done.add(place);
      const v = hits(s, petals);
      assert(v < 0.05, `${label}: screw ${k + 1} cuts ${v.toFixed(2)} mm³ out of the petals`);
      for (const [j, other] of seated.entries())
        if (j !== k) assert(common(s, other) < 0.01, `${label}: two screws in one place`);
    }
    if (alike) assert.equal(done.size * n, stations, label + ': every petal has the same screws');

    // each kind of station once: the petals of a ring are one part
    for (const own of m.parts.filter((x) => x.kind === 'panel')) {
      const here = petals.find((x) => x.i.part === own);
      for (const f of own.spec.flanges) {
        const radial = f.family === 'radial',
          name = `${label} ${own.id}, ${f.family} seam`,
          gaps = f.stations.slice(1).map((s, k) => s - f.stations[k]);
        if (radial) {
          // from the hub's clamp or the ring seam to the first, between them, and from the last to a ring seam
          const outer = own.row === rows - 1;
          gaps.push(f.stations[0] - (own.row ? f.start : Math.max(f.start, CLAMP.radius)));
          if (outer) {
            toRim = R - f.stations.at(-1);
            // the knob, 8 mm in radius, beside the foot of the rim band
            const near = SCREW.head + (p.rimBand ? rimReach(p) + 5 : 4) + 1.6;
            assert(toRim <= near, `${name}: last screw ${toRim.toFixed(1)} mm from the rim`);
          } else gaps.push(f.end - f.stations.at(-1));
        } else {
          const middle = (f.start + f.end) / 2,
            mean = f.stations.reduce((a, b) => a + b, 0) / f.stations.length;
          assert(Math.abs(mean - middle) < 1e-6, name + ': in the middle');
          gaps.push(...[f.stations[0] - f.start, f.end - f.stations.at(-1)]);
        }
        widest = Math.max(widest, ...gaps);
        assert(Math.max(...gaps) <= SCREW.span + 1e-6, `${name}: ${Math.max(...gaps).toFixed(1)} mm without a screw`);
        // Nothing is cut into the shell in front of a screw, neither by the knob's room nor by the thread, which comes close
        // to it at the ring seams of a deep dish.
        for (const s of f.stations) {
          const { o, e, v } = f.frame,
            pins = [2, 5, 8, 10, 11.5, 13, 16].flatMap((t) =>
              [-6, -3, 0, 3, 6].map((u) => {
                const [x, y] = [0, 1].map((k) => o[k] + (s + u) * e[k] + t * v[k]),
                  front = zAt(Math.hypot(x, y), p);
                return cylinder([x, y, front - p.thickness + 0.3], [x, y, front - 0.4], 0.2, 8);
              }),
            ),
            skin = unionAll(pins),
            whole = skin.intersect(solid(own.mesh)).raw.volume() / skin.raw.volume();
          assert(whole > 0.999, `${name}: ${(100 * whole).toFixed(1)}% of the shell in front of a screw`);
        }
        if (!(radial ? f.male : !f.male)) continue; // the screw goes in from the other petal
        for (const k of f.stations.keys()) {
          checked++;
          const put = screwPlace(f, k),
            what = `${name}, screw ${k + 1}`,
            // turned by `turn` about its axis (right-handed about its way in) and `back` mm out of its seat
            at = (turn, back) =>
              body.transform(([x, y, z]) => {
                const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
                return rz(put([cos * x - sin * y, sin * x + cos * y, z - back]), here.i.a);
              }),
            out = (back) => at((-TAU * back) / SCREW.pitch, back + CLEAR),
            others = petals.filter((x) => x !== here);
          assert(hits(at(0, CLEAR), petals) < 0.05, what);
          // driven on, the cone stops in its seat; pushed or pulled without turning, the thread holds
          assert(hits(at((TAU * 0.4) / SCREW.pitch, -0.4), [here]) > 5, what + ': the cone stops it');
          // its flanks stand at 45°, so it moves along by as much as it has play, and no further
          for (const push of [-1, 1])
            assert(hits(at(0, push * (p.screwPlay + 0.1)), others) > 1, what + ': the thread holds it');
          // out by turning back, all the way; from there it comes away toward the back of the dish
          for (const back of [SCREW.pitch / 4, 3, 7.3, 11.6, 15.9]) {
            const v = hits(out(back), petals);
            assert(v < 0.05, `${what}: ${v.toFixed(2)} mm³ in the way, ${back} mm out`);
          }
          const free = (back, down) =>
            hits(
              outline.transform((q) => {
                const [x, y, z] = rz(put([q[0], q[1], q[2] - back]), here.i.a);
                return [x, y, z - down];
              }),
              petals,
            ) < 0.01;
          let [back, down] = [SCREW.length + 0.5, 0];
          assert(free(back, down), what + ': no room to take it out');
          while (down < 30) {
            const step = [
              [0, 1],
              [1, 1],
              [1, 0],
            ].find(([b, d]) => free(back + b, down + d));
            assert(step && back < 32, `${what}: no way in, ${down} mm behind the petal`);
            back += step[0];
            down += step[1];
          }
          // The key: slid on from behind, on a screw that may have stopped at any angle, its lever swings through 60° and
          // some more, so that it can always be set back by one of its six positions.
          const keyAt = (turn, back) =>
              key.transform(([x, y, z]) => {
                const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
                return rz(put([cos * x - sin * y, sin * x + cos * y, z - back]), here.i.a);
              }),
            fits = (deg, back) => hits(keyAt((deg * TAU) / 360, back), petals) < 0.01,
            // on and off there, all the way along the axis; from there it is behind the dish
            loose = (deg) => [2, 4, 6, SCREW.headHeight - SCREW.collar + 1].every((back) => fits(deg, back)),
            open = Array.from({ length: 36 }, (_, i) => fits(i * 10, 0));
          // the widest free swing, and in it the outermost angles where the key goes on and comes off
          let swing = -1;
          for (let i = 0; i < 36; i++) {
            if (!open[i] || open[(i + 35) % 36]) continue;
            let [from, to] = [i, i];
            while (open[(to + 1) % 36] && to < i + 36) to++;
            while (from < to && !loose(from * 10)) from++;
            while (from < to && !loose(to * 10)) to--;
            swing = Math.max(swing, (to - from) * 10);
          }
          assert(swing >= 70, `${what}: the key swings only ${swing}° from where it goes on to where it comes off`);
          least = Math.min(least, swing);
          // the other hand does not turn out: half a pitch off after a quarter turn
          assert(hits(at(TAU / 4, SCREW.pitch / 4 + CLEAR), others) > 5, what + ': a right-handed thread');
          // a plain M4 bolt: one bush in the seat, one on the end of the thread
          const lay = (s, fn) => s.transform((q) => rz(put(fn(q)), here.i.a)),
            // heights on the bushes' own axes, in the screw's frame, whose zero is `rise` off the land
            seat = (d) => lay(bush.seat, ([x, y, z]) => [x, y, z + SCREW.rise - BUSH.out + d]),
            end = SCREW.rise + SCREW.land + SCREW.boss + BUSH.stands,
            boss = (d) => lay(bush.plug, ([x, y, z]) => [x, -y, end - z - d]),
            // washer, head, shank, washer, nut
            head = SCREW.rise - BUSH.out - 0.8,
            bolt = [
              [4.5, head, head + 0.8],
              [3.5, head - 4, head],
              [2, head, head + BUSH.bolt],
              [4.5, end, end + 0.8],
              [7 / Math.sqrt(3), end + 0.8, end + 4],
            ].map(([r, a, b]) => lay(cylinder([0, 0, a], [0, 0, b], r, 48), (q) => q));
          assert(head + BUSH.bolt >= end + 5, 'the bolt is long enough for its nut');
          assert(hits(seat(-CLEAR), petals) < 0.05 && hits(boss(-CLEAR), petals) < 0.05, what + ': the bushes fit');
          assert(hits(seat(0.3), petals) > 5 && hits(boss(0.3), petals) > 5, what + ': the bushes bear');
          const through =
            bolt.reduce((sum, s) => sum + hits(s, petals), 0) + common(bolt[2], seat(0)) + common(bolt[2], boss(0));
          assert(through < 0.01, `${what}: ${through.toFixed(2)} mm³ in the way of an M4 bolt`);
        }
      }
    }
    // The last petal of each ring slides in from outside, past its neighbors and the rings inside it.
    for (let row = 0; row < rows; row++) {
      const last = petals.find((x) => x.i.part.row === row),
        there = petals.filter((x) => x !== last && x.i.part.row <= row),
        u = [Math.cos(last.i.a), Math.sin(last.i.a)];
      for (const d of [20, 14, 9, 5, 2.5, 1, 0.4]) {
        const v = hits(
          last.s.transform(([x, y, z]) => [x + d * u[0], y + d * u[1], z]),
          there,
        );
        assert(v < 0.02, `${label}: ring ${row + 1}, ${d} mm out: ${v.toFixed(2)} mm³ in the way`);
      }
    }
  });
  console.log(
    `PASS printed screws ${label} ${n} × ${rows}: ${m.seams.screws} screws, ${checked} kinds of place, at most ${widest.toFixed(0)} mm apart, the last ${toRim.toFixed(1)} mm from the rim, the key swings ${least}° at least`,
  );
}

// The clamped hub, with M3, M4 and M5 mount bolts, on the mount and with a mast.
for (const c of [
  {},
  { ...big, diameter: 500, sectors: 6, rows: 1, mountBolt: 5, mountMode: 1 },
  { sectors: 12, mountBolt: 3, mountMode: 1, elevation: 60 },
  { sectors: 16, fd: 0.8, mountMode: 1, mountSides: 2 },
  { ...big, diameter: 600, sectors: 8, rows: 2, fd: 0.25, mountBolt: 5 },
  { ...big, diameter: 500, sectors: 8, feedMode: 3, frequencyGHz: 12, mountSeat: 1, mountMode: 1 },
]) {
  const m = make(c),
    label = JSON.stringify(c),
    { p } = m,
    F = FASTENER[p.mountBolt],
    part = (id) => m.parts.find((x) => x.id === id);
  assert.deepEqual(
    m.parts.filter((x) => x.kind === 'hub').map((x) => [x.id, x.qty]),
    [
      ['hub', 1],
      ['hub-cap', 1],
    ],
  );
  assert(!connectionCatalog(m).some((j) => j.family === 'root' || j.family === 'mount'), label);
  solidScope(() => {
    for (const id of ['hub', 'hub-cap']) closed(part(id).mesh, `${label} ${id}`);
    const inner = petalsOf(m).filter((x) => x.i.part.row === 0),
      cap = solid(part('hub-cap').mesh),
      plate = solid(part('hub').mesh),
      lifted = (d) => cap.transform(([x, y, z]) => [x, y, z + d]),
      each = (s) => inner.map((x) => s.intersect(x.s).raw.volume()),
      bottom = rootBottom(p);
    assert.equal(inner.length, m.layout.n);
    // Small ribs in the cap crush on every nose, all alike; a tenth of a millimeter on, its whole rim bears.
    const touch = each(cap),
      pressed = each(lifted(-0.1));
    assert(Math.min(...touch) > 0.1 && Math.max(...touch) < 1, `${label}: the cap on the noses: ${touch.join(' ')}`);
    assert(Math.max(...touch) - Math.min(...touch) < 0.05, label + ': every petal is held alike');
    assert(Math.min(...pressed) > 5, `${label}: the cap 0.1 mm lower: ${pressed.join(' ')}`);
    assert(Math.max(...each(lifted(0.5))) < 0.001, label + ': half a millimeter up it is free');
    // the petals stand on the plate, and plate and cap do not meet
    assert(Math.max(...each(plate)) < 0.02, label + ': the plate cuts into a petal');
    assert(Math.min(...each(plate.transform(([x, y, z]) => [x, y, z + 0.1]))) > 20, label + ': the plate bears');
    assert(cap.intersect(plate).raw.volume() < 0.001, label + ': plate and cap touch');
    // with the cap 4 mm up one petal of the hub's ring comes out, the others in their places
    const [last, ...rest] = inner,
      u = [Math.cos(last.i.a), Math.sin(last.i.a)],
      out = (d) => last.s.transform(([x, y, z]) => [x + d * u[0], y + d * u[1], z]),
      up = lifted(4);
    for (const d of [0, 0.5, 1, 3, 6, 10, 20]) {
      const s = out(d);
      assert(
        s.intersect(up).raw.volume() + s.intersect(plate).raw.volume() + (d ? hits(s, rest) : 0) < 0.02,
        `${label}: a petal ${d} mm out`,
      );
    }
    assert(out(3).intersect(cap).raw.volume() > 5, label + ': the nose holds');
    // The four bolts: one straight hole through cap, plate, cradle and the foot of a mast, no wider than it has to be.
    // (A mast that is taller than the printer is cut; its lowest piece is the foot.)
    const mast = ['feed-mast', 'feed-mast-foot'].find(part),
      others = m.instances
        .filter((i) => ['mount-cradle', mast].includes(i.part.id))
        .map((i) => ({ id: i.part.id, s: solid(i.part.mesh).transform((q) => scenePoint(m, i, q)) })),
      stack = [
        { id: 'hub-cap', s: cap.transform((q) => dishPoint(m, q)) },
        { id: 'hub', s: plate.transform((q) => dishPoint(m, q)) },
        ...others,
      ];
    // the foot of a mast stands on the cap, without a gap
    if (m.feed?.mast)
      assert(Math.abs(m.feed.mast.footZ - bounds(part('hub-cap').mesh).max[2]) < 1e-3, label + ': the mast stands');
    assert.deepEqual(
      others.map((x) => x.id).sort(),
      [...(m.feed?.mast ? [mast] : []), ...(p.mountMode ? ['mount-cradle'] : [])],
      label,
    );
    for (let k = 0; k < 4; k++) {
      const a = Math.PI / 4 + (k * Math.PI) / 2,
        [x, y] = [30 * Math.cos(a), 30 * Math.sin(a)],
        rod = (r, z0, z1) => cylinder([x, y, z0], [x, y, z1], r, 48).transform((q) => dishPoint(m, q));
      for (const { id, s } of stack) {
        assert(
          rod(p.mountBolt / 2, bottom - 18, bottom + 60)
            .intersect(s)
            .raw.volume() < 0.001,
          `${label}: M${p.mountBolt} bolt ${k + 1} through ${id}`,
        );
        assert(
          rod(mountHole(p).r + 0.3, bottom - 18, bottom + 60)
            .intersect(s)
            .raw.volume() > 1,
          `${label}: hole ${k + 1} in ${id} is no wider than it has to be`,
        );
      }
      // a nut drops into the plate's back and cannot turn there: up to M4 it lies flush
      const nut = (turn) =>
        prism(
          Array.from({ length: 6 }, (_, i) => {
            const b = turn + (i * TAU) / 6;
            return [x + (F.nutAF / Math.sqrt(3)) * Math.cos(b), y + (F.nutAF / Math.sqrt(3)) * Math.sin(b)];
          }),
          bottom - CLAMP.plate,
          bottom - CLAMP.plate + Math.min(F.nutH, 3.4),
        );
      assert(nut(0).intersect(plate).raw.volume() < 0.001, `${label}: nut ${k + 1} in its pocket`);
      assert(
        nut(TAU / 12)
          .intersect(plate)
          .raw.volume() > 1,
        `${label}: nut ${k + 1} cannot turn`,
      );
    }
    const rows = hardwareSchedule(m),
      count = (item) => rows.filter((h) => h.item === item).reduce((sum, h) => sum + h.quantity, 0);
    assert.deepEqual(
      ['external mount screw', 'external mount nut', 'external mount washer', 'root screw', 'blind insert'].map(count),
      [4, 4, 4, 0, 0],
      label,
    );
    console.log(
      `PASS clamped hub ${label} ${m.layout.n} petals: ${touch[0].toFixed(2)} mm³ on each nose, ${pressed[0].toFixed(1)} a tenth lower; ${stack.map((x) => x.id).join(', ')} in line for M${p.mountBolt}`,
    );
  });
}

// The key holds the knob in six positions and in no other.
solidScope(() => {
  const key = keySolid(),
    screw = screwSolid(),
    turned = (deg) => {
      const [cos, sin] = [Math.cos((deg * TAU) / 360), Math.sin((deg * TAU) / 360)];
      return key.transform(([x, y, z]) => [cos * x - sin * y, sin * x + cos * y, z]);
    },
    bite = (deg) => turned(deg).intersect(screw).raw.volume();
  closed(key.mesh(), 'the key');
  for (let i = 0; i < 6; i++) assert(bite(60 * i) < 1e-3, `the key fits turned by ${60 * i}°`);
  for (const side of [-1, 1]) assert(bite(10 * side) > 2 && bite(30 * side) > 20, 'it cannot turn on the knob');
  // Its walls stand straight, the same small gap from the knob at every height: with a taper only the knob's edge would bear.
  const room = (z) =>
      cylinder([0, 0, z - 1], [0, 0, z + 1], SCREW.head, 96)
        .trim([0, 0, 1], z)
        .trim([0, 0, -1], -z - 0.05)
        .subtract(key)
        .raw.volume() / 0.05,
    [low, high] = [-SCREW.headHeight + 0.7, -SCREW.collar - 0.7].map(room);
  assert(Math.abs(low - high) < 0.5, `the hole tapers: ${low}, ${high} mm²`);
  // its rim lands on the collar before the hole's end meets the knob
  assert(Math.abs(boxOf(key).max[2] + SCREW.collar) < 1e-6);
  const pushed = (d) =>
    key
      .transform(([x, y, z]) => [x, y, z + d])
      .intersect(screw)
      .raw.volume();
  assert(pushed(0) < 1e-3 && pushed(0.1) > 1 && pushed(0.1) < 8, 'only the rim touches');
  // One finger at the lever's end pushes behind the head and would tip the key off. It stays on by itself as long as the
  // lever is close behind a knob that is long enough: a model with yielding edges keeps it on up to 1.5 N·m where this
  // ratio is under 0.45 and lets go at 1 where it is 0.7.
  const grip = [-SCREW.headHeight + 0.6, -SCREW.collar - 0.5],
    offset = (grip[0] + grip[1]) / 2 + KEY.back - KEY.lever.thick / 2;
  assert(offset / (((KEY.lever.length - KEY.lever.tip) * (grip[1] - grip[0])) / (3 * KNOB.at)) < 0.5, 'the key tips');
  // between the knob and the shell
  assert(KEY.cup < SCREW.head + SCREW.room - 0.5);
  // and no corner of the knob is sharper than a lobe: nothing to round off
  assert(KNOB.lobe >= 2 && KNOB.at + KNOB.lobe + KEY.play + 1.2 <= KEY.cup, 'a wall of three lines around the hole');
  console.log('PASS the key fits the head every 60°');
});

// The clearance of the screw is in the screw alone: a printed dish never has to be printed again for it.
{
  let cold = 0;
  const at = (screwPlay) => make({ screwPlay, coldTag: ++cold }), // an entry no table knows, so that no memo is used
    [tight, set, loose] = [0.1, 0.3, 0.6].map(at),
    meshes = (m) => m.parts.filter((x) => x.kind !== 'screw').map((x) => [x.id, x.mesh, x.output]),
    radius = (m) =>
      Math.max(
        ...m.parts
          .find((x) => x.kind === 'screw')
          .mesh.v.filter((q) => q[2] > 5)
          .map((q) => Math.hypot(q[0], q[1])),
      );
  for (const m of [tight, loose]) assert.deepEqual(meshes(m), meshes(set), 'the petals and the hub stay as they are');
  for (const [m, play] of [
    [tight, 0.1],
    [set, 0.3],
    [loose, 0.6],
  ])
    assert(Math.abs(radius(m) - (SCREW.outer + SCREW.play - play)) < 0.01, `a screw for ${play} mm of play`);
  const cone = (m) => m.parts.find((x) => x.kind === 'screw').mesh.v.filter((q) => q[2] < 0.01);
  assert(
    cone(tight).length > 50 &&
      bounds(tight.parts.find((x) => x.kind === 'screw').mesh).size[2] ===
        bounds(set.parts.find((x) => x.kind === 'screw').mesh).size[2],
  );
  console.log('PASS the clearance changes the screw and nothing else');
}

// Codes made by version 6.0 while it still had these joints. They load with printed screws in their place, say so, and
// build; the rest of the design stays, the hub screwed as it was.
for (const [name, id, code, gone, check] of [
  [
    'snap clips',
    'AMJZ-N6V1',
    'P1.gwib6RnAhKFpxjsvPwnsFeSsAvQ3RACciwz0gNKgQHAGZthEkOegweBSlFkGCYeizFwnYIEDjn0g2wcYslDh4NKCgvwioClALlK6APOQSkgQH6ISnFcM9IDhDhUIykwCxhdCQXhiDkiDnrkOcso10gMGcklmXqpHamZ6BtjVUIGAzJJkYNYAGgjihWemgDKKYW0tAA',
    ['snap clips'],
  ],
  [
    'bolts or snap clips, M4',
    'AHWY-D6B6',
    'P1.gwib6RnAhKFpxjsvPwnsFZAvnYE5MhHkeqg_XYoyyyAeLcrMdQKWKODoBbJ9gEEHFQ4uLSjILwJGNZCLSAUmKKkAGIgo5SFIKUQbOGcY6IEUQASCMpOAsYNQEJ6YA9KgZ66DnE6N9IBBWpKZl-qRmpmeAbTBACYQkFmSDMwIQANBvPDMFFC2MKytBQA',
    ['bolts or snap clips'],
    (p) => assert.equal(p.seamBolt, 4),
  ],
  [
    'levers on 600 mm',
    'R8QG-CQH0',
    'P1.gwib6RnAhKFpxjsvPwnsFbxWoHoO7FdQqDgDc3AiyLfQcHEpyiyDBExRZq4TsAQCJwcg2wcY1FDh4NKCgvwiYNIAcpESCjjZIBWZIFmISnDmMdADRgRUICgzCRiBCAXhiTkgDXrmOshJ2UgPGOolmXmpHqmZ6RlAGwxgAgGZJcnAvAI0EMQLz0wB5RzD2loA',
    ['seam levers'],
    (p) => assert.equal(p.diameter, 600),
  ],
  [
    'wedge keys, not printed',
    '4B4W-5Y9V',
    'P1.gwib6RnAhKFpxjsvPwnsFZAvnYE5MhHkeqg_XYoyyyAeLcrMdQKWKODoBbJ9gEEHFQ4uLSjILwJGNZCLFPEmIB5SEQiShagEZwYDPWDAQgWCMpOAEYJQEJ6YA9KgZ66DnDSN9IChWJKZl-qRmpmeAbTBACYQkFmSDEz7QANBvPDMFFBOMAQGHTiay1NT0lOVYmsB',
    ['wedge keys'],
    // the screws are new parts: leaving out the keys does not leave out them
    (p) => assert.deepEqual(p.printSelection, { feed: true, mount: true, screw: true }),
  ],
  [
    'clips and bolts by family, one root and one mount hole of their own',
    'QNQF-APHH',
    'P1.jZSxDsIwDER_CEVphYAZGJBgQDB0bqECS9BWobDx79w5CU0XxJae7Ma5Z9vLM2Mh_8VxOuKYo5JIK5GzN_SBZwbLGBhJ2xChdYQm3TZtpd79fNPYTTWXGFZYGSXtDbeunbw8CSf3JVae9h_OO7AN8vHZda1jsayMTQ2m3z5f8JysagQ9fIIOrTUM9sJBKiQMAUV5Y4KZT9IRyg1o99LUm1ouV1xro7CX_oQZxQ_5VciZEwt_Pg',
    ['bolts or snap clips', 'snap clips'],
    (p) => {
      assert.equal(p.seamJoint, 0, 'bolts stay bolts');
      assert.deepEqual(p.connections, {
        families: { radial: { seamBolt: 4, seamJoint: 5 }, ring: { seamJoint: 5 } },
        roots: { 0: 1 },
        mounts: { 1: 0 },
      });
    },
  ],
  [
    'levers at one seam',
    'Z8WR-6S1D',
    'P1.VVRBDoIwEPwQrVAQ0KN6MNGD0QNnUKKbKJAGvfXvzrYl0Ft32m67Mzvr4FzGgK2OszDMzVYkZbqJRJGrlViXKhIqS0Jhs0DY1Jjpc777Tl3fWFKYrz28XTMPnrGDpp-jTNNnh9lkGwXrM0Tw8O07DL1GboTB-OTY7VkjxRKieOBKDWqYD1T1my_IIlq2tZJQYKSuPbb0fOGFeAIuNN7hGyTkqKIHuygx5g8',
    ['seam levers'],
    (p, m) => {
      const own = connectionCatalog(m).filter((j) => j.method === 5);
      assert.deepEqual(
        own.map((j) => j.id),
        Object.keys(p.connections.joints),
      );
      assert(m.seams.bolts[3] > 0 && m.seams.screws === own[0].stations);
    },
  ],
]) {
  const cfg = readConfig(code);
  assert.equal(configId(cfg), id, name);
  const { params, unknown, replaced } = resolveConfig(cfg);
  assert.deepEqual([...replaced].sort(), gone, name);
  assert.deepEqual(unknown, [], name + ': the settings of the old joints are dropped without a word');
  assert.equal(params.hubClamp, 0, name);
  const m = build(params),
    screws = m.parts.find((x) => x.kind === 'screw');
  assert(m.seams.screws > 0 && screws.installed === m.seams.screws, name);
  if (!params.connections) assert.deepEqual(m.seams.bolts, { 3: 0, 4: 0 }, name);
  assert.equal(m.parts.filter((x) => x.kind === 'hub').length, 1, name);
  check?.(params, m);
  // and what is loaded can be shared again, as what it is now
  const again = resolveConfig(readConfig(encodeConfig(configOf(params))));
  assert.deepEqual([again.params, again.replaced], [params, []], name);
  console.log(`PASS old code: ${name}, ${m.seams.screws} printed screws`);
}
