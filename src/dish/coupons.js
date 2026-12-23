// Test prints: the sector gauge for the printer's Z scale, and the fit strips to try before a whole dish.
import { jointKey } from '../core/connections.js';
import { bounds, printMesh } from '../core/mesh.js';
import { solidScope, solid, cylinder } from '../core/solid.js';
import { rz } from '../core/scene.js';
import { printZ, sidePrint } from './orient.js';
import { stationFrame } from './seams.js';
import { boltBushes, keySolid, screwPrint, screwSolid } from './seam-screw.js';
const PI = Math.PI;
// Sector gauge: the outer 14 mm of an outer petal, printed exactly like the petal. Its length along the bed (X) shows
// the printer's XY scale and its height (Z) the Z scale, so the two calipered numbers give the Z scale that keeps every
// petal's included angle, and the ring closes without a wedge gap at the rim. nominal: the extents at 100% (no shrink).
export function sectorGauge(m) {
  return solidScope(() => {
    const n = m.layout.n,
      R = m.p.diameter / 2,
      part = m.parts.filter((p) => p.kind === 'panel').sort((a, b) => b.row - a.row)[0];
    const band = solid(part.mesh)
        .subtract(
          cylinder(
            [0, 0, -m.p.diameter],
            [0, 0, m.p.diameter],
            R - 14,
            Math.max(96, Math.ceil((PI * m.p.diameter) / m.p.resolution)),
          ),
        )
        .mesh(),
      ideal = bounds(sidePrint(band, n)).size,
      output = sidePrint(band, n, printZ(m.p));
    return {
      id: 'sector-scale-gauge',
      qty: 1,
      mesh: band,
      output,
      nominal: { x: ideal[0], z: ideal[2] },
      file: { x: bounds(output).size[0], z: bounds(output).size[2] },
      zScale: m.p.zScale ?? 100,
    };
  });
}
// How far a fit strip reaches past its station, along the seam and across it.
const REACH = { 0: [12, 16], 5: [17, 23] };
const METHOD = { 0: (bolt) => `bolt-M${bolt}`, 5: () => 'screw' };
// The clearances of the three test screws: the kit's own and one on each side of it, inside what the setting allows.
export const screwPlays = (p) => [-0.1, 0, 0.1].map((d) => +(Math.min(0.5, Math.max(0.2, p.screwPlay)) + d).toFixed(2));
// A pair of strips, one from each side of a seam, for every kind of joint in the dish: real pieces of the petals around one
// station, in the position the petals print in. A screwed seam adds the screw with less, the set and more play, and the two
// bushes for a plain M4 bolt in the same holes.
export function connectionCoupon(m) {
  return solidScope(() => {
    const seen = new Set(),
      result = [],
      n = m.layout.n,
      up = [Math.sin(PI / n), Math.cos(PI / n)],
      dot = (a, b) => a[0] * b[0] + a[1] * b[1],
      panels = m.instances.filter((i) => i.part.kind === 'panel');
    for (const ins of panels)
      for (const f of ins.part.spec.flanges) {
        const name = METHOD[f.joint](f.bolt);
        if (seen.has(name)) continue;
        seen.add(name);
        const id = jointKey(f.frame, f.start, f.end, ins.a),
          world = rz(stationFrame(f, 0)(0, 0, 0), ins.a);
        let member = 0;
        for (const other of panels)
          for (const g of other.part.spec.flanges) {
            if (jointKey(g.frame, g.start, g.end, other.a) !== id) continue;
            const k = g.stations.findIndex(
              (_, index) =>
                Math.hypot(...rz(stationFrame(g, index)(0, 0, 0), other.a).map((v, i) => v - world[i])) < 0.15,
            );
            if (k < 0) throw Error('Fit strips cannot find the matching station.');
            const t = g.stations[k],
              { o, e, v } = g.frame,
              center = [o[0] + t * e[0], o[1] + t * e[1]],
              // Nothing is cut off toward the bed: the strip stands on the same flange as the whole petal.
              radial = g.family === 'radial',
              along = radial ? [1, 0] : e,
              down = radial ? v : e,
              [length, width] = REACH[g.joint];
            let cut = solid(other.part.mesh);
            for (const [axis, reach] of [
              [along, length],
              [v, width],
            ])
              for (const side of [1, -1]) {
                const d = axis.map((x) => side * x);
                if (axis !== down || dot(d, up) > 0) cut = cut.trim([-d[0], -d[1], 0], -dot(center, d) - reach);
              }
            const crop = cut.largest().mesh();
            result.push({
              id: `seam-${name}-strip-${member++ ? 'B' : 'A'}`,
              qty: 1,
              mesh: crop,
              output: sidePrint(crop, n, printZ(m.p)),
            });
          }
        if (member !== 2) throw Error('Fit strips must contain both sides of a seam.');
      }
    if (m.seams.screws) {
      const small = (id, body, turn = (q) => q) => {
          const mesh = body.mesh();
          result.push({ id, qty: 1, mesh, output: printMesh({ v: mesh.v.map(turn), f: mesh.f }) });
        },
        plays = screwPlays(m.p),
        bush = boltBushes();
      plays.forEach((play, i) => small(`seam-screw-play-${play.toFixed(2)}`, screwSolid(play, i + 1), screwPrint));
      small('screw-key', keySolid());
      small('M4-bush-seat', bush.seat);
      small('M4-bush-boss', bush.plug);
    }
    return result;
  });
}
