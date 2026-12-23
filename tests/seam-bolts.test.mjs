// Bolted seams: stations close enough together and close to the rim, room for a washer, a nut and a nut driver at every
// one in the assembled dish, seam faces that touch over their whole area without overlapping, and a chamfered front edge.
import assert from 'node:assert/strict';
import { build, defaults, rearDrop, seamBolt, stationFrame, zAt } from '../src/dish/geometry.js';
import { connectionCoupon } from '../src/dish/coupons.js';
import { solid, solidScope, cylinder } from '../src/core/solid.js';
import { SCREW } from '../src/dish/seam-screw.js';
import { RIM, rimReach } from '../src/dish/stiffeners.js';
const rotate = (a) => (q) => [Math.cos(a) * q[0] - Math.sin(a) * q[1], Math.sin(a) * q[0] + Math.cos(a) * q[1], q[2]];
// Area of a petal's face in its seam plane; side 1 is the seam at +h, -1 the one at -h.
function seamArea(mesh, h, side) {
  const u = [-Math.sin(h), side * Math.cos(h)];
  let area = 0;
  for (const t of mesh.f) {
    const [a, b, c] = t.map((i) => mesh.v[i]);
    if ([a, b, c].some((q) => Math.abs(q[0] * u[0] + q[1] * u[1]) > 1e-3)) continue;
    const s = b.map((x, k) => x - a[k]),
      w = c.map((x, k) => x - a[k]);
    area += Math.hypot(s[1] * w[2] - s[2] * w[1], s[2] * w[0] - s[0] * w[2], s[0] * w[1] - s[1] * w[0]) / 2;
  }
  return area;
}
const wide = { bedX: 325, bedY: 320, bedZ: 325 };
for (const c of [
  {},
  { ...wide, diameter: 500, sectors: 6 },
  { ...wide, diameter: 500, sectors: 8, seamBolt: 4, rimBand: 2 },
  { ...wide, diameter: 500, sectors: 8, rimBand: 1 },
  { ...wide, diameter: 500, sectors: 8, rimBand: 0 },
  { ...wide, diameter: 500, sectors: 10, rows: 1 },
  { diameter: 600, sectors: 8, rows: 2 },
  { diameter: 600, sectors: 12, rows: 2, seamBolt: 4 },
  { ...wide, diameter: 700, sectors: 8, rows: 2, staggerRings: 0 },
  { ...wide, diameter: 700, sectors: 8, rows: 2, fd: 0.25, seamBolt: 4 },
  // inner seams too short for two bolts
  { diameter: 500, sectors: 6, rows: 3 },
  { diameter: 500, sectors: 6, rows: 3, seamBolt: 4 },
  { diameter: 500, sectors: 6, rows: 3, staggerRings: 0, seamBolt: 4 },
  { diameter: 500, sectors: 8, rows: 3, seamBolt: 4 },
  { diameter: 500, sectors: 8, rows: 3, staggerRings: 0 },
]) {
  const m = build({ ...defaults, seamJoint: 0, seamBolt: 3, packPlates: 0, rimSupport: 0, ...c }),
    p = m.p,
    { n, rows } = m.layout,
    h = Math.PI / n,
    R = p.diameter / 2,
    big = p.seamBolt === 4,
    label = JSON.stringify(c),
    panels = m.parts.filter((x) => x.kind === 'panel');
  let stations = 0,
    toRim = 0;
  solidScope(() => {
    let dish = null;
    for (const i of m.instances.filter((x) => x.part.kind === 'panel')) {
      const s = solid(i.part.mesh).transform(rotate(i.a));
      dish = dish ? dish.union(s) : s;
    }
    for (const part of panels) {
      const at = rotate(m.instances.find((i) => i.part === part).a),
        outer = part.row === rows - 1,
        name = `${label} ${part.id}`;
      for (const f of part.spec.flanges) {
        const radial = Math.hypot(...f.frame.o) < 1;
        if (radial) {
          const gaps = f.stations.slice(1).map((s, k) => s - f.stations[k]);
          // what the hub or a ring seam holds counts as fastened: no stretch between is longer than 92 mm, and no more
          // bolts than that takes
          const from = part.row ? f.start : 54, // the root boss
            free = [f.stations[0] - from, ...gaps, ...(outer ? [] : [f.end - f.stations.at(-1)])],
            longest = Math.max(...free),
            all = (outer ? f.stations.at(-1) : f.end) - from,
            first = f.stations[0] - f.start;
          assert(longest <= SCREW.span + 1e-6, `${name}: ${longest.toFixed(1)} mm without a bolt`);
          assert.equal(
            free.length,
            Math.max(outer ? 1 : 2, Math.ceil(all / SCREW.span - 1e-6)),
            name + ': as few as it takes',
          );
          // 20 mm in at least, or as far as the upper flange of an outer ring needs to get deep enough for the washer
          assert(first > 19.99, `${name}: first bolt ${first.toFixed(1)} mm in`);
          assert(
            f.end - f.stations.at(-1) >= 11.99,
            `${name}: a bolt ${(f.end - f.stations.at(-1)).toFixed(1)} mm from the end`,
          );
          if (gaps.length)
            assert(Math.min(...gaps) >= (big ? 11 : 9), `${name}: bolts only ${Math.min(...gaps).toFixed(1)} mm apart`);
          if (outer) {
            toRim = R - f.stations.at(-1);
            assert(
              toRim <= (p.rimBand ? rimReach(p) + seamBolt(p).seatR + 4 : 12) + 1.6,
              `${name}: last bolt ${toRim.toFixed(1)} mm from the rim`,
            );
          }
        }
        for (const k of f.stations.keys()) {
          const F = stationFrame(f, k),
            pt = (t) => at(F(t, 0, 0)),
            hits = (r, a, b) => dish.intersect(cylinder(pt(a), pt(b), r, 32)).raw.volume();
          stations++;
          assert(hits(seamBolt(p).holeR - 0.2, 0, 5.5) < 0.001, name + ': bore open');
          // the washer lies flat, then the nut, then the socket of a nut driver (8.5 mm across for M3, 10 for M4)
          assert(hits(big ? 4.5 : 3.5, 5.03, big ? 5.8 : 5.5) < 0.5, `${name}: washer at station ${k + 1}`);
          assert(hits(big ? 4.05 : 3.2, 5.5, 9) < 0.01, `${name}: nut at station ${k + 1}`);
          // straight room for the nut driver: 45 mm, or 30 mm near the hub of a petal narrower than 60 mm there and in the
          // corner where four petals meet; 25 mm with six petals in three rings on 500 mm, whose inner seams are so short
          // that the ring flanges are close to every bolt
          const wideThere = p.staggerRings && f.stations[k] * Math.tan(2 * h) > 60,
            room = n === 6 && rows === 3 ? 25 : wideThere ? 45 : 30;
          if (radial) assert(hits(big ? 5 : 4.25, 5.8, room) < 0.5, `${name}: nut driver at station ${k + 1}`);
        }
      }
      // neighbors in the ring: no overlap where they stand, and contact over the seam face once pushed together
      const s = solid(part.mesh),
        next = s.transform(rotate(2 * h)),
        push = 0.05,
        pushed = s.transform((q) => [q[0] - push * Math.sin(h), q[1] + push * Math.cos(h), q[2]]),
        face = Math.min(seamArea(part.mesh, h, 1), seamArea(part.mesh, h, -1)),
        contact = pushed.intersect(next).raw.volume() / push;
      assert(s.intersect(next).raw.volume() < 0.02, name + ': petals overlap');
      // the inner petals of three rings on 500 mm have seams only 42 mm long
      assert(
        face > (rows === 3 ? 800 : 1000) && contact > 0.95 * face,
        `${name}: ${contact.toFixed(0)} of ${face.toFixed(0)} mm² in contact`,
      );
      // the front edge of the seam face stays 0.4 mm behind the reflecting face (or behind the front lip at the rim)
      for (const q of part.mesh.v) {
        const r = Math.hypot(q[0], q[1]);
        if (Math.abs(Math.abs(q[1]) * Math.cos(h) - q[0] * Math.sin(h)) > 1e-3) continue;
        const front = zAt(r, p) + (outer && p.rimBand && r > R - RIM.wall - 0.5 ? p.rimLip : 0);
        assert(
          q[2] < front - 0.3,
          `${name}: seam edge ${(front - q[2]).toFixed(2)} mm behind the face at r = ${r.toFixed(1)}`,
        );
      }
    }
  });
  console.log(
    'PASS seam bolts',
    label,
    `${n} × ${rows}: ${stations} stations, last bolt ${toRim.toFixed(1)} mm from the rim`,
  );
}
// A seam with a single bolt still gets a strip to test it with.
{
  const [strip] = connectionCoupon(
    build({ ...defaults, seamJoint: 0, diameter: 500, sectors: 6, rows: 3, packPlates: 0 }),
  );
  assert(strip.mesh.f.length > 100, `fit strip of a one-bolt seam: ${strip.mesh.f.length} triangles`);
}
// Strips for joints that differ from the rest are single pieces and stand flat on the bed, on the petal's own flange.
for (const o of [
  { diameter: 500, sectors: 6, rows: 3, seamBolt: 4, connections: { families: { radial: { seamBolt: 3 } } } },
  { diameter: 500, sectors: 8, rows: 2, seamBolt: 3, connections: { families: { radial: { seamBolt: 4 } } } },
  { diameter: 500, seamBolt: 3, connections: { families: { radial: { seamBolt: 4 } } } },
  { diameter: 600, rows: 2, connections: { families: { ring: { seamJoint: 5 } } } },
  { diameter: 600, rows: 2, seamJoint: 5 },
  { diameter: 600, rows: 2, seamJoint: 5, connections: { families: { ring: { seamJoint: 0 } } } },
]) {
  const m = build({ ...defaults, bedX: 350, bedY: 350, bedZ: 350, seamJoint: 0, packPlates: 0, resolution: 10, ...o }),
    strips = connectionCoupon(m).filter((c) => /strip/.test(c.id));
  assert(strips.length >= 2, JSON.stringify(o));
  for (const { id, output } of strips)
    solidScope(() => {
      const bodies = solid(output).raw.decompose(),
        label = `${JSON.stringify(o)} ${id}`;
      assert.equal(bodies.length, 1, label + ' is one piece');
      bodies.forEach((b) => b.delete());
      const floor = Math.min(...output.v.map((v) => v[2]));
      let bed = 0;
      for (const t of output.f) {
        const [a, b, c] = t.map((i) => output.v[i]);
        if (Math.max(a[2], b[2], c[2]) < floor + 0.02)
          bed += Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2;
      }
      assert(bed > 150, `${label}: ${bed.toFixed(0)} mm² on the bed`);
    });
}
console.log('PASS strips for single joints: one piece each, flat on the bed');
// The shell is `thickness` thick square to its surface, at the rim as at the hub.
for (const fd of [0.25, 0.42, 0.8]) {
  const p = { ...defaults, fd, rimBand: 0 };
  for (const r of [60, 120, p.diameter / 2]) {
    const slope = Math.atan(r / (2 * p.diameter * fd));
    assert(Math.abs(rearDrop(r, p) * Math.cos(slope) - p.thickness) < 1e-9, `f/D ${fd}, r ${r}`);
  }
}
console.log('PASS shell thickness square to the surface');
