// Test prints: the sector gauge for the printer's Z scale, and the fit strips to try before a whole dish.
import { jointKey } from '../core/connections.js';
import { bounds } from '../core/mesh.js';
import { solidScope, solid, cylinder } from '../core/solid.js';
import { rz } from '../core/scene.js';
import { printZ, sidePrint } from './orient.js';
import { stationFrame } from './seams.js';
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
export function connectionCoupon(m) {
  if (m.connectionCounts) return mixedCoupons(m);
  return solidScope(() => {
    const part = m.parts.find((p) => p.kind === 'panel'),
      f = part.spec.flanges[0],
      c = Math.cos(PI / m.layout.n),
      lo = f.stations[0] * c - 9,
      // two whole stations, so the strips also show the pitch
      hi = (f.stations[1] ?? f.stations[0]) * c + 9;
    const cropped = solid(part.mesh).trim([1, 0, 0], lo).trim([-1, 0, 0], -hi).mesh();
    return [{ id: 'seam-strip-print-two', qty: 2, mesh: cropped, output: sidePrint(cropped, m.layout.n, printZ(m.p)) }];
  });
}
function mixedCoupons(m) {
  return solidScope(() => {
    const seen = new Set(),
      result = [],
      panels = m.instances.filter((i) => i.part.kind === 'panel');
    for (const ins of panels)
      for (const f of ins.part.spec.flanges) {
        const signature = f.joint + '-M' + f.bolt;
        if (seen.has(signature)) continue;
        seen.add(signature);
        const id = jointKey(f.frame, f.start, f.end, ins.a),
          world = rz(stationFrame(f, Math.floor(f.stations.length / 2))(0, 0, 0), ins.a);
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
              dot = (a, b) => a[0] * b[0] + a[1] * b[1];
            // 12 mm to either side of the bolt along the seam (a radial seam: along the petal's middle, x) and 16 mm across
            // it, but nothing is cut off toward the bed: the strip stands on the same flange as the whole petal.
            const up = [Math.sin(PI / m.layout.n), Math.cos(PI / m.layout.n)],
              radial = Math.abs(e[0]) > 0.5,
              along = radial ? [1, 0] : e,
              down = radial ? v : e;
            let cut = solid(other.part.mesh);
            for (const [axis, reach] of [
              [along, 12],
              [v, 16],
            ])
              for (const side of [1, -1]) {
                const d = axis.map((x) => side * x);
                if (axis !== down || dot(d, up) > 0) cut = cut.trim([-d[0], -d[1], 0], -dot(center, d) - reach);
              }
            const crop = cut.largest().mesh();
            result.push({
              id: 'seam-' + signature + '-strip-' + (member++ ? 'B' : 'A'),
              qty: 1,
              mesh: crop,
              output: sidePrint(crop, m.layout.n, printZ(m.p)),
            });
          }
        if (member !== 2) throw Error('Fit strips must contain both sides of a seam.');
      }
    return result;
  });
}
